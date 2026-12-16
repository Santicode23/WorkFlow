'use client';

import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { CreateIssueDialog } from '@/components/create-issue';
import { FilterBar, useFilteredIssues, useFilters } from '@/components/issue-filters';
import { Points, TypeIcon } from '@/components/issue-bits';
import { Button, EmptyState, ErrorState, SectionHeading, Skeleton, cn } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useIssuePanel, useIssues, useProject, useUpdateIssue } from '@/lib/hooks';
import { PRIORITY_LABEL, PRIORITY_ORDER, STATUS_LABEL, STATUS_ORDER, atLeast } from '@/lib/labels';
import type { Issue, IssueStatus, Priority } from '@/lib/types';

type SortKey = 'key' | 'title' | 'status' | 'priority' | 'assignee' | 'dueDate' | 'storyPoints' | 'updatedAt';

const PRIORITY_RANK = Object.fromEntries(PRIORITY_ORDER.map((p, i) => [p, i]));
const STATUS_RANK = Object.fromEntries(STATUS_ORDER.map((s, i) => [s, i]));

/** Vista de lista: tabla ordenable con edición en línea. */
export default function ListPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const q = useIssues(projectId);
  const [filters, setFilters] = useFilters();
  const [hideDone, setHideDone] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'priority', dir: 1 });
  const [creating, setCreating] = useState(false);
  const update = useUpdateIssue(projectId);
  const { open } = useIssuePanel();
  const canEdit = atLeast(project?.myRole, 'DEVELOPER');
  const filtered = useFilteredIssues(
    q.data?.filter((i) => !hideDone || i.status !== 'DONE'),
    filters,
  );

  const rows = useMemo(() => {
    const val = (i: Issue): string | number => {
      switch (sort.key) {
        case 'key':
          return i.number;
        case 'priority':
          return PRIORITY_RANK[i.priority];
        case 'status':
          return STATUS_RANK[i.status];
        case 'assignee':
          return i.assignee?.name ?? 'zzz';
        case 'dueDate':
          return i.dueDate ? new Date(i.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        case 'storyPoints':
          return i.storyPoints ?? -1;
        case 'updatedAt':
          return new Date(i.updatedAt).getTime();
        default:
          return i.title.toLowerCase();
      }
    };
    return [...filtered].sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * sort.dir);
  }, [filtered, sort]);

  const Th = ({ k, children, className }: { k: SortKey; children: React.ReactNode; className?: string }) => (
    <th scope="col" aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} className={cn('px-3 py-2.5 text-left', className)}>
      <button onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? ((s.dir * -1) as 1 | -1) : 1 }))} className="flex cursor-pointer items-center gap-1 text-[11px] font-bold uppercase">
        {children}
        {sort.key === k && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </button>
    </th>
  );

  const members = project?.members?.filter((m) => m.role !== 'VIEWER') ?? [];

  return (
    <>
      <SectionHeading
        title="Lista"
        description={`${rows.length} incidencias`}
        action={
          canEdit && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> Crear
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
          <label className="flex cursor-pointer items-center gap-2 text-caption font-bold uppercase">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} className="h-4 w-4 accent-black" /> Ocultar hechas
          </label>
        }
      />
      {q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.isLoading ? (
        <Skeleton className="h-96 rounded-card" />
      ) : rows.length === 0 ? (
        <EmptyState title="Sin resultados" description="Ajusta los filtros o crea una incidencia nueva." />
      ) : (
        <div className="overflow-x-auto rounded-card border border-concrete">
          <table className="w-full min-w-[900px] text-body-sm">
            <thead className="border-b border-ink bg-[#fafafa]">
              <tr>
                <Th k="key">Clave</Th>
                <Th k="title" className="w-[34%]">
                  Título
                </Th>
                <Th k="status">Estado</Th>
                <Th k="priority">Prioridad</Th>
                <Th k="assignee">Responsable</Th>
                <Th k="storyPoints">Pts</Th>
                <Th k="dueDate">Vence</Th>
                <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase">Sprint</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id} className="border-b border-ash last:border-0 hover:bg-[#fafafa]">
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <TypeIcon type={i.type} />
                      <span className="whitespace-nowrap text-caption font-bold">{i.key}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <button onClick={() => open(i.id)} className="cursor-pointer text-left hover:underline">
                      {i.title}
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    <InlineSelect
                      label={`Estado de ${i.key}`}
                      value={i.status}
                      disabled={!canEdit}
                      options={STATUS_ORDER.map((s) => [s, STATUS_LABEL[s]])}
                      onChange={(v) => update.mutate({ id: i.id, status: v as IssueStatus })}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <InlineSelect
                      label={`Prioridad de ${i.key}`}
                      value={i.priority}
                      disabled={!canEdit}
                      options={PRIORITY_ORDER.map((p) => [p, PRIORITY_LABEL[p]])}
                      onChange={(v) => update.mutate({ id: i.id, data: { priority: v as Priority } })}
                      strong={i.priority === 'CRITICAL'}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <InlineSelect
                      label={`Responsable de ${i.key}`}
                      value={i.assigneeId ?? ''}
                      disabled={!canEdit}
                      options={[['', 'Sin asignar'], ...members.map((m) => [m.userId, m.user.name] as [string, string])]}
                      onChange={(v) => update.mutate({ id: i.id, data: { assigneeId: v || null, assignee: members.find((m) => m.userId === v)?.user ?? null } })}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Points value={i.storyPoints} />
                  </td>
                  <td className={cn('px-3 py-2 text-caption', i.dueDate && i.status !== 'DONE' && new Date(i.dueDate) < new Date() && 'font-bold')}>
                    {i.dueDate ? format(new Date(i.dueDate), 'd MMM', { locale: es }) : '—'}
                  </td>
                  <td className="px-3 py-2 text-caption text-slate">{i.sprint?.name ?? (i.type === 'EPIC' ? '—' : 'Backlog')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <CreateIssueDialog projectId={projectId} open={creating} onOpenChange={setCreating} />
    </>
  );
}

function InlineSelect({
  value,
  options,
  onChange,
  disabled,
  label,
  strong,
}: {
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
  disabled?: boolean;
  label: string;
  strong?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-7 max-w-40 cursor-pointer rounded-tag border px-2 text-caption disabled:cursor-default',
        strong ? 'border-ink bg-ink font-bold text-paper' : 'border-transparent bg-transparent hover:border-concrete',
      )}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
