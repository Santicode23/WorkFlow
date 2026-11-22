'use client';

import {
  Bookmark,
  Bug,
  CheckSquare,
  ChevronDown,
  ChevronsDown,
  ChevronsUp,
  ChevronUp,
  Equal,
  GitBranch,
  Siren,
  Zap,
} from 'lucide-react';
import { PRIORITY_LABEL, STATUS_LABEL, TYPE_LABEL } from '@/lib/labels';
import type { IssueStatus, IssueType, Priority } from '@/lib/types';
import { cn } from './ui';

/*
 * DESIGN.md prohíbe color en la interfaz, así que tipo, prioridad y estado
 * se distinguen por ICONO + RELLENO + TEXTO (nunca solo por color).
 */

const TYPE_ICON: Record<IssueType, React.ComponentType<{ className?: string }>> = {
  EPIC: Zap,
  STORY: Bookmark,
  TASK: CheckSquare,
  BUG: Bug,
  SUBTASK: GitBranch,
};

export function TypeIcon({ type, className }: { type: IssueType; className?: string }) {
  const Icon = TYPE_ICON[type];
  return (
    <span
      title={TYPE_LABEL[type]}
      aria-label={TYPE_LABEL[type]}
      className={cn(
        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-small',
        type === 'BUG' || type === 'EPIC' ? 'bg-ink text-paper' : 'border border-ink text-ink',
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
    </span>
  );
}

const PRIORITY_ICON: Record<Priority, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  CRITICAL: Siren,
  HIGH: ChevronsUp,
  MEDIUM: Equal,
  LOW: ChevronDown,
  LOWEST: ChevronsDown,
};

export function PriorityIcon({ priority, withLabel, className }: { priority: Priority; withLabel?: boolean; className?: string }) {
  const Icon = PRIORITY_ICON[priority];
  if (priority === 'CRITICAL') {
    return (
      <span
        title="Prioridad crítica"
        className={cn('inline-flex h-5 items-center gap-1 rounded-tag bg-ink px-1.5 text-[10px] font-bold uppercase text-paper', className)}
      >
        <Icon className="h-3 w-3" aria-hidden />
        {withLabel !== false && 'Crítica'}
      </span>
    );
  }
  return (
    <span
      title={`Prioridad ${PRIORITY_LABEL[priority].toLowerCase()}`}
      className={cn('inline-flex items-center gap-1 text-caption', priority === 'LOWEST' || priority === 'LOW' ? 'text-stone' : 'text-ink', className)}
    >
      <Icon className="h-4 w-4" strokeWidth={priority === 'HIGH' ? 3 : 2} aria-hidden />
      {withLabel && PRIORITY_LABEL[priority]}
    </span>
  );
}

/** Estado: de vacío (por hacer) a relleno negro (hecho) = progreso visual. */
export function StatusPill({ status, className }: { status: IssueStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center whitespace-nowrap rounded-tag px-2.5 text-[11px] font-bold uppercase',
        status === 'TO_DO' && 'border border-stone text-slate',
        status === 'DOING' && 'border border-ink bg-ash text-ink',
        status === 'CODE_REVIEW' && 'bg-charcoal text-paper',
        status === 'DONE' && 'bg-ink text-paper',
        className,
      )}
    >
      {status === 'DONE' && <span aria-hidden className="mr-1">✓</span>}
      {STATUS_LABEL[status]}
    </span>
  );
}

export function StatusDot({ status }: { status: IssueStatus }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block h-2.5 w-2.5 shrink-0 rounded-full',
        status === 'TO_DO' && 'border border-stone',
        status === 'DOING' && 'border-2 border-ink bg-ash',
        status === 'CODE_REVIEW' && 'bg-charcoal',
        status === 'DONE' && 'bg-ink',
      )}
    />
  );
}

export function Points({ value }: { value?: number | null }) {
  if (value === null || value === undefined) return null;
  return (
    <span
      title={`${value} story points`}
      className="inline-flex h-5 min-w-5 items-center justify-center rounded-tag bg-ash px-1.5 text-[11px] font-bold"
    >
      {value}
    </span>
  );
}
