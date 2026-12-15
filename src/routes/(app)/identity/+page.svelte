<script lang="ts">
  import {
    Button,
    Card,
    PageHeader,
    Forbidden403,
    toast
  } from '$ui';
  import { goto } from '$app/navigation';
  import { authStore } from '$core/stores';
  import {
    UserTable,
    RoleTemplateManager,
    getUsers,
    UserStatus,
    type User
  } from '$features/identity';

  let hasAccess = $derived(
    authStore.hasPermission('USER_VIEW') || authStore.hasPermission('USER_MANAGE')
  );
  let activeTab = $state<'users' | 'templates'>('users');
  let statusFilter = $state<'ACTIVE' | 'ALL'>('ACTIVE');
  let users = $state<User[]>([]);
  let loading = $state(true);

  let displayedUsers = $derived.by(() => {
    if (statusFilter === 'ALL') {
      return users;
    }
    return users.filter((u) => u.status === UserStatus.ACTIVE);
  });

  let activeUsersCount = $derived.by(() => {
    return users.filter((u) => u.status === UserStatus.ACTIVE).length;
  });

  async function loadUsers(isManual = false) {
    if (!hasAccess) return;
    loading = true;
    try {
      users = await getUsers({ size: 100 });
      if (isManual) {
        toast.success('Đã cập nhật danh sách người dùng mới nhất!');
      }
    } catch (err: any) {
      let errMsg = 'Lỗi kết nối';
      if (err && err.message) {
        errMsg = err.message;
      }
      toast.error('Lỗi khi tải danh sách người dùng: ' + errMsg);
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    if (hasAccess) {
      loadUsers(false);
    }
  });
</script>

<svelte:head>
  <title>Quản Lý Tài Khoản & Phân Quyền | Premier Nuts ERP</title>
</svelte:head>

{#if !hasAccess}
  <Forbidden403
    title="Quyền Truy Cập Bị Từ Chối"
    description="Bạn không có quyền hạn tra cứu hoặc quản lý tài khoản người dùng."
    requiredPermission="USER_VIEW"
  />
{:else}
  <PageHeader>
    {#snippet actions()}
      {#if activeTab === 'users'}
        <Button variant="secondary" onclick={() => loadUsers(true)} disabled={loading}>
          {#if loading}Đang làm mới...{:else}Làm mới danh sách{/if}
        </Button>
        {#if authStore.isAdmin && authStore.hasPermission('USER_MANAGE')}
          <Button variant="primary" onclick={() => goto('/identity/create')}>
            + Cấp tài khoản mới
          </Button>
        {/if}
      {/if}
    {/snippet}
  </PageHeader>

  <!-- Navigation Tabs: Chỉ hiển thị tab Khuôn Mẫu Vai Trò cho Quản Trị Viên (Admin) -->
  {#if authStore.isAdmin}
    <div class="tabs-nav-bar">
      <button
        type="button"
        class="tab-nav-item"
        class:active={activeTab === 'users'}
        onclick={() => (activeTab = 'users')}
      >
        Danh Sách Nhân Sự & Tài Khoản ({activeUsersCount})
      </button>
      <button
        type="button"
        class="tab-nav-item"
        class:active={activeTab === 'templates'}
        onclick={() => (activeTab = 'templates')}
      >
        Khuôn Mẫu Phân Quyền Vai Trò
      </button>
    </div>
  {/if}

  {#if activeTab === 'users' || !authStore.isAdmin}
    <Card accent="orange">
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
              class:active={statusFilter === 'ACTIVE'}
              onclick={() => (statusFilter = 'ACTIVE')}
            >
              Đang hoạt động ({activeUsersCount})
            </button>
            <button
              type="button"
              class="status-pill-btn"
              class:active={statusFilter === 'ALL'}
              onclick={() => (statusFilter = 'ALL')}
            >
              Tất cả ({users.length})
            </button>
          </div>
        </div>
      </div>

      <UserTable users={displayedUsers} />
    </Card>
  {:else if activeTab === 'templates' && authStore.isAdmin}
    <RoleTemplateManager />
  {/if}
{/if}

<style>
  .tabs-nav-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 22px;
    border-bottom: 2px solid var(--pn-border, #E8DFD8);
    overflow-x: auto;
    overflow-y: hidden;
  }

  .tab-nav-item {
    background: transparent;
    border: none;
    padding: 10px 18px;
    font-size: 14px;
    font-weight: 600;
    color: var(--pn-ink-soft, #6B5D4F);
    cursor: pointer;
    border-radius: 8px 8px 0 0;
    border-bottom: 3px solid transparent;
    white-space: nowrap;
    transition: all 0.2s ease;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .tab-nav-item:hover {
    color: var(--pn-brand, #D96B27);
    background: rgba(217, 107, 39, 0.05);
  }

  .tab-nav-item.active {
    color: var(--pn-brand, #D96B27);
    border-bottom-color: var(--pn-brand, #D96B27);
    font-weight: 700;
    background: rgba(217, 107, 39, 0.08);
  }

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
    background: var(--pn-sidebar-bg, #FDF9F2);
    border: 1px solid var(--pn-line, #EEE3D3);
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
    color: var(--pn-ink-soft, #6B5D4F);
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .status-pill-btn.active {
    background: var(--pn-paper, #FFFFFF);
    color: var(--pn-orange, #F0821E);
    box-shadow: 0 1px 3px rgba(43, 33, 22, 0.08);
  }

  .table-title {
    margin: 0 0 4px;
    font-size: 16.5px;
    font-weight: 700;
    color: var(--pn-ink, #2B2116);
  }

  .text-muted {
    margin: 0;
    font-size: 13px;
    color: var(--pn-ink-soft, #6B5D4F);
  }
</style>
