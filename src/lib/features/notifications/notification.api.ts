import { apiClient, ENDPOINTS } from '$core/api';
import type { NotificationItem } from './notification.types';

export async function getMyNotifications(): Promise<NotificationItem[]> {
  const data = await apiClient.getData<NotificationItem[]>(ENDPOINTS.TICKET.NOTIFICATIONS);
  return data || [];
}

export async function getUnreadNotificationCount(): Promise<number> {
  const count = await apiClient.getData<number>(ENDPOINTS.TICKET.NOTIFICATIONS_UNREAD_COUNT);
  return count || 0;
}

export async function markNotificationRead(id: number): Promise<void> {
  await apiClient.patch(ENDPOINTS.TICKET.NOTIFICATION_READ(id));
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiClient.patch(ENDPOINTS.TICKET.NOTIFICATIONS_READ_ALL);
}
