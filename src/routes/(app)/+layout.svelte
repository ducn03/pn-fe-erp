<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { Sidebar, Button, toast } from '$ui';
  import { authStore } from '$core/stores';
  import { ERP_NAV_SECTIONS } from '$features/navigation';

  let { children } = $props();

  let activeHref = $derived(page.url.pathname);
  let user = $derived(authStore.user);

  // Phân quyền điều hướng theo quyền hạn (Permission-based Navigation)
  let allowedNavSections = $derived.by(() => {
    return ERP_NAV_SECTIONS.map((sec) => ({
      heading: sec.heading,
      items: sec.items.filter((item) => {
        if (!item.permissions || item.permissions.length === 0) return true;
        return item.permissions.some((perm) => authStore.hasPermission(perm));
      })
    })).filter((sec) => sec.items.length > 0);
  });

  // Auth Guard: redirect to login if unauthenticated in browser
  $effect(() => {
    if (typeof window !== 'undefined' && !authStore.isAuthenticated) {
      goto('/login');
    }
  });

  function handleLogout() {
    authStore.logout();
    toast.info('Đã đăng xuất khỏi hệ thống');
    goto('/login');
  }

  function getFriendlyRoleTitle(code?: string): string {
    if (!code) return 'Nhân viên';
    switch (code) {
      case 'SUPER_ADMIN':
      case 'ROLE_ADMIN':
        return 'Quản Trị Viên';
      case 'ROLE_DIRECTOR':
        return 'Ban Giám Đốc';
      case 'ROLE_BRANCH_MANAGER':
        return 'Branch Manager';
      case 'ROLE_MARKETING_MANAGER':
        return 'Marketing Manager';
      case 'ROLE_KE_TOAN':
        return 'Kế Toán & Hành Chính';
      case 'ROLE_MEDIA_EXECUTIVE':
        return 'Media Executive';
      case 'ROLE_ECOMMERCE_EXECUTIVE':
        return 'E-commerce Executive';
      case 'ROLE_QC_FULFILLMENT':
        return 'QC & Fulfillment';
      case 'ROLE_IT_DEVELOPER':
        return 'IT & Web Developer';
      default:
        return code.replace('ROLE_', '');
    }
  }
</script>

<div class="erp-layout">
  <!-- Left Navigation Sidebar -->
  <Sidebar
    brandName="PREMIER NUTS ERP"
    logoText="PN"
    sections={allowedNavSections}
    {activeHref}
  />

  <!-- Main Work Area -->
  <div class="erp-content-pane">
    <!-- Top Global Header / User Bar -->
    <header class="top-header">
      <div class="top-header-inner">
        <div class="header-status">
          <span class="live-dot"></span>
          <span class="status-text">Hệ thống đang hoạt động</span>
        </div>

        <div class="header-actions">
          {#if user}
            <div class="user-info-box">
              <div class="user-avatar">
                {(user.username || 'U').substring(0, 2).toUpperCase()}
              </div>
              <div class="user-text">
                <span class="user-name">{user.fullName || user.username}</span>
                <span class="user-role">
                  {#if user.roles && user.roles.length > 0}
                    {getFriendlyRoleTitle(user.roles[0])}
                  {:else}
                    Nhân viên
                  {/if}
                </span>
              </div>
            </div>
          {/if}

          <Button size="sm" variant="outline" onclick={handleLogout}>
            Đăng xuất
          </Button>
        </div>
      </div>
    </header>

    <main class="erp-main">
      <div class="erp-main-inner">
        {@render children()}
      </div>
    </main>
  </div>
</div>

<style>
  .erp-layout {
    display: flex;
    height: 100vh;
    overflow: hidden;
    background: var(--pn-cream);
  }

  .erp-content-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    height: 100vh;
    overflow: hidden;
  }

  .top-header {
    height: 56px;
    flex-shrink: 0;
    background: var(--pn-paper);
    border-bottom: 1px solid var(--pn-line);
    padding: 0 32px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
  }

  .top-header-inner {
    width: 100%;
    max-width: 1600px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .header-status {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
  }

  .live-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #10b981;
    box-shadow: 0 0 6px #10b981;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .user-info-box {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .user-avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--pn-orange-mist);
    border: 1px solid var(--pn-orange);
    color: var(--pn-orange-hover);
    font-weight: 800;
    font-size: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .user-text {
    display: flex;
    flex-direction: column;
    line-height: 1.25;
  }

  .user-name {
    font-size: 13px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .user-role {
    font-size: 11px;
    color: var(--pn-ink-soft);
  }

  .erp-main {
    flex: 1;
    padding: 24px 32px 48px;
    overflow-y: auto;
    overflow-x: hidden;
    box-sizing: border-box;
  }

  .erp-main-inner {
    width: 100%;
    max-width: 1600px;
    margin: 0 auto;
  }

  @media (max-width: 768px) {
    .top-header {
      padding: 0 16px;
    }

    .erp-main {
      padding: 16px 16px 32px;
    }
  }
</style>
