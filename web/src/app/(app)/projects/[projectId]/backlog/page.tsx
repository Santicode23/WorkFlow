'use client';

import {
  closestCenter,
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronDown, GripVertical, MoreHorizontal, Pencil, Play, Plus, Trash2, Flag } from 'lucide-react';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import { FilterBar, useFilteredIssues, useFilters } from '@/components/issue-filters';
import { Points, PriorityIcon, StatusPill, TypeIcon } from '@/components/issue-bits';
import { Avatar, Button, Dialog, ErrorState, Field, Input, Select, SectionHeading, Skeleton, Tag, Textarea, cn } from '@/components/ui';
import { del, errorMessage, get, patch, post } from '@/lib/api';
import { useIssuePanel, useIssues, useProject, useSprints } from '@/lib/hooks';
import { PRIORITY_LABEL, PRIORITY_ORDER, atLeast } from '@/lib/labels';
import type { Issue, Sprint } from '@/lib/types';

const BACKLOG = 'backlog';

export default function BacklogPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: project } = useProject(projectId);
  const sprintsQ = useSprints(projectId);
  const issuesQ = useIssues(projectId);
  const [filters, setFilters] = useFilters();
  const [epic, setEpic] = useState('');
  const { open } = useIssuePanel();
  const canManage = atLeast(project?.myRole, 'SCRUM_MASTER');
  const canEdit = atLeast(project?.myRole, 'DEVELOPER');
  const [selected, setSelected] = useState<string[]>([]);
  const [dragging, setDragging] = useState<Issue | null>(null);
  const [startSprint, setStartSprint] = useState<Sprint | null>(null);
  const [completeSprint, setCompleteSprint] = useState<Sprint | null>(null);
  const [editSprint, setEditSprint] = useState<Sprint | null>(null);

  const epics = useMemo(() => (issuesQ.data ?? []).filter((i) => i.type === 'EPIC'), [issuesQ.data]);
  const workItems = useFilteredIssues(
    (issuesQ.data ?? []).filter((i) => i.type !== 'EPIC' && i.type !== 'SUBTASK' && (!epic || i.parentId === epic)),
    filters,
  );
  const openSprints = (sprintsQ.data ?? []).filter((s) => s.status !== 'COMPLETED');

  const containers = useMemo(() => {
    const map: Record<string, Issue[]> = { [BACKLOG]: [] };
    openSprints.forEach((s) => (map[s.id] = []));
    workItems.forEach((i) => {
      const key = i.sprintId && map[i.sprintId] ? i.sprintId : i.sprintId ? null : BACKLOG;
      if (key) map[key].push(i);
    });
    Object.values(map).forEach((l) => l.sort((a, b) => a.backlogRank - b.backlogRank));
    return map;
  }, [workItems, openSprints]);

  const findContainer = (id: string) => (id in containers ? id : Object.keys(containers).find((k) => containers[k].some((i) => i.id === id)));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragStart = (e: DragStartEvent) => setDragging(workItems.find((i) => i.id === e.active.id) ?? null);
  const onDragEnd = async (e: DragEndEvent) => {
    setDragging(null);
    const activeId = String(e.active.id);
    const overId = e.over ? String(e.over.id) : null;
    if (!overId || activeId === overId) return;
    const from = findContainer(activeId);
    const to = findContainer(overId);
    if (!from || !to) return;
    const target = containers[to].filter((i) => i.id !== activeId);
    let index = overId in containers ? target.length : target.findIndex((i) => i.id === overId);
    if (index < 0) index = target.length;
    // Al reordenar dentro de la misma lista hacia abajo, insertar después del destino
    if (from === to && overId !== to) {
      const oldIdx = containers[to].findIndex((i) => i.id === activeId);
      const newIdx = containers[to].findIndex((i) => i.id === overId);
      if (oldIdx < newIdx) index += 1;
    }
    const after = target[index - 1]?.id ?? null;
    const before = target[index]?.id ?? null;
    const sprintId = to === BACKLOG ? null : to;
    // Actualización optimista
    qc.setQueriesData<Issue[]>({ queryKey: ['issues', projectId] }, (list) => {
      if (!list) return list;
      const a = list.find((i) => i.id === after)?.backlogRank;
      const b = list.find((i) => i.id === before)?.backlogRank;
      const rank = a !== undefined && b !== undefined ? (a + b) / 2 : a !== undefined ? a + 1024 : b !== undefined ? b - 1024 : 0;
      return list.map((i) => (i.id === activeId ? { ...i, backlogRank: rank, sprintId } : i));
    });
    try {
      await patch(`/issues/${activeId}/rank`, { afterId: after, beforeId: before, sprintId: from === to ? undefined : sprintId });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      qc.invalidateQueries({ queryKey: ['issues', projectId] });
      qc.invalidateQueries({ queryKey: ['sprints', projectId] });
    }
  };

  const createSprint = async () => {
    try {
      await post(`/projects/${projectId}/sprints`, {});
      qc.invalidateQueries({ queryKey: ['sprints', projectId] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const bulk = async (patchData: Record<string, unknown>) => {
    try {
      await post(`/projects/${projectId}/issues/bulk`, { ids: selected, patch: patchData });
      toast.success(`${selected.length} incidencias actualizadas`);
      setSelected([]);
      qc.invalidateQueries({ queryKey: ['issues', projectId] });
      qc.invalidateQueries({ queryKey: ['sprints', projectId] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (issuesQ.isError) return <ErrorState message={errorMessage(issuesQ.error)} onRetry={() => issuesQ.refetch()} />;

  return (
    <>
      <SectionHeading
        title="Backlog"
        description="Prioriza arrastrando, planifica sprints y asigna historias de usuario al equipo."
        action={
          canManage && (
            <Button variant="outline" onClick={createSprint}>
              <Plus className="h-4 w-4" /> Crear sprint
            </Button>
          )
        }
      />
      <FilterBar
        value={filters}
        onChange={setFilters}
        members={project?.members ?? []}
        labels={project?.labels?.map((l) => l.name) ?? []}
        extra={
          <Select aria-label="Filtrar por épica" value={epic} onChange={(e) => setEpic(e.target.value)} className="h-8 w-52 text-caption">
            <option value="">Épica: todas</option>
            {epics.map((e) => (
              <option key={e.id} value={e.id}>
                {e.key} · {e.title}
              </option>
            ))}
          </Select>
        }
      />

      {issuesQ.isLoading || sprintsQ.isLoading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-40 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
          <div className="flex flex-col gap-6 pb-24">
            {openSprints.map((s) => (
              <Section
                key={s.id}
                id={s.id}
                sprint={s}
                issues={containers[s.id] ?? []}
                projectId={projectId}
                canManage={canManage}
                canEdit={canEdit}
                selected={selected}
                onToggle={toggle}
                onOpen={open}
                onStart={() => setStartSprint(s)}
                onComplete={() => setCompleteSprint(s)}
                onEdit={() => setEditSprint(s)}
                onDelete={async () => {
                  if (!(await confirm({ title: `¿Eliminar ${s.name}?`, description: 'Sus incidencias regresan al backlog.', confirmLabel: 'Eliminar sprint' }))) return;
                  try {
                    await del(`/sprints/${s.id}`);
                    qc.invalidateQueries({ queryKey: ['sprints', projectId] });
                    qc.invalidateQueries({ queryKey: ['issues', projectId] });
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
                hasActive={openSprints.some((x) => x.status === 'ACTIVE')}
              />
            ))}
            <Section
              id={BACKLOG}
              issues={containers[BACKLOG]}
              projectId={projectId}
              canManage={canManage}
              canEdit={canEdit}
              selected={selected}
              onToggle={toggle}
              onOpen={open}
            />
          </div>
          <DragOverlay>{dragging ? <Row issue={dragging} overlay /> : null}</DragOverlay>
        </DndContext>
      )}

      {selected.length > 0 && canManage && (
        <div className="on-dark animate-pop-in fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-3 rounded-pill bg-ink px-5 py-2.5 text-paper">
          <span className="text-body-sm font-bold">{selected.length} seleccionadas</span>
          <select aria-label="Mover a sprint" className="h-8 cursor-pointer rounded-pill border border-paper bg-ink px-3 text-caption" defaultValue="" onChange={(e) => e.target.value && bulk({ sprintId: e.target.value === BACKLOG ? null : e.target.value })}>
            <option value="">Mover a…</option>
            <option value={BACKLOG}>Backlog</option>
            {openSprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select aria-label="Asignar a" className="h-8 cursor-pointer rounded-pill border border-paper bg-ink px-3 text-caption" defaultValue="" onChange={(e) => e.target.value && bulk({ assigneeId: e.target.value === 'none' ? null : e.target.value })}>
            <option value="">Asignar a…</option>
            <option value="none">Sin asignar</option>
            {project?.members
              ?.filter((m) => m.role !== 'VIEWER')
              .map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.user.name}
                </option>
              ))}
          </select>
          <select aria-label="Prioridad" className="h-8 cursor-pointer rounded-pill border border-paper bg-ink px-3 text-caption" defaultValue="" onChange={(e) => e.target.value && bulk({ priority: e.target.value })}>
            <option value="">Prioridad…</option>
            {PRIORITY_ORDER.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </select>
          <Button variant="inverse" size="sm" onClick={() => setSelected([])}>
            Cancelar
          </Button>
        </div>
      )}

      {startSprint && <StartSprintDialog sprint={startSprint} onClose={() => setStartSprint(null)} projectId={projectId} />}
      {completeSprint && <CompleteSprintDialog sprint={completeSprint} onClose={() => setCompleteSprint(null)} projectId={projectId} />}
      {editSprint && <EditSprintDialog sprint={editSprint} onClose={() => setEditSprint(null)} projectId={projectId} />}
    </>
  );
}

function Section({
  id,
  sprint,
  issues,
  projectId,
  canManage,
  canEdit,
  selected,
  onToggle,
  onOpen,
  onStart,
  onComplete,
  onEdit,
  onDelete,
  hasActive,
}: {
  id: string;
  sprint?: Sprint;
  issues: Issue[];
  projectId: string;
  canManage: boolean;
  canEdit: boolean;
  selected: string[];
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
  onStart?: () => void;
  onComplete?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  hasActive?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const [collapsed, setCollapsed] = useState(false);
  const [title, setTitle] = useState('');
  const qc = useQueryClient();
  const total = issues.reduce((a, i) => a + (i.storyPoints ?? 0), 0);
  const counts = { TO_DO: 0, DOING: 0, CODE_REVIEW: 0, DONE: 0 };
  issues.forEach((i) => counts[i.status]++);
  const active = sprint?.status === 'ACTIVE';

  const quickCreate = async () => {
    if (!title.trim()) return;
    try {
      await post(`/projects/${projectId}/issues`, { title, type: 'STORY', sprintId: sprint?.id ?? null });
      setTitle('');
      qc.invalidateQueries({ queryKey: ['issues', projectId] });
      qc.invalidateQueries({ queryKey: ['sprints', projectId] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <section aria-label={sprint ? sprint.name : 'Backlog'} className={cn('rounded-card border transition-colors duration-150', active ? 'border-ink' : 'border-concrete', isOver && 'bg-ash')}>
      <header className={cn('flex flex-wrap items-center gap-3 rounded-t-card px-4 py-3', active && 'on-dark bg-ink text-paper')}>
        <button onClick={() => setCollapsed((c) => !c)} aria-expanded={!collapsed} className="flex cursor-pointer items-center gap-2">
          <ChevronDown className={cn('h-4 w-4 transition-transform', collapsed && '-rotate-90')} aria-hidden />
          <h2 className="text-body font-bold">{sprint ? sprint.name : 'Backlog'}</h2>
        </button>
        {active && <Tag className="h-5 border-paper bg-paper text-ink">Activo</Tag>}
        {sprint?.startDate && sprint.endDate && (
          <span className={cn('text-caption', active ? 'text-concrete' : 'text-slate')}>
            {format(new Date(sprint.startDate), 'd MMM', { locale: es })} – {format(new Date(sprint.endDate), 'd MMM', { locale: es })}
          </span>
        )}
        <span className={cn('text-caption', active ? 'text-concrete' : 'text-slate')}>
          {issues.length} incidencias · {total} pts
        </span>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden gap-1 sm:flex" aria-label="Distribución por estado">
            <Tag className={cn('h-5', active && 'border-charcoal bg-charcoal text-paper')}>{counts.TO_DO + counts.DOING + counts.CODE_REVIEW} abiertas</Tag>
            <Tag className={cn('h-5', active ? 'border-paper bg-paper text-ink' : '')}>{counts.DONE} hechas</Tag>
          </span>
          {sprint && canManage && sprint.status === 'PLANNED' && (
            <Button size="sm" variant="outline" onClick={onStart} disabled={hasActive || issues.length === 0} title={hasActive ? 'Ya hay un sprint activo' : undefined}>
              <Play className="h-3.5 w-3.5" /> Iniciar sprint
            </Button>
          )}
          {sprint && canManage && active && (
            <Button size="sm" variant="inverse" onClick={onComplete}>
              <Flag className="h-3.5 w-3.5" /> Completar sprint
            </Button>
          )}
          {sprint && canManage && (
            <Dropdown.Root>
              <Dropdown.Trigger asChild>
                <Button variant="ghost" size="icon" aria-label={`Opciones de ${sprint.name}`} className={active ? 'text-paper hover:bg-charcoal' : ''}>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </Dropdown.Trigger>
              <Dropdown.Portal>
                <Dropdown.Content align="end" className="animate-pop-in z-50 min-w-44 rounded-card border border-ink bg-paper p-1.5">
                  <Dropdown.Item onSelect={onEdit} className="flex cursor-pointer items-center gap-2 rounded-small px-3 py-2 text-body-sm outline-none data-[highlighted]:bg-ash">
                    <Pencil className="h-4 w-4" /> Editar sprint
                  </Dropdown.Item>
                  {sprint.status === 'PLANNED' && (
                    <Dropdown.Item onSelect={onDelete} className="flex cursor-pointer items-center gap-2 rounded-small px-3 py-2 text-body-sm outline-none data-[highlighted]:bg-ash">
                      <Trash2 className="h-4 w-4" /> Eliminar sprint
                    </Dropdown.Item>
                  )}
                </Dropdown.Content>
              </Dropdown.Portal>
            </Dropdown.Root>
          )}
        </div>
        {sprint?.goal && <p className={cn('w-full text-body-sm', active ? 'text-concrete' : 'text-charcoal')}>
            <strong>Objetivo:</strong> {sprint.goal}
          </p>
        }
      </header>
      {!collapsed && (
        <div ref={setNodeRef} className="min-h-12">
          <SortableContext items={issues.map((i) => i.id)} strategy={verticalListSortingStrategy}>
            <ul>
              {issues.map((i) => (
                <SortableRow key={i.id} issue={i} canManage={canManage} selected={selected.includes(i.id)} onToggle={() => onToggle(i.id)} onOpen={() => onOpen(i.id)} />
              ))}
            </ul>
          </SortableContext>
          {issues.length === 0 && (
            <p className="mx-4 my-3 rounded-card border border-dashed border-concrete px-4 py-5 text-center text-caption text-stone">
              {sprint ? 'Arrastra incidencias del backlog para planificar este sprint.' : 'El backlog está vacío.'}
            </p>
          )}
          {canEdit && (
            <div className="flex items-center gap-2 border-t border-ash px-4 py-2">
              <Plus className="h-4 w-4 text-stone" aria-hidden />
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && quickCreate()}
                placeholder="Crear historia rápida y pulsar Enter"
                aria-label={`Crear historia en ${sprint?.name ?? 'backlog'}`}
                className="h-9 flex-1 bg-transparent text-body-sm outline-none placeholder:text-stone"
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function SortableRow({ issue, canManage, selected, onToggle, onOpen }: { issue: Issue; canManage: boolean; selected: boolean; onToggle: () => void; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: issue.id, disabled: !canManage });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(isDragging && 'opacity-30')}>
      <Row issue={issue} selected={selected} onToggle={canManage ? onToggle : undefined} onOpen={onOpen} handle={canManage ? { ...attributes, ...listeners } : undefined} />
    </li>
  );
}

function Row({
  issue,
  selected,
  onToggle,
  onOpen,
  handle,
  overlay,
}: {
  issue: Issue;
  selected?: boolean;
  onToggle?: () => void;
  onOpen?: () => void;
  handle?: Record<string, unknown>;
  overlay?: boolean;
}) {
  return (
    <div className={cn('flex items-center gap-3 border-t border-ash px-4 py-2 hover:bg-[#fafafa]', overlay && 'rounded-card border border-ink bg-paper', selected && 'bg-ash')}>
      {handle && (
        <button {...handle} aria-label={`Arrastrar ${issue.key}`} className="cursor-grab touch-none text-stone hover:text-ink active:cursor-grabbing">
          <GripVertical className="h-4 w-4" />
        </button>
      )}
      {onToggle && <input type="checkbox" checked={!!selected} onChange={onToggle} aria-label={`Seleccionar ${issue.key}`} className="h-4 w-4 cursor-pointer accent-black" />}
      <TypeIcon type={issue.type} />
      <button onClick={onOpen} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
        <span className="min-w-14 shrink-0 whitespace-nowrap text-caption font-bold">{issue.key}</span>
        <span className="truncate text-body-sm">{issue.title}</span>
      </button>
      {issue.parent && <Tag className="hidden h-5 max-w-40 truncate md:inline-flex">{issue.parent.title}</Tag>}
      <PriorityIcon priority={issue.priority} withLabel={false} />
      <StatusPill status={issue.status} className="hidden sm:inline-flex" />
      <Points value={issue.storyPoints} />
      <Avatar user={issue.assignee} size={24} />
    </div>
  );
}

function StartSprintDialog({ sprint, onClose, projectId }: { sprint: Sprint; onClose: () => void; projectId: string }) {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const in2w = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const [f, setF] = useState({ name: sprint.name, goal: sprint.goal ?? '', startDate: today, endDate: in2w });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post(`/sprints/${sprint.id}/start`, {
        name: f.name,
        goal: f.goal || undefined,
        startDate: new Date(f.startDate + 'T09:00:00').toISOString(),
        endDate: new Date(f.endDate + 'T18:00:00').toISOString(),
      });
      toast.success(`${f.name} iniciado`);
      ['sprints', 'issues', 'project'].forEach((k) => qc.invalidateQueries({ queryKey: [k, projectId] }));
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Iniciar sprint" description={`${sprint.totalPoints ?? 0} story points comprometidos.`}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {error && <p role="alert" className="rounded-card border border-ink px-4 py-3 text-body-sm font-bold">{error}</p>}
        <Field label="Nombre" htmlFor="sname">
          <Input id="sname" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Inicio" htmlFor="sstart">
            <Input id="sstart" type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
          </Field>
          <Field label="Fin" htmlFor="send">
            <Input id="send" type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Objetivo del sprint" htmlFor="sgoal">
          <Textarea id="sgoal" rows={3} value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} placeholder="¿Qué valor entregará el equipo?" />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={busy}>
            Iniciar
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

interface Summary {
  doneCount: number;
  openCount: number;
  donePoints: number;
  openPoints: number;
  plannedSprints: { id: string; name: string }[];
}

function CompleteSprintDialog({ sprint, onClose, projectId }: { sprint: Sprint; onClose: () => void; projectId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['sprint-summary', sprint.id], queryFn: () => get<Summary>(`/sprints/${sprint.id}/summary`) });
  const [moveTo, setMoveTo] = useState('backlog');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await post(`/sprints/${sprint.id}/complete`, { moveTo });
      ['sprints', 'issues', 'project', 'reports'].forEach((k) => qc.invalidateQueries({ queryKey: [k, projectId] }));
      setDone(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={`Completar ${sprint.name}`}>
      {done ? (
        <div className="animate-pop-in flex flex-col items-center gap-4 rounded-card bg-neon p-8 text-center">
          <p className="text-heading-sm font-bold">¡Sprint completado!</p>
          <p className="text-body">
            {q.data?.doneCount} incidencias entregadas · {q.data?.donePoints} pts
          </p>
          <Button onClick={onClose}>Cerrar</Button>
        </div>
      ) : q.isLoading || !q.data ? (
        <Skeleton className="h-32" />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-card bg-ink p-4 text-paper">
              <p className="text-heading font-bold">{q.data.doneCount}</p>
              <p className="text-caption text-concrete">completadas · {q.data.donePoints} pts</p>
            </div>
            <div className="rounded-card border border-ink p-4">
              <p className="text-heading font-bold">{q.data.openCount}</p>
              <p className="text-caption text-slate">pendientes · {q.data.openPoints} pts</p>
            </div>
          </div>
          {q.data.openCount > 0 && (
            <Field label="Mover las pendientes a" htmlFor="moveto">
              <Select id="moveto" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                <option value="backlog">Backlog</option>
                <option value="new">Nuevo sprint</option>
                {q.data.plannedSprints.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button onClick={submit} loading={busy}>
              Completar sprint
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function EditSprintDialog({ sprint, onClose, projectId }: { sprint: Sprint; onClose: () => void; projectId: string }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: sprint.name,
    goal: sprint.goal ?? '',
    startDate: sprint.startDate?.slice(0, 10) ?? '',
    endDate: sprint.endDate?.slice(0, 10) ?? '',
  });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await patch(`/sprints/${sprint.id}`, {
        name: f.name,
        goal: f.goal,
        startDate: f.startDate ? new Date(f.startDate + 'T09:00:00').toISOString() : undefined,
        endDate: f.endDate ? new Date(f.endDate + 'T18:00:00').toISOString() : undefined,
      });
      qc.invalidateQueries({ queryKey: ['sprints', projectId] });
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Editar sprint">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Nombre" htmlFor="ename">
          <Input id="ename" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Inicio" htmlFor="estart">
            <Input id="estart" type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
          </Field>
          <Field label="Fin" htmlFor="eend">
            <Input id="eend" type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} />
          </Field>
        </div>
        <Field label="Objetivo" htmlFor="egoal">
          <Textarea id="egoal" rows={3} value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit">Guardar</Button>
        </div>
      </form>
    </Dialog>
  );
}
