import { API_BASE_URL, ENDPOINTS } from '$core/api';
import { HealthStatus } from '$core/constants';
import type { HealthIndicator, ServiceHealthData } from './health.types';

interface ActuatorComponent {
  status?: string;
  details?: Record<string, unknown>;
}

interface ActuatorHealthPayload {
  status?: string;
  components?: Record<string, ActuatorComponent | undefined>;
}

function parseDiskMetrics(details: Record<string, unknown> | undefined) {
  if (!details || typeof details.total !== 'number' || typeof details.free !== 'number') {
    return {
      totalGb: 0,
      freeGb: 0,
      usagePercent: 0
    };
  }

  const totalGb = Math.round(details.total / (1024 * 1024 * 1024));
  const freeGb = Math.round(details.free / (1024 * 1024 * 1024));
  let usagePercent = 0;
  if (totalGb > 0) {
    usagePercent = Math.round(((totalGb - freeGb) / totalGb) * 100);
  }

  return {
    totalGb,
    freeGb,
    usagePercent
  };
}

function resolveServiceStatus(rawStatus: string | undefined): HealthStatus {
  if (rawStatus === HealthStatus.UP) {
    return HealthStatus.UP;
  }
  return HealthStatus.DOWN;
}

async function fetchActuatorHealth(
  endpoint: string,
  meta: { serviceId: string; name: string; port: number; includeDb?: boolean }
): Promise<ServiceHealthData> {
  try {
    const res = await fetch(`${API_BASE_URL}${endpoint}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as ActuatorHealthPayload;
    const diskMetrics = parseDiskMetrics(data.components?.diskSpace?.details);

    const result: ServiceHealthData = {
      serviceId: meta.serviceId,
      name: meta.name,
      port: meta.port,
      status: resolveServiceStatus(data.status),
      diskSpace: diskMetrics,
      components: data.components as Record<string, HealthIndicator> | undefined
    };

    if (meta.includeDb) {
      const db = data.components?.db;
      let dbType = 'PostgreSQL';
      if (typeof db?.details?.database === 'string') {
        dbType = db.details.database;
      }
      let dbStatus = HealthStatus.UP;
      if (db?.status) {
        dbStatus = resolveServiceStatus(db.status);
      }
      result.database = {
        type: dbType,
        status: dbStatus
      };
    }

    return result;
  } catch {
    return {
      serviceId: meta.serviceId,
      name: meta.name,
      port: meta.port,
      status: HealthStatus.DOWN
    };
  }
}

export async function getGatewayHealth(): Promise<ServiceHealthData> {
  return await fetchActuatorHealth(ENDPOINTS.GATEWAY.HEALTH, {
    serviceId: 'pn-api-gateway',
    name: 'Spring Cloud API Gateway',
    port: 9000
  });
}

export async function getIdentityHealth(): Promise<ServiceHealthData> {
  return await fetchActuatorHealth(ENDPOINTS.GATEWAY.IDENTITY_HEALTH, {
    serviceId: 'pn-identity',
    name: 'Identity & Authentication Service',
    port: 9001,
    includeDb: true
  });
}

export async function getHrmHealth(): Promise<ServiceHealthData> {
  return await fetchActuatorHealth(ENDPOINTS.GATEWAY.HRM_HEALTH, {
    serviceId: 'pn-hrm',
    name: 'HRM & Payroll Service',
    port: 9002,
    includeDb: true
  });
}

export async function getTicketHealth(): Promise<ServiceHealthData> {
  return await fetchActuatorHealth(ENDPOINTS.GATEWAY.TICKET_HEALTH, {
    serviceId: 'pn-ticket',
    name: 'Task, File & Notification Service',
    port: 9003,
    includeDb: true
  });
}

export async function getEcommerceHealth(): Promise<ServiceHealthData> {
  return await fetchActuatorHealth(ENDPOINTS.GATEWAY.ECOMMERCE_HEALTH, {
    serviceId: 'pn-ecommerce',
    name: 'E-commerce Reconciliation & Invoice Service',
    port: 9004,
    includeDb: true
  });
}

export async function getAllServicesHealth(): Promise<ServiceHealthData[]> {
  return await Promise.all([
    getGatewayHealth(),
    getIdentityHealth(),
    getHrmHealth(),
    getTicketHealth(),
    getEcommerceHealth()
  ]);
}
