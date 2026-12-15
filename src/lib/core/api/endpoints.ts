/**
 * Centralized API Endpoints for Premier Nuts ERP
 * Supports pn-api-gateway (port 9000) and direct pn-identity dev mode (port 9001)
 */

export const DEFAULT_GATEWAY_URL = 'http://localhost:9000';
export const DEFAULT_IDENTITY_URL = 'http://localhost:9001';

function resolveGatewayUrl(): string {
  if (typeof window !== 'undefined' && (window as any).__PN_GATEWAY_URL__) {
    return (window as any).__PN_GATEWAY_URL__;
  }
  return DEFAULT_GATEWAY_URL;
}

function resolveIdentityUrl(): string {
  if (typeof window !== 'undefined' && (window as any).__PN_IDENTITY_URL__) {
    return (window as any).__PN_IDENTITY_URL__;
  }
  return DEFAULT_IDENTITY_URL;
}

function resolveApiBaseUrl(): string {
  if (typeof window !== 'undefined' && (window as any).__PN_API_URL__) {
    return (window as any).__PN_API_URL__;
  }
  return resolveGatewayUrl();
}

export const GATEWAY_URL = resolveGatewayUrl();
export const IDENTITY_DIRECT_URL = resolveIdentityUrl();
export const API_BASE_URL = resolveApiBaseUrl();

export const ENDPOINTS = {
  // Gateway & System Health
  GATEWAY: {
    HEALTH: '/actuator/health',
    INFO: '/actuator/info'
  },
  // pn-identity Service (Direct /api/v1/** via Gateway :9000)
  IDENTITY: {
    LOGIN: '/api/v1/auth/login',
    REFRESH: '/api/v1/auth/refresh',
    LOGOUT: '/api/v1/auth/logout',
    ME: '/api/v1/auth/me',
    USERS: '/api/v1/users',
    GENERATE_USERNAME: '/api/v1/users/generate-username',
    CHECK_USERNAME: '/api/v1/users/check-username',
    CHECK_EMAIL: '/api/v1/users/check-email',
    COMPANY: '/api/v1/company',
    COMPANY_RESOURCES: '/api/v1/company/resources',
    COMPANY_ORG_CHART: '/api/v1/company/org-chart',
    COMPANIES: '/api/v1/companies',
    DEPARTMENTS: '/api/v1/departments',
    ROLES: '/api/v1/roles',
    PERMISSIONS: '/api/v1/permissions',
    ROLES_PERMISSIONS: (roleId: number | string) => `/api/v1/roles/${roleId}/permissions`,
    LOGS_LOGIN: '/api/v1/logs/login'
  }
} as const;
