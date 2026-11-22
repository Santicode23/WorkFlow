import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ProjectRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const RANK: Record<ProjectRole, number> = {
  VIEWER: 1,
  DEVELOPER: 2,
  SCRUM_MASTER: 3,
  ADMIN: 4,
};

/** Centraliza la autorización por rol dentro de un proyecto. */
@Injectable()
export class AccessService {
  constructor(private prisma: PrismaService) {}

  async membership(projectId: string, userId: string, minRole: ProjectRole = 'VIEWER') {
    const m = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });
    if (!m) throw new NotFoundException('Proyecto no encontrado');
    if (RANK[m.role] < RANK[minRole]) {
      throw new ForbiddenException('No tienes permisos suficientes en este proyecto');
    }
    return m;
  }

  /** Carga una incidencia validando que el usuario pertenece a su proyecto. */
  async issue(issueId: string, userId: string, minRole: ProjectRole = 'VIEWER') {
    const issue = await this.prisma.issue.findUnique({ where: { id: issueId } });
    if (!issue) throw new NotFoundException('Incidencia no encontrada');
    const member = await this.membership(issue.projectId, userId, minRole);
    return { issue, member };
  }

  static atLeast(role: ProjectRole, min: ProjectRole) {
    return RANK[role] >= RANK[min];
  }
}
