import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Issue, IssueStatus, Prisma, ProjectRole } from '@prisma/client';
import { AccessService } from '../common/access.service';
import { Actor, userActor } from '../common/actor';
import { Events, IssueCreatedEvent, IssueUpdatedEvent } from '../common/events';
import { issueListInclude, userSelect } from '../common/issue-include';
import { RealtimeGateway } from '../infra/realtime.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { CreateIssueDto, IssueQuery, UpdateIssueDto } from './issues.dto';

/** Campos que se registran en el historial y pueden disparar automatizaciones. */
const TRACKED: (keyof Issue)[] = [
  'title',
  'type',
  'status',
  'priority',
  'storyPoints',
  'estimateHours',
  'startDate',
  'dueDate',
  'assigneeId',
  'reviewerId',
  'parentId',
  'sprintId',
  'labels',
  'description',
];

const RANK_STEP = 1024;

@Injectable()
export class IssuesService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private events: EventEmitter2,
    private realtime: RealtimeGateway,
  ) {}

  // ---------------------------------------------------------------- lectura

  async list(projectId: string, userId: string, q: IssueQuery) {
    await this.access.membership(projectId, userId);
    const where: Prisma.IssueWhereInput = { projectId };
    if (q.status) where.status = q.status;
    else if (q.includeDone === 'false') where.status = { not: 'DONE' };
    if (q.type) where.type = q.type;
    if (q.priority) where.priority = q.priority;
    if (q.assignee === 'me') where.assigneeId = userId;
    else if (q.assignee === 'none') where.assigneeId = null;
    else if (q.assignee) where.assigneeId = q.assignee;
    if (q.sprint === 'backlog') where.sprintId = null;
    else if (q.sprint === 'active') where.sprint = { status: 'ACTIVE' };
    else if (q.sprint) where.sprintId = q.sprint;
    if (q.label) where.labels = { has: q.label };
    if (q.epic) where.parentId = q.epic;
    if (q.overdue === 'true') {
      where.dueDate = { lt: new Date() };
      where.status = { not: 'DONE' };
    }
    if (q.q) {
      where.OR = [
        { title: { contains: q.q, mode: 'insensitive' } },
        { key: { equals: q.q.toUpperCase() } },
      ];
    }
    return this.prisma.issue.findMany({
      where,
      include: issueListInclude,
      orderBy: [{ backlogRank: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async get(issueId: string, userId: string) {
    const { member } = await this.access.issue(issueId, userId);
    const issue = await this.prisma.issue.findUniqueOrThrow({
      where: { id: issueId },
      include: {
        ...issueListInclude,
        project: { select: { id: true, key: true, name: true, methodology: true } },
        children: {
          include: { assignee: { select: userSelect } },
          orderBy: { number: 'asc' },
        },
        linksOut: { include: { target: { select: { id: true, key: true, title: true, status: true, type: true } } } },
        linksIn: { include: { source: { select: { id: true, key: true, title: true, status: true, type: true } } } },
      },
    });
    const logged = await this.prisma.workLog.aggregate({ where: { issueId }, _sum: { minutes: true } });
    return { ...issue, loggedMinutes: logged._sum.minutes ?? 0, myRole: member.role };
  }

  /** Tareas del desarrollador (app móvil): asignadas a mí en todos mis proyectos. */
  async mine(userId: string, opts: { projectId?: string; includeDone?: boolean; activeSprintOnly?: boolean }) {
    const recentDone = new Date(Date.now() - 7 * 86_400_000);
    return this.prisma.issue.findMany({
      where: {
        assigneeId: userId,
        project: { archivedAt: null, members: { some: { userId } } },
        ...(opts.projectId ? { projectId: opts.projectId } : {}),
        ...(opts.activeSprintOnly ? { OR: [{ sprint: { status: 'ACTIVE' } }, { project: { methodology: 'KANBAN' } }] } : {}),
        ...(opts.includeDone
          ? { OR: [{ status: { not: 'DONE' } }, { resolvedAt: { gte: recentDone } }] }
          : { status: { not: 'DONE' } }),
        type: { not: 'EPIC' },
      },
      include: { ...issueListInclude, project: { select: { id: true, key: true, name: true } } },
      orderBy: [{ priority: 'asc' }, { dueDate: 'asc' }, { updatedAt: 'desc' }],
    });
  }

  /** Incidencias en Code Review donde soy el revisor. */
  reviews(userId: string) {
    return this.prisma.issue.findMany({
      where: { reviewerId: userId, status: 'CODE_REVIEW', project: { members: { some: { userId } } } },
      include: { ...issueListInclude, project: { select: { id: true, key: true, name: true } } },
      orderBy: { statusChangedAt: 'asc' },
    });
  }

  /** Búsqueda global (Ctrl+K) en todos mis proyectos. */
  search(userId: string, q: string) {
    if (!q?.trim()) return [];
    return this.prisma.issue.findMany({
      where: {
        project: { members: { some: { userId } }, archivedAt: null },
        OR: [{ key: { equals: q.trim().toUpperCase() } }, { title: { contains: q.trim(), mode: 'insensitive' } }],
      },
      select: {
        id: true,
        key: true,
        title: true,
        type: true,
        status: true,
        priority: true,
        project: { select: { id: true, key: true, name: true } },
      },
      take: 20,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async history(issueId: string, userId: string) {
    await this.access.issue(issueId, userId);
    return this.prisma.activityLog.findMany({
      where: { issueId },
      include: { actor: { select: userSelect } },
      orderBy: { createdAt: 'desc' },
    });
  }

  // --------------------------------------------------------------- escritura

  async create(projectId: string, userId: string, dto: CreateIssueDto) {
    await this.access.membership(projectId, userId, 'DEVELOPER');
    return this.createInternal(projectId, dto, userId, userActor(userId));
  }

  async createInternal(projectId: string, dto: CreateIssueDto, reporterId: string, actor: Actor) {
    await this.validateRefs(projectId, dto);
    const type = dto.type ?? (dto.parentId ? 'SUBTASK' : 'TASK');
    if (type === 'SUBTASK' && !dto.parentId) throw new BadRequestException('Una subtarea necesita una incidencia padre');

    // Las subtareas heredan el sprint del padre
    let sprintId = dto.sprintId;
    if (type === 'SUBTASK' && dto.parentId && sprintId === undefined) {
      const parent = await this.prisma.issue.findUnique({ where: { id: dto.parentId } });
      sprintId = parent?.sprintId ?? null;
    }

    const issue = await this.prisma.$transaction(async (tx) => {
      const project = await tx.project.update({
        where: { id: projectId },
        data: { issueCounter: { increment: 1 } },
      });
      const last = await tx.issue.findFirst({
        where: { projectId },
        orderBy: { backlogRank: 'desc' },
        select: { backlogRank: true },
      });
      const status = dto.status ?? 'TO_DO';
      const created = await tx.issue.create({
        data: {
          projectId,
          number: project.issueCounter,
          key: `${project.key}-${project.issueCounter}`,
          type,
          title: dto.title.trim(),
          description: dto.description,
          status,
          priority: dto.priority ?? 'MEDIUM',
          storyPoints: dto.storyPoints ?? null,
          estimateHours: dto.estimateHours ?? null,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          assigneeId: dto.assigneeId ?? null,
          reviewerId: dto.reviewerId ?? null,
          parentId: dto.parentId ?? null,
          sprintId: sprintId ?? null,
          labels: dto.labels ?? [],
          reporterId,
          backlogRank: (last?.backlogRank ?? 0) + RANK_STEP,
          resolvedAt: status === 'DONE' ? new Date() : null,
        },
      });
      await tx.activityLog.create({
        data: {
          projectId,
          issueId: created.id,
          actorId: actor.userId,
          action: actor.automation ? 'automation.created' : 'issue.created',
          field: 'status',
          newValue: status,
        },
      });
      return created;
    });

    this.realtime.toProject(projectId, 'issue.changed', { action: 'created', issueId: issue.id });
    this.events.emit(Events.IssueCreated, { issue, actor } satisfies IssueCreatedEvent);
    return this.prisma.issue.findUniqueOrThrow({ where: { id: issue.id }, include: issueListInclude });
  }

  /** Verifica permisos de edición de un usuario sobre una incidencia. */
  private async assertCanEdit(issueId: string, userId: string) {
    const { issue, member } = await this.access.issue(issueId, userId, 'DEVELOPER');
    if (AccessService.atLeast(member.role, 'SCRUM_MASTER')) return { issue, role: member.role };
    const involved =
      issue.assigneeId === userId || issue.reviewerId === userId || issue.reporterId === userId || issue.assigneeId === null;
    if (!involved) {
      throw new ForbiddenException('Solo puedes modificar incidencias donde eres responsable, revisor o reportador');
    }
    return { issue, role: member.role };
  }

  async update(issueId: string, userId: string, dto: UpdateIssueDto) {
    const { issue, role } = await this.assertCanEdit(issueId, userId);
    // Un desarrollador no puede reasignar trabajo de otros
    if (role === 'DEVELOPER' && dto.assigneeId !== undefined && dto.assigneeId !== userId && dto.assigneeId !== null && issue.assigneeId !== dto.assigneeId) {
      throw new ForbiddenException('Solo el Scrum Master puede asignar trabajo a otros miembros');
    }
    return this.applyUpdate(issue, dto, userActor(userId));
  }

  async changeStatus(issueId: string, userId: string, status: IssueStatus, comment?: string) {
    const { issue } = await this.assertCanEdit(issueId, userId);
    if (issue.status === 'CODE_REVIEW' && status === 'DOING' && issue.reviewerId === userId && !comment?.trim()) {
      throw new BadRequestException('Agrega un comentario explicando los cambios solicitados');
    }
    const updated = await this.applyUpdate(issue, { status }, userActor(userId));
    if (comment?.trim()) {
      const c = await this.prisma.comment.create({ data: { issueId, authorId: userId, body: comment.trim() } });
      const author = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
      this.events.emit(Events.CommentCreated, {
        issue: updated,
        commentId: c.id,
        authorId: userId,
        authorName: author.name,
        mentionedUserIds: [],
        body: c.body,
      });
    }
    return updated;
  }

  /**
   * Aplica cambios a una incidencia. Lo usan los usuarios y el motor de
   * automatización (actor.automation = true). Registra historial, emite
   * eventos de dominio y notifica en tiempo real al tablero.
   */
  async applyUpdate(before: Issue, dto: UpdateIssueDto, actor: Actor) {
    await this.validateRefs(before.projectId, dto, before.id);
    const data: Prisma.IssueUncheckedUpdateInput = {};
    const assign = <K extends keyof Issue>(k: K, v: unknown) => {
      (data as Record<string, unknown>)[k as string] = v;
    };
    for (const [k, v] of Object.entries(dto)) {
      if (v === undefined) continue;
      if (k === 'startDate' || k === 'dueDate') assign(k as keyof Issue, v ? new Date(v as string) : null);
      else if (k === 'title') assign('title', String(v).trim());
      else assign(k as keyof Issue, v);
    }
    if (dto.status && dto.status !== before.status) {
      data.statusChangedAt = new Date();
      data.resolvedAt = dto.status === 'DONE' ? new Date() : null;
    }
    const changed = TRACKED.filter((k) => k in data && !sameValue(before[k], (data as Record<string, unknown>)[k as string]));
    if (changed.length === 0) {
      return this.prisma.issue.findUniqueOrThrow({ where: { id: before.id }, include: issueListInclude });
    }

    const issue = await this.prisma.issue.update({ where: { id: before.id }, data });

    // Historial legible: los usuarios se guardan con su nombre
    const names = await this.userNames([
      before.assigneeId,
      issue.assigneeId,
      before.reviewerId,
      issue.reviewerId,
    ]);
    const sprintNames = await this.sprintNames([before.sprintId, issue.sprintId]);
    const fmt = (k: keyof Issue, v: unknown): string | null => {
      if (v === null || v === undefined) return null;
      if (k === 'assigneeId' || k === 'reviewerId') return names.get(v as string) ?? null;
      if (k === 'sprintId') return sprintNames.get(v as string) ?? null;
      if (v instanceof Date) return v.toISOString();
      if (Array.isArray(v)) return v.join(', ');
      if (k === 'description') return null;
      return String(v);
    };
    await this.prisma.activityLog.createMany({
      data: changed.map((field) => ({
        projectId: issue.projectId,
        issueId: issue.id,
        actorId: actor.userId,
        action: actor.automation ? 'automation.updated' : 'issue.updated',
        field: field === 'assigneeId' ? 'assignee' : field === 'reviewerId' ? 'reviewer' : field === 'sprintId' ? 'sprint' : field,
        oldValue: fmt(field, before[field]),
        newValue: actor.automation && actor.ruleName ? fmt(field, issue[field]) : fmt(field, issue[field]),
      })),
    });

    this.realtime.toProject(issue.projectId, 'issue.changed', { action: 'updated', issueId: issue.id, changed });
    this.events.emit(Events.IssueUpdated, { before, issue, changed, actor } satisfies IssueUpdatedEvent);
    return this.prisma.issue.findUniqueOrThrow({ where: { id: issue.id }, include: issueListInclude });
  }

  /** Reordenar (drag & drop en backlog) y mover entre sprints/backlog. */
  async rank(issueId: string, userId: string, afterId?: string | null, beforeId?: string | null, sprintId?: string | null) {
    const { issue } = await this.access.issue(issueId, userId, 'SCRUM_MASTER');
    const [after, beforeIssue] = await Promise.all([
      afterId ? this.prisma.issue.findUnique({ where: { id: afterId } }) : null,
      beforeId ? this.prisma.issue.findUnique({ where: { id: beforeId } }) : null,
    ]);
    let rank: number;
    if (after && beforeIssue) rank = (after.backlogRank + beforeIssue.backlogRank) / 2;
    else if (after) rank = after.backlogRank + RANK_STEP;
    else if (beforeIssue) rank = beforeIssue.backlogRank - RANK_STEP;
    else rank = issue.backlogRank;

    await this.prisma.issue.update({ where: { id: issueId }, data: { backlogRank: rank } });
    if (sprintId !== undefined && sprintId !== issue.sprintId) {
      const fresh = await this.prisma.issue.findUniqueOrThrow({ where: { id: issueId } });
      await this.applyUpdate(fresh, { sprintId }, userActor(userId));
      // Las subtareas acompañan a su padre
      await this.prisma.issue.updateMany({ where: { parentId: issueId, type: 'SUBTASK' }, data: { sprintId } });
    } else {
      this.realtime.toProject(issue.projectId, 'issue.changed', { action: 'ranked', issueId });
    }
    return { ok: true, rank };
  }

  async bulk(projectId: string, userId: string, ids: string[], patch: UpdateIssueDto) {
    await this.access.membership(projectId, userId, 'SCRUM_MASTER');
    const issues = await this.prisma.issue.findMany({ where: { id: { in: ids }, projectId } });
    for (const i of issues) await this.applyUpdate(i, patch, userActor(userId));
    return { updated: issues.length };
  }

  async remove(issueId: string, userId: string) {
    const { issue, member } = await this.access.issue(issueId, userId, 'DEVELOPER');
    if (!AccessService.atLeast(member.role, 'SCRUM_MASTER') && issue.reporterId !== userId) {
      throw new ForbiddenException('Solo el Scrum Master o quien la reportó puede eliminarla');
    }
    await this.prisma.issue.deleteMany({ where: { parentId: issueId, type: 'SUBTASK' } });
    await this.prisma.issue.delete({ where: { id: issueId } });
    await this.prisma.activityLog.create({
      data: { projectId: issue.projectId, actorId: userId, action: 'issue.deleted', newValue: `${issue.key} ${issue.title}` },
    });
    this.realtime.toProject(issue.projectId, 'issue.changed', { action: 'deleted', issueId });
    return { ok: true };
  }

  async addLink(issueId: string, userId: string, targetIssueId: string, type: 'BLOCKS' | 'RELATES' | 'DUPLICATES') {
    const { issue } = await this.access.issue(issueId, userId, 'DEVELOPER');
    const target = await this.prisma.issue.findUnique({ where: { id: targetIssueId } });
    if (!target || target.projectId !== issue.projectId) throw new BadRequestException('Incidencia destino inválida');
    if (target.id === issue.id) throw new BadRequestException('No puedes vincular una incidencia consigo misma');
    const link = await this.prisma.issueLink.upsert({
      where: { sourceIssueId_targetIssueId_type: { sourceIssueId: issueId, targetIssueId, type } },
      create: { sourceIssueId: issueId, targetIssueId, type },
      update: {},
    });
    this.realtime.toProject(issue.projectId, 'issue.changed', { action: 'linked', issueId });
    return link;
  }

  async removeLink(linkId: string, userId: string) {
    const link = await this.prisma.issueLink.findUnique({ where: { id: linkId } });
    if (!link) throw new NotFoundException('Vínculo no encontrado');
    await this.access.issue(link.sourceIssueId, userId, 'DEVELOPER');
    await this.prisma.issueLink.delete({ where: { id: linkId } });
    return { ok: true };
  }

  // -------------------------------------------------------------- utilidades

  private async validateRefs(projectId: string, dto: UpdateIssueDto, selfId?: string) {
    const memberIds = [dto.assigneeId, dto.reviewerId].filter((x): x is string => !!x);
    if (memberIds.length) {
      const count = await this.prisma.projectMember.count({ where: { projectId, userId: { in: memberIds } } });
      if (count !== new Set(memberIds).size) throw new BadRequestException('El usuario no es miembro del proyecto');
    }
    if (dto.sprintId) {
      const s = await this.prisma.sprint.findUnique({ where: { id: dto.sprintId } });
      if (!s || s.projectId !== projectId) throw new BadRequestException('Sprint inválido');
      if (s.status === 'COMPLETED') throw new BadRequestException('El sprint ya fue completado');
    }
    if (dto.parentId) {
      if (dto.parentId === selfId) throw new BadRequestException('Una incidencia no puede ser su propio padre');
      const p = await this.prisma.issue.findUnique({ where: { id: dto.parentId } });
      if (!p || p.projectId !== projectId) throw new BadRequestException('Incidencia padre inválida');
    }
  }

  private async userNames(ids: (string | null)[]) {
    const clean = [...new Set(ids.filter((x): x is string => !!x))];
    const users = clean.length ? await this.prisma.user.findMany({ where: { id: { in: clean } }, select: { id: true, name: true } }) : [];
    return new Map(users.map((u) => [u.id, u.name]));
  }

  private async sprintNames(ids: (string | null)[]) {
    const clean = [...new Set(ids.filter((x): x is string => !!x))];
    const sprints = clean.length ? await this.prisma.sprint.findMany({ where: { id: { in: clean } }, select: { id: true, name: true } }) : [];
    return new Map(sprints.map((s) => [s.id, s.name]));
  }

  static roleCanManage(role: ProjectRole) {
    return AccessService.atLeast(role, 'SCRUM_MASTER');
  }
}

function sameValue(a: unknown, b: unknown) {
  if (a instanceof Date || b instanceof Date) {
    return (a ? new Date(a as Date).getTime() : null) === (b ? new Date(b as Date).getTime() : null);
  }
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  return (a ?? null) === (b ?? null);
}
