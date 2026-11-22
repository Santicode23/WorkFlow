import { Controller, Get, Injectable, Module, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IssueStatus } from '@prisma/client';
import { AccessService } from '../common/access.service';
import { AuthUser, CurrentUser } from '../common/decorators';
import { userSelect } from '../common/issue-include';
import { PrismaService } from '../prisma/prisma.service';

const DAY = 86_400_000;
const STATUSES: IssueStatus[] = ['TO_DO', 'DOING', 'CODE_REVIEW', 'DONE'];

const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const endOfDay = (d: Date) => new Date(startOfDay(d).getTime() + DAY - 1);
const dayKey = (d: Date) => {
  const x = startOfDay(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/** Gráficas de rendimiento del módulo web (Scrum Master). */
@Injectable()
export class ReportsService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
  ) {}

  /** Burndown: story points restantes por día vs. línea ideal. */
  async burndown(projectId: string, userId: string, sprintId?: string) {
    await this.access.membership(projectId, userId);
    const sprint = sprintId
      ? await this.prisma.sprint.findFirst({ where: { id: sprintId, projectId } })
      : (await this.prisma.sprint.findFirst({ where: { projectId, status: 'ACTIVE' } })) ??
        (await this.prisma.sprint.findFirst({ where: { projectId, status: 'COMPLETED' }, orderBy: { completedAt: 'desc' } }));
    if (!sprint || !sprint.startDate || !sprint.endDate) return { sprint, days: [] };

    const inSprint = await this.prisma.issue.findMany({ where: { sprintId: sprint.id, type: { not: 'SUBTASK' } } });
    // Incidencias que salieron del sprint al cerrarlo (quedaron pendientes)
    const movedOut = await this.prisma.activityLog.findMany({
      where: { projectId, field: 'sprint', oldValue: sprint.name, createdAt: { gte: sprint.startDate } },
      select: { issueId: true },
    });
    const outIds = movedOut.map((m) => m.issueId).filter((x): x is string => !!x && !inSprint.some((i) => i.id === x));
    const outIssues = outIds.length ? await this.prisma.issue.findMany({ where: { id: { in: outIds }, type: { not: 'SUBTASK' } } }) : [];
    const all = [...inSprint, ...outIssues];

    const total = sprint.committedPoints ?? all.reduce((a, i) => a + (i.storyPoints ?? 0), 0);
    const start = startOfDay(sprint.startDate);
    const end = startOfDay(sprint.endDate);
    const nDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY));
    const today = new Date();
    const days: { date: string; ideal: number; remaining: number | null; completed: number | null }[] = [];
    for (let d = 0; d <= nDays; d++) {
      const day = new Date(start.getTime() + d * DAY);
      const eod = endOfDay(day);
      const future = day > today;
      const isOut = (id: string) => outIds.includes(id);
      const remaining = all
        .filter((i) => isOut(i.id) || !i.resolvedAt || i.resolvedAt > eod)
        .reduce((a, i) => a + (i.storyPoints ?? 0), 0);
      days.push({
        date: dayKey(day),
        ideal: Math.round((total - (total * d) / nDays) * 10) / 10,
        remaining: future ? null : remaining,
        completed: future ? null : Math.max(0, total - remaining),
      });
    }
    return { sprint, total, days };
  }

  /** Velocidad: comprometido vs. completado en los últimos sprints. */
  async velocity(projectId: string, userId: string, limit = 6) {
    await this.access.membership(projectId, userId);
    const sprints = await this.prisma.sprint.findMany({
      where: { projectId, status: { in: ['COMPLETED', 'ACTIVE'] } },
      orderBy: [{ startDate: 'desc' }],
      take: limit,
    });
    const rows = await Promise.all(
      sprints.reverse().map(async (s) => {
        const done = await this.prisma.issue.aggregate({
          where: { sprintId: s.id, status: 'DONE', type: { not: 'SUBTASK' } },
          _sum: { storyPoints: true },
        });
        return {
          sprintId: s.id,
          name: s.name,
          status: s.status,
          committed: s.committedPoints ?? 0,
          completed: done._sum.storyPoints ?? 0,
        };
      }),
    );
    const completed = rows.filter((r) => r.status === 'COMPLETED');
    const average = completed.length ? Math.round(completed.reduce((a, r) => a + r.completed, 0) / completed.length) : 0;
    return { sprints: rows, average };
  }

  /** Diagrama de flujo acumulado: incidencias por estado al final de cada día. */
  async cumulativeFlow(projectId: string, userId: string, from?: string, to?: string) {
    await this.access.membership(projectId, userId);
    const end = to ? new Date(to) : new Date();
    const start = from ? new Date(from) : new Date(end.getTime() - 29 * DAY);
    const issues = await this.prisma.issue.findMany({
      where: { projectId, type: { notIn: ['EPIC', 'SUBTASK'] }, createdAt: { lte: endOfDay(end) } },
      select: { id: true, createdAt: true, status: true },
    });
    const changes = await this.prisma.activityLog.findMany({
      where: { projectId, field: 'status', issueId: { in: issues.map((i) => i.id) } },
      select: { issueId: true, newValue: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    const timeline = new Map<string, { at: Date; status: IssueStatus }[]>();
    for (const c of changes) {
      if (!c.issueId) continue;
      const arr = timeline.get(c.issueId) ?? [];
      arr.push({ at: c.createdAt, status: c.newValue as IssueStatus });
      timeline.set(c.issueId, arr);
    }
    const days = [];
    for (let t = startOfDay(start).getTime(); t <= startOfDay(end).getTime(); t += DAY) {
      const eod = endOfDay(new Date(t));
      const counts: Record<IssueStatus, number> = { TO_DO: 0, DOING: 0, CODE_REVIEW: 0, DONE: 0 };
      for (const i of issues) {
        if (i.createdAt > eod) continue;
        const tl = timeline.get(i.id);
        let status: IssueStatus = 'TO_DO';
        if (tl?.length) {
          for (const step of tl) if (step.at <= eod) status = step.status;
        } else status = i.status;
        counts[status]++;
      }
      days.push({ date: dayKey(new Date(t)), ...counts });
    }
    return { days };
  }

  /** Distribución por estado, prioridad y tipo. */
  async distribution(projectId: string, userId: string, sprintId?: string) {
    await this.access.membership(projectId, userId);
    const where = { projectId, type: { not: 'EPIC' as const }, ...(sprintId ? { sprintId } : {}) };
    const [byStatus, byPriority, byType] = await Promise.all([
      this.prisma.issue.groupBy({ by: ['status'], where, _count: true }),
      this.prisma.issue.groupBy({ by: ['priority'], where: { ...where, status: { not: 'DONE' } }, _count: true }),
      this.prisma.issue.groupBy({ by: ['type'], where, _count: true }),
    ]);
    return {
      byStatus: byStatus.map((r) => ({ key: r.status, count: r._count })),
      byPriority: byPriority.map((r) => ({ key: r.priority, count: r._count })),
      byType: byType.map((r) => ({ key: r.type, count: r._count })),
    };
  }

  /** Horas registradas y estimadas por desarrollador. */
  async workload(projectId: string, userId: string, from?: string, to?: string, sprintId?: string) {
    await this.access.membership(projectId, userId);
    const end = to ? endOfDay(new Date(to)) : new Date();
    const start = from ? startOfDay(new Date(from)) : new Date(end.getTime() - 13 * DAY);
    const members = await this.prisma.projectMember.findMany({
      where: { projectId },
      include: { user: { select: userSelect } },
    });
    const logs = await this.prisma.workLog.groupBy({
      by: ['userId'],
      where: { issue: { projectId, ...(sprintId ? { sprintId } : {}) }, ...(sprintId ? {} : { date: { gte: start, lte: end } }) },
      _sum: { minutes: true },
    });
    const est = await this.prisma.issue.groupBy({
      by: ['assigneeId'],
      where: { projectId, ...(sprintId ? { sprintId } : { OR: [{ status: { not: 'DONE' } }, { resolvedAt: { gte: start } }] }) },
      _sum: { estimateHours: true, storyPoints: true },
      _count: true,
    });
    const open = await this.prisma.issue.groupBy({
      by: ['assigneeId', 'status'],
      where: { projectId, status: { not: 'DONE' } },
      _count: true,
    });
    const logMap = new Map(logs.map((l) => [l.userId, l._sum.minutes ?? 0]));
    const estMap = new Map(est.map((e) => [e.assigneeId, e]));
    return {
      from: start,
      to: end,
      users: members
        .filter((m) => m.role !== 'VIEWER')
        .map((m) => ({
          user: m.user,
          role: m.role,
          loggedHours: Math.round(((logMap.get(m.userId) ?? 0) / 60) * 10) / 10,
          estimatedHours: estMap.get(m.userId)?._sum.estimateHours ?? 0,
          storyPoints: estMap.get(m.userId)?._sum.storyPoints ?? 0,
          openByStatus: Object.fromEntries(
            STATUSES.filter((s) => s !== 'DONE').map((s) => [
              s,
              open.find((o) => o.assigneeId === m.userId && o.status === s)?._count ?? 0,
            ]),
          ),
        })),
    };
  }

  /** Tiempo de ciclo (En curso → Hecho) y revisiones más antiguas. */
  async cycleTime(projectId: string, userId: string, days = 30) {
    await this.access.membership(projectId, userId);
    const since = new Date(Date.now() - days * DAY);
    const resolved = await this.prisma.issue.findMany({
      where: { projectId, status: 'DONE', resolvedAt: { gte: since }, type: { notIn: ['EPIC'] } },
      select: { id: true, key: true, title: true, type: true, resolvedAt: true, createdAt: true },
    });
    const starts = await this.prisma.activityLog.findMany({
      where: { issueId: { in: resolved.map((r) => r.id) }, field: 'status', newValue: 'DOING' },
      orderBy: { createdAt: 'asc' },
      select: { issueId: true, createdAt: true },
    });
    const firstDoing = new Map<string, Date>();
    for (const s of starts) if (s.issueId && !firstDoing.has(s.issueId)) firstDoing.set(s.issueId, s.createdAt);
    const items = resolved
      .map((r) => {
        const begin = firstDoing.get(r.id) ?? r.createdAt;
        return { ...r, hours: Math.max(0, (r.resolvedAt!.getTime() - begin.getTime()) / 3_600_000) };
      })
      .sort((a, b) => a.resolvedAt!.getTime() - b.resolvedAt!.getTime());
    const avg = items.length ? items.reduce((a, i) => a + i.hours, 0) / items.length : 0;
    const inReview = await this.prisma.issue.findMany({
      where: { projectId, status: 'CODE_REVIEW' },
      include: { reviewer: { select: userSelect }, assignee: { select: userSelect } },
      orderBy: { statusChangedAt: 'asc' },
      take: 5,
    });
    return {
      averageHours: Math.round(avg * 10) / 10,
      items: items.map((i) => ({ key: i.key, title: i.title, type: i.type, resolvedAt: i.resolvedAt, hours: Math.round(i.hours * 10) / 10 })),
      oldestInReview: inReview.map((i) => ({
        id: i.id,
        key: i.key,
        title: i.title,
        reviewer: i.reviewer,
        assignee: i.assignee,
        hoursInReview: Math.round(((Date.now() - i.statusChangedAt.getTime()) / 3_600_000) * 10) / 10,
      })),
    };
  }

  /** KPIs del dashboard del proyecto. */
  async dashboard(projectId: string, userId: string) {
    await this.access.membership(projectId, userId);
    const now = new Date();
    const weekStart = startOfDay(new Date(now.getTime() - ((now.getDay() + 6) % 7) * DAY));
    const active = await this.prisma.sprint.findFirst({ where: { projectId, status: 'ACTIVE' } });
    const [sprintIssues, criticalBugs, overdue, weekLogs, openTotal, myOpen, inReview, recent] = await Promise.all([
      active
        ? this.prisma.issue.findMany({ where: { sprintId: active.id, type: { not: 'SUBTASK' } }, select: { status: true, storyPoints: true } })
        : Promise.resolve([] as { status: IssueStatus; storyPoints: number | null }[]),
      this.prisma.issue.findMany({
        where: { projectId, type: 'BUG', priority: 'CRITICAL', status: { not: 'DONE' } },
        include: { assignee: { select: userSelect } },
        take: 5,
      }),
      this.prisma.issue.count({ where: { projectId, status: { not: 'DONE' }, dueDate: { lt: now } } }),
      this.prisma.workLog.aggregate({ where: { issue: { projectId }, date: { gte: weekStart } }, _sum: { minutes: true } }),
      this.prisma.issue.count({ where: { projectId, status: { not: 'DONE' }, type: { not: 'EPIC' } } }),
      this.prisma.issue.count({ where: { projectId, assigneeId: userId, status: { not: 'DONE' } } }),
      this.prisma.issue.count({ where: { projectId, status: 'CODE_REVIEW' } }),
      this.prisma.activityLog.findMany({
        where: { projectId },
        include: { actor: { select: userSelect }, issue: { select: { id: true, key: true, title: true } } },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
    ]);
    const totalPts = sprintIssues.reduce((a, i) => a + (i.storyPoints ?? 0), 0);
    const donePts = sprintIssues.filter((i) => i.status === 'DONE').reduce((a, i) => a + (i.storyPoints ?? 0), 0);
    const daysLeft = active?.endDate ? Math.max(0, Math.ceil((active.endDate.getTime() - now.getTime()) / DAY)) : null;
    return {
      activeSprint: active
        ? {
            ...active,
            totalPoints: totalPts,
            donePoints: donePts,
            percent: totalPts ? Math.round((donePts / totalPts) * 100) : 0,
            issueCount: sprintIssues.length,
            doneCount: sprintIssues.filter((i) => i.status === 'DONE').length,
            daysLeft,
          }
        : null,
      criticalBugs,
      criticalBugCount: criticalBugs.length,
      overdue,
      weekHours: Math.round(((weekLogs._sum.minutes ?? 0) / 60) * 10) / 10,
      openTotal,
      myOpen,
      inReview,
      recent,
    };
  }
}

@ApiTags('reports')
@ApiBearerAuth()
@Controller('projects/:projectId/reports')
class ReportsController {
  constructor(private reports: ReportsService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() u: AuthUser, @Param('projectId') p: string) {
    return this.reports.dashboard(p, u.id);
  }

  @Get('burndown')
  burndown(@CurrentUser() u: AuthUser, @Param('projectId') p: string, @Query('sprintId') sprintId?: string) {
    return this.reports.burndown(p, u.id, sprintId);
  }

  @Get('velocity')
  velocity(@CurrentUser() u: AuthUser, @Param('projectId') p: string) {
    return this.reports.velocity(p, u.id);
  }

  @Get('cumulative-flow')
  cfd(@CurrentUser() u: AuthUser, @Param('projectId') p: string, @Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.cumulativeFlow(p, u.id, from, to);
  }

  @Get('distribution')
  distribution(@CurrentUser() u: AuthUser, @Param('projectId') p: string, @Query('sprintId') sprintId?: string) {
    return this.reports.distribution(p, u.id, sprintId);
  }

  @Get('workload')
  workload(
    @CurrentUser() u: AuthUser,
    @Param('projectId') p: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('sprintId') sprintId?: string,
  ) {
    return this.reports.workload(p, u.id, from, to, sprintId);
  }

  @Get('cycle-time')
  cycle(@CurrentUser() u: AuthUser, @Param('projectId') p: string, @Query('days') days?: string) {
    return this.reports.cycleTime(p, u.id, days ? Number(days) : 30);
  }
}

@Module({ controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
