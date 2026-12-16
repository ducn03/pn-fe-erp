import { BADGE_VARIANTS, type BadgeVariant } from '$ui';
import { UI_CONSTANTS } from '$core/constants';
import { StringHelper } from '$core/utils';
import { authStore } from '$core/stores';
import type { Permission, Role } from '$features/company';
import { EmploymentType, UserRoleCode, UserStatus, type UserRole } from './identity.types';

export interface RoleMeta {
  label: string;
  variant: BadgeVariant;
}

export interface StatusMeta {
  label: string;
  variant: BadgeVariant;
}

/**
 * Single Source of Truth cho nhãn hiển thị & màu Badge của mọi vai trò trong hệ thống.
 */
export function getRoleMeta(roleCode?: UserRole | null, roleName?: string | null): RoleMeta {
  switch (roleCode) {
    case UserRoleCode.SUPER_ADMIN:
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
      return { label: 'IT & Web Developer', variant: BADGE_VARIANTS.OUTLINE };
    default: {
      let fallback = 'Nhân Viên';
      if (StringHelper.isNotBlank(roleName)) {
        fallback = StringHelper.trim(roleName);
      } else if (StringHelper.isNotBlank(roleCode)) {
        fallback = StringHelper.trim(roleCode).replace(/^ROLE_/, '');
      }
      return { label: fallback, variant: BADGE_VARIANTS.NEUTRAL };
    }
  }
}

/**
 * Single Source of Truth cho nhãn & màu Badge của trạng thái tài khoản.
 */
export function getUserStatusMeta(status?: UserStatus | string | null): StatusMeta {
  if (status === UserStatus.ACTIVE) {
    return { label: 'Hoạt động', variant: BADGE_VARIANTS.SUCCESS };
  }
  if (status === UserStatus.INACTIVE) {
    return { label: 'Ngừng hoạt động', variant: BADGE_VARIANTS.NEUTRAL };
  }
  if (status === UserStatus.LOCKED) {
    return { label: 'Đã khóa', variant: BADGE_VARIANTS.ERROR };
  }
  return { label: status || UI_CONSTANTS.EMPTY_PLACEHOLDER, variant: BADGE_VARIANTS.NEUTRAL };
}

/**
 * Định dạng hiển thị hình thức làm việc (EmploymentType).
 */
export function formatEmploymentType(type?: EmploymentType | string | null): string {
  switch (type) {
    case EmploymentType.FULL_TIME:
      return 'Toàn thời gian (Full-time)';
    case EmploymentType.PART_TIME:
      return 'Bán thời gian (Part-time)';
    case EmploymentType.PROBATION:
      return 'Thử việc';
    case EmploymentType.INTERN:
      return 'Thực tập sinh';
    case EmploymentType.SYSTEM:
      return 'Hệ thống';
    default:
      return type || UI_CONSTANTS.EMPTY_PLACEHOLDER;
  }
}

/**
 * Trích xuất 2 ký tự viết tắt cho Avatar từ họ tên hoặc username.
 */
export function getUserInitials(name?: string | null, fallback = 'PN'): string {
  const cleaned = StringHelper.trim(name);
  if (!cleaned) {
    return fallback;
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return StringHelper.toUpperCase(`${parts[0][0]}${parts[parts.length - 1][0]}`);
  }
  return StringHelper.toUpperCase(cleaned.slice(0, 2));
}

/**
 * Gom nhóm danh sách quyền hạn theo từng phân hệ (module).
 */
export function groupPermissionsByModule(permissions: Permission[]): Record<string, Permission[]> {
  const groups: Record<string, Permission[]> = {};
  for (const p of permissions) {
    const mod = p.module || 'OTHER';
    if (!groups[mod]) {
      groups[mod] = [];
    }
    groups[mod].push(p);
  }
  return groups;
}

/**
 * Lọc danh sách vai trò mà người dùng hiện tại có thẩm quyền gán (không cho phép nâng quyền trái phép).
 */
export function getAllowedRoles(roles: Role[]): Role[] {
  return roles.filter((r) => authStore.canAssignRole(r.code));
}

export const EMPLOYMENT_TYPE_OPTIONS = [
  { value: EmploymentType.FULL_TIME, label: 'Toàn thời gian (Full-time)' },
  { value: EmploymentType.PART_TIME, label: 'Bán thời gian (Part-time)' },
  { value: EmploymentType.PROBATION, label: 'Thử việc' },
  { value: EmploymentType.INTERN, label: 'Thực tập sinh' }
];
