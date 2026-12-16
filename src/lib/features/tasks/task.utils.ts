import { BADGE_VARIANTS, type BadgeVariant } from '$ui';
import { TaskPriority, TaskStatus } from './task.types';

export function getTaskStatusMeta(status?: string): { label: string; variant: BadgeVariant } {
  switch (status) {
    case TaskStatus.TODO:
      return { label: 'Mới giao', variant: BADGE_VARIANTS.NEUTRAL };
    case TaskStatus.IN_PROGRESS:
      return { label: 'Đang làm', variant: BADGE_VARIANTS.PRIMARY };
    case TaskStatus.IN_REVIEW:
      return { label: 'Chờ duyệt', variant: BADGE_VARIANTS.WARNING };
    case TaskStatus.CHANGES_REQUESTED:
      return { label: 'Cần sửa lại', variant: BADGE_VARIANTS.ERROR };
    case TaskStatus.DONE:
      return { label: 'Hoàn thành', variant: BADGE_VARIANTS.SUCCESS };
    case TaskStatus.CANCELLED:
      return { label: 'Đã hủy', variant: BADGE_VARIANTS.OUTLINE };
    default:
      return { label: status || 'Không rõ', variant: BADGE_VARIANTS.NEUTRAL };
  }
}

export function getTaskPriorityMeta(priority?: string): { label: string; variant: BadgeVariant } {
  switch (priority) {
    case TaskPriority.URGENT:
      return { label: 'Khẩn cấp', variant: BADGE_VARIANTS.ERROR };
    case TaskPriority.HIGH:
      return { label: 'Cao', variant: BADGE_VARIANTS.WARNING };
    case TaskPriority.MEDIUM:
      return { label: 'Trung bình', variant: BADGE_VARIANTS.PRIMARY };
    case TaskPriority.LOW:
      return { label: 'Thấp', variant: BADGE_VARIANTS.NEUTRAL };
    default:
      return { label: priority || 'Trung bình', variant: BADGE_VARIANTS.NEUTRAL };
  }
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getPersonInitials(name?: string): string {
  if (!name) {
    return 'PN';
  }
  const parts = name
    .split(' ')
    .filter((p) => p.length > 0);
  if (parts.length === 0) {
    return 'PN';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getDueCountdown(
  dueDate?: string,
  overdue?: boolean,
  status?: string
): { label: string; tone: 'normal' | 'soon' | 'overdue' | 'done' } {
  if (status === TaskStatus.DONE) {
    return { label: 'Đã hoàn thành', tone: 'done' };
  }
  if (!dueDate) {
    return { label: 'Không đặt hạn', tone: 'normal' };
  }
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) {
    return { label: 'Không rõ hạn', tone: 'normal' };
  }
  const diffMs = due.getTime() - Date.now();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (overdue || diffMs < 0) {
    const lateDays = Math.max(1, Math.abs(Math.floor(diffMs / (1000 * 60 * 60 * 24))));
    return { label: `Quá hạn ${lateDays} ngày`, tone: 'overdue' };
  }
  if (diffDays <= 1) {
    return { label: 'Hết hạn hôm nay', tone: 'soon' };
  }
  if (diffDays <= 3) {
    return { label: `Còn ${diffDays} ngày`, tone: 'soon' };
  }
  return { label: `Còn ${diffDays} ngày`, tone: 'normal' };
}
