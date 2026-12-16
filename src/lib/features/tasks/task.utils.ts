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
