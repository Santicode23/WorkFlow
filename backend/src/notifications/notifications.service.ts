import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { FcmService } from '../infra/fcm.service';
import { RealtimeGateway } from '../infra/realtime.gateway';
import { PrismaService } from '../prisma/prisma.service';

export type NotificationType =
  | 'CRITICAL_BUG_ASSIGNED'
  | 'REVIEW_REQUESTED'
  | 'ISSUE_ASSIGNED'
  | 'MENTION'
  | 'COMMENT'
  | 'CHANGES_REQUESTED'
  | 'DUE_SOON'
  | 'STUCK'
  | 'SPRINT'
  | 'INVITATION'
  | 'AUTOMATION';

export interface NotifyInput {
  type: NotificationType;
  title: string;
  body: string;
  data?: { issueId?: string; projectId?: string; issueKey?: string; [k: string]: string | undefined };
  /** Las críticas usan el canal Android de alta importancia. */
  critical?: boolean;
  /** false = solo in-app (sin push). */
  push?: boolean;
}

/**
 * Punto único para notificar: guarda en BD, emite por WebSocket (web y app
 * abiertas) y envía push FCM (app en segundo plano o cerrada).
 */
@Injectable()
export class NotificationsService {
  private log = new Logger(NotificationsService.name);

  constructor(
    private prisma: PrismaService,
    private realtime: RealtimeGateway,
    private fcm: FcmService,
  ) {}

  async notify(userIds: (string | null | undefined)[], input: NotifyInput) {
    const ids = [...new Set(userIds.filter((x): x is string => !!x))];
    if (ids.length === 0) return;
    const data = Object.fromEntries(
      Object.entries(input.data ?? {}).filter(([, v]) => v !== undefined),
    ) as Record<string, string>;

    for (const userId of ids) {
      const n = await this.prisma.notification.create({
        data: { userId, type: input.type, title: input.title, body: input.body, data: data as Prisma.InputJsonValue },
      });
      this.realtime.toUser(userId, 'notification.new', n);
    }

    if (input.push === false) return;
    const devices = await this.prisma.deviceToken.findMany({ where: { userId: { in: ids } } });
    if (devices.length === 0) return;
    try {
      const invalid = await this.fcm.send(
        devices.map((d) => d.fcmToken),
        {
          title: input.title,
          body: input.body,
          critical: input.critical,
          data: { ...data, type: input.type },
        },
      );
      if (invalid.length) await this.prisma.deviceToken.deleteMany({ where: { fcmToken: { in: invalid } } });
    } catch (e) {
      this.log.error(`Error enviando push: ${(e as Error).message}`);
    }
  }

  list(userId: string, unreadOnly = false, take = 50) {
    return this.prisma.notification.findMany({
      where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId }, data: { readAt: new Date() } });
    return { ok: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  registerDevice(userId: string, fcmToken: string, platform = 'android') {
    return this.prisma.deviceToken.upsert({
      where: { fcmToken },
      create: { userId, fcmToken, platform },
      update: { userId, platform, lastSeenAt: new Date() },
    });
  }

  async removeDevice(userId: string, fcmToken: string) {
    await this.prisma.deviceToken.deleteMany({ where: { userId, fcmToken } });
    return { ok: true };
  }
}
