import { Injectable } from '@nestjs/common';
import { AutomationTrigger, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Action, Condition, TriggerConfig } from './automation.types';

export interface RuleTemplate {
  key: string;
  name: string;
  description: string;
  trigger: AutomationTrigger;
  triggerConfig: TriggerConfig;
  conditions: Condition[];
  actions: Action[];
}

/** Reglas prediseñadas que el Scrum Master activa con un clic. */
export const RULE_TEMPLATES: RuleTemplate[] = [
  {
    key: 'critical-bug',
    name: 'Bug crítico → sprint activo + alerta',
    description:
      'Cuando se crea un bug con prioridad crítica, se mueve al sprint activo y se alerta por push al Scrum Master.',
    trigger: 'ISSUE_CREATED',
    triggerConfig: {},
    conditions: [
      { field: 'type', op: 'eq', value: 'BUG' },
      { field: 'priority', op: 'eq', value: 'CRITICAL' },
    ],
    actions: [
      { type: 'MOVE_TO_ACTIVE_SPRINT' },
      { type: 'ADD_LABEL', label: 'urgente' },
      {
        type: 'NOTIFY',
        recipients: ['scrum_masters'],
        title: 'Bug crítico reportado: {{issue.key}}',
        body: '{{issue.title}} se movió al sprint activo',
        critical: true,
      },
    ],
  },
  {
    key: 'auto-reviewer',
    name: 'Asignar revisor al pasar a Code Review',
    description:
      'Cuando una incidencia pasa a Code Review sin revisor, se asigna automáticamente a otro desarrollador (rotación) y se le envía un push.',
    trigger: 'ISSUE_STATUS_CHANGED',
    triggerConfig: { to: 'CODE_REVIEW' },
    conditions: [{ field: 'reviewer', op: 'empty' }],
    actions: [{ type: 'ASSIGN_REVIEWER', strategy: 'rotate' }],
  },
  {
    key: 'close-parent',
    name: 'Cerrar historia cuando terminan sus subtareas',
    description: 'Cuando todas las subtareas están en Hecho, la incidencia padre pasa a Hecho automáticamente.',
    trigger: 'ALL_SUBTASKS_DONE',
    triggerConfig: {},
    conditions: [{ field: 'status', op: 'neq', value: 'DONE' }],
    actions: [
      { type: 'SET_STATUS', status: 'DONE' },
      { type: 'ADD_COMMENT', body: 'Cerrada automáticamente: todas las subtareas se completaron.' },
    ],
  },
  {
    key: 'due-soon',
    name: 'Alerta de vencimiento (24 h)',
    description: 'Cada hora revisa incidencias abiertas que vencen en menos de 24 horas (o ya vencieron) y avisa al responsable.',
    trigger: 'SCHEDULED',
    triggerConfig: { everyMinutes: 60, dedupeHours: 24 },
    conditions: [
      { field: 'status', op: 'neq', value: 'DONE' },
      { field: 'assignee', op: 'not_empty' },
      { field: 'dueInHours', op: 'lte', value: 24 },
    ],
    actions: [
      {
        type: 'NOTIFY',
        recipients: ['assignee'],
        title: '{{issue.key}} vence pronto',
        body: '{{issue.title}} vence en menos de 24 horas',
      },
    ],
  },
  {
    key: 'stuck-review',
    name: 'Alerta: atascada en Code Review',
    description: 'Si una incidencia lleva más de 24 horas en Code Review, se etiqueta como "atascado" y se avisa al revisor y al Scrum Master.',
    trigger: 'SCHEDULED',
    triggerConfig: { everyMinutes: 60, dedupeHours: 24 },
    conditions: [
      { field: 'status', op: 'eq', value: 'CODE_REVIEW' },
      { field: 'timeInStatusHours', op: 'gt', value: 24 },
    ],
    actions: [
      { type: 'ADD_LABEL', label: 'atascado' },
      {
        type: 'NOTIFY',
        recipients: ['reviewer', 'scrum_masters'],
        title: '{{issue.key}} lleva más de 24 h en revisión',
        body: '{{issue.title}}',
      },
    ],
  },
  {
    key: 'unassigned-critical',
    name: 'Bug crítico sin responsable → asignar al líder',
    description: 'Si un bug pasa a prioridad crítica y no tiene responsable, se asigna al líder del proyecto.',
    trigger: 'FIELD_CHANGED',
    triggerConfig: { fields: ['priority'] },
    conditions: [
      { field: 'type', op: 'eq', value: 'BUG' },
      { field: 'priority', op: 'eq', value: 'CRITICAL' },
      { field: 'assignee', op: 'empty' },
    ],
    actions: [{ type: 'ASSIGN', to: 'lead' }],
  },
];

@Injectable()
export class AutomationTemplatesService {
  constructor(private prisma: PrismaService) {}

  list() {
    return RULE_TEMPLATES;
  }

  async install(projectId: string, userId: string, enabled: boolean, keys?: string[]) {
    const chosen = RULE_TEMPLATES.filter((t) => !keys || keys.includes(t.key));
    const existing = await this.prisma.automationRule.findMany({
      where: { projectId, templateKey: { in: chosen.map((t) => t.key) } },
      select: { templateKey: true },
    });
    const have = new Set(existing.map((e) => e.templateKey));
    const toCreate = chosen.filter((t) => !have.has(t.key));
    for (const t of toCreate) {
      await this.prisma.automationRule.create({
        data: {
          projectId,
          name: t.name,
          description: t.description,
          enabled,
          trigger: t.trigger,
          triggerConfig: t.triggerConfig as Prisma.InputJsonValue,
          conditions: t.conditions as unknown as Prisma.InputJsonValue,
          actions: t.actions as unknown as Prisma.InputJsonValue,
          templateKey: t.key,
          createdById: userId,
        },
      });
    }
    return toCreate.length;
  }
}
