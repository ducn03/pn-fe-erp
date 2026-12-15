/**
 * Premier Nuts ERP - Common Enums & Constants
 * Bộ định nghĩa Enum và hằng số dùng chung trên toàn bộ hệ thống Frontend
 */

export enum CommonStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  LOCKED = 'LOCKED'
}

export enum HealthStatus {
  UP = 'UP',
  DOWN = 'DOWN'
}

export enum ToastType {
  INFO = 'info',
  SUCCESS = 'success',
  WARNING = 'warning',
  ERROR = 'error'
}

export const UI_CONSTANTS = {
  EMPTY_PLACEHOLDER: '—',
  DEFAULT_PAGE_SIZE: 20
} as const;
