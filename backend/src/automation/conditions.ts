import { Issue } from '@prisma/client';
import { Condition } from './automation.types';

const asArray = <T>(v: T | T[]) => (Array.isArray(v) ? v : [v]);

/** Evalúa una condición contra una incidencia. Función pura (fácil de probar). */
export function evaluateCondition(c: Condition, issue: Issue, now: Date = new Date()): boolean {
  switch (c.field) {
    case 'type':
    case 'priority':
    case 'status': {
      const actual = issue[c.field];
      if (c.op === 'eq') return actual === c.value;
      if (c.op === 'neq') return actual !== c.value;
      return (asArray(c.value) as string[]).includes(actual);
    }
    case 'assignee':
    case 'reviewer':
    case 'sprint':
    case 'dueDate': {
      const map = { assignee: issue.assigneeId, reviewer: issue.reviewerId, sprint: issue.sprintId, dueDate: issue.dueDate };
      const empty = map[c.field] === null || map[c.field] === undefined;
      return c.op === 'empty' ? empty : !empty;
    }
    case 'labels': {
      const has = issue.labels.map((l) => l.toLowerCase()).includes(c.value.toLowerCase());
      return c.op === 'contains' ? has : !has;
    }
    case 'timeInStatusHours': {
      const hours = (now.getTime() - new Date(issue.statusChangedAt).getTime()) / 3_600_000;
      return hours > c.value;
    }
    case 'dueInHours': {
      if (!issue.dueDate) return false;
      const hours = (new Date(issue.dueDate).getTime() - now.getTime()) / 3_600_000;
      return hours <= c.value; // incluye vencidas (horas negativas)
    }
    case 'storyPoints': {
      const sp = issue.storyPoints ?? 0;
      return c.op === 'gt' ? sp > c.value : sp < c.value;
    }
    default:
      return false;
  }
}

export function evaluateAll(conditions: Condition[], issue: Issue, now = new Date()) {
  return conditions.every((c) => evaluateCondition(c, issue, now));
}

/** Reemplaza {{issue.key}}, {{issue.title}}, {{issue.priority}}, {{issue.status}}. */
export function renderTemplate(text: string, issue: Issue) {
  return text.replace(/\{\{\s*issue\.(\w+)\s*\}\}/g, (_, k: string) => {
    const v = (issue as unknown as Record<string, unknown>)[k];
    return v === null || v === undefined ? '' : String(v);
  });
}
