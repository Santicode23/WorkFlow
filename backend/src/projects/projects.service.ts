import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AccessService } from '../common/access.service';
import { userSelect } from '../common/issue-include';
import { AutomationTemplatesService } from '../automation/automation-templates.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto, UpdateProjectDto } from './projects.dto';

@Injectable()
export class ProjectsService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private templates: AutomationTemplatesService,
  ) {}

  async list(userId: string) {
    const memberships = await this.prisma.projectMember.findMany({
      where: { userId, project: { archivedAt: null } },
      include: {
        project: {
          include: {
            lead: { select: userSelect },
            _count: { select: { members: true, issues: true } },
            sprints: { where: { status: 'ACTIVE' }, select: { id: true, name: true, endDate: true } },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });
    const ids = memberships.map((m) => m.projectId);
    const open = await this.prisma.issue.groupBy({
      by: ['projectId'],
      where: { projectId: { in: ids }, status: { not: 'DONE' } },
      _count: true,
    });
    const openMap = new Map(open.map((o) => [o.projectId, o._count]));
    return memberships.map((m) => ({
      ...m.project,
      myRole: m.role,
      activeSprint: m.project.sprints[0] ?? null,
      openIssues: openMap.get(m.projectId) ?? 0,
    }));
  }

  /** Genera una clave a partir del nombre ("Workflow App" → "WA") evitando duplicados. */
  private async uniqueKey(name: string, wanted?: string) {
    if (wanted) {
      if (await this.prisma.project.findUnique({ where: { key: wanted } })) {
        throw new ConflictException(`La clave ${wanted} ya está en uso`);
      }
      return wanted;
    }
    const words = name
      .normalize('NFD')
      .replace(/[^A-Za-z0-9 ]/g, '')
      .toUpperCase()
      .split(/\s+/)
      .filter(Boolean);
    let base = words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 4) : (words[0] ?? 'PR').slice(0, 3);
    if (base.length < 2) base = (base + 'PR').slice(0, 2);
    let key = base;
    let n = 1;
    while (await this.prisma.project.findUnique({ where: { key } })) key = `${base}${++n}`;
    return key;
  }

  async create(userId: string, dto: CreateProjectDto) {
    const key = await this.uniqueKey(dto.name, dto.key);
    const template = dto.template ?? (dto.methodology === 'SCRUM' ? 'scrum-software' : 'kanban');
    const project = await this.prisma.project.create({
      data: {
        name: dto.name.trim(),
        key,
        description: dto.description,
        methodology: dto.methodology,
        icon: dto.icon ?? 'layers',
        leadId: userId,
        wipLimits: dto.methodology === 'KANBAN' ? { DOING: 5, CODE_REVIEW: 3 } : undefined,
        members: { create: { userId, role: 'ADMIN' } },
        sprints: dto.methodology === 'SCRUM' ? { create: { name: `${key} Sprint 1` } } : undefined,
        labels: { create: ['frontend', 'backend', 'mobile', 'ux'].map((name) => ({ name })) },
      },
    });
    await this.prisma.activityLog.create({
      data: { projectId: project.id, actorId: userId, action: 'project.created', newValue: project.name },
    });
    if (template !== 'blank') {
      // Plantilla: instala las reglas de automatización sugeridas (desactivadas)
      await this.templates.install(project.id, userId, false);
    }
    return { ...project, myRole: 'ADMIN' as const };
  }

  async get(projectId: string, userId: string) {
    const member = await this.access.membership(projectId, userId);
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      include: {
        lead: { select: userSelect },
        members: { include: { user: { select: userSelect } }, orderBy: { joinedAt: 'asc' } },
        labels: { orderBy: { name: 'asc' } },
        sprints: { where: { status: { not: 'COMPLETED' } }, orderBy: { createdAt: 'asc' } },
      },
    });
    return { ...project, myRole: member.role };
  }

  async update(projectId: string, userId: string, dto: UpdateProjectDto) {
    await this.access.membership(projectId, userId, 'SCRUM_MASTER');
    const { template: _t, key, ...rest } = dto;
    void _t;
    if (key) {
      const current = await this.prisma.project.findUniqueOrThrow({ where: { id: projectId } });
      if (key !== current.key) throw new BadRequestException('La clave del proyecto no se puede cambiar');
    }
    if (rest.leadId) await this.access.membership(projectId, rest.leadId);
    return this.prisma.project.update({
      where: { id: projectId },
      data: { ...rest, wipLimits: rest.wipLimits as Prisma.InputJsonValue | undefined },
    });
  }

  async archive(projectId: string, userId: string) {
    await this.access.membership(projectId, userId, 'ADMIN');
    await this.prisma.project.update({ where: { id: projectId }, data: { archivedAt: new Date() } });
    return { ok: true };
  }

  async remove(projectId: string, userId: string) {
    await this.access.membership(projectId, userId, 'ADMIN');
    await this.prisma.project.delete({ where: { id: projectId } });
    return { ok: true };
  }

  async members(projectId: string, userId: string) {
    await this.access.membership(projectId, userId);
    return this.prisma.projectMember.findMany({
      where: { projectId },
      include: { user: { select: userSelect } },
      orderBy: { joinedAt: 'asc' },
    });
  }

  private async ensureNotLastAdmin(projectId: string, targetUserId: string) {
    const target = await this.access.membership(projectId, targetUserId);
    if (target.role !== 'ADMIN') return;
    const admins = await this.prisma.projectMember.count({ where: { projectId, role: 'ADMIN' } });
    if (admins <= 1) throw new BadRequestException('El proyecto debe conservar al menos un administrador');
  }

  async updateMember(projectId: string, userId: string, targetUserId: string, role: Prisma.ProjectMemberUpdateInput['role']) {
    await this.access.membership(projectId, userId, 'ADMIN');
    if (role !== 'ADMIN') await this.ensureNotLastAdmin(projectId, targetUserId);
    return this.prisma.projectMember.update({
      where: { projectId_userId: { projectId, userId: targetUserId } },
      data: { role },
      include: { user: { select: userSelect } },
    });
  }

  async removeMember(projectId: string, userId: string, targetUserId: string) {
    // Un usuario puede salir por sí mismo; quitar a otros requiere ADMIN
    await this.access.membership(projectId, userId, targetUserId === userId ? 'VIEWER' : 'ADMIN');
    await this.ensureNotLastAdmin(projectId, targetUserId);
    await this.prisma.$transaction([
      this.prisma.issue.updateMany({ where: { projectId, assigneeId: targetUserId, status: { not: 'DONE' } }, data: { assigneeId: null } }),
      this.prisma.issue.updateMany({ where: { projectId, reviewerId: targetUserId, status: { not: 'DONE' } }, data: { reviewerId: null } }),
      this.prisma.projectMember.delete({ where: { projectId_userId: { projectId, userId: targetUserId } } }),
    ]);
    return { ok: true };
  }

  async labels(projectId: string, userId: string) {
    await this.access.membership(projectId, userId);
    return this.prisma.label.findMany({ where: { projectId }, orderBy: { name: 'asc' } });
  }

  async addLabel(projectId: string, userId: string, name: string) {
    await this.access.membership(projectId, userId, 'DEVELOPER');
    return this.prisma.label.upsert({
      where: { projectId_name: { projectId, name: name.trim().toLowerCase() } },
      create: { projectId, name: name.trim().toLowerCase() },
      update: {},
    });
  }

  async removeLabel(projectId: string, userId: string, labelId: string) {
    await this.access.membership(projectId, userId, 'SCRUM_MASTER');
    await this.prisma.label.deleteMany({ where: { id: labelId, projectId } });
    return { ok: true };
  }

  async activity(projectId: string, userId: string, take = 50) {
    await this.access.membership(projectId, userId);
    return this.prisma.activityLog.findMany({
      where: { projectId },
      include: { actor: { select: userSelect }, issue: { select: { id: true, key: true, title: true } } },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }
}
