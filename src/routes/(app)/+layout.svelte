<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import { Sidebar, Button, toast, BUTTON_SIZES, BUTTON_VARIANTS, type NavSection } from '$ui';
  import { APP_CONFIG } from '$core/constants';
  import { authStore } from '$core/stores';
  import { logout } from '$features/auth';
  import { getRoleMeta, getUserInitials } from '$features/identity';
  import { ERP_NAV_SECTIONS } from '$features/navigation';
  import { NotificationBell } from '$features/notifications';

  let { children } = $props();

  let activeHref = $derived(page.url.pathname);
  let user = $derived(authStore.user);

  // Phân quyền điều hướng theo quyền hạn (Permission-based Navigation)
  let allowedNavSections = $derived.by((): NavSection[] => {
    return ERP_NAV_SECTIONS.map((sec) => ({
      heading: sec.heading,
      items: sec.items
        .filter((item) => {
          if (!item.permissions || item.permissions.length === 0) return true;
          return item.permissions.some((perm) => authStore.hasPermission(perm));
        })
        .map(({ label, href, icon, active, badge }) => ({ label, href, icon, active, badge }))
    })).filter((sec) => sec.items.length > 0);
  });

  // Auth Guard: redirect to login if unauthenticated in browser
  $effect(() => {
    if (typeof window !== 'undefined' && !authStore.isAuthenticated) {
      goto('/login');
    }
  });

  async function handleLogout() {
    await logout();
    toast.info('Đã đăng xuất khỏi hệ thống');
    goto('/login');
  }
</script>

<div class="erp-layout">
  <Sidebar
    brandName={APP_CONFIG.APP_NAME.toUpperCase()}
    logoText="PN"
    sections={allowedNavSections}
    {activeHref}
  />

  <div class="erp-content-pane">
    <header class="top-header">
      <div class="top-header-inner">
        <div class="header-status">
          <span class="live-dot"></span>
          <span class="status-text">Hệ thống đang hoạt động</span>
        </div>

        <div class="header-actions">
          {#if user}
            <NotificationBell />
            <div class="user-info-box">
              <div class="user-avatar">
                {getUserInitials(user.fullName || user.username, 'PN')}
              </div>
              <div class="user-text">
                <span class="user-name">{user.fullName || user.username}</span>
                <span class="user-role">
                  {#if user.roles && user.roles.length > 0}
                    {getRoleMeta(user.roles[0]).label}
                  {:else}
                    Nhân viên
                  {/if}
                </span>
              </div>
            </div>
          {/if}

          <Button size={BUTTON_SIZES.SM} variant={BUTTON_VARIANTS.OUTLINE} onclick={handleLogout}>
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
