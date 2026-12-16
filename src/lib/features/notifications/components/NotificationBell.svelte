<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { toast } from '$ui';
  import { authStore } from '$core/stores';
  import { DateHelper } from '$core/utils';
  import {
    getMyNotifications,
    getUnreadNotificationCount,
    markAllNotificationsRead,
    markNotificationRead
  } from '../notification.api';
  import { NotificationType, type NotificationItem } from '../notification.types';

  let open = $state(false);
  let loading = $state(false);
  let unreadCount = $state(0);
  let items = $state<NotificationItem[]>([]);
  let hasInitialToastShown = $state(false);
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let containerEl: HTMLDivElement | undefined = $state();

  let unreadBadgeLabel = $derived.by(() => {
    if (unreadCount > 99) {
      return '99+';
    }
    return String(unreadCount);
  });

  async function refreshUnread(showAlertIfNew = false) {
    if (!authStore.isAuthenticated) {
      return;
    }
    try {
      const prevCount = unreadCount;
      const count = await getUnreadNotificationCount();
      unreadCount = count;

      if (!hasInitialToastShown && count > 0) {
        hasInitialToastShown = true;
        toast.info(`Bạn có ${count} thông báo mới chưa đọc!`);
      } else if (showAlertIfNew && count > prevCount) {
        const diff = count - prevCount;
        toast.info(`Bạn vừa nhận được ${diff} thông báo mới!`);
        if (open) {
          await loadNotifications();
        }
      }
    } catch {
      // Quietly ignore transient network hiccups during background poll
    }
  }

  async function loadNotifications() {
    if (!authStore.isAuthenticated) {
      return;
    }
    loading = true;
    try {
      items = await getMyNotifications();
      unreadCount = items.filter((n) => !n.isRead).length;
    } catch {
      // Ignore error
    } finally {
      loading = false;
    }
  }

  async function toggleDropdown() {
    open = !open;
    if (open) {
      await loadNotifications();
    }
  }

  async function handleSelectNotification(item: NotificationItem) {
    open = false;
    if (!item.isRead) {
      try {
        await markNotificationRead(item.id);
        items = items.map((n) => {
          if (n.id === item.id) {
            return { ...n, isRead: true };
          }
          return n;
        });
        unreadCount = Math.max(0, unreadCount - 1);
      } catch {
        // Ignore
      }
    }
    if (item.targetUrl) {
      goto(item.targetUrl);
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead();
      items = items.map((n) => ({ ...n, isRead: true }));
      unreadCount = 0;
      toast.success('Đã đánh dấu tất cả thông báo là đã đọc.');
    } catch {
      toast.error('Không thể cập nhật trạng thái thông báo.');
    }
  }

  function getTypeBadgeLabel(type: string): string {
    switch (type) {
      case NotificationType.TASK_ASSIGNED:
        return 'Việc mới';
      case NotificationType.TASK_SUBMITTED:
        return 'Nộp kết quả';
      case NotificationType.TASK_APPROVED:
        return 'Đã duyệt';
      case NotificationType.TASK_CHANGES_REQUESTED:
        return 'Cần sửa';
      case NotificationType.TASK_COMMENTED:
        return 'Bình luận';
      default:
        return 'Thông báo';
    }
  }

  function handleWindowClick(e: MouseEvent) {
    if (open && containerEl && !containerEl.contains(e.target as Node)) {
      open = false;
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      refreshUnread(true);
    }
  }

  onMount(() => {
    refreshUnread(false);
    pollTimer = setInterval(() => {
      refreshUnread(true);
    }, 20000);
    window.addEventListener('click', handleWindowClick);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  });

  onDestroy(() => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('click', handleWindowClick);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  });
</script>

<div class="notif-wrap" bind:this={containerEl}>
  <button
    type="button"
    class="notif-trigger"
    class:has-unread={unreadCount > 0}
    onclick={toggleDropdown}
    aria-label="Thông báo"
    title="Thông báo công việc"
  >
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
    </svg>
    {#if unreadCount > 0}
      <span class="notif-badge">{unreadBadgeLabel}</span>
    {/if}
  </button>

  {#if open}
    <div class="notif-dropdown">
      <div class="notif-head">
        <span class="notif-head-title">Thông báo ({unreadCount} chưa đọc)</span>
        {#if unreadCount > 0}
          <button type="button" class="notif-mark-all" onclick={handleMarkAllRead}>
            Đọc tất cả
          </button>
        {/if}
      </div>

      <div class="notif-list">
        {#if loading}
          <div class="notif-empty">Đang tải thông báo...</div>
        {:else if items.length === 0}
          <div class="notif-empty">Chưa có thông báo nào.</div>
        {:else}
          {#each items as item (item.id)}
            <button
              type="button"
              class="notif-item"
              class:is-unread={!item.isRead}
              onclick={() => handleSelectNotification(item)}
            >
              <div class="notif-item-top">
                <span class="notif-type-pill">{getTypeBadgeLabel(item.type)}</span>
                <span class="notif-time">{DateHelper.formatDateTime(item.createdAt)}</span>
              </div>
              <div class="notif-title">{item.title}</div>
              <div class="notif-msg">{item.message}</div>
            </button>
          {/each}
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .notif-wrap {
    position: relative;
  }

  .notif-trigger {
    position: relative;
    width: 36px;
    height: 36px;
    border-radius: 8px;
    border: 1px solid var(--pn-line);
    background: var(--pn-paper);
    color: var(--pn-ink-soft);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .notif-trigger:hover,
  .notif-trigger.has-unread {
    border-color: var(--pn-orange);
    color: var(--pn-orange);
    background: var(--pn-orange-mist);
  }

  .notif-badge {
    position: absolute;
    top: -5px;
    right: -5px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--pn-error);
    color: #FFFFFF;
    font-size: 10.5px;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    border: 2px solid var(--pn-paper);
  }

  .notif-dropdown {
    position: absolute;
    top: 44px;
    right: 0;
    width: 360px;
    max-width: calc(100vw - 32px);
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    box-shadow: var(--pn-shadow-lg);
    z-index: 200;
    overflow: hidden;
  }

  .notif-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    background: var(--pn-sidebar-bg);
    border-bottom: 1px solid var(--pn-line);
  }

  .notif-head-title {
    font-size: 13px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .notif-mark-all {
    background: none;
    border: none;
    color: var(--pn-orange);
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    padding: 0;
  }

  .notif-mark-all:hover {
    text-decoration: underline;
  }

  .notif-list {
    max-height: 380px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
  }

  .notif-empty {
    padding: 28px 16px;
    text-align: center;
    font-size: 13px;
    color: var(--pn-ink-soft);
  }

  .notif-item {
    width: 100%;
    text-align: left;
    font-family: var(--pn-font-family);
    background: var(--pn-paper);
    border: none;
    border-bottom: 1px solid var(--pn-line);
    padding: 11px 14px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 4px;
    transition: background 0.12s ease;
  }

  .notif-item:last-child {
    border-bottom: none;
  }

  .notif-item:hover {
    background: var(--pn-sidebar-bg);
  }

  .notif-item.is-unread {
    background: var(--pn-orange-mist);
  }

  .notif-item-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .notif-type-pill {
    font-size: 10.5px;
    font-weight: 700;
    color: var(--pn-orange-hover);
    background: var(--pn-orange-light);
    padding: 2px 7px;
    border-radius: 4px;
  }

  .notif-time {
    font-size: 11px;
    color: var(--pn-ink-soft);
  }

  .notif-title {
    font-size: 13px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .notif-msg {
    font-size: 12px;
    color: var(--pn-ink-soft);
    line-height: 1.4;
  }
</style>
