export enum TaskStatus {
  TODO = 'TODO',
  IN_PROGRESS = 'IN_PROGRESS',
  IN_REVIEW = 'IN_REVIEW',
  CHANGES_REQUESTED = 'CHANGES_REQUESTED',
  DONE = 'DONE',
  CANCELLED = 'CANCELLED'
}

export enum TaskPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT'
}

export enum TaskScope {
  ASSIGNED_TO_ME = 'ASSIGNED_TO_ME',
  CREATED_BY_ME = 'CREATED_BY_ME',
  ALL = 'ALL'
}

export interface AssigneeOption {
  id: number;
  username: string;
  fullName: string;
  jobTitle?: string;
  departmentId?: number;
  departmentName?: string;
}

export interface ExternalLink {
  label: string;
  url: string;
}

export interface FileObjectItem {
  id: number;
  ownerType: string;
  ownerId: number;
  originalFilename: string;
  contentType?: string;
  fileSize: number;
  uploadedBy?: number;
  uploadedByName?: string;
  downloadUrl: string;
  createdAt: string;
}

export interface TaskSubmission {
  id: number;
  taskId: number;
  versionNo: number;
  submittedBy: number;
  submittedByName: string;
  note?: string;
  externalLinks: ExternalLink[];
  files: FileObjectItem[];
  createdAt: string;
}

export interface TaskComment {
  id: number;
  taskId: number;
  authorId: number;
  authorName: string;
  commentType: string;
  content: string;
  createdAt: string;
}

export interface TaskItem {
  id: number;
  code: string;
  title: string;
  description?: string;
  priority: TaskPriority | string;
  taskStatus: TaskStatus | string;
  progressPercent: number;
  creatorId: number;
  creatorName: string;
  assigneeId: number;
  assigneeName: string;
  assigneeJobTitle?: string;
  departmentId?: number;
  departmentName?: string;
  dueDate?: string;
  overdue: boolean;
  submissionCount: number;
  submittedAt?: string;
  completedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDetail {
  task: TaskItem;
  taskAttachments: FileObjectItem[];
  submissions: TaskSubmission[];
  comments: TaskComment[];
}

export interface TaskSummary {
  total: number;
  todo: number;
  inProgress: number;
  inReview: number;
  changesRequested: number;
  done: number;
  overdue: number;
}

export interface TaskSearchParams {
  scope?: string;
  taskStatus?: string;
  priority?: string;
  assigneeId?: number;
  departmentId?: number;
  overdueOnly?: boolean;
  keyword?: string;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  priority?: string;
  assigneeId: number;
  departmentId?: number;
  dueDate?: string | null;
}

export interface UpdateTaskStatusInput {
  taskStatus?: string;
  progressPercent?: number;
  reviewNote?: string;
}
