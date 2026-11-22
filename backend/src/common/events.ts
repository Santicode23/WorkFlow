import { Issue } from '@prisma/client';
import { Actor } from './actor';

/** Eventos de dominio. El motor de automatización y las notificaciones los escuchan. */
export const Events = {
  IssueCreated: 'issue.created',
  IssueUpdated: 'issue.updated',
  CommentCreated: 'comment.created',
  SprintStarted: 'sprint.started',
  SprintCompleted: 'sprint.completed',
  MemberInvited: 'member.invited',
} as const;

export interface IssueCreatedEvent {
  issue: Issue;
  actor: Actor;
}

export interface IssueUpdatedEvent {
  before: Issue;
  issue: Issue;
  /** Campos que cambiaron realmente. */
  changed: (keyof Issue)[];
  actor: Actor;
}

export interface CommentCreatedEvent {
  issue: Issue;
  commentId: string;
  authorId: string;
  authorName: string;
  mentionedUserIds: string[];
  body: string;
}

export interface SprintEvent {
  projectId: string;
  sprintId: string;
  sprintName: string;
  actor: Actor;
}
