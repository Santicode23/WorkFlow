'use client';

import { CalendarClock, GitBranch, MessageSquare } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Issue } from '@/lib/types';
import { Points, PriorityIcon, TypeIcon } from './issue-bits';
import { Avatar, Tag, cn } from './ui';

/** Tarjeta del tablero (flat, sin sombra; borde concreto → negro al pasar). */
export function IssueCard({ issue, onOpen, dragging }: { issue: Issue; onOpen?: () => void; dragging?: boolean }) {
  const overdue = issue.dueDate && issue.status !== 'DONE' && new Date(issue.dueDate) < new Date();
  return (
    <div
      onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen?.()}
      className={cn(
        'group flex cursor-pointer flex-col gap-2.5 rounded-card border bg-paper p-3 text-left transition-colors duration-150',
        dragging ? 'border-ink rotate-[1.5deg]' : 'border-concrete hover:border-ink',
        issue.priority === 'CRITICAL' && issue.status !== 'DONE' && 'border-l-4 border-l-ink',
      )}
    >
      <p className={cn('text-body-sm leading-snug', issue.status === 'DONE' && 'text-slate')}>{issue.title}</p>
      {issue.labels.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {issue.labels.slice(0, 3).map((l) => (
            <Tag key={l} className="h-5 px-2 text-[10px]">
              {l}
            </Tag>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <TypeIcon type={issue.type} />
        <span className={cn('text-caption font-bold', issue.status === 'DONE' && 'line-through')}>{issue.key}</span>
        <PriorityIcon priority={issue.priority} withLabel={false} />
        {issue._count && issue._count.children > 0 && (
          <span className="flex items-center gap-0.5 text-caption text-slate" title="Subtareas">
            <GitBranch className="h-3 w-3" aria-hidden /> {issue._count.children}
          </span>
        )}
        {issue._count && issue._count.comments > 0 && (
          <span className="flex items-center gap-0.5 text-caption text-slate" title="Comentarios">
            <MessageSquare className="h-3 w-3" aria-hidden /> {issue._count.comments}
          </span>
        )}
        <span className="ml-auto flex items-center gap-1.5">
          <Points value={issue.storyPoints} />
          <Avatar user={issue.assignee} size={24} />
        </span>
      </div>
      {issue.dueDate && issue.status !== 'DONE' && (
        <p className={cn('flex items-center gap-1 text-caption', overdue ? 'font-bold text-ink' : 'text-slate')}>
          <CalendarClock className="h-3.5 w-3.5" aria-hidden />
          {overdue ? 'Vencida · ' : 'Vence '}
          {format(new Date(issue.dueDate), 'd MMM', { locale: es })}
        </p>
      )}
      {issue.status === 'CODE_REVIEW' && issue.reviewer && (
        <p className="flex items-center gap-1.5 border-t border-ash pt-2 text-caption text-slate">
          <Avatar user={issue.reviewer} size={18} /> Revisa {issue.reviewer.name.split(' ')[0]}
        </p>
      )}
    </div>
  );
}
