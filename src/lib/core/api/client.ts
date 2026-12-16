/**
 * Enterprise Fetch Client for Premier Nuts ERP
 * Communicates strictly via pn-api-gateway (port 9000)
 */

import { API_BASE_URL, ENDPOINTS } from './endpoints';
import { STORAGE_KEYS } from '../constants/storage.constants';
import { authStore } from '../stores/auth.svelte';

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions extends RequestInit {
  params?: QueryParams;
  token?: string;
  baseUrl?: string;
}

export interface ApiMeta {
  code?: string;
  message?: string;
  errors?: string[];
  pageIndex?: number;
  pageSize?: number;
  totalPages?: number;
  totalElements?: number;
  [key: string]: unknown;
}

export interface ApiEnvelope<T = unknown> {
  meta?: ApiMeta;
  data: T;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;

  constructor(message: string, status: number, code?: string, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

const SYSTEM_ERROR_MESSAGE =
  'Hệ thống có lỗi, vui lòng liên hệ quản trị viên hoặc hệ thống đang bảo trì, vui lòng quay lại sau ít phút nữa.';

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  setBaseUrl(url: string) {
    this.baseUrl = url;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  private getAuthToken(): string | null {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    }
    return null;
  }

  private buildUrl(path: string, params?: QueryParams, baseUrlOverride?: string): string {
    let base = this.baseUrl;
    if (baseUrlOverride) {
      base = baseUrlOverride;
    }
    let target = `${base}${path}`;
    if (path.startsWith('http')) {
      target = path;
    }
    const url = new URL(target);
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null) {
          url.searchParams.append(key, String(val));
        }
      });
    }
    return url.toString();
  }

  private serializeBody(body: unknown): string | undefined {
    if (body !== undefined && body !== null) {
      return JSON.stringify(body);
    }
    return undefined;
  }

  private validateEnvelope<T>(json: unknown, httpStatus: number): T {
    if (json && typeof json === 'object' && 'meta' in json) {
      const meta = (json as ApiEnvelope<T>).meta;
      if (meta && typeof meta === 'object') {
        const metaCode = String(meta.code || '');
        if (metaCode && metaCode !== '200' && metaCode !== '0') {
          let errorMsg = meta.message || `Yêu cầu không thành công (Mã lỗi ${metaCode})`;
          if (Array.isArray(meta.errors) && meta.errors.length > 0) {
            errorMsg = meta.errors[0];
          }
          if (metaCode.startsWith('5') || metaCode === '50000001') {
            errorMsg = SYSTEM_ERROR_MESSAGE;
          }
          throw new ApiError(errorMsg, httpStatus, metaCode, json);
        }
      }
    }
    return json as T;
  }

  private async buildHttpError(response: Response): Promise<ApiError> {
    let errorData: unknown = null;
    try {
      errorData = await response.json();
    } catch {
      errorData = await response.text();
    }

    let code: string | undefined = undefined;
    let msg = `Yêu cầu thất bại (HTTP ${response.status})`;

    if (errorData && typeof errorData === 'object') {
      const errObj = errorData as Record<string, unknown>;
      if (errObj.meta && typeof errObj.meta === 'object') {
        const meta = errObj.meta as ApiMeta;
        code = meta.code;
        if (meta.message) {
          msg = meta.message;
        }
        if (Array.isArray(meta.errors) && meta.errors.length > 0) {
          msg = meta.errors[0];
        }
      } else {
        if (typeof errObj.message === 'string') {
          msg = errObj.message;
        } else if (typeof errObj.error === 'string') {
          msg = errObj.error;
        }
        if (typeof errObj.code === 'string') {
          code = errObj.code;
        }
      }
    }

    if (response.status >= 500 || (code && code.startsWith('5'))) {
      msg = SYSTEM_ERROR_MESSAGE;
    }

    return new ApiError(msg, response.status, code, errorData);
  }

  private unwrapData<T>(payload: unknown): T {
    if (payload && typeof payload === 'object' && 'data' in payload) {
      return (payload as ApiEnvelope<T>).data;
    }
    return payload as T;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { params, token, baseUrl, headers = {}, ...rest } = options;
    const url = this.buildUrl(path, params, baseUrl);

    let authToken = this.getAuthToken();
    if (token) {
      authToken = token;
    }

    const finalHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    };
    if (authToken) {
      finalHeaders['Authorization'] = `Bearer ${authToken}`;
    }
    if (headers) {
      Object.assign(finalHeaders, headers);
    }

    try {
      const response = await fetch(url, {
        ...rest,
        headers: finalHeaders
      });

      if (!response.ok) {
        const isAuthEndpoint =
          path === ENDPOINTS.IDENTITY.LOGIN || path === ENDPOINTS.IDENTITY.REFRESH;

        if (response.status === 401 && !isAuthEndpoint) {
          const refreshed = await authStore.refreshSession();
          if (refreshed && authStore.token) {
            finalHeaders['Authorization'] = `Bearer ${authStore.token}`;
            const retryResponse = await fetch(url, {
              ...rest,
              headers: finalHeaders
            });

            if (retryResponse.ok) {
              if (retryResponse.status === 204) {
                return null as unknown as T;
              }
              const retryJson = await retryResponse.json();
              return this.validateEnvelope<T>(retryJson, retryResponse.status);
            }
            throw await this.buildHttpError(retryResponse);
          }
        }

        throw await this.buildHttpError(response);
      }

      if (response.status === 204) {
        return null as unknown as T;
      }

      const json = await response.json();
      return this.validateEnvelope<T>(json, response.status);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        throw err;
      }
      let errMsg = 'Lỗi mạng hoặc không thể kết nối tới dịch vụ backend';
      if (err instanceof Error && err.message) {
        errMsg = err.message;
      }
      throw new ApiError(errMsg, 0, 'NETWORK_ERROR', err);
    }
  }

  get<T>(path: string, params?: QueryParams, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'GET', params });
  }

  async getData<T>(path: string, params?: QueryParams, options?: RequestOptions): Promise<T> {
    const res = await this.get<ApiEnvelope<T> | T>(path, params, options);
    return this.unwrapData<T>(res);
  }

  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, {
      ...options,
      method: 'POST',
      body: this.serializeBody(body)
    });
  }

  async postData<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const res = await this.post<ApiEnvelope<T> | T>(path, body, options);
    return this.unwrapData<T>(res);
  }

  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, {
      ...options,
      method: 'PUT',
      body: this.serializeBody(body)
    });
  }

  async putData<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const res = await this.put<ApiEnvelope<T> | T>(path, body, options);
    return this.unwrapData<T>(res);
  }

  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, {
      ...options,
      method: 'PATCH',
      body: this.serializeBody(body)
    });
  }

  async patchData<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const res = await this.patch<ApiEnvelope<T> | T>(path, body, options);
    return this.unwrapData<T>(res);
  }

  delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }

  async postFormData<T>(path: string, formData: FormData, options?: RequestOptions): Promise<T> {
    const { params, token, baseUrl, headers = {} } = options || {};
    const url = this.buildUrl(path, params, baseUrl);
    let authToken = this.getAuthToken();
    if (token) {
      authToken = token;
    }

    const finalHeaders: Record<string, string> = {
      Accept: 'application/json'
    };
    if (authToken) {
      finalHeaders['Authorization'] = `Bearer ${authToken}`;
    }
    if (headers) {
      Object.assign(finalHeaders, headers);
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: finalHeaders,
      body: formData
    });

    if (!response.ok) {
      if (response.status === 401) {
        const refreshed = await authStore.refreshSession();
        if (refreshed && authStore.token) {
          finalHeaders['Authorization'] = `Bearer ${authStore.token}`;
          const retry = await fetch(url, {
            method: 'POST',
            headers: finalHeaders,
            body: formData
          });
          if (retry.ok) {
            const retryJson = await retry.json();
            return this.unwrapData<T>(this.validateEnvelope<ApiEnvelope<T> | T>(retryJson, retry.status));
          }
          throw await this.buildHttpError(retry);
        }
      }
      throw await this.buildHttpError(response);
    }

    const json = await response.json();
    return this.unwrapData<T>(this.validateEnvelope<ApiEnvelope<T> | T>(json, response.status));
  }

  async downloadBlob(path: string, params?: QueryParams): Promise<{ blob: Blob; filename: string }> {
    const url = this.buildUrl(path, params);
    const authToken = this.getAuthToken();
    const headers: Record<string, string> = {};
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }

    let response = await fetch(url, { method: 'GET', headers });
    if (response.status === 401) {
      const refreshed = await authStore.refreshSession();
      if (refreshed && authStore.token) {
        headers['Authorization'] = `Bearer ${authStore.token}`;
        response = await fetch(url, { method: 'GET', headers });
      }
    }
    if (!response.ok) {
      throw await this.buildHttpError(response);
    }

    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    let filename = 'download';
    const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8Match && utf8Match[1]) {
      filename = decodeURIComponent(utf8Match[1]);
    } else {
      const plainMatch = disposition.match(/filename="?([^";]+)"?/i);
      if (plainMatch && plainMatch[1]) {
        filename = plainMatch[1];
      }
    }
    return { blob, filename };
  }
}

export const apiClient = new ApiClient();
export default apiClient;
