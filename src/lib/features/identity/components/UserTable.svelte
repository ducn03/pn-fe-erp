<script lang="ts">
  import { Table, Badge, Button, toast, BADGE_VARIANTS, type BadgeVariant } from '$ui';
  import { goto } from '$app/navigation';
  import { DateHelper } from '$core/utils';
  import { authStore } from '$core/stores';
  import { UserStatus, UserRoleCode, type User, type UserRole } from '../identity.types';
  import { UI_CONSTANTS } from '$core/constants';

  interface Props {
    users: User[];
  }

  let { users = $bindable() }: Props = $props();

  function getUserStatusBadgeVariant(status: UserStatus | string): BadgeVariant {
    if (status === UserStatus.ACTIVE) {
      return BADGE_VARIANTS.SUCCESS;
    }
    if (status === UserStatus.INACTIVE) {
      return BADGE_VARIANTS.NEUTRAL;
    }
    return BADGE_VARIANTS.ERROR;
  }

  function getUserStatusText(status: UserStatus | string): string {
    if (status === UserStatus.ACTIVE) {
      return 'Hoạt động';
    }
    if (status === UserStatus.INACTIVE) {
      return 'Ngừng hoạt động';
    }
    return 'Đã khóa';
  }

  function formatDepartment(u: User): string {
    if (u.department) {
      return u.department;
    }
    if (u.departmentName) {
      return u.departmentName;
    }
    return UI_CONSTANTS.EMPTY_PLACEHOLDER;
  }

  function formatJobTitle(u: User): string {
    if (u.jobTitle && u.jobTitle.trim().length > 0) {
      return u.jobTitle;
    }
    if (u.roleName && u.roleName.trim().length > 0) {
      return u.roleName;
    }
    return UI_CONSTANTS.EMPTY_PLACEHOLDER;
  }

  function getRoleBadge(roleCode: UserRole | undefined, roleName?: string): { label: string; variant: BadgeVariant } {
    switch (roleCode) {
      case 'SUPER_ADMIN':
      case UserRoleCode.ROLE_ADMIN:
        return { label: 'Quản Trị Viên', variant: BADGE_VARIANTS.PRIMARY };
      case UserRoleCode.ROLE_DIRECTOR:
        return { label: 'Ban Giám Đốc', variant: BADGE_VARIANTS.PRIMARY };
      case UserRoleCode.ROLE_BRANCH_MANAGER:
        return { label: 'Branch Manager', variant: BADGE_VARIANTS.WARNING };
      case UserRoleCode.ROLE_MARKETING_MANAGER:
        return { label: 'Marketing Manager', variant: BADGE_VARIANTS.WARNING };
      case UserRoleCode.ROLE_KE_TOAN:
        return { label: 'Kế Toán & Hành Chính', variant: BADGE_VARIANTS.NEUTRAL };
      case UserRoleCode.ROLE_MEDIA_EXECUTIVE:
        return { label: 'Media Executive', variant: BADGE_VARIANTS.SUCCESS };
      case UserRoleCode.ROLE_ECOMMERCE_EXECUTIVE:
        return { label: 'E-commerce Executive', variant: BADGE_VARIANTS.SUCCESS };
      case UserRoleCode.ROLE_QC_FULFILLMENT:
        return { label: 'QC & Fulfillment', variant: BADGE_VARIANTS.OUTLINE };
      case UserRoleCode.ROLE_IT_DEVELOPER:
        return { label: 'IT & Web Dev', variant: BADGE_VARIANTS.OUTLINE };
      default: {
        let fallbackRole = 'Nhân Viên';
        if (roleName && roleName.trim().length > 0) {
          fallbackRole = roleName;
        } else if (roleCode) {
          fallbackRole = roleCode;
        }
        return { label: fallbackRole, variant: BADGE_VARIANTS.NEUTRAL };
      }
    }
  }

  function handleRoleConfig(u: User) {
    if (u.canManage === false) {
      toast.error('Bạn không có thẩm quyền quản trị cấp bậc của tài khoản này!');
      return;
    }
    goto(`/identity/${u.id}/edit`);
  }
</script>

<div class="user-table-wrap">
  <Table striped={true} hover={true}>
    <thead>
      <tr>
        <th style="min-width: 130px;">Tài khoản</th>
        <th style="min-width: 210px;">Họ và tên & Chức vụ</th>
        <th style="min-width: 190px;">Liên hệ</th>
        <th style="min-width: 170px;">Phòng ban / Nhóm</th>
        <th style="min-width: 165px;">Vai trò</th>
        <th style="min-width: 120px;">Trạng thái</th>
        <th style="min-width: 115px;">Ngày tạo</th>
        <th style="min-width: 130px; text-align: right;">Thao tác</th>
      </tr>
    </thead>
    <tbody>
      {#each users as u (u.id)}
        {@const roleCodeVal = u.roleCode || (u.roles && u.roles[0]) || u.role}
        {@const roleInfo = getRoleBadge(roleCodeVal, u.roleName)}
        <tr>
          <td><span class="username-tag">{u.username}</span></td>
          <td>
            <div class="name-cell">
              <button
                type="button"
                class="user-name-link"
                onclick={() => goto(`/identity/${u.id}`)}
                title="Nhấn để xem chi tiết tài khoản này"
              >
                {u.fullName}
              </button>
              <span class="job-title-sub">{formatJobTitle(u)}</span>
            </div>
          </td>
          <td>
            <div class="contact-cell">
              <span class="text-muted">{u.email || UI_CONSTANTS.EMPTY_PLACEHOLDER}</span>
              {#if u.phone}
                <span class="phone-sub font-mono">{u.phone}</span>
              {/if}
            </div>
          </td>
          <td>
            <div class="dept-cell">
              <span>{formatDepartment(u)}</span>
              {#if u.teamName}
                <span class="team-sub">{u.teamName}</span>
              {/if}
            </div>
          </td>
          <td>
            <Badge variant={roleInfo.variant}>{roleInfo.label}</Badge>
          </td>
          <td>
            <Badge variant={getUserStatusBadgeVariant(u.status)}>
              {getUserStatusText(u.status)}
            </Badge>
          </td>
          <td class="text-muted font-mono">{DateHelper.formatDate(u.createdAt)}</td>
          <td style="text-align: right;">
            <div class="actions-cell">
              <Button
                size="sm"
                variant="ghost"
                onclick={() => goto(`/identity/${u.id}`)}
                title="Xem chi tiết hồ sơ tài khoản"
              >
                Xem
              </Button>
              {#if authStore.isAdmin && authStore.hasPermission('USER_MANAGE') && u.canManage !== false}
                <Button
                  size="sm"
                  variant="outline"
                  onclick={() => handleRoleConfig(u)}
                  title="Sửa thông tin & phân quyền"
                >
                  Sửa
                </Button>
              {/if}
            </div>
          </td>
        </tr>
      {:else}
        <tr>
          <td colspan="8" class="empty-state">Chưa có người dùng nào</td>
        </tr>
      {/each}
    </tbody>
  </Table>
</div>

<style>
  .user-table-wrap {
    background: var(--pn-paper);
    border-radius: var(--pn-radius);
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }

  .username-tag {
    font-family: monospace;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .name-cell,
  .contact-cell,
  .dept-cell {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .job-title-sub,
  .team-sub,
  .phone-sub {
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .font-mono {
    font-family: monospace;
    font-size: 12.5px;
  }

  .text-muted {
    color: var(--pn-ink-soft);
    font-size: 13px;
  }

  .empty-state {
    text-align: center;
    padding: 32px;
    color: var(--pn-ink-soft);
    font-style: italic;
  }

  .user-name-link {
    background: transparent;
    border: none;
    padding: 0;
    margin: 0;
    font-size: inherit;
    font-weight: 600;
    color: var(--pn-ink);
    cursor: pointer;
    text-align: left;
    transition: color 0.15s ease;
  }

  .user-name-link:hover {
    color: var(--pn-brand);
    text-decoration: underline;
  }

  .actions-cell {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
  }
</style>
