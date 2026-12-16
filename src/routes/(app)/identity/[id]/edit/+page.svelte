<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { Card, Button, toast, CARD_ACCENTS, BUTTON_VARIANTS } from '$ui';
  import { PermissionCode } from '$core/constants';
  import { authStore } from '$core/stores';
  import { getErrorMessage } from '$core/utils';
  import { AccessDenied } from '$features/auth';
  import { AppPageHeader } from '$features/navigation';
  import {
    getUserById,
    updateUser,
    UserForm,
    type CreateUserInput,
    type UpdateUserInput,
    type User
  } from '$features/identity';
  import {
    getDepartments,
    getRoles,
    getPermissions,
    getOrgChart,
    type Department,
    type Role,
    type Permission,
    type OrgMember
  } from '$features/company';

  interface PageData {
    userId: string;
  }

  let { data }: { data: PageData } = $props();

  let targetUser = $state<User | null>(null);
  let departments = $state<Department[]>([]);
  let roles = $state<Role[]>([]);
  let permissions = $state<Permission[]>([]);
  let managerOptions = $state<OrgMember[]>([]);
  let loadingData = $state(true);
  let isSubmitting = $state(false);

  let hasEditPermission = $derived.by(() => {
    if (!authStore.hasPermission(PermissionCode.USER_MANAGE)) {
      return false;
    }
    if (targetUser && targetUser.canManage === false) {
      return false;
    }
    return true;
  });

  async function loadInitialData() {
    if (!authStore.hasPermission(PermissionCode.USER_MANAGE)) {
      loadingData = false;
      return;
    }
    loadingData = true;
    try {
      const [deptList, roleList, permList, orgList, userDetail] = await Promise.all([
        getDepartments(),
        getRoles(),
        getPermissions(),
        getOrgChart(),
        getUserById(data.userId)
      ]);
      departments = deptList;
      roles = roleList;
      permissions = permList;
      managerOptions = orgList.filter((m) => String(m.id) !== String(data.userId));
      targetUser = userDetail;
    } catch (err: unknown) {
      toast.error('Không thể nạp thông tin người dùng: ' + getErrorMessage(err, 'Lỗi mạng'));
    } finally {
      loadingData = false;
    }
  }

  onMount(() => {
    loadInitialData();
  });

  async function handleUpdate(payload: CreateUserInput | UpdateUserInput) {
    const input = payload as UpdateUserInput;
    isSubmitting = true;
    try {
      await updateUser(data.userId, input);
      toast.success(`Cập nhật thông tin tài khoản "${input.fullName || targetUser?.fullName || ''}" thành công!`);
      goto('/identity');
    } catch (err: unknown) {
      toast.error('Lỗi khi cập nhật tài khoản: ' + getErrorMessage(err, 'Lỗi hệ thống'));
    } finally {
      isSubmitting = false;
    }
  }
</script>

<svelte:head>
  <title>Chỉnh Sửa Tài Khoản Nhân Sự | Premier Nuts ERP</title>
</svelte:head>

{#if !hasEditPermission && !loadingData}
  <AccessDenied
    title="Quyền Truy Cập Bị Từ Chối"
    description="Bạn không có quyền chỉnh sửa hoặc phân quyền tài khoản này."
    requiredPermission={PermissionCode.USER_MANAGE}
  />
{:else}
  <AppPageHeader>
    {#snippet actions()}
      <Button variant={BUTTON_VARIANTS.SECONDARY} onclick={() => goto('/identity')}>
        Quay lại danh sách
      </Button>
    {/snippet}
  </AppPageHeader>

  {#if loadingData}
    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="loading-box">Đang nạp dữ liệu hồ sơ nhân sự và ma trận phân quyền...</div>
    </Card>
  {:else if targetUser}
    <UserForm
      mode="edit"
      initialUser={targetUser}
      {departments}
      {roles}
      {permissions}
      {managerOptions}
      {isSubmitting}
      onsubmit={handleUpdate}
      oncancel={() => goto('/identity')}
    />
  {/if}
{/if}

<style>
  .loading-box {
    padding: 40px;
    text-align: center;
    color: var(--pn-ink-soft);
  }
</style>
