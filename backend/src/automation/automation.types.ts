import { Issue, IssueStatus, IssueType, Priority } from '@prisma/client';

/**
 * Una regla = DISPARADOR → CONDICIONES (todas deben cumplirse) → ACCIONES.
 * Se guarda como JSON en AutomationRule para que el constructor visual de la
 * web pueda crear cualquier combinación sin escribir código.
 */

export interface TriggerConfig {
  /** ISSUE_STATUS_CHANGED: estado origen/destino (opcionales). */
  from?: IssueStatus;
  to?: IssueStatus;
  /** FIELD_CHANGED: campos a vigilar. */
  fields?: ('priority' | 'type' | 'sprintId' | 'dueDate' | 'labels' | 'storyPoints')[];
  /** SCHEDULED: cada cuántos minutos se ejecuta. */
  everyMinutes?: number;
  /** SCHEDULED: no repetir la misma incidencia antes de N horas. */
  dedupeHours?: number;
}

export type Condition =
  | { field: 'type'; op: 'eq' | 'neq' | 'in'; value: IssueType | IssueType[] }
  | { field: 'priority'; op: 'eq' | 'neq' | 'in'; value: Priority | Priority[] }
  | { field: 'status'; op: 'eq' | 'neq' | 'in'; value: IssueStatus | IssueStatus[] }
  | { field: 'assignee' | 'reviewer' | 'sprint' | 'dueDate'; op: 'empty' | 'not_empty' }
  | { field: 'labels'; op: 'contains' | 'not_contains'; value: string }
  | { field: 'timeInStatusHours'; op: 'gt'; value: number }
  | { field: 'dueInHours'; op: 'lte'; value: number }
  | { field: 'storyPoints'; op: 'gt' | 'lt'; value: number };

export type Recipient = 'assignee' | 'reviewer' | 'reporter' | 'scrum_masters' | 'lead' | 'user';

export type Action =
  | { type: 'SET_STATUS'; status: IssueStatus }
  | { type: 'ASSIGN'; to: 'user' | 'reporter' | 'lead' | 'unassign'; userId?: string }
  | { type: 'ASSIGN_REVIEWER'; strategy: 'rotate' | 'user'; userId?: string }
  | { type: 'SET_PRIORITY'; priority: Priority }
  | { type: 'MOVE_TO_ACTIVE_SPRINT' }
  | { type: 'ADD_LABEL'; label: string }
  | { type: 'ADD_COMMENT'; body: string }
  | { type: 'NOTIFY'; recipients: Recipient[]; userId?: string; title: string; body: string; critical?: boolean }
  | { type: 'TRANSITION_PARENT'; status: IssueStatus };

export interface RuleContext {
  issue: Issue;
  now: Date;
}

export const MAX_DEPTH = 3;
