<script lang="ts">
  import { onMount } from 'svelte';
  import { Card, Button, toast, BUTTON_VARIANTS, CARD_ACCENTS } from '$ui';
  import { getErrorMessage } from '$core/utils';
  import {
    getRoles,
    getPermissions,
    updateRolePermissions,
    type Role,
    type Permission
  } from '$features/company';
  import PermissionMatrix from './PermissionMatrix.svelte';

  let roles = $state<Role[]>([]);
  let permissions = $state<Permission[]>([]);
  let loading = $state(true);
  let selectedRoleId = $state<number | null>(null);
  let currentPermissionIds = $state<number[]>([]);
  let isSaving = $state(false);

  let selectedRole = $derived.by(() => {
    return roles.find((r) => r.id === selectedRoleId) || null;
  });

  async function loadData() {
    loading = true;
    try {
      const [roleList, permList] = await Promise.all([
        getRoles(),
        getPermissions()
      ]);
      roles = roleList;
      permissions = permList;
      if (roleList.length > 0) {
        selectRole(roleList[0]);
      }
    } catch (err: unknown) {
      toast.error('Lỗi khi nạp dữ liệu vai trò: ' + getErrorMessage(err, 'Lỗi mạng'));
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    loadData();
  });

  function selectRole(r: Role) {
    selectedRoleId = r.id;
    currentPermissionIds = [...(r.permissionIds || [])];
  }

  async function handleSaveRoleTemplate() {
    if (!selectedRoleId || !selectedRole) {
      return;
    }
    isSaving = true;
    try {
      const updated = await updateRolePermissions(selectedRoleId, currentPermissionIds);
      if (!updated || !updated.id) {
        throw new Error('Không nhận được phản hồi hợp lệ từ máy chủ.');
      }
      roles = roles.map((r) => {
        if (r.id === updated.id) {
          return {
            ...r,
            permissionIds: updated.permissionIds,
            permissionCodes: updated.permissionCodes
          };
        }
        return r;
      });
      toast.success(`Đã lưu khuôn mẫu quyền cho vai trò "${selectedRole.name}" thành công!`);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Không thể lưu khuôn mẫu quyền.'));
    } finally {
      isSaving = false;
    }
  }
</script>

<div class="template-manager-layout">
  <div class="roles-sidebar">
    <div class="sidebar-header">
      <h4 class="sidebar-title">Danh Sách Vai Trò Mẫu</h4>
      <p class="sidebar-subtitle">Chọn vai trò để cấu hình bộ quyền mẫu</p>
    </div>

    {#if loading}
      <div class="loading-box">Đang tải vai trò...</div>
    {:else}
      <div class="roles-list">
        {#each roles as r (r.id)}
          <button
            type="button"
            class="role-item-btn"
            class:active={selectedRoleId === r.id}
            onclick={() => selectRole(r)}
          >
            <span class="role-btn-name">{r.name}</span>
            <span class="role-btn-count">{r.permissionIds?.length || 0} quyền hạn mặc định</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <div class="permissions-content">
    {#if selectedRole}
      <Card accent={CARD_ACCENTS.ORANGE}>
        <div class="role-detail-header">
          <div>
            <h3 class="role-detail-name">{selectedRole.name}</h3>
            <p class="role-detail-desc">{selectedRole.description}</p>
          </div>

          <Button
            variant={BUTTON_VARIANTS.PRIMARY}
            onclick={handleSaveRoleTemplate}
            disabled={isSaving}
          >
            {#if isSaving}Đang lưu...{:else}Lưu khuôn mẫu quyền{/if}
          </Button>
        </div>

        <PermissionMatrix
          {permissions}
          bind:selectedIds={currentPermissionIds}
          summaryLabel="Khuôn mẫu đang kích hoạt"
        />
      </Card>
    {:else}
      <Card>
        <div class="empty-selection">
          Vui lòng chọn một vai trò bên trái để xem và cấu hình khuôn mẫu quyền hạn.
        </div>
      </Card>
    {/if}
  </div>
</div>

<style>
  .template-manager-layout {
    display: grid;
    grid-template-columns: 280px 1fr;
    gap: 20px;
    align-items: start;
  }

  @media (max-width: 900px) {
    .template-manager-layout {
      grid-template-columns: 1fr;
    }
  }

  .roles-sidebar {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: 10px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .sidebar-header {
    border-bottom: 1px solid var(--pn-line);
    padding-bottom: 10px;
  }

  .sidebar-title {
    margin: 0;
    font-size: 15px;
    font-weight: 800;
    color: var(--pn-ink);
  }

  .sidebar-subtitle {
    margin: 4px 0 0 0;
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .loading-box {
    padding: 20px;
    text-align: center;
    font-size: 13px;
    color: var(--pn-ink-soft);
  }

  .roles-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .role-item-btn {
    width: 100%;
    text-align: left;
    font-family: var(--pn-font-family);
    padding: 10px 12px;
    border: 1.5px solid var(--pn-line);
    border-radius: 8px;
    background: #FAF7F2;
    cursor: pointer;
    transition: all 0.2s ease;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .role-item-btn:hover {
    border-color: var(--pn-orange);
    background: var(--pn-paper);
  }

  .role-item-btn.active {
    border-color: var(--pn-orange);
    background: #FFF8F0;
    box-shadow: 0 0 0 1.5px var(--pn-orange);
  }

  .role-btn-count {
    font-size: 11px;
    font-weight: 700;
    color: var(--pn-green);
  }

  .role-btn-name {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .role-detail-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 16px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--pn-line);
  }

  .role-detail-name {
    margin: 0;
    font-size: 18px;
    font-weight: 800;
    color: var(--pn-ink);
  }

  .role-detail-desc {
    margin: 4px 0 0 0;
    font-size: 13px;
    color: var(--pn-ink-soft);
  }

  .empty-selection {
    padding: 40px;
    text-align: center;
    color: var(--pn-ink-soft);
  }
</style>
