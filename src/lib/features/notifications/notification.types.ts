export enum NotificationType {
  TASK_ASSIGNED = 'TASK_ASSIGNED',
  TASK_SUBMITTED = 'TASK_SUBMITTED',
  TASK_APPROVED = 'TASK_APPROVED',
  TASK_CHANGES_REQUESTED = 'TASK_CHANGES_REQUESTED',
  TASK_COMMENTED = 'TASK_COMMENTED'
}

export interface NotificationItem {
  id: number;
  module: string;
  recipientId: number;
  actorId?: number;
  actorName?: string;
  type: NotificationType | string;
  title: string;
  message: string;
  targetType: string;
  targetId?: number;
  targetUrl?: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}
