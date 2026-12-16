/**
 * Centralized API Endpoints for Premier Nuts ERP
 * 100% Gateway-routed via pn-api-gateway (port 9000)
 */

export const DEFAULT_GATEWAY_URL = 'http://localhost:9000';

function resolveGatewayUrl(): string {
  if (typeof window !== 'undefined') {
    if (window.__PN_GATEWAY_URL__) {
      return window.__PN_GATEWAY_URL__;
    }
    if (window.location && window.location.hostname) {
      return `${window.location.protocol}//${window.location.hostname}:9000`;
    }
  }
  return DEFAULT_GATEWAY_URL;
}

function resolveApiBaseUrl(): string {
  if (typeof window !== 'undefined' && window.__PN_API_URL__) {
    return window.__PN_API_URL__;
  }
  return resolveGatewayUrl();
}

export const API_BASE_URL = resolveApiBaseUrl();

export const ENDPOINTS = {
  // Gateway & Downstream Health (all routed through :9000)
  GATEWAY: {
    HEALTH: '/actuator/health',
    INFO: '/actuator/info',
    IDENTITY_HEALTH: '/actuator/identity/health',
    HRM_HEALTH: '/actuator/hrm/health',
    TICKET_HEALTH: '/actuator/ticket/health',
    ECOMMERCE_HEALTH: '/actuator/ecommerce/health'
  },
  // pn-identity Service (:9001 via Gateway :9000)
  IDENTITY: {
    LOGIN: '/api/v1/auth/login',
    REFRESH: '/api/v1/auth/refresh',
    LOGOUT: '/api/v1/auth/logout',
    ME: '/api/v1/auth/me',
    USERS: '/api/v1/users',
    USER_BY_ID: (id: number | string) => `/api/v1/users/${id}`,
    USER_STATUS: (id: number | string) => `/api/v1/users/${id}/status`,
    GENERATE_USERNAME: '/api/v1/users/generate-username',
    COMPANY: '/api/v1/company',
    COMPANY_RESOURCES: '/api/v1/company/resources',
    COMPANY_ORG_CHART: '/api/v1/company/org-chart',
    DEPARTMENTS: '/api/v1/departments',
    ROLES: '/api/v1/roles',
    PERMISSIONS: '/api/v1/permissions',
    ROLES_PERMISSIONS: (roleId: number | string) => `/api/v1/roles/${roleId}/permissions`,
    LOGS_LOGIN: '/api/v1/logs/login'
  },
  // pn-ticket Service (:9003 via Gateway :9000)
  TICKET: {
    TASKS: '/api/v1/tasks',
    TASK_SUMMARY: '/api/v1/tasks/summary',
    TASK_ASSIGNEES: '/api/v1/tasks/assignees',
    TASK_BY_ID: (id: number | string) => `/api/v1/tasks/${id}`,
    TASK_STATUS: (id: number | string) => `/api/v1/tasks/${id}/status`,
    TASK_ATTACHMENTS: (id: number | string) => `/api/v1/tasks/${id}/attachments`,
    TASK_SUBMISSIONS: (id: number | string) => `/api/v1/tasks/${id}/submissions`,
    TASK_COMMENTS: (id: number | string) => `/api/v1/tasks/${id}/comments`,
    NOTIFICATIONS: '/api/v1/notifications',
    NOTIFICATIONS_UNREAD_COUNT: '/api/v1/notifications/unread-count',
    NOTIFICATION_READ: (id: number | string) => `/api/v1/notifications/${id}/read`,
    NOTIFICATIONS_READ_ALL: '/api/v1/notifications/read-all',
    FILE_DOWNLOAD: (id: number | string) => `/api/v1/files/${id}/download`
  },
  // pn-ecommerce Service (:9004 via Gateway :9000)
  ECOMMERCE: {
    IMPORT_TIKTOK: '/api/v1/ecommerce/imports/tiktok',
    IMPORTS: '/api/v1/ecommerce/imports',
    RECONCILIATION: '/api/v1/ecommerce/reconciliation',
    INVOICES: '/api/v1/ecommerce/invoices',
    INVOICE_BY_ID: (id: number | string) => `/api/v1/ecommerce/invoices/${id}`,
    INVOICE_BULK_TAX: '/api/v1/ecommerce/invoices/bulk-tax',
    EXPORT_TIKTOK: '/api/v1/ecommerce/export/tiktok',
    SKU_MAPPINGS: '/api/v1/ecommerce/sku-mappings',
    SKU_MAPPING_BY_ID: (id: number | string) => `/api/v1/ecommerce/sku-mappings/${id}`,
    WITHDRAWALS: '/api/v1/ecommerce/withdrawals'
  }
} as const;
