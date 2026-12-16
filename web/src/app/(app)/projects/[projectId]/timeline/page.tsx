'use client';

import { addDays, differenceInCalendarDays, eachDayOfInterval, format, isWeekend, startOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronDown } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { StatusDot, TypeIcon } from '@/components/issue-bits';
import { Avatar, Button, EmptyState, ErrorState, SectionHeading, Skeleton, cn } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useIssuePanel, useIssues } from '@/lib/hooks';
import type { Issue } from '@/lib/types';

const DAY_W = { week: 44, month: 18 } as const;

/**
 * Cronograma tipo Gantt: barras de inicio→vencimiento agrupadas por épica.
 * Sin fecha de inicio se usa la creación; sin vencimiento, +3 días.
 */
export default function TimelinePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const q = useIssues(projectId);
  const { open } = useIssuePanel();
  const [zoom, setZoom] = useState<keyof typeof DAY_W>('month');
  const [collapsed, setCollapsed] = useState<string[]>([]);

  const { groups, start, days } = useMemo(() => {
    const issues = q.data ?? [];
    const epics = issues.filter((i) => i.type === 'EPIC');
    const items = issues.filter((i) => i.type !== 'EPIC' && i.type !== 'SUBTASK' && (i.dueDate || i.startDate || i.sprint));
    const span = (i: Issue) => {
      const s = startOfDay(new Date(i.startDate ?? i.createdAt));
      const e = startOfDay(new Date(i.dueDate ?? addDays(s, 3)));
      return { s, e: e < s ? s : e };
    };
    const today = startOfDay(new Date());
    const all = [...epics, ...items].map(span);
    const min = all.length ? new Date(Math.min(...all.map((x) => x.s.getTime()), addDays(today, -14).getTime())) : addDays(today, -14);
    const max = all.length ? new Date(Math.max(...all.map((x) => x.e.getTime()), addDays(today, 21).getTime())) : addDays(today, 21);
    const grouped = epics.map((e) => ({ epic: e, span: span(e), items: items.filter((i) => i.parentId === e.id).map((i) => ({ issue: i, span: span(i) })) }));
    const orphans = items.filter((i) => !i.parentId || !epics.some((e) => e.id === i.parentId)).map((i) => ({ issue: i, span: span(i) }));
    if (orphans.length) grouped.push({ epic: null as unknown as Issue, span: { s: min, e: max }, items: orphans });
    return { groups: grouped, start: addDays(min, -2), days: eachDayOfInterval({ start: addDays(min, -2), end: addDays(max, 3) }) };
  }, [q.data]);

  const w = DAY_W[zoom];
  const x = (d: Date) => differenceInCalendarDays(d, start) * w;
  const todayX = x(startOfDay(new Date()));

  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;

  return (
    <>
      <SectionHeading
        title="Cronograma"
        description="Planificación en el tiempo por épica. Las barras van de la fecha de inicio a la de vencimiento."
        action={
          <div className="flex rounded-pill border border-ink p-0.5" role="group" aria-label="Escala">
            {(['week', 'month'] as const).map((z) => (
              <Button key={z} size="sm" variant={zoom === z ? 'filled' : 'ghost'} onClick={() => setZoom(z)} aria-pressed={zoom === z}>
                {z === 'week' ? 'Semanas' : 'Meses'}
              </Button>
            ))}
          </div>
        }
      />
      {q.isLoading ? (
        <Skeleton className="h-96 rounded-card" />
      ) : groups.length === 0 ? (
        <EmptyState title="Nada que mostrar" description="Agrega fechas de inicio o vencimiento a tus incidencias para verlas aquí." />
      ) : (
        <div className="flex overflow-hidden rounded-card border border-concrete">
          {/* Columna fija de nombres */}
          <div className="w-72 shrink-0 border-r border-ink bg-paper">
            <div className="flex h-12 items-end border-b border-ink px-3 pb-2 text-[11px] font-bold uppercase">Incidencia</div>
            {groups.map((g) => {
              const id = g.epic?.id ?? 'none';
              const isCollapsed = collapsed.includes(id);
              return (
                <div key={id}>
                  <button
                    onClick={() => setCollapsed((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))}
                    aria-expanded={!isCollapsed}
                    className="flex h-10 w-full cursor-pointer items-center gap-2 border-b border-ash bg-[#fafafa] px-3 text-left"
                  >
                    <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', isCollapsed && '-rotate-90')} />
                    {g.epic ? <TypeIcon type="EPIC" /> : null}
                    <span className="truncate text-body-sm font-bold">{g.epic ? g.epic.title : 'Sin épica'}</span>
                  </button>
                  {!isCollapsed &&
                    g.items.map(({ issue }) => (
                      <button key={issue.id} onClick={() => open(issue.id)} className="flex h-9 w-full cursor-pointer items-center gap-2 border-b border-ash px-3 pl-9 text-left hover:bg-ash">
                        <StatusDot status={issue.status} />
                        <span className="shrink-0 whitespace-nowrap text-caption font-bold">{issue.key}</span>
                        <span className="truncate text-caption">{issue.title}</span>
                      </button>
                    ))}
                </div>
              );
            })}
          </div>
          {/* Lienzo con barras */}
          <div className="min-w-0 flex-1 overflow-x-auto">
            <div className="relative" style={{ width: days.length * w }}>
              <div className="flex h-12 border-b border-ink">
                {days.map((d) => (
                  <div
                    key={d.toISOString()}
                    className={cn('flex shrink-0 flex-col justify-end border-r border-ash pb-1 text-center text-[10px]', isWeekend(d) && 'bg-[#fafafa]')}
                    style={{ width: w }}
                  >
                    {(zoom === 'week' || d.getDate() === 1 || d.getDay() === 1) && (
                      <span className={cn(d.getDate() === 1 && 'font-bold')}>{zoom === 'week' ? format(d, 'EEEEE d', { locale: es }) : format(d, d.getDate() === 1 ? 'MMM' : 'd', { locale: es })}</span>
                    )}
                  </div>
                ))}
              </div>
              <div aria-hidden className="absolute bottom-0 top-12 z-10 w-0.5 bg-ink" style={{ left: todayX + w / 2 }}>
                <span className="absolute -top-0 left-1 rounded-small bg-ink px-1 text-[10px] font-bold uppercase text-paper">Hoy</span>
              </div>
              {groups.map((g) => {
                const id = g.epic?.id ?? 'none';
                return (
                  <div key={id}>
                    <div className="relative h-10 border-b border-ash bg-[#fafafa]">
                      {g.epic && <Bar left={x(g.span.s)} width={(differenceInCalendarDays(g.span.e, g.span.s) + 1) * w} epic label={g.epic.title} onClick={() => open(g.epic.id)} />}
                    </div>
                    {!collapsed.includes(id) &&
                      g.items.map(({ issue, span }) => (
                        <div key={issue.id} className="relative h-9 border-b border-ash">
                          <Bar
                            left={x(span.s)}
                            width={(differenceInCalendarDays(span.e, span.s) + 1) * w}
                            label={issue.key}
                            done={issue.status === 'DONE'}
                            progress={issue.status === 'TO_DO' ? 0 : issue.status === 'DOING' ? 0.4 : issue.status === 'CODE_REVIEW' ? 0.8 : 1}
                            onClick={() => open(issue.id)}
                            avatar={<Avatar user={issue.assignee} size={18} />}
                          />
                        </div>
                      ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Bar({
  left,
  width,
  label,
  epic,
  done,
  progress = 0,
  onClick,
  avatar,
}: {
  left: number;
  width: number;
  label: string;
  epic?: boolean;
  done?: boolean;
  progress?: number;
  onClick: () => void;
  avatar?: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={cn(
        'absolute top-1/2 flex -translate-y-1/2 cursor-pointer items-center gap-1 overflow-hidden rounded-pill px-2 text-[10px] font-bold transition-[filter] hover:brightness-125',
        epic ? 'h-5 bg-charcoal text-paper' : done ? 'h-6 bg-ink text-paper' : 'h-6 border border-ink bg-paper text-ink',
      )}
      style={{ left, width: Math.max(width, 24) }}
    >
      {!epic && !done && progress > 0 && <span aria-hidden className="absolute inset-y-0 left-0 bg-ash" style={{ width: `${progress * 100}%` }} />}
      <span className="relative flex items-center gap-1 truncate">
        {avatar}
        {label}
      </span>
    </button>
  );
}
