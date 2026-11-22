import type { IssueStatus, IssueType, Priority, Role, Trigger } from './types';

export const STATUS_ORDER: IssueStatus[] = ['TO_DO', 'DOING', 'CODE_REVIEW', 'DONE'];

export const STATUS_LABEL: Record<IssueStatus, string> = {
  TO_DO: 'Por hacer',
  DOING: 'En curso',
  CODE_REVIEW: 'Code Review',
  DONE: 'Hecho',
};

export const TYPE_LABEL: Record<IssueType, string> = {
  EPIC: 'Épica',
  STORY: 'Historia',
  TASK: 'Tarea',
  BUG: 'Bug',
  SUBTASK: 'Subtarea',
};

export const PRIORITY_ORDER: Priority[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'LOWEST'];
export const PRIORITY_LABEL: Record<Priority, string> = {
  CRITICAL: 'Crítica',
  HIGH: 'Alta',
  MEDIUM: 'Media',
  LOW: 'Baja',
  LOWEST: 'Mínima',
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Administrador',
  SCRUM_MASTER: 'Scrum Master',
  DEVELOPER: 'Desarrollador',
  VIEWER: 'Observador',
};

export const TRIGGER_LABEL: Record<Trigger, string> = {
  ISSUE_CREATED: 'Se crea una incidencia',
  ISSUE_STATUS_CHANGED: 'Cambia el estado',
  ISSUE_ASSIGNED: 'Se asigna una incidencia',
  FIELD_CHANGED: 'Cambia un campo',
  ALL_SUBTASKS_DONE: 'Todas las subtareas terminan',
  SCHEDULED: 'Programado (alerta de tiempo)',
  SPRINT_STARTED: 'Inicia un sprint',
  SPRINT_COMPLETED: 'Se completa un sprint',
};

const RANK: Record<string, number> = { ADMIN: 4, SCRUM_MASTER: 3, DEVELOPER: 2, VIEWER: 1 };
export const atLeast = (role: Role | undefined, min: Role) => !!role && RANK[role] >= RANK[min];

export const fmtMinutes = (m: number) => {
  const h = Math.floor(m / 60);
  const min = m % 60;
  if (h === 0) return `${min} min`;
  return min ? `${h} h ${min} min` : `${h} h`;
};

export const initials = (name?: string | null) =>
  (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
