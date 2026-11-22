'use client';

import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { formatDistanceToNowStrict } from 'date-fns';
import { es } from 'date-fns/locale';
import { Plus, SquareKanban } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { CreateIssueDialog } from '@/components/create-issue';
import { FilterBar, useFilteredIssues, useFilters } from '@/components/issue-filters';
import { IssueCard } from '@/components/issue-card';
import { StatusDot } from '@/components/issue-bits';
import { Button, EmptyState, ErrorState, SectionHeading, Skeleton, cn } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useIssuePanel, useIssues, useProject, useUpdateIssue } from '@/lib/hooks';
import { STATUS_LABEL, STATUS_ORDER, atLeast } from '@/lib/labels';
import type { Issue, IssueStatus } from '@/lib/types';

export default function BoardPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const scrum = project?.methodology === 'SCRUM';
  const issuesQ = useIssues(project ? projectId : undefined, scrum ? { sprint: 'active' } : {});
  const [filters, setFilters] = useFilters();
  const filtered = useFilteredIssues(
    issuesQ.data?.filter((i) => i.type !== 'EPIC'),
    filters,
  );
  const update = useUpdateIssue(projectId);
  const { open } = useIssuePanel();
  const [dragging, setDragging] = useState<Issue | null>(null);
  const [creating, setCreating] = useState(false);
  const canEdit = atLeast(project?.myRole, 'DEVELOPER');
  const activeSprint = project?.sprints?.find((s) => s.status === 'ACTIVE');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const columns = useMemo(() => {
    const map: Record<IssueStatus, Issue[]> = { TO_DO: [], DOING: [], CODE_REVIEW: [], DONE: [] };
    filtered.forEach((i) => map[i.status].push(i));
    return map;
  }, [filtered]);

  const onDragStart = (e: DragStartEvent) => setDragging(filtered.find((i) => i.id === e.active.id) ?? null);
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const to = e.over?.id as IssueStatus | undefined;
    const issue = filtered.find((i) => i.id === e.active.id);
    if (!to || !issue || issue.status === to) return;
    update.mutate({ id: issue.id, status: to });
  };

  if (project && scrum && !activeSprint && !issuesQ.isLoading) {
    return (
      <>
        <SectionHeading title="Tablero" />
        <EmptyState
          icon={<SquareKanban className="h-10 w-10" />}
          title="No hay un sprint activo"
          description="Planifica el sprint desde el backlog y pulsa “Iniciar sprint” para ver el tablero."
          action={
            <Link href={`/projects/${projectId}/backlog`}>
              <Button>Ir al backlog</Button>
            </Link>
          }
        />
      </>
    );
  }

  const wip = project?.wipLimits ?? {};
  return (
    <div className="flex h-full flex-col">
      <SectionHeading
        title={scrum ? activeSprint?.name ?? 'Tablero' : 'Tablero Kanban'}
        description={
          scrum && activeSprint
            ? `${activeSprint.goal ?? 'Sin objetivo'}${activeSprint.endDate ? ` · termina ${formatDistanceToNowStrict(new Date(activeSprint.endDate), { addSuffix: true, locale: es })}` : ''}`
            : 'Flujo continuo. Arrastra las tarjetas entre columnas.'
        }
        action={
          canEdit && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> Crear
            </Button>
          )
        }
      />
      <FilterBar value={filters} onChange={setFilters} members={project?.members ?? []} labels={project?.labels?.map((l) => l.name) ?? []} />

      {issuesQ.isError ? (
        <ErrorState message={errorMessage(issuesQ.error)} onRetry={() => issuesQ.refetch()} />
      ) : (
        <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
          <div className="grid min-h-[60vh] flex-1 auto-cols-[minmax(260px,1fr)] grid-flow-col gap-4 overflow-x-auto pb-4">
            {STATUS_ORDER.map((status) => (
              <Column
                key={status}
                status={status}
                issues={columns[status]}
                loading={issuesQ.isLoading}
                limit={wip[status]}
                canEdit={canEdit}
                onOpen={open}
                draggingId={dragging?.id}
              />
            ))}
          </div>
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2,0.8,0.2,1)' }}>
            {dragging ? <IssueCard issue={dragging} dragging /> : null}
          </DragOverlay>
        </DndContext>
      )}

      <CreateIssueDialog projectId={projectId} open={creating} onOpenChange={setCreating} defaults={{ sprintId: activeSprint?.id }} />
    </div>
  );
}

function Column({
  status,
  issues,
  loading,
  limit,
  canEdit,
  onOpen,
  draggingId,
}: {
  status: IssueStatus;
  issues: Issue[];
  loading: boolean;
  limit?: number;
  canEdit: boolean;
  onOpen: (id: string) => void;
  draggingId?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status, disabled: !canEdit });
  const over = limit !== undefined && issues.length > limit;
  const points = issues.reduce((a, i) => a + (i.storyPoints ?? 0), 0);
  return (
    <section
      ref={setNodeRef}
      aria-label={`Columna ${STATUS_LABEL[status]}`}
      className={cn(
        'flex min-h-0 flex-col rounded-card border bg-[#f7f7f7] transition-colors duration-150',
        isOver ? 'border-ink bg-ash' : 'border-transparent',
        over && 'border-2 border-dashed border-ink',
      )}
    >
      <header className="flex items-center gap-2 px-3 pb-2 pt-3">
        <StatusDot status={status} />
        <h2 className="text-caption font-bold uppercase">{STATUS_LABEL[status]}</h2>
        <span className="rounded-tag bg-paper px-2 text-caption font-bold">
          {issues.length}
          {limit !== undefined && ` / ${limit}`}
        </span>
        {points > 0 && <span className="ml-auto text-caption text-slate">{points} pts</span>}
      </header>
      {over && <p className="px-3 pb-1 text-caption font-bold">⚠ Límite WIP superado</p>}
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-3">
        {loading
          ? [0, 1].map((i) => <Skeleton key={i} className="h-24 rounded-card" />)
          : issues.map((i) => <DraggableCard key={i.id} issue={i} canEdit={canEdit} onOpen={() => onOpen(i.id)} hidden={draggingId === i.id} />)}
        {!loading && issues.length === 0 && (
          <p className="rounded-card border border-dashed border-concrete px-3 py-6 text-center text-caption text-stone">Suelta tarjetas aquí</p>
        )}
      </div>
    </section>
  );
}

function DraggableCard({ issue, canEdit, onOpen, hidden }: { issue: Issue; canEdit: boolean; onOpen: () => void; hidden: boolean }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: issue.id, disabled: !canEdit });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-roledescription="Tarjeta arrastrable"
      aria-label={`${issue.key} ${issue.title}. Pulsa espacio para mover con flechas o Enter para abrir.`}
      className={cn('outline-none', hidden && 'opacity-30')}
    >
      <IssueCard issue={issue} onOpen={onOpen} />
    </div>
  );
}
