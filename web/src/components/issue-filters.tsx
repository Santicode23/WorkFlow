'use client';

import { Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { PRIORITY_LABEL, PRIORITY_ORDER, TYPE_LABEL } from '@/lib/labels';
import type { Issue, IssueType, Member, Priority } from '@/lib/types';
import { Avatar, Button, Input, Select, cn } from './ui';

export interface Filters {
  text: string;
  mine: boolean;
  assignees: string[];
  type: IssueType | '';
  priority: Priority | '';
  label: string;
}

export const emptyFilters: Filters = { text: '', mine: false, assignees: [], type: '', priority: '', label: '' };

export function useFilteredIssues(issues: Issue[] | undefined, f: Filters) {
  const { user } = useAuth();
  return useMemo(
    () =>
      (issues ?? []).filter((i) => {
        if (f.text && !`${i.key} ${i.title}`.toLowerCase().includes(f.text.toLowerCase())) return false;
        if (f.mine && i.assigneeId !== user?.id) return false;
        if (f.assignees.length && !f.assignees.includes(i.assigneeId ?? 'none')) return false;
        if (f.type && i.type !== f.type) return false;
        if (f.priority && i.priority !== f.priority) return false;
        if (f.label && !i.labels.includes(f.label)) return false;
        return true;
      }),
    [issues, f, user?.id],
  );
}

/** Filtros rápidos: búsqueda, "solo mis incidencias", avatares, tipo, prioridad, etiqueta. */
export function FilterBar({
  value,
  onChange,
  members,
  labels,
  extra,
}: {
  value: Filters;
  onChange: (f: Filters) => void;
  members: Member[];
  labels: string[];
  extra?: React.ReactNode;
}) {
  const active = value.text || value.mine || value.assignees.length || value.type || value.priority || value.label;
  const toggleAssignee = (id: string) =>
    onChange({ ...value, assignees: value.assignees.includes(id) ? value.assignees.filter((a) => a !== id) : [...value.assignees, id] });
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" aria-hidden />
        <Input
          aria-label="Buscar en esta vista"
          placeholder="Buscar…"
          value={value.text}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
          className="w-52 pl-10"
        />
      </div>
      <div className="flex items-center -space-x-1.5" role="group" aria-label="Filtrar por responsable">
        {members
          .filter((m) => m.role !== 'VIEWER')
          .map((m) => (
            <button
              key={m.userId}
              onClick={() => toggleAssignee(m.userId)}
              aria-pressed={value.assignees.includes(m.userId)}
              title={m.user.name}
              className={cn(
                'cursor-pointer rounded-full ring-2 transition-transform duration-150 hover:z-10 hover:-translate-y-0.5',
                value.assignees.includes(m.userId) ? 'z-10 ring-ink ring-offset-2' : 'ring-paper',
              )}
            >
              <Avatar user={m.user} size={32} />
            </button>
          ))}
      </div>
      <Button size="sm" variant={value.mine ? 'filled' : 'outline'} onClick={() => onChange({ ...value, mine: !value.mine })} aria-pressed={value.mine}>
        Solo mis incidencias
      </Button>
      <Select aria-label="Tipo" value={value.type} onChange={(e) => onChange({ ...value, type: e.target.value as IssueType })} className="h-8 w-36 text-caption">
        <option value="">Tipo: todos</option>
        {(Object.keys(TYPE_LABEL) as IssueType[]).map((t) => (
          <option key={t} value={t}>
            {TYPE_LABEL[t]}
          </option>
        ))}
      </Select>
      <Select aria-label="Prioridad" value={value.priority} onChange={(e) => onChange({ ...value, priority: e.target.value as Priority })} className="h-8 w-40 text-caption">
        <option value="">Prioridad: todas</option>
        {PRIORITY_ORDER.map((p) => (
          <option key={p} value={p}>
            {PRIORITY_LABEL[p]}
          </option>
        ))}
      </Select>
      {labels.length > 0 && (
        <Select aria-label="Etiqueta" value={value.label} onChange={(e) => onChange({ ...value, label: e.target.value })} className="h-8 w-36 text-caption">
          <option value="">Etiqueta: todas</option>
          {labels.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </Select>
      )}
      {active ? (
        <Button size="sm" variant="ghost" onClick={() => onChange(emptyFilters)}>
          <X className="h-3.5 w-3.5" /> Limpiar
        </Button>
      ) : null}
      {extra && <div className="ml-auto flex items-center gap-2">{extra}</div>}
    </div>
  );
}

export function useFilters() {
  return useState<Filters>(emptyFilters);
}
