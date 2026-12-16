<script lang="ts">
  import { goto } from '$app/navigation';
  import { Forbidden403 } from '$ui';
  import { PermissionCode } from '$core/constants';
  import { authStore } from '$core/stores';
  import { getRoleMeta } from '$features/identity';

  interface Props {
    title?: string;
    description?: string;
    requiredPermission?: PermissionCode | string;
  }

  let {
    title = 'Quyền Truy Cập Bị Từ Chối (403 Forbidden)',
    description = 'Tài khoản của bạn không có đủ quyền hạn được cấp để truy cập chức năng này.',
    requiredPermission
  }: Props = $props();

  let userName = $derived(authStore.user?.fullName || authStore.user?.username || 'Người dùng');

  let roleSummary = $derived.by(() => {
    const roles = authStore.user?.roles;
    if (!roles || roles.length === 0) {
      return undefined;
    }
    return roles.map((code) => getRoleMeta(code).label).join(', ');
  });

  let noteText = $derived.by(() => {
    if (!requiredPermission) {
      return undefined;
    }
    return 'Vui lòng liên hệ Quản trị viên nếu bạn cần cấp quyền truy cập chức năng này.';
  });

  let canGoDashboard = $derived(
    authStore.isAdmin || authStore.hasPermission(PermissionCode.DASHBOARD_VIEW)
  );

  let primaryLabel = $derived.by(() => {
    if (canGoDashboard) {
      return 'Về Bàn Làm Việc';
    }
    return 'Về Trang Doanh Nghiệp';
  });

  function handlePrimaryAction() {
    if (canGoDashboard) {
      goto('/');
    } else {
      goto('/company');
    }
  }

  function handleBack() {
    history.back();
  }
</script>

<svelte:head>
  <title>403 - Truy Cập Bị Từ Chối | Premier Nuts ERP</title>
</svelte:head>

<Forbidden403
  {title}
  {description}
  {userName}
  {roleSummary}
  note={noteText}
  {primaryLabel}
  onPrimaryAction={handlePrimaryAction}
  onSecondaryAction={handleBack}
/>
