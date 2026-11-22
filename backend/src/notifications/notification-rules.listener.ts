import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Issue } from '@prisma/client';
import { CommentCreatedEvent, Events, IssueCreatedEvent, IssueUpdatedEvent } from '../common/events';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

/**
 * Notificaciones "de sistema" que siempre están activas (no dependen de reglas):
 * - Bug crítico asignado  → push de alta prioridad al responsable.
 * - Code review requerido → push al revisor.
 * - Asignaciones, rechazos en review, comentarios y @menciones.
 */
@Injectable()
export class NotificationRulesListener {
  constructor(
    private notifications: NotificationsService,
    private prisma: PrismaService,
  ) {}

  private data(i: Issue) {
    return { issueId: i.id, projectId: i.projectId, issueKey: i.key };
  }

  private isCriticalBug(i: Issue) {
    return i.type === 'BUG' && i.priority === 'CRITICAL';
  }

  @OnEvent(Events.IssueCreated, { async: true })
  async onCreated({ issue, actor }: IssueCreatedEvent) {
    if (issue.assigneeId && issue.assigneeId !== actor.userId) await this.notifyAssigned(issue);
    if (issue.status === 'CODE_REVIEW' && issue.reviewerId) await this.notifyReview(issue);
  }

  @OnEvent(Events.IssueUpdated, { async: true })
  async onUpdated({ before, issue, changed, actor }: IssueUpdatedEvent) {
    const self = (id: string | null) => !!id && id === actor.userId;

    // Nueva asignación, o un ticket ya asignado que se vuelve bug crítico
    const becameCritical =
      this.isCriticalBug(issue) && !this.isCriticalBug(before) && (changed.includes('priority') || changed.includes('type'));
    if (issue.assigneeId && !self(issue.assigneeId) && (changed.includes('assigneeId') || becameCritical)) {
      await this.notifyAssigned(issue);
    }

    // Code review requerido: entra a CODE_REVIEW con revisor, o se asigna revisor estando en review
    const enteredReview = changed.includes('status') && issue.status === 'CODE_REVIEW';
    const reviewerSet = changed.includes('reviewerId') && issue.status === 'CODE_REVIEW';
    if (issue.reviewerId && (enteredReview || reviewerSet) && !self(issue.reviewerId)) {
      await this.notifyReview(issue);
    }

    // Cambios solicitados en review (regresa a DOING)
    if (changed.includes('status') && before.status === 'CODE_REVIEW' && issue.status === 'DOING' && issue.assigneeId && !self(issue.assigneeId)) {
      await this.notifications.notify([issue.assigneeId], {
        type: 'CHANGES_REQUESTED',
        title: `Cambios solicitados en ${issue.key}`,
        body: issue.title,
        data: this.data(issue),
      });
    }
  }

  @OnEvent(Events.CommentCreated, { async: true })
  async onComment(e: CommentCreatedEvent) {
    const { issue } = e;
    await this.notifications.notify(
      e.mentionedUserIds.filter((id) => id !== e.authorId),
      {
        type: 'MENTION',
        title: `${e.authorName} te mencionó en ${issue.key}`,
        body: e.body.slice(0, 140),
        data: this.data(issue),
      },
    );
    const watchers = [issue.assigneeId, issue.reporterId, issue.reviewerId].filter(
      (id) => id && id !== e.authorId && !e.mentionedUserIds.includes(id),
    );
    await this.notifications.notify(watchers, {
      type: 'COMMENT',
      title: `Nuevo comentario en ${issue.key}`,
      body: `${e.authorName}: ${e.body.slice(0, 120)}`,
      data: this.data(issue),
      push: false,
    });
  }

  private async notifyAssigned(issue: Issue) {
    if (this.isCriticalBug(issue)) {
      await this.notifications.notify([issue.assigneeId], {
        type: 'CRITICAL_BUG_ASSIGNED',
        title: `Bug crítico asignado: ${issue.key}`,
        body: issue.title,
        data: this.data(issue),
        critical: true,
      });
      return;
    }
    await this.notifications.notify([issue.assigneeId], {
      type: 'ISSUE_ASSIGNED',
      title: `Te asignaron ${issue.key}`,
      body: issue.title,
      data: this.data(issue),
    });
  }

  private async notifyReview(issue: Issue) {
    const assignee = issue.assigneeId
      ? await this.prisma.user.findUnique({ where: { id: issue.assigneeId }, select: { name: true } })
      : null;
    await this.notifications.notify([issue.reviewerId], {
      type: 'REVIEW_REQUESTED',
      title: `Code review requerido: ${issue.key}`,
      body: assignee ? `${assignee.name} solicita tu revisión · ${issue.title}` : issue.title,
      data: this.data(issue),
      critical: true,
    });
  }
}
