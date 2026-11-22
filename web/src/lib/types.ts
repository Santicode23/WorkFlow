export type Role = 'ADMIN' | 'SCRUM_MASTER' | 'DEVELOPER' | 'VIEWER';
export type IssueType = 'EPIC' | 'STORY' | 'TASK' | 'BUG' | 'SUBTASK';
export type IssueStatus = 'TO_DO' | 'DOING' | 'CODE_REVIEW' | 'DONE';
export type Priority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'LOWEST';
export type Methodology = 'SCRUM' | 'KANBAN';
export type SprintStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
}

export interface Member {
  projectId: string;
  userId: string;
  role: Role;
  joinedAt: string;
  user: User;
}

export interface Sprint {
  id: string;
  projectId: string;
  name: string;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status: SprintStatus;
  committedPoints?: number | null;
  completedAt?: string | null;
  totalPoints?: number;
  donePoints?: number;
  _count?: { issues: number };
}

export interface Label {
  id: string;
  name: string;
}

export interface Project {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  methodology: Methodology;
  icon: string;
  leadId: string;
  lead?: User;
  wipLimits?: Partial<Record<IssueStatus, number>> | null;
  myRole: Role;
  members?: Member[];
  labels?: Label[];
  sprints?: Sprint[];
  activeSprint?: { id: string; name: string; endDate?: string | null } | null;
  openIssues?: number;
  _count?: { members: number; issues: number };
  createdAt: string;
}

export interface IssueRef {
  id: string;
  key: string;
  title: string;
  type: IssueType;
  status?: IssueStatus;
}

export interface Issue {
  id: string;
  projectId: string;
  key: string;
  number: number;
  type: IssueType;
  title: string;
  description?: string | null;
  status: IssueStatus;
  priority: Priority;
  storyPoints?: number | null;
  estimateHours?: number | null;
  startDate?: string | null;
  dueDate?: string | null;
  assigneeId?: string | null;
  reviewerId?: string | null;
  reporterId: string;
  parentId?: string | null;
  sprintId?: string | null;
  backlogRank: number;
  labels: string[];
  statusChangedAt: string;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  assignee?: User | null;
  reviewer?: User | null;
  reporter?: User;
  parent?: IssueRef | null;
  sprint?: { id: string; name: string; status: SprintStatus } | null;
  project?: { id: string; key: string; name: string; methodology?: Methodology };
  _count?: { children: number; comments: number; attachments: number };
}

export interface IssueDetail extends Issue {
  children: (Issue & { assignee?: User | null })[];
  linksOut: { id: string; type: LinkType; target: IssueRef }[];
  linksIn: { id: string; type: LinkType; source: IssueRef }[];
  loggedMinutes: number;
  myRole: Role;
}

export type LinkType = 'BLOCKS' | 'RELATES' | 'DUPLICATES';

export interface Comment {
  id: string;
  issueId: string;
  body: string;
  createdAt: string;
  editedAt?: string | null;
  author: User;
}

export interface Attachment {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  url: string | null;
  uploader: User;
}

export interface WorkLog {
  id: string;
  minutes: number;
  date: string;
  note?: string | null;
  user: User;
}

export interface Activity {
  id: string;
  action: string;
  field?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  createdAt: string;
  actor?: User | null;
  issue?: { id: string; key: string; title: string } | null;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  data: { issueId?: string; projectId?: string; issueKey?: string; invitationToken?: string };
  readAt?: string | null;
  createdAt: string;
}

export type Trigger =
  | 'ISSUE_CREATED'
  | 'ISSUE_STATUS_CHANGED'
  | 'ISSUE_ASSIGNED'
  | 'FIELD_CHANGED'
  | 'ALL_SUBTASKS_DONE'
  | 'SCHEDULED'
  | 'SPRINT_STARTED'
  | 'SPRINT_COMPLETED';

export interface Condition {
  field: string;
  op: string;
  value?: unknown;
}

export interface Action {
  type: string;
  [k: string]: unknown;
}

export interface AutomationRule {
  id: string;
  projectId: string;
  name: string;
  description?: string | null;
  enabled: boolean;
  trigger: Trigger;
  triggerConfig: { from?: IssueStatus; to?: IssueStatus; fields?: string[]; everyMinutes?: number; dedupeHours?: number };
  conditions: Condition[];
  actions: Action[];
  templateKey?: string | null;
  lastRunAt?: string | null;
  createdAt: string;
  createdBy?: { id: string; name: string };
  successCount?: number;
  _count?: { logs: number };
}

export interface AutomationLog {
  id: string;
  status: 'SUCCESS' | 'SKIPPED' | 'FAILED';
  message: string;
  executedAt: string;
  rule: { id: string; name: string };
  issue?: { id: string; key: string; title: string } | null;
}

export interface Invitation {
  id: string;
  email: string;
  role: Role;
  status: string;
  expiresAt: string;
  createdAt: string;
  invitedBy?: string;
  link: string;
}
