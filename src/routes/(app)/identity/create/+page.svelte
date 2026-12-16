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
    createUser,
    UserForm,
    type CreateUserInput,
    type UpdateUserInput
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

  let departments = $state<Department[]>([]);
  let roles = $state<Role[]>([]);
  let permissions = $state<Permission[]>([]);
  let managerOptions = $state<OrgMember[]>([]);
  let loadingData = $state(true);
  let isSubmitting = $state(false);

  let canCreate = $derived(authStore.hasPermission(PermissionCode.USER_MANAGE));

  async function loadInitialData() {
    if (!canCreate) {
      loadingData = false;
      return;
    }
    loadingData = true;
    try {
      const [deptList, roleList, permList, orgList] = await Promise.all([
        getDepartments(),
        getRoles(),
        getPermissions(),
        getOrgChart()
      ]);
      departments = deptList;
      roles = roleList;
      permissions = permList;
      managerOptions = orgList;
    } catch (err: unknown) {
      toast.error('Không thể nạp dữ liệu cấu hình: ' + getErrorMessage(err, 'Lỗi mạng'));
    } finally {
      loadingData = false;
    }
  }

  onMount(() => {
    loadInitialData();
  });

  async function handleCreate(payload: CreateUserInput | UpdateUserInput) {
    const input = payload as CreateUserInput;
    isSubmitting = true;
    try {
      await createUser(input);
      toast.success(`Tạo tài khoản nhân viên "${input.fullName}" thành công!`);
      goto('/identity');
    } catch (err: unknown) {
      toast.error('Lỗi khi tạo tài khoản: ' + getErrorMessage(err, 'Lỗi hệ thống'));
    } finally {
      isSubmitting = false;
    }
  }
</script>

<svelte:head>
  <title>Thêm Tài Khoản Nhân Sự | Premier Nuts ERP</title>
</svelte:head>

{#if !canCreate}
  <AccessDenied
    title="Quyền Truy Cập Bị Từ Chối"
    description="Bạn không có quyền khởi tạo tài khoản nhân sự mới."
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
      <div class="loading-box">Đang nạp danh mục phòng ban và ma trận phân quyền...</div>
    </Card>
  {:else}
    <UserForm
      mode="create"
      {departments}
      {roles}
      {permissions}
      {managerOptions}
      {isSubmitting}
      onsubmit={handleCreate}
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
