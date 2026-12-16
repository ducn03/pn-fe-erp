import type { StatTrend } from '$ui';

export interface StatMetric {
  id: string;
  title: string;
  value: string;
  change: string;
  trend: StatTrend;
}

export interface ServiceHealth {
  name: string;
  serviceId: string;
  port: number;
  status: 'UP' | 'DOWN' | 'CONNECTING';
  uptime: string;
}
