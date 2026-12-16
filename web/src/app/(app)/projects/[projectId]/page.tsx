'use client';

import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Bug, CalendarClock, Clock, Eye, ListTodo, SquareKanban } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PriorityIcon } from '@/components/issue-bits';
import { Avatar, Button, EmptyState, ErrorState, SectionHeading, Skeleton, Tag } from '@/components/ui';
import { errorMessage, get } from '@/lib/api';
import { useIssuePanel, useProject } from '@/lib/hooks';
import { STATUS_LABEL } from '@/lib/labels';
import type { Activity, Issue, IssueStatus, Sprint, User } from '@/lib/types';

interface Dashboard {
  activeSprint: (Sprint & { totalPoints: number; donePoints: number; percent: number; issueCount: number; doneCount: number; daysLeft: number | null }) | null;
  criticalBugs: (Issue & { assignee: User | null })[];
  criticalBugCount: number;
  overdue: number;
  weekHours: number;
  openTotal: number;
  myOpen: number;
  inReview: number;
  recent: Activity[];
}

export default function ProjectOverview() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { open } = useIssuePanel();
  const q = useQuery({ queryKey: ['reports', projectId, 'dashboard'], queryFn: () => get<Dashboard>(`/projects/${projectId}/reports/dashboard`) });
  const d = q.data;

  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;

  return (
    <>
      <SectionHeading
        title="Resumen"
        description={project?.description ?? undefined}
        action={
          <Link href={`/projects/${projectId}/board`}>
            <Button variant="outline">
              <SquareKanban className="h-4 w-4" aria-hidden /> Ver tablero
            </Button>
          </Link>
        }
      />

      {/* Sprint activo: banda negra (Dark Feature Band) */}
      {q.isLoading ? (
        <Skeleton className="mb-6 h-44 rounded-card" />
      ) : d?.activeSprint ? (
        <section className="on-dark mb-6 grid gap-6 rounded-card bg-ink p-6 text-paper lg:grid-cols-[1fr_auto] lg:p-8">
          <div>
            <p className="text-caption font-bold uppercase text-stone">Sprint activo</p>
            <h2 className="mt-1 text-heading font-bold">{d.activeSprint.name}</h2>
            <p className="mt-2 max-w-xl text-body text-concrete">{d.activeSprint.goal}</p>
            <div className="mt-6">
              <div className="mb-2 flex justify-between text-caption text-concrete">
                <span>
                  {d.activeSprint.donePoints} de {d.activeSprint.totalPoints} pts
                </span>
                <span>{d.activeSprint.daysLeft} días restantes</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-charcoal" role="progressbar" aria-valuenow={d.activeSprint.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso del sprint">
                <div className="h-full rounded-full bg-paper transition-[width] duration-500" style={{ width: `${d.activeSprint.percent}%` }} />
              </div>
            </div>
          </div>
          <div className="flex items-end">
            <p className="font-display text-[106px] leading-[0.83]">{d.activeSprint.percent}%</p>
          </div>
        </section>
      ) : project?.methodology === 'SCRUM' ? (
        <div className="mb-6">
          <EmptyState
            title="Sin sprint activo"
            description="Planifica el siguiente sprint desde el backlog."
            action={
              <Link href={`/projects/${projectId}/backlog`}>
                <Button>Ir al backlog</Button>
              </Link>
            }
          />
        </div>
      ) : null}

      {/* KPIs */}
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={<Bug className="h-4 w-4" />} label="Bugs críticos" value={d?.criticalBugCount} loading={q.isLoading} strong={!!d?.criticalBugCount} />
        <Kpi icon={<CalendarClock className="h-4 w-4" />} label="Vencidas" value={d?.overdue} loading={q.isLoading} strong={!!d?.overdue} />
        <Kpi icon={<Eye className="h-4 w-4" />} label="En Code Review" value={d?.inReview} loading={q.isLoading} />
        <Kpi icon={<ListTodo className="h-4 w-4" />} label="Abiertas" value={d?.openTotal} sub={`${d?.myOpen ?? 0} mías`} loading={q.isLoading} />
        <Kpi icon={<Clock className="h-4 w-4" />} label="Horas esta semana" value={d?.weekHours} loading={q.isLoading} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-card border border-concrete p-5">
          <h2 className="mb-4 text-body font-bold">Bugs críticos abiertos</h2>
          {q.isLoading ? (
            <Skeleton className="h-24" />
          ) : d?.criticalBugs.length === 0 ? (
            <p className="py-6 text-center text-body-sm text-slate">Ningún bug crítico. Buen trabajo.</p>
          ) : (
            <ul className="divide-y divide-ash">
              {d?.criticalBugs.map((b) => (
                <li key={b.id}>
                  <button onClick={() => open(b.id)} className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left hover:bg-[#fafafa]">
                    <PriorityIcon priority={b.priority} withLabel={false} />
                    <span className="shrink-0 whitespace-nowrap text-caption font-bold">{b.key}</span>
                    <span className="min-w-0 flex-1 truncate text-body-sm">{b.title}</span>
                    <Tag className="h-5">{STATUS_LABEL[b.status as IssueStatus]}</Tag>
                    <Avatar user={b.assignee} size={24} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-card border border-concrete p-5">
          <h2 className="mb-4 text-body font-bold">Actividad reciente</h2>
          {q.isLoading ? (
            <Skeleton className="h-40" />
          ) : (
            <ul className="flex flex-col gap-3">
              {d?.recent.map((a) => (
                <li key={a.id} className="flex items-start gap-3 text-body-sm">
                  {a.actor ? <Avatar user={a.actor} size={24} /> : <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[10px] font-bold text-paper">A</span>}
                  <p className="min-w-0 flex-1">
                    <strong>{a.actor?.name ?? 'Automatización'}</strong> {describe(a)}{' '}
                    {a.issue && (
                      <button onClick={() => open(a.issue!.id)} className="cursor-pointer font-bold underline-offset-2 hover:underline">
                        {a.issue.key}
                      </button>
                    )}
                    <span className="block text-caption text-stone">{formatDistanceToNow(new Date(a.createdAt), { addSuffix: true, locale: es })}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function describe(a: Activity) {
  if (a.action === 'sprint.started') return `inició ${a.newValue}`;
  if (a.action === 'sprint.completed') return `completó ${a.newValue}`;
  if (a.action === 'member.joined') return 'se unió al proyecto';
  if (a.action === 'project.created') return 'creó el proyecto';
  if (a.action === 'worklog.added') return 'registró horas en';
  if (a.action === 'attachment.added') return 'adjuntó un archivo a';
  if (a.action.endsWith('created')) return 'creó';
  if (a.field === 'status') return `movió a “${STATUS_LABEL[a.newValue as IssueStatus] ?? a.newValue}”`;
  if (a.field === 'assignee') return a.newValue ? `asignó a ${a.newValue}` : 'quitó el responsable de';
  if (a.field === 'reviewer') return `pidió revisión a ${a.newValue ?? '—'} en`;
  return `actualizó ${a.field ?? ''} de`;
}

function Kpi({ icon, label, value, sub, loading, strong }: { icon: React.ReactNode; label: string; value?: number; sub?: string; loading?: boolean; strong?: boolean }) {
  return (
    <div className={`rounded-card p-4 ${strong ? 'bg-ink text-paper' : 'border border-concrete'}`}>
      <p className={`flex items-center gap-1.5 text-caption font-bold uppercase ${strong ? 'text-concrete' : 'text-slate'}`}>
        {icon} {label}
      </p>
      {loading ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="mt-2 text-heading font-bold tabular-nums">{value ?? 0}</p>}
      {sub && <p className={`text-caption ${strong ? 'text-concrete' : 'text-stone'}`}>{sub}</p>}
    </div>
  );
}
