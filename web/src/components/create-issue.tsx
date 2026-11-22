'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { errorMessage, post } from '@/lib/api';
import { useIssues, useProject, useSprints } from '@/lib/hooks';
import { PRIORITY_LABEL, PRIORITY_ORDER, STATUS_LABEL, STATUS_ORDER, TYPE_LABEL } from '@/lib/labels';
import type { Issue, IssueStatus, IssueType, Priority } from '@/lib/types';
import { Button, Dialog, Field, Input, Select, Textarea } from './ui';

export function CreateIssueDialog({
  projectId,
  open,
  onOpenChange,
  defaults,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaults?: { sprintId?: string | null; status?: IssueStatus; type?: IssueType; dueDate?: string };
}) {
  const qc = useQueryClient();
  const { data: project } = useProject(projectId);
  const { data: sprints } = useSprints(projectId);
  const { data: epics } = useIssues(open ? projectId : undefined, { type: 'EPIC' });
  const [form, setForm] = useState({
    title: '',
    type: (defaults?.type ?? 'STORY') as IssueType,
    priority: 'MEDIUM' as Priority,
    status: (defaults?.status ?? 'TO_DO') as IssueStatus,
    assigneeId: '',
    reviewerId: '',
    storyPoints: '',
    sprintId: defaults?.sprintId ?? '',
    parentId: '',
    dueDate: defaults?.dueDate ?? '',
    description: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setF = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setError('El título es obligatorio');
    setBusy(true);
    setError(null);
    try {
      const created = await post<Issue>(`/projects/${projectId}/issues`, {
        title: form.title.trim(),
        type: form.type,
        priority: form.priority,
        status: form.status,
        assigneeId: form.assigneeId || null,
        reviewerId: form.reviewerId || null,
        storyPoints: form.storyPoints === '' ? null : Number(form.storyPoints),
        sprintId: form.type === 'EPIC' ? null : form.sprintId || null,
        parentId: form.type === 'EPIC' ? null : form.parentId || null,
        dueDate: form.dueDate ? new Date(form.dueDate + 'T18:00:00').toISOString() : null,
        description: form.description || undefined,
      });
      toast.success(`${created.key} creada`);
      qc.invalidateQueries({ queryKey: ['issues', projectId] });
      qc.invalidateQueries({ queryKey: ['sprints', projectId] });
      setForm((f) => ({ ...f, title: '', description: '', storyPoints: '' }));
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const members = (project?.members ?? []).filter((m) => m.role !== 'VIEWER');

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Crear incidencia" wide>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {error && (
          <p role="alert" className="rounded-card border border-ink px-4 py-3 text-body-sm font-bold sm:col-span-2">
            {error}
          </p>
        )}
        <div className="sm:col-span-2">
          <Field label="Título" htmlFor="ititle">
            <Input id="ititle" autoFocus value={form.title} onChange={(e) => setF('title', e.target.value)} placeholder="Como usuario quiero…" />
          </Field>
        </div>
        <Field label="Tipo" htmlFor="itype">
          <Select id="itype" value={form.type} onChange={(e) => setF('type', e.target.value)}>
            {(['STORY', 'TASK', 'BUG', 'EPIC'] as IssueType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Prioridad" htmlFor="iprio">
          <Select id="iprio" value={form.priority} onChange={(e) => setF('priority', e.target.value)}>
            {PRIORITY_ORDER.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Responsable" htmlFor="iassignee">
          <Select id="iassignee" value={form.assigneeId} onChange={(e) => setF('assigneeId', e.target.value)}>
            <option value="">Sin asignar</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.user.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Estado inicial" htmlFor="istatus">
          <Select id="istatus" value={form.status} onChange={(e) => setF('status', e.target.value)}>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        {form.type !== 'EPIC' && project?.methodology === 'SCRUM' && (
          <Field label="Sprint" htmlFor="isprint">
            <Select id="isprint" value={form.sprintId} onChange={(e) => setF('sprintId', e.target.value)}>
              <option value="">Backlog</option>
              {(sprints ?? [])
                .filter((s) => s.status !== 'COMPLETED')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.status === 'ACTIVE' ? ' (activo)' : ''}
                  </option>
                ))}
            </Select>
          </Field>
        )}
        {form.type !== 'EPIC' && (
          <Field label="Épica" htmlFor="iepic">
            <Select id="iepic" value={form.parentId} onChange={(e) => setF('parentId', e.target.value)}>
              <option value="">Sin épica</option>
              {(epics ?? []).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.key} · {e.title}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Story points" htmlFor="ipts">
          <Input id="ipts" type="number" min={0} max={100} value={form.storyPoints} onChange={(e) => setF('storyPoints', e.target.value)} />
        </Field>
        <Field label="Vencimiento" htmlFor="idue">
          <Input id="idue" type="date" value={form.dueDate} onChange={(e) => setF('dueDate', e.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Descripción" htmlFor="idesc">
            <Textarea id="idesc" rows={3} value={form.description} onChange={(e) => setF('description', e.target.value)} />
          </Field>
        </div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" loading={busy}>
            Crear
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
