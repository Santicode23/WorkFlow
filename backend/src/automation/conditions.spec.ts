import { Issue } from '@prisma/client';
import { evaluateAll, evaluateCondition, renderTemplate } from './conditions';

const base: Issue = {
  id: 'i1',
  projectId: 'p1',
  key: 'TM-1',
  number: 1,
  type: 'BUG',
  title: 'Crash al abrir',
  description: null,
  status: 'CODE_REVIEW',
  priority: 'CRITICAL',
  storyPoints: 3,
  estimateHours: 6,
  startDate: null,
  dueDate: null,
  assigneeId: 'u1',
  reviewerId: null,
  reporterId: 'u2',
  parentId: null,
  sprintId: null,
  backlogRank: 0,
  labels: ['mobile'],
  statusChangedAt: new Date('2026-01-01T00:00:00Z'),
  resolvedAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};
const now = new Date('2026-01-02T12:00:00Z'); // 36 h después del cambio de estado

describe('Evaluador de condiciones de automatización', () => {
  it('compara tipo y prioridad', () => {
    expect(evaluateCondition({ field: 'type', op: 'eq', value: 'BUG' }, base)).toBe(true);
    expect(evaluateCondition({ field: 'priority', op: 'neq', value: 'CRITICAL' }, base)).toBe(false);
    expect(evaluateCondition({ field: 'status', op: 'in', value: ['DOING', 'CODE_REVIEW'] }, base)).toBe(true);
  });

  it('detecta campos vacíos', () => {
    expect(evaluateCondition({ field: 'reviewer', op: 'empty' }, base)).toBe(true);
    expect(evaluateCondition({ field: 'assignee', op: 'not_empty' }, base)).toBe(true);
    expect(evaluateCondition({ field: 'sprint', op: 'not_empty' }, base)).toBe(false);
  });

  it('evalúa etiquetas sin importar mayúsculas', () => {
    expect(evaluateCondition({ field: 'labels', op: 'contains', value: 'MOBILE' }, base)).toBe(true);
    expect(evaluateCondition({ field: 'labels', op: 'not_contains', value: 'web' }, base)).toBe(true);
  });

  it('mide el tiempo en el estado actual (alerta "atascado")', () => {
    expect(evaluateCondition({ field: 'timeInStatusHours', op: 'gt', value: 24 }, base, now)).toBe(true);
    expect(evaluateCondition({ field: 'timeInStatusHours', op: 'gt', value: 48 }, base, now)).toBe(false);
  });

  it('detecta vencimientos próximos y vencidos', () => {
    const soon = { ...base, dueDate: new Date('2026-01-03T00:00:00Z') }; // 12 h
    const late = { ...base, dueDate: new Date('2026-01-01T00:00:00Z') }; // vencida
    const far = { ...base, dueDate: new Date('2026-01-10T00:00:00Z') };
    expect(evaluateCondition({ field: 'dueInHours', op: 'lte', value: 24 }, soon, now)).toBe(true);
    expect(evaluateCondition({ field: 'dueInHours', op: 'lte', value: 24 }, late, now)).toBe(true);
    expect(evaluateCondition({ field: 'dueInHours', op: 'lte', value: 24 }, far, now)).toBe(false);
    expect(evaluateCondition({ field: 'dueInHours', op: 'lte', value: 24 }, base, now)).toBe(false);
  });

  it('exige que se cumplan TODAS las condiciones', () => {
    const conds = [
      { field: 'type', op: 'eq', value: 'BUG' },
      { field: 'priority', op: 'eq', value: 'CRITICAL' },
    ] as const;
    expect(evaluateAll([...conds], base)).toBe(true);
    expect(evaluateAll([...conds], { ...base, priority: 'LOW' })).toBe(false);
    expect(evaluateAll([], base)).toBe(true);
  });

  it('rellena plantillas de texto', () => {
    expect(renderTemplate('{{issue.key}} — {{ issue.title }}', base)).toBe('TM-1 — Crash al abrir');
  });
});
