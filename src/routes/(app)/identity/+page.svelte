<script lang="ts">
  import { onMount } from 'svelte';
  import {
    Button,
    Card,
    Tabs,
    toast,
    BUTTON_VARIANTS,
    CARD_ACCENTS,
    type TabItem
  } from '$ui';
  import { goto } from '$app/navigation';
  import { PermissionCode } from '$core/constants';
  import { authStore } from '$core/stores';
  import { getErrorMessage } from '$core/utils';
  import { AccessDenied } from '$features/auth';
  import { AppPageHeader } from '$features/navigation';
  import {
    UserTable,
    RoleTemplateManager,
    getUsers,
    UserStatus,
    type User
  } from '$features/identity';

  const IDENTITY_TABS = {
    USERS: 'users',
    TEMPLATES: 'templates'
  } as const;

  const STATUS_FILTER = {
    ACTIVE: 'ACTIVE',
    ALL: 'ALL'
  } as const;

  type StatusFilter = (typeof STATUS_FILTER)[keyof typeof STATUS_FILTER];

  let hasAccess = $derived(
    authStore.hasPermission(PermissionCode.USER_VIEW) ||
    authStore.hasPermission(PermissionCode.USER_MANAGE)
  );
  let activeTab = $state<string>(IDENTITY_TABS.USERS);
  let statusFilter = $state<StatusFilter>(STATUS_FILTER.ACTIVE);
  let users = $state<User[]>([]);
  let loading = $state(true);

  let displayedUsers = $derived.by(() => {
    if (statusFilter === STATUS_FILTER.ALL) {
      return users;
    }
    return users.filter((u) => u.status === UserStatus.ACTIVE);
  });

  let activeUsersCount = $derived.by(() => {
    return users.filter((u) => u.status === UserStatus.ACTIVE).length;
  });

  let tabItems = $derived<TabItem[]>([
    {
      id: IDENTITY_TABS.USERS,
      label: 'Danh Sách Nhân Sự & Tài Khoản',
      badge: activeUsersCount
    },
    {
      id: IDENTITY_TABS.TEMPLATES,
      label: 'Khuôn Mẫu Phân Quyền Vai Trò'
    }
  ]);

  async function loadUsers(isManual = false) {
    if (!hasAccess) return;
    loading = true;
    try {
      users = await getUsers({ size: 100 });
      if (isManual) {
        toast.success('Đã cập nhật danh sách người dùng mới nhất!');
      }
    } catch (err: unknown) {
      toast.error('Lỗi khi tải danh sách người dùng: ' + getErrorMessage(err, 'Lỗi kết nối'));
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    if (hasAccess) {
      loadUsers(false);
    }
  });
</script>

<svelte:head>
  <title>Quản Lý Tài Khoản & Phân Quyền | Premier Nuts ERP</title>
</svelte:head>

{#if !hasAccess}
  <AccessDenied
    title="Quyền Truy Cập Bị Từ Chối"
    description="Bạn không có quyền hạn tra cứu hoặc quản lý tài khoản người dùng."
    requiredPermission={PermissionCode.USER_VIEW}
  />
{:else}
  <AppPageHeader>
    {#snippet actions()}
      {#if activeTab === IDENTITY_TABS.USERS}
        <Button variant={BUTTON_VARIANTS.SECONDARY} onclick={() => loadUsers(true)} disabled={loading}>
          {#if loading}Đang làm mới...{:else}Làm mới danh sách{/if}
        </Button>
        {#if authStore.hasPermission(PermissionCode.USER_MANAGE)}
          <Button variant={BUTTON_VARIANTS.PRIMARY} onclick={() => goto('/identity/create')}>
            + Cấp tài khoản mới
          </Button>
        {/if}
      {/if}
    {/snippet}
  </AppPageHeader>

  {#if authStore.isAdmin}
    <Tabs items={tabItems} bind:active={activeTab} />
  {/if}

  {#if activeTab === IDENTITY_TABS.USERS || !authStore.isAdmin}
    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="table-header">
        <div>
          <h3 class="table-title">Danh sách nhân sự & quyền hạn</h3>
          <p class="text-muted">
            Đang hiển thị {displayedUsers.length} tài khoản ({activeUsersCount} đang hoạt động / {users.length} tổng số).
          </p>
        </div>
        <div class="header-tools">
          <div class="status-pills">
            <button
              type="button"
              class="status-pill-btn"
              class:active={statusFilter === STATUS_FILTER.ACTIVE}
              onclick={() => (statusFilter = STATUS_FILTER.ACTIVE)}
            >
              Đang hoạt động ({activeUsersCount})
            </button>
            <button
              type="button"
              class="status-pill-btn"
              class:active={statusFilter === STATUS_FILTER.ALL}
              onclick={() => (statusFilter = STATUS_FILTER.ALL)}
            >
              Tất cả ({users.length})
            </button>
          </div>
        </div>
      </div>

      <UserTable users={displayedUsers} />
    </Card>
  {:else if activeTab === IDENTITY_TABS.TEMPLATES && authStore.isAdmin}
    <RoleTemplateManager />
  {/if}
{/if}

<style>
  .table-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 18px;
    flex-wrap: wrap;
    gap: 12px;
  }

  .header-tools {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .status-pills {
    display: inline-flex;
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    border-radius: 8px;
    padding: 3px;
    gap: 4px;
  }

  .status-pill-btn {
    border: none;
    background: transparent;
    padding: 5px 12px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--pn-ink-soft);
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .status-pill-btn.active {
    background: var(--pn-paper);
    color: var(--pn-orange);
    box-shadow: 0 1px 3px rgba(43, 33, 22, 0.08);
  }

  .table-title {
    margin: 0 0 4px;
    font-size: 16.5px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .text-muted {
    margin: 0;
    font-size: 13px;
    color: var(--pn-ink-soft);
  }
</style>
