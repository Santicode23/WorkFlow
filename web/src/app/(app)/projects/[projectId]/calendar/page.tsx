'use client';

import { DndContext, DragEndEvent, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { CreateIssueDialog } from '@/components/create-issue';
import { FilterBar, useFilteredIssues, useFilters } from '@/components/issue-filters';
import { TypeIcon } from '@/components/issue-bits';
import { Button, ErrorState, SectionHeading, Skeleton, cn } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useIssuePanel, useIssues, useProject, useUpdateIssue } from '@/lib/hooks';
import { atLeast } from '@/lib/labels';
import type { Issue } from '@/lib/types';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** Calendario mensual por fecha de vencimiento; arrastra para reprogramar. */
export default function CalendarPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const q = useIssues(projectId);
  const [filters, setFilters] = useFilters();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [creatingOn, setCreatingOn] = useState<string | null>(null);
  const update = useUpdateIssue(projectId);
  const { open } = useIssuePanel();
  const canEdit = atLeast(project?.myRole, 'DEVELOPER');
  const filtered = useFilteredIssues(q.data?.filter((i) => i.dueDate && i.type !== 'EPIC'), filters);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const days = useMemo(
    () => eachDayOfInterval({ start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) }),
    [month],
  );
  const byDay = useMemo(() => {
    const m = new Map<string, Issue[]>();
    filtered.forEach((i) => {
      const k = format(new Date(i.dueDate!), 'yyyy-MM-dd');
      m.set(k, [...(m.get(k) ?? []), i]);
    });
    return m;
  }, [filtered]);

  const onDragEnd = (e: DragEndEvent) => {
    const day = e.over?.id as string | undefined;
    const issue = filtered.find((i) => i.id === e.active.id);
    if (!day || !issue || format(new Date(issue.dueDate!), 'yyyy-MM-dd') === day) return;
    const iso = new Date(`${day}T18:00:00`).toISOString();
    update.mutate({ id: issue.id, data: { dueDate: iso } });
  };

  return (
    <>
      <SectionHeading
        title="Calendario"
        description="Incidencias por fecha de vencimiento. Arrastra una tarjeta a otro día para reprogramarla."
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" aria-label="Mes anterior" onClick={() => setMonth((m) => addMonths(m, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-40 text-center text-body font-bold capitalize">{format(month, 'MMMM yyyy', { locale: es })}</span>
            <Button variant="outline" size="icon" aria-label="Mes siguiente" onClick={() => setMonth((m) => addMonths(m, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setMonth(startOfMonth(new Date()))}>
              Hoy
            </Button>
          </div>
        }
      />
      <FilterBar value={filters} onChange={setFilters} members={project?.members ?? []} labels={project?.labels?.map((l) => l.name) ?? []} />
      {q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.isLoading ? (
        <Skeleton className="h-[600px] rounded-card" />
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="overflow-x-auto">
            <div className="grid min-w-[760px] grid-cols-7 overflow-hidden rounded-card border border-concrete">
              {WEEKDAYS.map((d) => (
                <div key={d} className="border-b border-ink bg-[#fafafa] px-2 py-2 text-[11px] font-bold uppercase">
                  {d}
                </div>
              ))}
              {days.map((day) => {
                const key = format(day, 'yyyy-MM-dd');
                return (
                  <DayCell
                    key={key}
                    id={key}
                    day={day}
                    muted={!isSameMonth(day, month)}
                    issues={byDay.get(key) ?? []}
                    onOpen={open}
                    canEdit={canEdit}
                    onCreate={() => setCreatingOn(key)}
                  />
                );
              })}
            </div>
          </div>
        </DndContext>
      )}
      {creatingOn && (
        <CreateIssueDialog projectId={projectId} open onOpenChange={(o) => !o && setCreatingOn(null)} defaults={{ dueDate: creatingOn, type: 'TASK' }} />
      )}
    </>
  );
}

function DayCell({
  id,
  day,
  muted,
  issues,
  onOpen,
  canEdit,
  onCreate,
}: {
  id: string;
  day: Date;
  muted: boolean;
  issues: Issue[];
  onOpen: (id: string) => void;
  canEdit: boolean;
  onCreate: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const today = isSameDay(day, new Date());
  return (
    <div ref={setNodeRef} className={cn('group min-h-[118px] border-b border-r border-ash p-1.5 transition-colors', muted && 'bg-[#fbfbfb]', isOver && 'bg-ash')}>
      <div className="mb-1 flex items-center justify-between">
        <span
          className={cn(
            'flex h-6 w-6 items-center justify-center rounded-full text-caption',
            today ? 'bg-ink font-bold text-paper' : muted ? 'text-stone' : 'text-ink',
          )}
        >
          {format(day, 'd')}
        </span>
        {canEdit && (
          <button onClick={onCreate} aria-label={`Crear incidencia para el ${format(day, 'd MMMM', { locale: es })}`} className="cursor-pointer rounded-full p-0.5 opacity-0 hover:bg-ash focus:opacity-100 group-hover:opacity-100">
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <ul className="flex flex-col gap-1">
        {issues.slice(0, 4).map((i) => (
          <CalendarChip key={i.id} issue={i} onOpen={() => onOpen(i.id)} canEdit={canEdit} />
        ))}
        {issues.length > 4 && <li className="px-1 text-[11px] text-slate">+{issues.length - 4} más</li>}
      </ul>
    </div>
  );
}

function CalendarChip({ issue, onOpen, canEdit }: { issue: Issue; onOpen: () => void; canEdit: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: issue.id, disabled: !canEdit });
  const done = issue.status === 'DONE';
  const overdue = !done && new Date(issue.dueDate!) < new Date();
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 10 } : undefined}
      className={isDragging ? 'opacity-70' : ''}
    >
      <button
        onClick={onOpen}
        title={`${issue.key} · ${issue.title}`}
        className={cn(
          'flex w-full cursor-pointer items-center gap-1 truncate rounded-small px-1.5 py-1 text-left text-[11px]',
          done ? 'bg-ash text-stone line-through' : overdue || issue.priority === 'CRITICAL' ? 'bg-ink text-paper' : 'border border-concrete bg-paper hover:border-ink',
        )}
      >
        <TypeIcon type={issue.type} className="h-4 w-4" />
        <strong>{issue.key}</strong> <span className="truncate">{issue.title}</span>
      </button>
    </li>
  );
}
