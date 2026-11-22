import { BadRequestException, Body, Controller, Delete, Get, Injectable, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { AutomationTrigger, Prisma } from '@prisma/client';
import { IsArray, IsBoolean, IsEnum, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AccessService } from '../common/access.service';
import { AuthUser, CurrentUser } from '../common/decorators';
import { IssuesModule } from '../issues/issues.module';
import { PrismaService } from '../prisma/prisma.service';
import { AutomationEngineService } from './automation-engine.service';
import { AutomationTemplatesService } from './automation-templates.service';
import { Action, Condition } from './automation.types';

class RuleDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(120) name!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(500) description?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() enabled?: boolean;
  @ApiProperty({ enum: AutomationTrigger }) @IsEnum(AutomationTrigger) trigger!: AutomationTrigger;
  @ApiProperty({ required: false }) @IsOptional() @IsObject() triggerConfig?: Record<string, unknown>;
  @ApiProperty({ type: [Object] }) @IsArray() conditions!: Condition[];
  @ApiProperty({ type: [Object] }) @IsArray() actions!: Action[];
}

class RulePatchDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MinLength(3) @MaxLength(120) name?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(500) description?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() enabled?: boolean;
  @ApiProperty({ required: false, enum: AutomationTrigger }) @IsOptional() @IsEnum(AutomationTrigger) trigger?: AutomationTrigger;
  @ApiProperty({ required: false }) @IsOptional() @IsObject() triggerConfig?: Record<string, unknown>;
  @ApiProperty({ required: false, type: [Object] }) @IsOptional() @IsArray() conditions?: Condition[];
  @ApiProperty({ required: false, type: [Object] }) @IsOptional() @IsArray() actions?: Action[];
}

class InstallDto {
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) keys!: string[];
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() enabled?: boolean;
}

const CONDITION_FIELDS = ['type', 'priority', 'status', 'assignee', 'reviewer', 'sprint', 'dueDate', 'labels', 'timeInStatusHours', 'dueInHours', 'storyPoints'];
const ACTION_TYPES = ['SET_STATUS', 'ASSIGN', 'ASSIGN_REVIEWER', 'SET_PRIORITY', 'MOVE_TO_ACTIVE_SPRINT', 'ADD_LABEL', 'ADD_COMMENT', 'NOTIFY', 'TRANSITION_PARENT'];

@Injectable()
export class AutomationService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private engine: AutomationEngineService,
    private templates: AutomationTemplatesService,
  ) {}

  private validate(dto: Partial<RuleDto>) {
    for (const c of dto.conditions ?? []) {
      if (!c || !CONDITION_FIELDS.includes((c as Condition).field)) throw new BadRequestException('Condición inválida');
    }
    if (dto.actions !== undefined) {
      if (dto.actions.length === 0) throw new BadRequestException('La regla necesita al menos una acción');
      for (const a of dto.actions) {
        if (!a || !ACTION_TYPES.includes((a as Action).type)) throw new BadRequestException('Acción inválida');
        if (a.type === 'NOTIFY' && (!a.recipients?.length || !a.title)) throw new BadRequestException('La notificación necesita destinatarios y título');
      }
    }
    if (dto.trigger === 'SCHEDULED') {
      const every = Number((dto.triggerConfig as { everyMinutes?: number } | undefined)?.everyMinutes ?? 60);
      if (!Number.isFinite(every) || every < 1) throw new BadRequestException('Frecuencia inválida');
    }
  }

  async list(projectId: string, userId: string) {
    await this.access.membership(projectId, userId);
    const rules = await this.prisma.automationRule.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      include: { createdBy: { select: { id: true, name: true } }, _count: { select: { logs: true } } },
    });
    const success = await this.prisma.automationLog.groupBy({
      by: ['ruleId'],
      where: { ruleId: { in: rules.map((r) => r.id) }, status: 'SUCCESS' },
      _count: true,
    });
    const map = new Map(success.map((s) => [s.ruleId, s._count]));
    return rules.map((r) => ({ ...r, successCount: map.get(r.id) ?? 0 }));
  }

  async create(projectId: string, userId: string, dto: RuleDto) {
    await this.access.membership(projectId, userId, 'SCRUM_MASTER');
    this.validate(dto);
    return this.prisma.automationRule.create({
      data: {
        projectId,
        name: dto.name,
        description: dto.description,
        enabled: dto.enabled ?? true,
        trigger: dto.trigger,
        triggerConfig: (dto.triggerConfig ?? {}) as Prisma.InputJsonValue,
        conditions: dto.conditions as unknown as Prisma.InputJsonValue,
        actions: dto.actions as unknown as Prisma.InputJsonValue,
        createdById: userId,
      },
    });
  }

  private async load(ruleId: string, userId: string, min: 'VIEWER' | 'SCRUM_MASTER' = 'SCRUM_MASTER') {
    const rule = await this.prisma.automationRule.findUnique({ where: { id: ruleId } });
    if (!rule) throw new NotFoundException('Regla no encontrada');
    await this.access.membership(rule.projectId, userId, min);
    return rule;
  }

  async update(ruleId: string, userId: string, dto: RulePatchDto) {
    const rule = await this.load(ruleId, userId);
    this.validate({ ...dto, trigger: dto.trigger ?? rule.trigger, triggerConfig: dto.triggerConfig ?? (rule.triggerConfig as Record<string, unknown>) });
    return this.prisma.automationRule.update({
      where: { id: ruleId },
      data: {
        name: dto.name,
        description: dto.description,
        enabled: dto.enabled,
        trigger: dto.trigger,
        triggerConfig: dto.triggerConfig as Prisma.InputJsonValue | undefined,
        conditions: dto.conditions as unknown as Prisma.InputJsonValue | undefined,
        actions: dto.actions as unknown as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async remove(ruleId: string, userId: string) {
    await this.load(ruleId, userId);
    await this.prisma.automationRule.delete({ where: { id: ruleId } });
    return { ok: true };
  }

  async run(ruleId: string, userId: string) {
    const rule = await this.load(ruleId, userId);
    return this.engine.runNow(rule);
  }

  async install(projectId: string, userId: string, keys: string[], enabled = true) {
    await this.access.membership(projectId, userId, 'SCRUM_MASTER');
    return { created: await this.templates.install(projectId, userId, enabled, keys) };
  }

  async logs(projectId: string, userId: string, ruleId?: string) {
    await this.access.membership(projectId, userId);
    return this.prisma.automationLog.findMany({
      where: { rule: { projectId }, ...(ruleId ? { ruleId } : {}) },
      include: { rule: { select: { id: true, name: true } }, issue: { select: { id: true, key: true, title: true } } },
      orderBy: { executedAt: 'desc' },
      take: 100,
    });
  }
}

@ApiTags('automation')
@ApiBearerAuth()
@Controller()
class AutomationController {
  constructor(
    private automation: AutomationService,
    private templates: AutomationTemplatesService,
  ) {}

  @Get('automation/templates')
  listTemplates() {
    return this.templates.list();
  }

  @Get('projects/:projectId/automation-rules')
  list(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string) {
    return this.automation.list(projectId, u.id);
  }

  @Post('projects/:projectId/automation-rules')
  create(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string, @Body() dto: RuleDto) {
    return this.automation.create(projectId, u.id, dto);
  }

  @Post('projects/:projectId/automation-rules/templates')
  install(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string, @Body() dto: InstallDto) {
    return this.automation.install(projectId, u.id, dto.keys, dto.enabled ?? true);
  }

  @Get('projects/:projectId/automation-logs')
  logs(@CurrentUser() u: AuthUser, @Param('projectId') projectId: string, @Query('ruleId') ruleId?: string) {
    return this.automation.logs(projectId, u.id, ruleId);
  }

  @Patch('automation-rules/:id')
  update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: RulePatchDto) {
    return this.automation.update(id, u.id, dto);
  }

  @Delete('automation-rules/:id')
  remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.automation.remove(id, u.id);
  }

  @Post('automation-rules/:id/run')
  run(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.automation.run(id, u.id);
  }
}

@Module({
  imports: [IssuesModule],
  controllers: [AutomationController],
  providers: [AutomationService, AutomationEngineService, AutomationTemplatesService],
  exports: [AutomationTemplatesService],
})
export class AutomationModule {}
