import { BadRequestException, Body, Controller, Delete, Get, Injectable, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AccessService } from '../common/access.service';
import { userActor } from '../common/actor';
import { AuthUser, CurrentUser } from '../common/decorators';
import { Events, SprintEvent } from '../common/events';
import { RealtimeGateway } from '../infra/realtime.gateway';
import { IssuesModule } from '../issues/issues.module';
import { IssuesService } from '../issues/issues.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

class SprintDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MinLength(1) @MaxLength(80) name?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(500) goal?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsDateString() startDate?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsDateString() endDate?: string;
}

class CompleteDto {
  @ApiProperty({ description: "'backlog' | 'new' | id de sprint planificado" })
  @IsString()
  moveTo!: string;
}

class StartDto extends SprintDto {}

@Injectable()
export class SprintsService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private issues: IssuesService,
    private realtime: RealtimeGateway,
    private events: EventEmitter2,
    private notifications: NotificationsService,
  ) {}

  async list(projectId: string, userId: string, status?: string) {
    await this.access.membership(projectId, userId);
    const sprints = await this.prisma.sprint.findMany({
      where: { projectId, ...(status ? { status: status as never } : {}) },
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
      include: { _count: { select: { issues: true } } },
    });
    const points = await this.prisma.issue.groupBy({
      by: ['sprintId', 'status'],
      where: { projectId, sprintId: { in: sprints.map((s) => s.id) } },
      _sum: { storyPoints: true },
      _count: true,
    });
    return sprints.map((s) => {
      const rows = points.filter((p) => p.sprintId === s.id);
      const total = rows.reduce((a, r) => a + (r._sum.storyPoints ?? 0), 0);
      const done = rows.filter((r) => r.status === 'DONE').reduce((a, r) => a + (r._sum.storyPoints ?? 0), 0);
      return { ...s, totalPoints: total, donePoints: done };
    });
  }

  async create(projectId: string, userId: string, dto: SprintDto) {
    await this.access.membership(projectId, userId, 'SCRUM_MASTER');
    const project = await this.prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    const count = await this.prisma.sprint.count({ where: { projectId } });
    const sprint = await this.prisma.sprint.create({
      data: {
        projectId,
        name: dto.name ?? `${project.key} Sprint ${count + 1}`,
        goal: dto.goal,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
      },
    });
    this.realtime.toProject(projectId, 'sprint.changed', { sprintId: sprint.id });
    return sprint;
  }

  private async load(sprintId: string, userId: string) {
    const sprint = await this.prisma.sprint.findUnique({ where: { id: sprintId } });
    if (!sprint) throw new NotFoundException('Sprint no encontrado');
    await this.access.membership(sprint.projectId, userId, 'SCRUM_MASTER');
    return sprint;
  }

  async update(sprintId: string, userId: string, dto: SprintDto) {
    const sprint = await this.load(sprintId, userId);
    if (sprint.status === 'COMPLETED') throw new BadRequestException('El sprint ya fue completado');
    const updated = await this.prisma.sprint.update({
      where: { id: sprintId },
      data: {
        name: dto.name,
        goal: dto.goal,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      },
    });
    this.realtime.toProject(sprint.projectId, 'sprint.changed', { sprintId });
    return updated;
  }

  async remove(sprintId: string, userId: string) {
    const sprint = await this.load(sprintId, userId);
    if (sprint.status !== 'PLANNED') throw new BadRequestException('Solo se pueden eliminar sprints planificados');
    await this.prisma.issue.updateMany({ where: { sprintId }, data: { sprintId: null } });
    await this.prisma.sprint.delete({ where: { id: sprintId } });
    this.realtime.toProject(sprint.projectId, 'sprint.changed', { sprintId });
    return { ok: true };
  }

  async start(sprintId: string, userId: string, dto: StartDto) {
    const sprint = await this.load(sprintId, userId);
    if (sprint.status !== 'PLANNED') throw new BadRequestException('El sprint no está planificado');
    const active = await this.prisma.sprint.findFirst({ where: { projectId: sprint.projectId, status: 'ACTIVE' } });
    if (active) throw new BadRequestException(`Ya hay un sprint activo (${active.name}). Complétalo primero.`);
    const issues = await this.prisma.issue.findMany({ where: { sprintId } });
    if (issues.length === 0) throw new BadRequestException('Agrega incidencias al sprint antes de iniciarlo');
    const start = dto.startDate ? new Date(dto.startDate) : new Date();
    const end = dto.endDate ? new Date(dto.endDate) : new Date(start.getTime() + 14 * 86_400_000);
    if (end <= start) throw new BadRequestException('La fecha de fin debe ser posterior al inicio');
    const committed = issues.filter((i) => i.type !== 'SUBTASK').reduce((a, i) => a + (i.storyPoints ?? 0), 0);
    const updated = await this.prisma.sprint.update({
      where: { id: sprintId },
      data: { status: 'ACTIVE', startDate: start, endDate: end, goal: dto.goal ?? sprint.goal, name: dto.name ?? sprint.name, committedPoints: committed },
    });
    await this.prisma.activityLog.create({
      data: { projectId: sprint.projectId, actorId: userId, action: 'sprint.started', newValue: updated.name },
    });
    const members = await this.prisma.projectMember.findMany({ where: { projectId: sprint.projectId } });
    await this.notifications.notify(
      members.map((m) => m.userId).filter((id) => id !== userId),
      { type: 'SPRINT', title: `Inició ${updated.name}`, body: updated.goal ?? 'El sprint está en marcha', data: { projectId: sprint.projectId }, push: false },
    );
    this.realtime.toProject(sprint.projectId, 'sprint.changed', { sprintId });
    this.events.emit(Events.SprintStarted, {
      projectId: sprint.projectId,
      sprintId,
      sprintName: updated.name,
      actor: userActor(userId),
    } satisfies SprintEvent);
    return updated;
  }

  /** Resumen previo al cierre: completadas vs. pendientes. */
  async summary(sprintId: string, userId: string) {
    const sprint = await this.prisma.sprint.findUnique({ where: { id: sprintId } });
    if (!sprint) throw new NotFoundException('Sprint no encontrado');
    await this.access.membership(sprint.projectId, userId);
    const issues = await this.prisma.issue.findMany({ where: { sprintId, type: { not: 'SUBTASK' } } });
    const done = issues.filter((i) => i.status === 'DONE');
    const open = issues.filter((i) => i.status !== 'DONE');
    const planned = await this.prisma.sprint.findMany({ where: { projectId: sprint.projectId, status: 'PLANNED' }, select: { id: true, name: true } });
    return {
      sprint,
      doneCount: done.length,
      openCount: open.length,
      donePoints: done.reduce((a, i) => a + (i.storyPoints ?? 0), 0),
      openPoints: open.reduce((a, i) => a + (i.storyPoints ?? 0), 0),
      plannedSprints: planned,
    };
  }

  async complete(sprintId: string, userId: string, moveTo: string) {
    const sprint = await this.load(sprintId, userId);
    if (sprint.status !== 'ACTIVE') throw new BadRequestException('Solo se puede completar el sprint activo');
    let target: string | null = null;
    if (moveTo === 'new') target = (await this.create(sprint.projectId, userId, {})).id;
    else if (moveTo !== 'backlog') {
      const t = await this.prisma.sprint.findUnique({ where: { id: moveTo } });
      if (!t || t.projectId !== sprint.projectId || t.status !== 'PLANNED') throw new BadRequestException('Sprint destino inválido');
      target = t.id;
    }
    const open = await this.prisma.issue.findMany({ where: { sprintId, status: { not: 'DONE' } } });
    for (const issue of open) await this.issues.applyUpdate(issue, { sprintId: target }, userActor(userId));
    const updated = await this.prisma.sprint.update({
      where: { id: sprintId },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });
    await this.prisma.activityLog.create({
      data: { projectId: sprint.projectId, actorId: userId, action: 'sprint.completed', newValue: updated.name },
    });
    this.realtime.toProject(sprint.projectId, 'sprint.changed', { sprintId });
    this.events.emit(Events.SprintCompleted, {
      projectId: sprint.projectId,
      sprintId,
      sprintName: updated.name,
      actor: userActor(userId),
    } satisfies SprintEvent);
    return { sprint: updated, moved: open.length, movedTo: target ?? 'backlog' };
  }
}

@ApiTags('sprints')
@ApiBearerAuth()
@Controller()
class SprintsController {
  constructor(private sprints: SprintsService) {}

  @Get('projects/:projectId/sprints')
  list(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string, @Query('status') status?: string) {
    return this.sprints.list(projectId, u.id, status);
  }

  @Post('projects/:projectId/sprints')
  create(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string, @Body() dto: SprintDto) {
    return this.sprints.create(projectId, u.id, dto);
  }

  @Patch('sprints/:id')
  update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: SprintDto) {
    return this.sprints.update(id, u.id, dto);
  }

  @Delete('sprints/:id')
  remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.sprints.remove(id, u.id);
  }

  @Post('sprints/:id/start')
  start(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: StartDto) {
    return this.sprints.start(id, u.id, dto);
  }

  @Get('sprints/:id/summary')
  summary(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.sprints.summary(id, u.id);
  }

  @Post('sprints/:id/complete')
  complete(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: CompleteDto) {
    return this.sprints.complete(id, u.id, dto.moveTo);
  }
}

@Module({
  imports: [IssuesModule],
  controllers: [SprintsController],
  providers: [SprintsService],
})
export class SprintsModule {}
