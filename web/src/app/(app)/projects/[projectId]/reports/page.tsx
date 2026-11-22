'use client';

import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Download } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Avatar, Button, EmptyState, Select, SectionHeading, Skeleton } from '@/components/ui';
import { get } from '@/lib/api';
import { useProject, useSprints } from '@/lib/hooks';
import { PRIORITY_LABEL, PRIORITY_ORDER, STATUS_LABEL, STATUS_ORDER, TYPE_LABEL } from '@/lib/labels';
import type { IssueStatus, IssueType, Priority, Role, User } from '@/lib/types';

/*
 * Gráficas monocromáticas (DESIGN.md): la serie principal siempre en negro,
 * secundarias en grises y la línea ideal punteada. Cada gráfica tiene leyenda
 * y tooltip, y nunca depende solo del color para distinguir series.
 */
const INK = '#000000';
const CHARCOAL = '#333333';
const SLATE = '#595959';
const STONE = '#808080';
const CONCRETE = '#d9d9d9';
const STATUS_FILL: Record<IssueStatus, string> = { TO_DO: CONCRETE, DOING: STONE, CODE_REVIEW: SLATE, DONE: INK };

const axis = { fontSize: 11, fill: SLATE, fontFamily: 'var(--font-sans)' };
const tooltipStyle = {
  contentStyle: { background: INK, border: 'none', borderRadius: 8, color: '#fff', fontSize: 12, letterSpacing: '0.06em' },
  itemStyle: { color: '#fff' },
  labelStyle: { color: CONCRETE, fontWeight: 700 },
  cursor: { fill: 'rgba(0,0,0,0.04)', stroke: CONCRETE },
};
const fmtDay = (d: string) => format(new Date(d + 'T12:00:00'), 'd MMM', { locale: es });

interface Burndown {
  sprint: { id: string; name: string } | null;
  total?: number;
  days: { date: string; ideal: number; remaining: number | null; completed: number | null }[];
}
interface Velocity {
  sprints: { sprintId: string; name: string; status: string; committed: number; completed: number }[];
  average: number;
}
interface Cfd {
  days: ({ date: string } & Record<IssueStatus, number>)[];
}
interface Distribution {
  byStatus: { key: IssueStatus; count: number }[];
  byPriority: { key: Priority; count: number }[];
  byType: { key: IssueType; count: number }[];
}
interface Workload {
  users: { user: User; role: Role; loggedHours: number; estimatedHours: number; storyPoints: number; openByStatus: Record<string, number> }[];
}
interface Cycle {
  averageHours: number;
  items: { key: string; title: string; hours: number; resolvedAt: string }[];
  oldestInReview: { id: string; key: string; title: string; reviewer: User | null; hoursInReview: number }[];
}

export default function ReportsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data: sprints } = useSprints(projectId);
  const scrum = project?.methodology === 'SCRUM';
  const [sprintId, setSprintId] = useState('');
  const base = `/projects/${projectId}/reports`;
  const r = <T,>(name: string, params?: Record<string, string>) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useQuery({ queryKey: ['reports', projectId, name, params], queryFn: () => get<T>(`${base}/${name}`, params) });

  const burndown = r<Burndown>('burndown', sprintId ? { sprintId } : undefined);
  const velocity = r<Velocity>('velocity');
  const cfd = r<Cfd>('cumulative-flow');
  const dist = r<Distribution>('distribution');
  const workload = r<Workload>('workload');
  const cycle = r<Cycle>('cycle-time');

  const exportCsv = () => {
    const rows = [['Usuario', 'Rol', 'Horas registradas', 'Horas estimadas', 'Story points'], ...(workload.data?.users ?? []).map((u) => [u.user.name, u.role, u.loggedHours, u.estimatedHours, u.storyPoints])];
    const blob = new Blob(['﻿' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${project?.key ?? 'proyecto'}-horas.csv`;
    a.click();
  };

  const sprintOptions = (sprints ?? []).filter((s) => s.status !== 'PLANNED');

  return (
    <>
      <SectionHeading
        title="Informes"
        description="Rendimiento del equipo: avance del sprint, velocidad, flujo y carga de trabajo."
        action={
          <Button variant="outline" onClick={exportCsv}>
            <Download className="h-4 w-4" /> Exportar horas (CSV)
          </Button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-2">
        {scrum && (
          <ChartCard
            title="Burndown del sprint"
            description={burndown.data?.sprint ? `${burndown.data.sprint.name} · ${burndown.data.total ?? 0} pts comprometidos` : undefined}
            loading={burndown.isLoading}
            action={
              <Select aria-label="Sprint" value={sprintId} onChange={(e) => setSprintId(e.target.value)} className="h-8 w-44 text-caption">
                <option value="">Sprint actual</option>
                {sprintOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            }
          >
            {burndown.data?.days.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={burndown.data.days} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke={CONCRETE} strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={fmtDay} tick={axis} tickLine={false} axisLine={{ stroke: INK }} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip {...tooltipStyle} labelFormatter={(l) => fmtDay(String(l))} />
                  <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                  <Line name="Ideal" dataKey="ideal" stroke={STONE} strokeDasharray="6 5" strokeWidth={2} dot={false} />
                  <Line name="Restante" dataKey="remaining" stroke={INK} strokeWidth={3} dot={{ r: 3, fill: INK }} connectNulls={false} type="stepAfter" />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <EmptyMini text="Inicia un sprint para ver el burndown." />
            )}
          </ChartCard>
        )}

        {scrum && (
          <ChartCard title="Velocidad del equipo" description={`Promedio: ${velocity.data?.average ?? 0} pts por sprint`} loading={velocity.isLoading}>
            {velocity.data?.sprints.length ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={velocity.data.sprints} margin={{ top: 8, right: 12, left: -16, bottom: 0 }} barGap={4}>
                  <CartesianGrid stroke={CONCRETE} strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="name" tick={axis} tickLine={false} axisLine={{ stroke: INK }} tickFormatter={(n: string) => n.replace(/^.*Sprint /, 'S')} />
                  <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip {...tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <ReferenceLine y={velocity.data.average} stroke={INK} strokeDasharray="4 4" label={{ value: 'Promedio', position: 'insideTopRight', fontSize: 11, fill: INK }} />
                  <Bar name="Comprometido" dataKey="committed" fill={CONCRETE} radius={[4, 4, 0, 0]} />
                  <Bar name="Completado" dataKey="completed" fill={INK} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyMini text="Completa sprints para medir la velocidad." />
            )}
          </ChartCard>
        )}

        <ChartCard title="Diagrama de flujo acumulado" description="Incidencias por estado en los últimos 30 días" loading={cfd.isLoading} wide={!scrum}>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={cfd.data?.days ?? []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={CONCRETE} strokeDasharray="2 4" vertical={false} />
              <XAxis dataKey="date" tickFormatter={fmtDay} tick={axis} tickLine={false} axisLine={{ stroke: INK }} minTickGap={24} />
              <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip {...tooltipStyle} labelFormatter={(l) => fmtDay(String(l))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {[...STATUS_ORDER].reverse().map((s) => (
                <Area key={s} name={STATUS_LABEL[s]} dataKey={s} stackId="1" stroke={INK} strokeWidth={0.5} fill={STATUS_FILL[s]} fillOpacity={1} type="monotone" />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Distribución" description="Estado de todas las incidencias y prioridad de las abiertas" loading={dist.isLoading}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={dist.data?.byStatus ?? []} dataKey="count" nameKey="key" innerRadius={52} outerRadius={80} stroke="#fff" strokeWidth={2}>
                    {(dist.data?.byStatus ?? []).map((s) => (
                      <Cell key={s.key} fill={STATUS_FILL[s.key]} />
                    ))}
                  </Pie>
                  <Tooltip {...tooltipStyle} formatter={(v, n) => [v, STATUS_LABEL[n as IssueStatus]]} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="mt-2 grid grid-cols-2 gap-1.5 text-caption">
                {STATUS_ORDER.map((s) => (
                  <li key={s} className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-small border border-ink" style={{ background: STATUS_FILL[s] }} aria-hidden />
                    {STATUS_LABEL[s]} <strong className="ml-auto">{dist.data?.byStatus.find((x) => x.key === s)?.count ?? 0}</strong>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-4">
              <BarsList
                title="Prioridad (abiertas)"
                rows={PRIORITY_ORDER.map((p) => ({ label: PRIORITY_LABEL[p], value: dist.data?.byPriority.find((x) => x.key === p)?.count ?? 0, strong: p === 'CRITICAL' }))}
              />
              <BarsList
                title="Tipo"
                rows={(['STORY', 'TASK', 'BUG', 'SUBTASK'] as IssueType[]).map((t) => ({ label: TYPE_LABEL[t], value: dist.data?.byType.find((x) => x.key === t)?.count ?? 0 }))}
              />
            </div>
          </div>
        </ChartCard>

        <ChartCard title="Horas por desarrollador" description="Registradas (últimos 14 días) vs. estimadas en su trabajo actual" loading={workload.isLoading}>
          <ResponsiveContainer width="100%" height={Math.max(180, (workload.data?.users.length ?? 0) * 56)}>
            <BarChart
              layout="vertical"
              data={(workload.data?.users ?? []).map((u) => ({ name: u.user.name, Registradas: u.loggedHours, Estimadas: u.estimatedHours }))}
              margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              barGap={2}
            >
              <CartesianGrid stroke={CONCRETE} strokeDasharray="2 4" horizontal={false} />
              <XAxis type="number" tick={axis} tickLine={false} axisLine={false} unit=" h" />
              <YAxis type="category" dataKey="name" tick={{ ...axis, fill: INK }} width={110} tickLine={false} axisLine={{ stroke: INK }} />
              <Tooltip {...tooltipStyle} formatter={(v) => `${v} h`} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Estimadas" fill={CONCRETE} radius={[0, 4, 4, 0]} />
              <Bar dataKey="Registradas" fill={INK} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Tiempo de ciclo" description="De “En curso” a “Hecho”, últimos 30 días" loading={cycle.isLoading}>
          <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
            <div className="rounded-card bg-ink p-5 text-paper">
              <p className="text-caption font-bold uppercase text-concrete">Promedio</p>
              <p className="mt-1 font-display text-[80px] leading-[0.83]">{Math.round((cycle.data?.averageHours ?? 0) / 24 * 10) / 10}</p>
              <p className="mt-2 text-caption text-concrete">días ({cycle.data?.averageHours ?? 0} h) · {cycle.data?.items.length ?? 0} incidencias</p>
            </div>
            <div>
              <p className="mb-2 text-caption font-bold uppercase">Más tiempo en Code Review</p>
              {cycle.data?.oldestInReview.length ? (
                <ul className="divide-y divide-ash">
                  {cycle.data.oldestInReview.map((i) => (
                    <li key={i.id} className="flex items-center gap-2 py-2 text-body-sm">
                      <strong className="text-caption">{i.key}</strong>
                      <span className="min-w-0 flex-1 truncate">{i.title}</span>
                      <Avatar user={i.reviewer} size={20} />
                      <span className="w-14 text-right text-caption font-bold tabular-nums">{i.hoursInReview} h</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body-sm text-slate">Nada esperando revisión.</p>
              )}
            </div>
          </div>
        </ChartCard>
      </div>
    </>
  );
}

function ChartCard({
  title,
  description,
  loading,
  action,
  children,
  wide,
}: {
  title: string;
  description?: string;
  loading?: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <section className={`rounded-card border border-concrete p-5 ${wide ? 'xl:col-span-2' : ''}`} aria-label={title}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-body font-bold">{title}</h2>
          {description && <p className="text-caption text-slate">{description}</p>}
        </div>
        {action}
      </div>
      {loading ? <Skeleton className="h-[260px]" /> : children}
    </section>
  );
}

function BarsList({ title, rows }: { title: string; rows: { label: string; value: number; strong?: boolean }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      <p className="mb-2 text-caption font-bold uppercase">{title}</p>
      <ul className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[72px_1fr_28px] items-center gap-2 text-caption">
            <span>{r.label}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-ash">
              <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.strong ? INK : CHARCOAL }} />
            </span>
            <strong className="text-right tabular-nums">{r.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmptyMini({ text }: { text: string }) {
  return <EmptyState title="Sin datos" description={text} />;
}
