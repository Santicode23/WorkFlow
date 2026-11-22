import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { AccessService } from '../common/access.service';
import { userActor } from '../common/actor';
import { Events } from '../common/events';
import { userSelect } from '../common/issue-include';
import { RealtimeGateway } from '../infra/realtime.gateway';
import { StorageService } from '../infra/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { IssuesService } from './issues.service';

const MAX_FILE = 10 * 1024 * 1024;

/** Comentarios (@menciones), adjuntos y registro de horas de una incidencia. */
@Injectable()
export class CollabService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private events: EventEmitter2,
    private realtime: RealtimeGateway,
    private storage: StorageService,
    private issues: IssuesService,
  ) {}

  // ------------------------------------------------------------ comentarios

  async comments(issueId: string, userId: string) {
    await this.access.issue(issueId, userId);
    return this.prisma.comment.findMany({
      where: { issueId },
      include: { author: { select: userSelect }, mentions: { include: { user: { select: userSelect } } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Las menciones llegan como ids explícitos (el editor los conoce) y además
   * se detectan en el texto con la forma @[Nombre](userId).
   */
  async addComment(issueId: string, userId: string, body: string, mentionIds: string[] = []) {
    const { issue } = await this.access.issue(issueId, userId, 'DEVELOPER');
    const text = body.trim();
    if (!text) throw new BadRequestException('El comentario está vacío');
    const inline = [...text.matchAll(/@\[[^\]]+\]\(([a-z0-9]+)\)/g)].map((m) => m[1]);
    const candidates = [...new Set([...mentionIds, ...inline])];
    const valid = candidates.length
      ? (await this.prisma.projectMember.findMany({ where: { projectId: issue.projectId, userId: { in: candidates } } })).map((m) => m.userId)
      : [];
    const comment = await this.prisma.comment.create({
      data: { issueId, authorId: userId, body: text, mentions: { create: valid.map((id) => ({ userId: id })) } },
      include: { author: { select: userSelect }, mentions: { include: { user: { select: userSelect } } } },
    });
    this.realtime.toProject(issue.projectId, 'issue.changed', { action: 'commented', issueId });
    this.events.emit(Events.CommentCreated, {
      issue,
      commentId: comment.id,
      authorId: userId,
      authorName: comment.author.name,
      mentionedUserIds: valid,
      body: text.replace(/@\[([^\]]+)\]\([a-z0-9]+\)/g, '@$1'),
    });
    return comment;
  }

  async editComment(commentId: string, userId: string, body: string) {
    const c = await this.prisma.comment.findUnique({ where: { id: commentId } });
    if (!c) throw new NotFoundException('Comentario no encontrado');
    if (c.authorId !== userId) throw new ForbiddenException('Solo el autor puede editarlo');
    return this.prisma.comment.update({
      where: { id: commentId },
      data: { body: body.trim(), editedAt: new Date() },
      include: { author: { select: userSelect } },
    });
  }

  async deleteComment(commentId: string, userId: string) {
    const c = await this.prisma.comment.findUnique({ where: { id: commentId } });
    if (!c) throw new NotFoundException('Comentario no encontrado');
    const { member } = await this.access.issue(c.issueId, userId);
    if (c.authorId !== userId && !AccessService.atLeast(member.role, 'SCRUM_MASTER')) {
      throw new ForbiddenException('No puedes eliminar este comentario');
    }
    await this.prisma.comment.delete({ where: { id: commentId } });
    return { ok: true };
  }

  // --------------------------------------------------------------- adjuntos

  async attachments(issueId: string, userId: string) {
    await this.access.issue(issueId, userId);
    const items = await this.prisma.attachment.findMany({
      where: { issueId },
      include: { uploader: { select: userSelect } },
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(
      items.map(async (a) => ({
        ...a,
        url: await this.storage.signedUrl(a.storageKey).catch(() => null),
      })),
    );
  }

  async upload(issueId: string, userId: string, file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No se recibió ningún archivo');
    if (file.size > MAX_FILE) throw new BadRequestException('El archivo supera los 10 MB');
    const { issue } = await this.access.issue(issueId, userId, 'DEVELOPER');
    const safe = file.originalname.normalize('NFD').replace(/[^\w.\-]/g, '_').slice(-80);
    const key = `${issue.projectId}/${issueId}/${randomUUID()}-${safe}`;
    await this.storage.upload(key, file.buffer, file.mimetype);
    const a = await this.prisma.attachment.create({
      data: { issueId, uploaderId: userId, fileName: file.originalname, mimeType: file.mimetype, size: file.size, storageKey: key },
      include: { uploader: { select: userSelect } },
    });
    await this.prisma.activityLog.create({
      data: { projectId: issue.projectId, issueId, actorId: userId, action: 'attachment.added', newValue: file.originalname },
    });
    this.realtime.toProject(issue.projectId, 'issue.changed', { action: 'attachment', issueId });
    return { ...a, url: await this.storage.signedUrl(key) };
  }

  async download(attachmentId: string, userId: string) {
    const a = await this.prisma.attachment.findUnique({ where: { id: attachmentId } });
    if (!a) throw new NotFoundException('Adjunto no encontrado');
    await this.access.issue(a.issueId, userId);
    return { url: await this.storage.signedUrl(a.storageKey, 300, a.fileName) };
  }

  async deleteAttachment(attachmentId: string, userId: string) {
    const a = await this.prisma.attachment.findUnique({ where: { id: attachmentId } });
    if (!a) throw new NotFoundException('Adjunto no encontrado');
    const { member } = await this.access.issue(a.issueId, userId, 'DEVELOPER');
    if (a.uploaderId !== userId && !AccessService.atLeast(member.role, 'SCRUM_MASTER')) {
      throw new ForbiddenException('No puedes eliminar este adjunto');
    }
    await this.storage.remove(a.storageKey).catch(() => undefined);
    await this.prisma.attachment.delete({ where: { id: attachmentId } });
    return { ok: true };
  }

  // ---------------------------------------------------------- registro horas

  async worklogs(issueId: string, userId: string) {
    await this.access.issue(issueId, userId);
    return this.prisma.workLog.findMany({
      where: { issueId },
      include: { user: { select: userSelect } },
      orderBy: { date: 'desc' },
    });
  }

  async addWorklog(issueId: string, userId: string, minutes: number, date?: string, note?: string) {
    const { issue } = await this.access.issue(issueId, userId, 'DEVELOPER');
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 24 * 60) {
      throw new BadRequestException('El registro debe ser entre 1 minuto y 24 horas');
    }
    const log = await this.prisma.workLog.create({
      data: { issueId, userId, minutes: Math.round(minutes), date: date ? new Date(date) : new Date(), note },
      include: { user: { select: userSelect } },
    });
    await this.prisma.activityLog.create({
      data: { projectId: issue.projectId, issueId, actorId: userId, action: 'worklog.added', field: 'worklog', newValue: String(log.minutes) },
    });
    // Comenzar a registrar horas en una tarea "Por hacer" la mueve a "En curso"
    if (issue.status === 'TO_DO' && issue.assigneeId === userId) {
      await this.issues.applyUpdate(issue, { status: 'DOING' }, userActor(userId));
    }
    this.realtime.toProject(issue.projectId, 'issue.changed', { action: 'worklog', issueId });
    return log;
  }

  async updateWorklog(id: string, userId: string, data: { minutes?: number; note?: string; date?: string }) {
    const log = await this.prisma.workLog.findUnique({ where: { id } });
    if (!log || log.userId !== userId) throw new NotFoundException('Registro no encontrado');
    return this.prisma.workLog.update({
      where: { id },
      data: {
        minutes: data.minutes !== undefined ? Math.round(data.minutes) : undefined,
        note: data.note,
        date: data.date ? new Date(data.date) : undefined,
      },
      include: { user: { select: userSelect } },
    });
  }

  async deleteWorklog(id: string, userId: string) {
    const log = await this.prisma.workLog.findUnique({ where: { id } });
    if (!log || log.userId !== userId) throw new NotFoundException('Registro no encontrado');
    await this.prisma.workLog.delete({ where: { id } });
    return { ok: true };
  }

  /** Mis registros y totales (hoy / semana) para la app móvil. */
  async myWorklogs(userId: string, days = 14) {
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - days);
    const logs = await this.prisma.workLog.findMany({
      where: { userId, date: { gte: since } },
      include: { issue: { select: { id: true, key: true, title: true, projectId: true } } },
      orderBy: { date: 'desc' },
    });
    const startToday = new Date();
    startToday.setHours(0, 0, 0, 0);
    const startWeek = new Date(startToday);
    startWeek.setDate(startWeek.getDate() - ((startWeek.getDay() + 6) % 7)); // lunes
    const sum = (from: Date) => logs.filter((l) => l.date >= from).reduce((a, l) => a + l.minutes, 0);
    const byDay: Record<string, number> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(startToday);
      d.setDate(d.getDate() - i);
      byDay[d.toISOString().slice(0, 10)] = 0;
    }
    for (const l of logs) {
      const k = new Date(l.date).toISOString().slice(0, 10);
      if (k in byDay) byDay[k] += l.minutes;
    }
    return { logs, todayMinutes: sum(startToday), weekMinutes: sum(startWeek), byDay };
  }

  // -------------------------------------------------------------- cronómetro

  async timer(userId: string) {
    return this.prisma.activeTimer.findUnique({
      where: { userId },
      include: { issue: { select: { id: true, key: true, title: true, projectId: true } } },
    });
  }

  async startTimer(issueId: string, userId: string) {
    await this.access.issue(issueId, userId, 'DEVELOPER');
    const current = await this.prisma.activeTimer.findUnique({ where: { userId } });
    if (current && current.issueId !== issueId) await this.stopTimer(userId);
    if (current && current.issueId === issueId) return this.timer(userId);
    await this.prisma.activeTimer.create({ data: { userId, issueId } });
    return this.timer(userId);
  }

  /** Detiene el cronómetro y crea el registro de horas correspondiente. */
  async stopTimer(userId: string, note?: string) {
    const t = await this.prisma.activeTimer.findUnique({ where: { userId } });
    if (!t) return { log: null };
    await this.prisma.activeTimer.delete({ where: { userId } });
    const minutes = Math.max(1, Math.round((Date.now() - t.startedAt.getTime()) / 60_000));
    const log = await this.addWorklog(t.issueId, userId, Math.min(minutes, 24 * 60), t.startedAt.toISOString(), note ?? 'Cronómetro');
    return { log };
  }

  async cancelTimer(userId: string) {
    await this.prisma.activeTimer.deleteMany({ where: { userId } });
    return { ok: true };
  }
}
