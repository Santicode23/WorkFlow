import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AutomationRule, AutomationTrigger, Issue } from '@prisma/client';
import { Actor } from '../common/actor';
import { Events, IssueCreatedEvent, IssueUpdatedEvent, SprintEvent } from '../common/events';
import { RealtimeGateway } from '../infra/realtime.gateway';
import { IssuesService } from '../issues/issues.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { Action, Condition, MAX_DEPTH, Recipient, TriggerConfig } from './automation.types';
import { evaluateAll, renderTemplate } from './conditions';

interface RunResult {
  status: 'SUCCESS' | 'SKIPPED' | 'FAILED';
  message: string;
}

/**
 * Motor de automatización.
 * 1. Escucha eventos de dominio (incidencia creada/actualizada, sprint…).
 * 2. Busca reglas habilitadas del proyecto con ese disparador.
 * 3. Evalúa condiciones y ejecuta acciones con un actor "automatización".
 * 4. Registra cada ejecución en AutomationLog (registro de auditoría).
 * Las reglas SCHEDULED (alertas de tiempo) las ejecuta un cron cada minuto.
 */
@Injectable()
export class AutomationEngineService {
  private log = new Logger(AutomationEngineService.name);
  private scheduling = false;

  constructor(
    private prisma: PrismaService,
    private issues: IssuesService,
    private notifications: NotificationsService,
    private realtime: RealtimeGateway,
  ) {}

  // ------------------------------------------------------------ disparadores

  @OnEvent(Events.IssueCreated, { async: true })
  async onIssueCreated({ issue, actor }: IssueCreatedEvent) {
    await this.dispatch(issue.projectId, 'ISSUE_CREATED', issue, actor);
  }

  @OnEvent(Events.IssueUpdated, { async: true })
  async onIssueUpdated({ before, issue, changed, actor }: IssueUpdatedEvent) {
    if (changed.includes('status')) {
      await this.dispatch(issue.projectId, 'ISSUE_STATUS_CHANGED', issue, actor, (cfg) => {
        return (!cfg.from || cfg.from === before.status) && (!cfg.to || cfg.to === issue.status);
      });
      // ¿Era la última subtarea pendiente? → dispara sobre el padre
      if (issue.status === 'DONE' && issue.parentId) {
        const pending = await this.prisma.issue.count({ where: { parentId: issue.parentId, status: { not: 'DONE' } } });
        if (pending === 0) {
          const parent = await this.prisma.issue.findUnique({ where: { id: issue.parentId } });
          if (parent) await this.dispatch(parent.projectId, 'ALL_SUBTASKS_DONE', parent, actor);
        }
      }
    }
    if (changed.includes('assigneeId') && issue.assigneeId) {
      await this.dispatch(issue.projectId, 'ISSUE_ASSIGNED', issue, actor);
    }
    const fieldChanges = changed.filter((c) => c !== 'status' && c !== 'assigneeId');
    if (fieldChanges.length) {
      await this.dispatch(issue.projectId, 'FIELD_CHANGED', issue, actor, (cfg) => {
        const watched = (cfg.fields ?? []) as string[];
        return watched.length === 0 || fieldChanges.some((f) => watched.includes(f as string));
      });
    }
  }

  @OnEvent(Events.SprintStarted, { async: true })
  async onSprintStarted(e: SprintEvent) {
    await this.dispatchSprint('SPRINT_STARTED', e);
  }

  @OnEvent(Events.SprintCompleted, { async: true })
  async onSprintCompleted(e: SprintEvent) {
    await this.dispatchSprint('SPRINT_COMPLETED', e);
  }

  /** Cron: cada minuto revisa qué reglas programadas toca ejecutar. */
  @Cron(CronExpression.EVERY_MINUTE)
  async tick() {
    if (this.scheduling) return;
    this.scheduling = true;
    try {
      const rules = await this.prisma.automationRule.findMany({
        where: { enabled: true, trigger: 'SCHEDULED', project: { archivedAt: null } },
      });
      const now = Date.now();
      for (const rule of rules) {
        const every = Math.max(1, (rule.triggerConfig as TriggerConfig).everyMinutes ?? 60);
        if (rule.lastRunAt && now - rule.lastRunAt.getTime() < every * 60_000) continue;
        await this.runScheduled(rule, false);
      }
    } catch (e) {
      this.log.error(`Error en cron de automatización: ${(e as Error).message}`);
    } finally {
      this.scheduling = false;
    }
  }

  // ---------------------------------------------------------------- ejecución

  private async dispatch(
    projectId: string,
    trigger: AutomationTrigger,
    issue: Issue,
    actor: Actor,
    matchesConfig?: (cfg: TriggerConfig) => boolean,
  ) {
    const depth = actor.depth ?? 0;
    if (depth >= MAX_DEPTH) return; // protección contra bucles
    const rules = await this.prisma.automationRule.findMany({ where: { projectId, trigger, enabled: true } });
    for (const rule of rules) {
      if (matchesConfig && !matchesConfig(rule.triggerConfig as TriggerConfig)) continue;
      // Releer la incidencia: una regla anterior pudo modificarla
      const fresh = await this.prisma.issue.findUnique({ where: { id: issue.id } });
      if (!fresh) return;
      await this.runOnIssue(rule, fresh, depth, false);
    }
  }

  private async dispatchSprint(trigger: AutomationTrigger, e: SprintEvent) {
    const rules = await this.prisma.automationRule.findMany({ where: { projectId: e.projectId, trigger, enabled: true } });
    for (const rule of rules) {
      const actions = rule.actions as unknown as Action[];
      for (const a of actions.filter((x): x is Extract<Action, { type: 'NOTIFY' }> => x.type === 'NOTIFY')) {
        const ids = await this.resolveRecipients(a.recipients, null, e.projectId, a.userId);
        await this.notifications.notify(ids, {
          type: 'AUTOMATION',
          title: a.title.replace(/\{\{\s*sprint\.name\s*\}\}/g, e.sprintName),
          body: a.body.replace(/\{\{\s*sprint\.name\s*\}\}/g, e.sprintName),
          data: { projectId: e.projectId },
          critical: a.critical,
        });
      }
      await this.writeLog(rule, null, { status: 'SUCCESS', message: `Sprint "${e.sprintName}": notificación enviada` });
    }
  }

  /** Ejecuta una regla programada sobre todas las incidencias abiertas del proyecto. */
  async runScheduled(rule: AutomationRule, force: boolean) {
    const cfg = rule.triggerConfig as TriggerConfig;
    const dedupeMs = (cfg.dedupeHours ?? 24) * 3_600_000;
    await this.prisma.automationRule.update({ where: { id: rule.id }, data: { lastRunAt: new Date() } });
    const issues = await this.prisma.issue.findMany({ where: { projectId: rule.projectId, status: { not: 'DONE' } } });
    let executed = 0;
    for (const issue of issues) {
      if (!evaluateAll(rule.conditions as unknown as Condition[], issue)) continue;
      if (!force) {
        const recent = await this.prisma.automationLog.findFirst({
          where: { ruleId: rule.id, issueId: issue.id, status: 'SUCCESS', executedAt: { gte: new Date(Date.now() - dedupeMs) } },
        });
        if (recent) continue; // ya se avisó en esta ventana
      }
      const r = await this.runOnIssue(rule, issue, 0, true);
      if (r.status === 'SUCCESS') executed++;
    }
    return executed;
  }

  /**
   * "Ejecutar ahora" desde la web: para reglas programadas ignora la ventana
   * anti-duplicados; para reglas de evento las aplica a las incidencias
   * abiertas que hoy cumplen su disparador y condiciones.
   */
  async runNow(rule: AutomationRule) {
    if (rule.trigger === 'SCHEDULED') return { executed: await this.runScheduled(rule, true) };
    const cfg = rule.triggerConfig as TriggerConfig;
    let candidates: Issue[];
    if (rule.trigger === 'ALL_SUBTASKS_DONE') {
      candidates = await this.prisma.issue.findMany({
        where: { projectId: rule.projectId, children: { some: {}, every: { status: 'DONE' } } },
      });
    } else {
      candidates = await this.prisma.issue.findMany({
        where: {
          projectId: rule.projectId,
          status: rule.trigger === 'ISSUE_STATUS_CHANGED' && cfg.to ? cfg.to : { not: 'DONE' },
        },
      });
    }
    let executed = 0;
    for (const issue of candidates) {
      if (!evaluateAll(rule.conditions as unknown as Condition[], issue)) continue;
      const r = await this.runOnIssue(rule, issue, 0, true);
      if (r.status === 'SUCCESS') executed++;
    }
    await this.prisma.automationRule.update({ where: { id: rule.id }, data: { lastRunAt: new Date() } });
    if (executed === 0) await this.writeLog(rule, null, { status: 'SKIPPED', message: 'Ninguna incidencia cumple las condiciones' });
    return { executed };
  }

  private async runOnIssue(rule: AutomationRule, issue: Issue, depth: number, conditionsChecked: boolean): Promise<RunResult> {
    if (!conditionsChecked && !evaluateAll(rule.conditions as unknown as Condition[], issue)) {
      return { status: 'SKIPPED', message: 'Condiciones no cumplidas' };
    }
    const actor: Actor = { userId: null, automation: true, ruleName: rule.name, depth: depth + 1 };
    const done: string[] = [];
    let result: RunResult;
    try {
      let current = issue;
      for (const action of rule.actions as unknown as Action[]) {
        const msg = await this.execute(action, current, rule, actor);
        if (msg) done.push(msg);
        current = (await this.prisma.issue.findUnique({ where: { id: issue.id } })) ?? current;
      }
      result = done.length
        ? { status: 'SUCCESS', message: done.join(' · ') }
        : { status: 'SKIPPED', message: 'Ninguna acción aplicó cambios' };
    } catch (e) {
      result = { status: 'FAILED', message: (e as Error).message };
      this.log.warn(`Regla "${rule.name}" falló en ${issue.key}: ${result.message}`);
    }
    await this.writeLog(rule, issue.id, result);
    return result;
  }

  private async execute(a: Action, issue: Issue, rule: AutomationRule, actor: Actor): Promise<string | null> {
    switch (a.type) {
      case 'SET_STATUS':
        if (issue.status === a.status) return null;
        await this.issues.applyUpdate(issue, { status: a.status }, actor);
        return `Estado → ${a.status}`;
      case 'TRANSITION_PARENT': {
        if (!issue.parentId) return null;
        const parent = await this.prisma.issue.findUnique({ where: { id: issue.parentId } });
        if (!parent || parent.status === a.status) return null;
        await this.issues.applyUpdate(parent, { status: a.status }, actor);
        return `Padre ${parent.key} → ${a.status}`;
      }
      case 'ASSIGN': {
        let target: string | null = null;
        if (a.to === 'reporter') target = issue.reporterId;
        else if (a.to === 'lead') target = (await this.prisma.project.findUniqueOrThrow({ where: { id: issue.projectId } })).leadId;
        else if (a.to === 'user') target = a.userId ?? null;
        if (target === issue.assigneeId) return null;
        await this.issues.applyUpdate(issue, { assigneeId: target }, actor);
        return target ? `Asignada a ${await this.userName(target)}` : 'Sin responsable';
      }
      case 'ASSIGN_REVIEWER': {
        const reviewer = a.strategy === 'user' ? a.userId ?? null : await this.pickReviewer(issue);
        if (!reviewer || reviewer === issue.reviewerId) return null;
        await this.issues.applyUpdate(issue, { reviewerId: reviewer }, actor);
        return `Revisor: ${await this.userName(reviewer)}`;
      }
      case 'SET_PRIORITY':
        if (issue.priority === a.priority) return null;
        await this.issues.applyUpdate(issue, { priority: a.priority }, actor);
        return `Prioridad → ${a.priority}`;
      case 'MOVE_TO_ACTIVE_SPRINT': {
        const active = await this.prisma.sprint.findFirst({ where: { projectId: issue.projectId, status: 'ACTIVE' } });
        if (!active || issue.sprintId === active.id) return null;
        await this.issues.applyUpdate(issue, { sprintId: active.id }, actor);
        return `Movida a ${active.name}`;
      }
      case 'ADD_LABEL': {
        const label = a.label.trim().toLowerCase();
        if (issue.labels.includes(label)) return null;
        await this.issues.applyUpdate(issue, { labels: [...issue.labels, label] }, actor);
        return `Etiqueta "${label}"`;
      }
      case 'ADD_COMMENT':
        await this.prisma.comment.create({
          data: { issueId: issue.id, authorId: rule.createdById, body: `[Automatización · ${rule.name}] ${renderTemplate(a.body, issue)}` },
        });
        this.realtime.toProject(issue.projectId, 'issue.changed', { action: 'commented', issueId: issue.id });
        return 'Comentario agregado';
      case 'NOTIFY': {
        const ids = await this.resolveRecipients(a.recipients, issue, issue.projectId, a.userId);
        if (ids.length === 0) return null;
        await this.notifications.notify(ids, {
          type: a.critical ? 'CRITICAL_BUG_ASSIGNED' : issue.status === 'CODE_REVIEW' ? 'STUCK' : 'DUE_SOON',
          title: renderTemplate(a.title, issue),
          body: renderTemplate(a.body, issue),
          data: { issueId: issue.id, projectId: issue.projectId, issueKey: issue.key },
          critical: a.critical,
        });
        return `Notificación a ${ids.length} persona(s)`;
      }
      default:
        return null;
    }
  }

  /**
   * Rotación de revisores: elige al miembro (no observador, distinto del
   * responsable) con menos revisiones abiertas, para repartir la carga.
   */
  private async pickReviewer(issue: Issue) {
    const members = await this.prisma.projectMember.findMany({
      where: { projectId: issue.projectId, role: { in: ['DEVELOPER', 'SCRUM_MASTER', 'ADMIN'] }, userId: { not: issue.assigneeId ?? undefined } },
      include: { user: { select: { name: true } } },
    });
    if (members.length === 0) return null;
    const load = await this.prisma.issue.groupBy({
      by: ['reviewerId'],
      where: { projectId: issue.projectId, status: 'CODE_REVIEW', reviewerId: { in: members.map((m) => m.userId) } },
      _count: true,
    });
    const loadMap = new Map(load.map((l) => [l.reviewerId, l._count]));
    // Preferir desarrolladores sobre roles de gestión en caso de empate
    const roleWeight = { DEVELOPER: 0, SCRUM_MASTER: 1, ADMIN: 2, VIEWER: 3 } as const;
    members.sort(
      (x, y) =>
        (loadMap.get(x.userId) ?? 0) - (loadMap.get(y.userId) ?? 0) ||
        roleWeight[x.role] - roleWeight[y.role] ||
        x.user.name.localeCompare(y.user.name),
    );
    return members[0].userId;
  }

  private async resolveRecipients(recipients: Recipient[], issue: Issue | null, projectId: string, userId?: string) {
    const ids = new Set<string>();
    for (const r of recipients) {
      if (r === 'assignee' && issue?.assigneeId) ids.add(issue.assigneeId);
      if (r === 'reviewer' && issue?.reviewerId) ids.add(issue.reviewerId);
      if (r === 'reporter' && issue?.reporterId) ids.add(issue.reporterId);
      if (r === 'user' && userId) ids.add(userId);
      if (r === 'lead') ids.add((await this.prisma.project.findUniqueOrThrow({ where: { id: projectId } })).leadId);
      if (r === 'scrum_masters') {
        const sms = await this.prisma.projectMember.findMany({ where: { projectId, role: { in: ['SCRUM_MASTER', 'ADMIN'] } } });
        sms.forEach((m) => ids.add(m.userId));
      }
    }
    return [...ids];
  }

  private async userName(id: string) {
    return (await this.prisma.user.findUnique({ where: { id }, select: { name: true } }))?.name ?? 'usuario';
  }

  private async writeLog(rule: AutomationRule, issueId: string | null, r: RunResult) {
    const log = await this.prisma.automationLog.create({
      data: { ruleId: rule.id, issueId, status: r.status, message: r.message },
    });
    this.realtime.toProject(rule.projectId, 'automation.executed', { ruleId: rule.id, logId: log.id, status: r.status });
  }
}
