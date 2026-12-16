'use client';

import * as RDialog from '@radix-ui/react-dialog';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Clock, Download, Link2, Paperclip, Plus, Square, Timer, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api, del, errorMessage, get, patch, post } from '@/lib/api';
import { useIssuePanel, useIssues, useProject, useSprints } from '@/lib/hooks';
import {
  PRIORITY_LABEL,
  PRIORITY_ORDER,
  STATUS_LABEL,
  STATUS_ORDER,
  TYPE_LABEL,
  atLeast,
  fmtMinutes,
} from '@/lib/labels';
import type { Activity, Attachment, Comment, IssueDetail, IssueType, LinkType, Priority, WorkLog } from '@/lib/types';
import { useConfirm } from './confirm';
import { MentionTextarea, renderMentions } from './mentions';
import { PriorityIcon, StatusDot, StatusPill, TypeIcon } from './issue-bits';
import { Avatar, Button, Input, Select, Skeleton, Tag, Textarea, cn } from './ui';

const LINK_LABEL: Record<LinkType, [string, string]> = {
  BLOCKS: ['bloquea a', 'es bloqueada por'],
  RELATES: ['relacionada con', 'relacionada con'],
  DUPLICATES: ['duplica a', 'es duplicada por'],
};

/** Panel lateral de detalle de incidencia (se abre con ?issue=ID). */
export function IssuePanel({ projectId }: { projectId: string }) {
  const { issueId, close } = useIssuePanel();
  return (
    <RDialog.Root open={!!issueId} onOpenChange={(o) => !o && close()}>
      <RDialog.Portal>
        <RDialog.Overlay className="animate-fade-in fixed inset-0 z-40 bg-ink/30" />
        <RDialog.Content
          aria-describedby={undefined}
          className="animate-slide-in fixed inset-y-0 right-0 z-50 flex w-full max-w-[980px] flex-col overflow-hidden bg-paper"
        >
          {issueId && <IssueDetailView key={issueId} issueId={issueId} projectId={projectId} onClose={close} />}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

function IssueDetailView({ issueId, projectId, onClose }: { issueId: string; projectId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: project } = useProject(projectId);
  const { data: sprints } = useSprints(projectId);
  const { data: epics } = useIssues(projectId, { type: 'EPIC' });
  const { open } = useIssuePanel();
  const q = useQuery({ queryKey: ['issue', issueId], queryFn: () => get<IssueDetail>(`/issues/${issueId}`) });
  const issue = q.data;
  const role = project?.myRole;
  const canEdit = atLeast(role, 'DEVELOPER');
  const canManage = atLeast(role, 'SCRUM_MASTER');
  const members = project?.members ?? [];

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['issue', issueId] });
    qc.invalidateQueries({ queryKey: ['issues', projectId] });
    qc.invalidateQueries({ queryKey: ['sprints', projectId] });
    qc.invalidateQueries({ queryKey: ['history', issueId] });
  };

  const update = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      data.status && Object.keys(data).length === 1 ? patch(`/issues/${issueId}/status`, data) : patch(`/issues/${issueId}`, data),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const set = (data: Record<string, unknown>) => update.mutate(data);

  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  useEffect(() => {
    if (issue) {
      setTitle(issue.title);
      setDesc(issue.description ?? '');
    }
  }, [issue?.id, issue?.title, issue?.description]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading || !issue) {
    return (
      <div className="flex flex-col gap-4 p-8">
        <RDialog.Title className="sr-only">Cargando incidencia</RDialog.Title>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  const removeIssue = async () => {
    if (!(await confirm({ title: `¿Eliminar ${issue.key}?`, description: 'Esta acción no se puede deshacer.', confirmLabel: 'Eliminar' }))) return;
    try {
      await del(`/issues/${issue.id}`);
      toast.success(`${issue.key} eliminada`);
      refresh();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const toDate = (v?: string | null) => (v ? v.slice(0, 10) : '');

  return (
    <>
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-concrete px-6">
        {issue.parent && (
          <>
            <button onClick={() => open(issue.parent!.id)} className="flex cursor-pointer items-center gap-1.5 text-caption text-slate hover:text-ink">
              <TypeIcon type={issue.parent.type} /> {issue.parent.key}
            </button>
            <span className="text-stone">/</span>
          </>
        )}
        <span className="flex items-center gap-2 text-body-sm font-bold">
          <TypeIcon type={issue.type} /> {issue.key}
        </span>
        <div className="ml-auto flex items-center gap-1">
          {(canManage || issue.myRole === 'DEVELOPER') && (
            <Button variant="ghost" size="icon" aria-label="Eliminar incidencia" onClick={removeIssue}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
          <RDialog.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Cerrar detalle">
              <X className="h-5 w-5" />
            </Button>
          </RDialog.Close>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[1fr_300px]">
        {/* Columna principal */}
        <div className="flex min-w-0 flex-col gap-8 p-6">
          <RDialog.Title asChild>
            <textarea
              aria-label="Título"
              value={title}
              rows={1}
              disabled={!canEdit}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => title.trim() && title !== issue.title && set({ title })}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
              className="w-full resize-none rounded-small bg-transparent text-heading font-bold [field-sizing:content] hover:bg-ash focus:bg-paper focus:outline-2 focus:outline-ink"
            />
          </RDialog.Title>

          <section>
            <h3 className="mb-2 text-caption font-bold uppercase">Descripción</h3>
            <Textarea
              value={desc}
              rows={5}
              disabled={!canEdit}
              placeholder="Agrega contexto, criterios de aceptación…"
              onChange={(e) => setDesc(e.target.value)}
              onBlur={() => desc !== (issue.description ?? '') && set({ description: desc })}
            />
          </section>

          {issue.type !== 'SUBTASK' && <Subtasks issue={issue} projectId={projectId} canEdit={canEdit} onOpen={open} onChange={refresh} />}

          <Links issue={issue} projectId={projectId} canEdit={canEdit} onOpen={open} onChange={refresh} />

          <Tabs issue={issue} members={members.map((m) => m.user)} canEdit={canEdit} onChange={refresh} />
        </div>

        {/* Columna de campos */}
        <aside className="flex flex-col gap-4 border-t border-concrete bg-[#fafafa] p-6 md:border-l md:border-t-0">
          <FieldRow label="Estado">
            <Select value={issue.status} disabled={!canEdit} onChange={(e) => set({ status: e.target.value })} aria-label="Estado">
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </FieldRow>
          <FieldRow label="Responsable">
            <Select
              value={issue.assigneeId ?? ''}
              disabled={!canEdit}
              aria-label="Responsable"
              onChange={(e) => set({ assigneeId: e.target.value || null })}
            >
              <option value="">Sin asignar</option>
              {members
                .filter((m) => m.role !== 'VIEWER')
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name}
                  </option>
                ))}
            </Select>
          </FieldRow>
          <FieldRow label="Revisor (Code Review)">
            <Select value={issue.reviewerId ?? ''} disabled={!canEdit} aria-label="Revisor" onChange={(e) => set({ reviewerId: e.target.value || null })}>
              <option value="">Sin revisor</option>
              {members
                .filter((m) => m.role !== 'VIEWER' && m.userId !== issue.assigneeId)
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name}
                  </option>
                ))}
            </Select>
          </FieldRow>
          <div className="grid grid-cols-2 gap-3">
            <FieldRow label="Prioridad">
              <Select value={issue.priority} disabled={!canEdit} aria-label="Prioridad" onChange={(e) => set({ priority: e.target.value as Priority })}>
                {PRIORITY_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]}
                  </option>
                ))}
              </Select>
            </FieldRow>
            <FieldRow label="Tipo">
              <Select value={issue.type} disabled={!canEdit} aria-label="Tipo" onChange={(e) => set({ type: e.target.value as IssueType })}>
                {(Object.keys(TYPE_LABEL) as IssueType[])
                  .filter((t) => (issue.parentId ? true : t !== 'SUBTASK'))
                  .map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABEL[t]}
                    </option>
                  ))}
              </Select>
            </FieldRow>
          </div>
          {project?.methodology === 'SCRUM' && issue.type !== 'EPIC' && (
            <FieldRow label="Sprint">
              <Select value={issue.sprintId ?? ''} disabled={!canManage} aria-label="Sprint" onChange={(e) => set({ sprintId: e.target.value || null })}>
                <option value="">Backlog</option>
                {(sprints ?? [])
                  .filter((s) => s.status !== 'COMPLETED' || s.id === issue.sprintId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.status === 'ACTIVE' ? ' (activo)' : ''}
                    </option>
                  ))}
              </Select>
            </FieldRow>
          )}
          {issue.type !== 'EPIC' && issue.type !== 'SUBTASK' && (
            <FieldRow label="Épica">
              <Select value={issue.parentId ?? ''} disabled={!canEdit} aria-label="Épica" onChange={(e) => set({ parentId: e.target.value || null })}>
                <option value="">Sin épica</option>
                {(epics ?? []).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.key} · {e.title}
                  </option>
                ))}
              </Select>
            </FieldRow>
          )}
          <div className="grid grid-cols-2 gap-3">
            <FieldRow label="Story points">
              <NumberInput value={issue.storyPoints} disabled={!canEdit} onCommit={(v) => set({ storyPoints: v })} label="Story points" />
            </FieldRow>
            <FieldRow label="Estimación (h)">
              <NumberInput value={issue.estimateHours} decimal disabled={!canEdit} onCommit={(v) => set({ estimateHours: v })} label="Estimación en horas" />
            </FieldRow>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FieldRow label="Inicio">
              <Input type="date" value={toDate(issue.startDate)} disabled={!canEdit} onChange={(e) => set({ startDate: e.target.value ? new Date(e.target.value + 'T09:00:00').toISOString() : null })} aria-label="Fecha de inicio" className="px-3" />
            </FieldRow>
            <FieldRow label="Vencimiento">
              <Input type="date" value={toDate(issue.dueDate)} disabled={!canEdit} onChange={(e) => set({ dueDate: e.target.value ? new Date(e.target.value + 'T18:00:00').toISOString() : null })} aria-label="Fecha de vencimiento" className="px-3" />
            </FieldRow>
          </div>
          <FieldRow label="Etiquetas">
            <LabelsEditor value={issue.labels} options={project?.labels?.map((l) => l.name) ?? []} disabled={!canEdit} onChange={(labels) => set({ labels })} />
          </FieldRow>

          <div className="mt-2 rounded-card border border-concrete bg-paper p-4">
            <p className="flex items-center gap-2 text-caption font-bold uppercase">
              <Clock className="h-3.5 w-3.5" aria-hidden /> Tiempo
            </p>
            <p className="mt-2 text-subheading font-bold">{fmtMinutes(issue.loggedMinutes)}</p>
            <p className="text-caption text-slate">registrado de {issue.estimateHours ? `${issue.estimateHours} h estimadas` : 'sin estimación'}</p>
            {issue.estimateHours ? (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ash" role="progressbar" aria-valuenow={Math.round((issue.loggedMinutes / 60 / issue.estimateHours) * 100)}>
                <div className="h-full bg-ink" style={{ width: `${Math.min(100, (issue.loggedMinutes / 60 / issue.estimateHours) * 100)}%` }} />
              </div>
            ) : null}
          </div>

          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-caption text-slate">
            <dt>Reportó</dt>
            <dd className="flex items-center gap-1.5 text-ink">
              <Avatar user={issue.reporter} size={18} /> {issue.reporter?.name}
            </dd>
            <dt>Creada</dt>
            <dd className="text-ink">{format(new Date(issue.createdAt), "d MMM yyyy, HH:mm", { locale: es })}</dd>
            <dt>Actualizada</dt>
            <dd className="text-ink">{formatDistanceToNow(new Date(issue.updatedAt), { addSuffix: true, locale: es })}</dd>
          </dl>
        </aside>
      </div>
    </>
  );
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-bold uppercase text-slate">{label}</span>
      {children}
    </div>
  );
}

function NumberInput({
  value,
  onCommit,
  disabled,
  decimal,
  label,
}: {
  value?: number | null;
  onCommit: (v: number | null) => void;
  disabled?: boolean;
  decimal?: boolean;
  label: string;
}) {
  const [v, setV] = useState(value?.toString() ?? '');
  useEffect(() => setV(value?.toString() ?? ''), [value]);
  return (
    <Input
      type="number"
      min={0}
      step={decimal ? 0.5 : 1}
      value={v}
      aria-label={label}
      disabled={disabled}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const n = v === '' ? null : decimal ? Number(v) : Math.round(Number(v));
        if (n !== (value ?? null) && (n === null || Number.isFinite(n))) onCommit(n);
      }}
      className="px-3"
    />
  );
}

function LabelsEditor({ value, options, onChange, disabled }: { value: string[]; options: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const [adding, setAdding] = useState('');
  const available = options.filter((o) => !value.includes(o));
  return (
    <div className="flex flex-wrap gap-1.5">
      {value.map((l) => (
        <Tag key={l}>
          {l}
          {!disabled && (
            <button aria-label={`Quitar etiqueta ${l}`} className="cursor-pointer" onClick={() => onChange(value.filter((x) => x !== l))}>
              <X className="h-3 w-3" />
            </button>
          )}
        </Tag>
      ))}
      {!disabled && (
        <select
          aria-label="Agregar etiqueta"
          value={adding}
          onChange={(e) => {
            if (e.target.value) onChange([...value, e.target.value]);
            setAdding('');
          }}
          className="h-6 cursor-pointer rounded-tag border border-dashed border-stone bg-transparent px-2 text-[11px] font-bold uppercase"
        >
          <option value="">+ Etiqueta</option>
          {available.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

// ------------------------------------------------------------- Subtareas
function Subtasks({
  issue,
  projectId,
  canEdit,
  onOpen,
  onChange,
}: {
  issue: IssueDetail;
  projectId: string;
  canEdit: boolean;
  onOpen: (id: string) => void;
  onChange: () => void;
}) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const done = issue.children.filter((c) => c.status === 'DONE').length;
  const total = issue.children.length;
  const add = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      await post(`/projects/${projectId}/issues`, {
        title,
        type: issue.type === 'EPIC' ? 'STORY' : 'SUBTASK',
        parentId: issue.id,
      });
      setTitle('');
      onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const toggle = async (id: string, isDone: boolean) => {
    try {
      await patch(`/issues/${id}/status`, { status: isDone ? 'TO_DO' : 'DONE' });
      onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-caption font-bold uppercase">{issue.type === 'EPIC' ? 'Incidencias de la épica' : 'Subtareas'}</h3>
        {total > 0 && (
          <span className="text-caption text-slate">
            {done}/{total} completadas
          </span>
        )}
      </div>
      {total > 0 && (
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-ash" role="progressbar" aria-valuenow={Math.round((done / total) * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-ink transition-[width] duration-300" style={{ width: `${(done / total) * 100}%` }} />
        </div>
      )}
      <ul className="divide-y divide-ash rounded-card border border-concrete">
        {issue.children.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-3 py-2">
            {issue.type !== 'EPIC' && (
              <input
                type="checkbox"
                checked={c.status === 'DONE'}
                disabled={!canEdit}
                aria-label={`Marcar ${c.key} como hecha`}
                onChange={() => toggle(c.id, c.status === 'DONE')}
                className="h-4 w-4 cursor-pointer accent-black"
              />
            )}
            <button onClick={() => onOpen(c.id)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left">
              <TypeIcon type={c.type} />
              <span className="shrink-0 whitespace-nowrap text-caption font-bold">{c.key}</span>
              <span className={cn('truncate text-body-sm', c.status === 'DONE' && 'text-stone line-through')}>{c.title}</span>
            </button>
            <Avatar user={c.assignee} size={22} />
            <StatusPill status={c.status} />
          </li>
        ))}
        {canEdit && (
          <li className="flex items-center gap-2 p-2">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
              placeholder={issue.type === 'EPIC' ? 'Nueva historia en esta épica…' : 'Nueva subtarea…'}
              className="h-9 border-transparent"
              aria-label="Título de nueva subtarea"
            />
            <Button size="sm" onClick={add} loading={busy} disabled={!title.trim()}>
              <Plus className="h-3.5 w-3.5" /> Agregar
            </Button>
          </li>
        )}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- Vínculos
function Links({
  issue,
  projectId,
  canEdit,
  onOpen,
  onChange,
}: {
  issue: IssueDetail;
  projectId: string;
  canEdit: boolean;
  onOpen: (id: string) => void;
  onChange: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<LinkType>('BLOCKS');
  const [target, setTarget] = useState('');
  const { data: all } = useIssues(adding ? projectId : undefined);
  const rows = [
    ...issue.linksOut.map((l) => ({ id: l.id, label: LINK_LABEL[l.type][0], other: l.target })),
    ...issue.linksIn.map((l) => ({ id: l.id, label: LINK_LABEL[l.type][1], other: l.source })),
  ];
  const save = async () => {
    try {
      await post(`/issues/${issue.id}/links`, { targetIssueId: target, type });
      setAdding(false);
      setTarget('');
      onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  if (rows.length === 0 && !canEdit) return null;
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-caption font-bold uppercase">Dependencias</h3>
        {canEdit && !adding && (
          <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
            <Link2 className="h-3.5 w-3.5" /> Vincular
          </Button>
        )}
      </div>
      {rows.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-2 text-body-sm">
              <span className="w-36 shrink-0 text-caption text-slate">{r.label}</span>
              <button onClick={() => onOpen(r.other.id)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left hover:underline">
                <TypeIcon type={r.other.type} /> <strong className="shrink-0 whitespace-nowrap text-caption">{r.other.key}</strong>
                <span className="truncate">{r.other.title}</span>
              </button>
              {r.other.status && <StatusDot status={r.other.status} />}
              {canEdit && (
                <button
                  aria-label="Quitar vínculo"
                  className="cursor-pointer text-stone hover:text-ink"
                  onClick={async () => {
                    await del(`/links/${r.id}`);
                    onChange();
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <div className="flex flex-wrap items-center gap-2 rounded-card border border-concrete p-3">
          <Select value={type} onChange={(e) => setType(e.target.value as LinkType)} className="w-40" aria-label="Tipo de vínculo">
            <option value="BLOCKS">Bloquea a</option>
            <option value="RELATES">Relacionada con</option>
            <option value="DUPLICATES">Duplica a</option>
          </Select>
          <Select value={target} onChange={(e) => setTarget(e.target.value)} className="min-w-0 flex-1" aria-label="Incidencia destino">
            <option value="">Elige una incidencia…</option>
            {(all ?? [])
              .filter((i) => i.id !== issue.id)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.key} · {i.title}
                </option>
              ))}
          </Select>
          <Button size="sm" disabled={!target} onClick={save}>
            Guardar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
            Cancelar
          </Button>
        </div>
      )}
    </section>
  );
}

// -------------------------------------------------- Pestañas de actividad
type Tab = 'comments' | 'worklogs' | 'attachments' | 'history';

function Tabs({ issue, members, canEdit, onChange }: { issue: IssueDetail; members: { id: string; name: string }[]; canEdit: boolean; onChange: () => void }) {
  const [tab, setTab] = useState<Tab>('comments');
  const tabs: [Tab, string][] = [
    ['comments', 'Comentarios'],
    ['worklogs', 'Horas'],
    ['attachments', `Adjuntos${issue._count?.attachments ? ` (${issue._count.attachments})` : ''}`],
    ['history', 'Historial'],
  ];
  return (
    <section>
      <div role="tablist" aria-label="Actividad" className="mb-4 flex gap-1 border-b border-concrete">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              '-mb-px cursor-pointer border-b-2 px-3 py-2 text-caption font-bold uppercase transition-colors',
              tab === k ? 'border-ink text-ink' : 'border-transparent text-stone hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'comments' && <Comments issueId={issue.id} members={members} canEdit={canEdit} />}
        {tab === 'worklogs' && <Worklogs issueId={issue.id} canEdit={canEdit} onChange={onChange} />}
        {tab === 'attachments' && <Attachments issueId={issue.id} canEdit={canEdit} onChange={onChange} />}
        {tab === 'history' && <History issueId={issue.id} />}
      </div>
    </section>
  );
}

function Comments({ issueId, members, canEdit }: { issueId: string; members: { id: string; name: string }[]; canEdit: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['comments', issueId], queryFn: () => get<Comment[]>(`/issues/${issueId}/comments`) });
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!body.trim()) return;
    setBusy(true);
    try {
      await post(`/issues/${issueId}/comments`, { body });
      setBody('');
      qc.invalidateQueries({ queryKey: ['comments', issueId] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <div className="flex flex-col gap-2">
          <MentionTextarea value={body} onChange={setBody} members={members} onSubmit={send} placeholder="Escribe un comentario. Usa @ para mencionar. Ctrl+Enter para enviar." />
          <div className="flex justify-end">
            <Button size="sm" onClick={send} loading={busy} disabled={!body.trim()}>
              Comentar
            </Button>
          </div>
        </div>
      )}
      {q.isLoading && <Skeleton className="h-16" />}
      {q.data?.length === 0 && <p className="text-body-sm text-slate">Sin comentarios todavía.</p>}
      <ul className="flex flex-col gap-4">
        {[...(q.data ?? [])].reverse().map((c) => (
          <li key={c.id} className="flex gap-3">
            <Avatar user={c.author} size={30} />
            <div className="min-w-0 flex-1">
              <p className="text-caption">
                <strong>{c.author.name}</strong>{' '}
                <span className="text-stone">{formatDistanceToNow(new Date(c.createdAt), { addSuffix: true, locale: es })}</span>
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-body-sm">{renderMentions(c.body)}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Worklogs({ issueId, canEdit, onChange }: { issueId: string; canEdit: boolean; onChange: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['worklogs', issueId], queryFn: () => get<WorkLog[]>(`/issues/${issueId}/worklogs`) });
  const timer = useQuery({ queryKey: ['timer'], queryFn: () => get<{ issueId: string; startedAt: string } | null>('/me/timer') });
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const running = timer.data?.issueId === issueId;
  const reload = () => {
    qc.invalidateQueries({ queryKey: ['worklogs', issueId] });
    qc.invalidateQueries({ queryKey: ['timer'] });
    onChange();
  };
  const add = async () => {
    const total = Number(hours || 0) * 60 + Number(minutes || 0);
    if (total < 1) return toast.error('Indica al menos 1 minuto');
    try {
      await post(`/issues/${issueId}/worklogs`, { minutes: total, note: note || undefined, date: new Date(date + 'T12:00:00').toISOString() });
      setHours('');
      setMinutes('');
      setNote('');
      reload();
      toast.success(`Registradas ${fmtMinutes(total)}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <div className="flex flex-col gap-3 rounded-card border border-concrete p-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-[11px] font-bold uppercase">
              Horas
              <Input type="number" min={0} max={24} value={hours} onChange={(e) => setHours(e.target.value)} className="w-20 px-3" />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-bold uppercase">
              Min
              <Input type="number" min={0} max={59} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-20 px-3" />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-bold uppercase">
              Fecha
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-40 px-3" />
            </label>
            <label className="flex min-w-40 flex-1 flex-col gap-1 text-[11px] font-bold uppercase">
              Nota
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="¿Qué hiciste?" />
            </label>
            <Button onClick={add}>Registrar</Button>
          </div>
          <div className="flex items-center gap-3 border-t border-ash pt-3">
            {running ? (
              <Button
                variant="filled"
                size="sm"
                onClick={async () => {
                  await post('/me/timer/stop', {});
                  reload();
                  toast.success('Tiempo registrado desde el cronómetro');
                }}
              >
                <Square className="h-3.5 w-3.5" /> Detener cronómetro
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await post(`/issues/${issueId}/timer/start`);
                  reload();
                }}
              >
                <Timer className="h-3.5 w-3.5" /> Iniciar cronómetro
              </Button>
            )}
            {running && <LiveTimer since={timer.data!.startedAt} />}
          </div>
        </div>
      )}
      {q.data?.length === 0 && <p className="text-body-sm text-slate">Aún no hay horas registradas.</p>}
      <ul className="divide-y divide-ash">
        {q.data?.map((w) => (
          <li key={w.id} className="flex items-center gap-3 py-2.5">
            <Avatar user={w.user} size={24} />
            <span className="w-20 text-body-sm font-bold">{fmtMinutes(w.minutes)}</span>
            <span className="min-w-0 flex-1 truncate text-body-sm text-charcoal">{w.note}</span>
            <span className="text-caption text-stone">{format(new Date(w.date), 'd MMM', { locale: es })}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LiveTimer({ since }: { since: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return (
    <span className="font-bold tabular-nums" aria-live="off">
      {hh}:{mm}:{ss}
    </span>
  );
}

function Attachments({ issueId, canEdit, onChange }: { issueId: string; canEdit: boolean; onChange: () => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const q = useQuery({ queryKey: ['attachments', issueId], queryFn: () => get<Attachment[]>(`/issues/${issueId}/attachments`) });
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) return toast.error('El archivo supera los 10 MB');
    setBusy(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      await api.post(`/issues/${issueId}/attachments`, fd);
      qc.invalidateQueries({ queryKey: ['attachments', issueId] });
      onChange();
      toast.success('Archivo adjuntado');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) upload(f);
          }}
          className="flex flex-col items-center gap-2 rounded-card border border-dashed border-stone px-4 py-6 text-center"
        >
          <Upload className="h-5 w-5" aria-hidden />
          <p className="text-body-sm">Arrastra un archivo aquí o</p>
          <Button size="sm" variant="outline" loading={busy} onClick={() => input.current?.click()}>
            Elegir archivo
          </Button>
          <p className="text-caption text-stone">Máximo 10 MB</p>
          <input ref={input} type="file" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </div>
      )}
      {q.isLoading && <Skeleton className="h-16" />}
      {q.isError && <p className="text-body-sm text-slate">{errorMessage(q.error)}</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {q.data?.map((a) => (
          <li key={a.id} className="flex items-center gap-3 rounded-card border border-concrete p-3">
            {a.mimeType.startsWith('image/') && a.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.url} alt={a.fileName} className="h-12 w-12 rounded-card bg-ash object-cover" />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-card bg-ash">
                <Paperclip className="h-5 w-5" aria-hidden />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-body-sm font-bold" title={a.fileName}>
                {a.fileName}
              </p>
              <p className="text-caption text-stone">
                {(a.size / 1024).toFixed(0)} KB · {a.uploader.name}
              </p>
            </div>
            <button
              aria-label={`Descargar ${a.fileName}`}
              className="cursor-pointer p-1"
              onClick={async () => {
                const { url } = await get<{ url: string }>(`/attachments/${a.id}/download`);
                window.open(url, '_blank', 'noopener');
              }}
            >
              <Download className="h-4 w-4" />
            </button>
            {canEdit && (
              <button
                aria-label={`Eliminar ${a.fileName}`}
                className="cursor-pointer p-1 text-stone hover:text-ink"
                onClick={async () => {
                  if (!(await confirm({ title: '¿Eliminar este adjunto?', description: a.fileName, confirmLabel: 'Eliminar' }))) return;
                  try {
                    await del(`/attachments/${a.id}`);
                    qc.invalidateQueries({ queryKey: ['attachments', issueId] });
                    onChange();
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const FIELD_LABEL: Record<string, string> = {
  status: 'estado',
  assignee: 'responsable',
  reviewer: 'revisor',
  priority: 'prioridad',
  sprint: 'sprint',
  title: 'título',
  type: 'tipo',
  storyPoints: 'story points',
  estimateHours: 'estimación',
  dueDate: 'vencimiento',
  startDate: 'inicio',
  labels: 'etiquetas',
  description: 'descripción',
  parentId: 'épica',
};

function prettyValue(field: string | null | undefined, v: string | null | undefined) {
  if (!v) return 'vacío';
  if (field === 'status') return STATUS_LABEL[v as keyof typeof STATUS_LABEL] ?? v;
  if (field === 'priority') return PRIORITY_LABEL[v as Priority] ?? v;
  if (field === 'type') return TYPE_LABEL[v as IssueType] ?? v;
  if (field === 'dueDate' || field === 'startDate') return format(new Date(v), 'd MMM yyyy', { locale: es });
  return v;
}

function History({ issueId }: { issueId: string }) {
  const q = useQuery({ queryKey: ['history', issueId], queryFn: () => get<Activity[]>(`/issues/${issueId}/history`) });
  if (q.isLoading) return <Skeleton className="h-24" />;
  return (
    <ol className="flex flex-col gap-3 border-l border-concrete pl-4">
      {q.data?.map((a) => {
        const auto = a.action.startsWith('automation');
        return (
          <li key={a.id} className="relative text-body-sm">
            <span aria-hidden className={cn('absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full', auto ? 'bg-ink ring-2 ring-paper' : 'border border-stone bg-paper')} />
            <p>
              {auto ? (
                <Tag active className="mr-1.5 h-5">
                  Automatización
                </Tag>
              ) : (
                <strong>{a.actor?.name ?? 'Sistema'} </strong>
              )}
              {a.action.endsWith('created') && a.field === 'status' && !a.oldValue
                ? 'creó la incidencia'
                : a.action === 'worklog.added'
                  ? `registró ${fmtMinutes(Number(a.newValue))}`
                  : a.action === 'attachment.added'
                    ? `adjuntó ${a.newValue}`
                    : a.field === 'description'
                      ? 'editó la descripción'
                      : (
                          <>
                            cambió {FIELD_LABEL[a.field ?? ''] ?? a.field}: <span className="text-slate line-through">{prettyValue(a.field, a.oldValue)}</span> →{' '}
                            <strong>{prettyValue(a.field, a.newValue)}</strong>
                          </>
                        )}
            </p>
            <p className="text-caption text-stone">{format(new Date(a.createdAt), "d MMM, HH:mm", { locale: es })}</p>
          </li>
        );
      })}
    </ol>
  );
}

export { PriorityIcon };
