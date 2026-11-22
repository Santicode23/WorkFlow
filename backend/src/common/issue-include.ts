import { Prisma } from '@prisma/client';

export const userSelect = { id: true, name: true, email: true, avatarUrl: true } satisfies Prisma.UserSelect;

/** Relaciones que se devuelven con cada incidencia en listas y tableros. */
export const issueListInclude = {
  assignee: { select: userSelect },
  reviewer: { select: userSelect },
  reporter: { select: userSelect },
  parent: { select: { id: true, key: true, title: true, type: true } },
  sprint: { select: { id: true, name: true, status: true } },
  _count: { select: { children: true, comments: true, attachments: true } },
} satisfies Prisma.IssueInclude;
