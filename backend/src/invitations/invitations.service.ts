import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProjectRole } from '@prisma/client';
import { randomBytes } from 'crypto';
import { AccessService } from '../common/access.service';
import { MailService } from '../infra/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const INVITE_DAYS = 7;
const ROLE_LABEL: Record<ProjectRole, string> = {
  ADMIN: 'Administrador',
  SCRUM_MASTER: 'Scrum Master',
  DEVELOPER: 'Desarrollador',
  VIEWER: 'Observador',
};

@Injectable()
export class InvitationsService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private mail: MailService,
    private config: ConfigService,
    private notifications: NotificationsService,
  ) {}

  async create(projectId: string, inviterId: string, emailRaw: string, role: ProjectRole) {
    const inviter = await this.access.membership(projectId, inviterId, 'SCRUM_MASTER');
    if (role === 'ADMIN' && inviter.role !== 'ADMIN') {
      throw new ForbiddenException('Solo un administrador puede invitar administradores');
    }
    const email = emailRaw.toLowerCase().trim();
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      const member = await this.prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId, userId: existingUser.id } },
      });
      if (member) throw new ConflictException('Esa persona ya es miembro del proyecto');
    }
    // Revoca invitaciones pendientes previas al mismo correo
    await this.prisma.invitation.updateMany({
      where: { projectId, email, status: 'PENDING' },
      data: { status: 'REVOKED' },
    });
    const invitation = await this.prisma.invitation.create({
      data: {
        projectId,
        email,
        role,
        invitedById: inviterId,
        token: randomBytes(24).toString('hex'),
        expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
      },
      include: { project: true, invitedBy: { select: { name: true } } },
    });
    const emailSent = await this.sendEmail(invitation);
    if (existingUser) {
      await this.notifications.notify([existingUser.id], {
        type: 'INVITATION',
        title: `Invitación a ${invitation.project.name}`,
        body: `${invitation.invitedBy.name} te invitó como ${ROLE_LABEL[role]}`,
        data: { projectId, invitationToken: invitation.token },
      });
    }
    return { ...this.publicShape(invitation), emailSent, link: this.link(invitation.token) };
  }

  async list(projectId: string, userId: string) {
    await this.access.membership(projectId, userId, 'SCRUM_MASTER');
    const items = await this.prisma.invitation.findMany({
      where: { projectId, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      include: { invitedBy: { select: { name: true } } },
    });
    return items.map((i) => ({ ...this.publicShape(i), link: this.link(i.token) }));
  }

  async resend(id: string, userId: string) {
    const inv = await this.prisma.invitation.findUnique({
      where: { id },
      include: { project: true, invitedBy: { select: { name: true } } },
    });
    if (!inv || inv.status !== 'PENDING') throw new NotFoundException('Invitación no encontrada');
    await this.access.membership(inv.projectId, userId, 'SCRUM_MASTER');
    const updated = await this.prisma.invitation.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) },
      include: { project: true, invitedBy: { select: { name: true } } },
    });
    return { emailSent: await this.sendEmail(updated) };
  }

  async revoke(id: string, userId: string) {
    const inv = await this.prisma.invitation.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invitación no encontrada');
    await this.access.membership(inv.projectId, userId, 'SCRUM_MASTER');
    await this.prisma.invitation.update({ where: { id }, data: { status: 'REVOKED' } });
    return { ok: true };
  }

  /** Datos públicos para la pantalla "Te invitaron a…". */
  async byToken(token: string) {
    const inv = await this.prisma.invitation.findUnique({
      where: { token },
      include: { project: { select: { id: true, name: true, key: true } }, invitedBy: { select: { name: true } } },
    });
    if (!inv) throw new NotFoundException('Invitación no válida');
    const expired = inv.expiresAt < new Date();
    const userExists = !!(await this.prisma.user.findUnique({ where: { email: inv.email } }));
    return {
      email: inv.email,
      role: inv.role,
      status: expired && inv.status === 'PENDING' ? 'EXPIRED' : inv.status,
      project: inv.project,
      invitedBy: inv.invitedBy.name,
      userExists,
    };
  }

  async accept(token: string, userId: string) {
    const inv = await this.prisma.invitation.findUnique({ where: { token } });
    if (!inv || inv.status !== 'PENDING') throw new BadRequestException('La invitación ya no es válida');
    if (inv.expiresAt < new Date()) {
      await this.prisma.invitation.update({ where: { id: inv.id }, data: { status: 'EXPIRED' } });
      throw new BadRequestException('La invitación expiró');
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.email !== inv.email) {
      throw new ForbiddenException(`Esta invitación es para ${inv.email}`);
    }
    await this.prisma.$transaction([
      this.prisma.projectMember.upsert({
        where: { projectId_userId: { projectId: inv.projectId, userId } },
        create: { projectId: inv.projectId, userId, role: inv.role },
        update: {},
      }),
      this.prisma.invitation.update({ where: { id: inv.id }, data: { status: 'ACCEPTED' } }),
      this.prisma.activityLog.create({
        data: { projectId: inv.projectId, actorId: userId, action: 'member.joined', newValue: user.name },
      }),
    ]);
    return { projectId: inv.projectId };
  }

  private link(token: string) {
    const web = (this.config.get<string>('WEB_URL') ?? 'http://localhost:3000').replace(/\/$/, '');
    return `${web}/invite/${token}`;
  }

  private publicShape(i: { id: string; email: string; role: ProjectRole; status: string; expiresAt: Date; createdAt: Date; invitedBy?: { name: string } }) {
    return {
      id: i.id,
      email: i.email,
      role: i.role,
      status: i.status,
      expiresAt: i.expiresAt,
      createdAt: i.createdAt,
      invitedBy: i.invitedBy?.name,
    };
  }

  private sendEmail(inv: { token: string; email: string; role: ProjectRole; project: { name: string; key: string }; invitedBy: { name: string } }) {
    const html = this.mail.layout(
      `Te invitaron a ${inv.project.name}`,
      `<p><strong>${inv.invitedBy.name}</strong> te invitó a colaborar en el proyecto <strong>${inv.project.name}</strong> (${inv.project.key}) como <strong>${ROLE_LABEL[inv.role]}</strong>.</p><p>La invitación vence en ${INVITE_DAYS} días.</p>`,
      { label: 'Aceptar invitación', url: this.link(inv.token) },
    );
    return this.mail.send(inv.email, `Invitación a ${inv.project.name} · Taskmaster`, html);
  }
}
