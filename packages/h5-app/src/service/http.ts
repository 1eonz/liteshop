import axios, { CanceledError, type InternalAxiosRequestConfig } from 'axios';
import type { ApiEnvelope } from '@liteshop/shared-types';
import { getAccessToken } from '../store/session';
import { useSessionStore } from '../store/session';

/** H5 统一 HTTP 客户端，认证、错误转换和请求 ID 在 service 层集中接入。 */
export const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE ?? '/api/v1',
  timeout: 10_000,
  withCredentials: true,
});

const refreshClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE ?? '/api/v1',
  timeout: 10_000,
  withCredentials: true,
});

let refreshPromise: Promise<string | null> | null = null;
let refreshVersion = -1;

interface SessionRequestConfig extends InternalAxiosRequestConfig {
  _sessionVersion?: number;
  _liteshopRetried?: boolean;
}

interface RefreshTokenPayload {
  accessToken: string;
  expiresIn?: number;
}

function readRefreshTokenPayload(payload: unknown): RefreshTokenPayload {
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new Error('刷新令牌响应格式无效');
  }
  const data = payload.data;
  if (!data || typeof data !== 'object' || !('accessToken' in data)) {
    throw new Error('刷新令牌响应格式无效');
  }
  const accessToken = data.accessToken;
  if (typeof accessToken !== 'string' || accessToken.length === 0) {
    throw new Error('刷新令牌响应格式无效');
  }
  const expiresIn =
    'expiresIn' in data && typeof data.expiresIn === 'number' ? data.expiresIn : undefined;
  return { accessToken, expiresIn };
}

async function refreshAccessToken(version: number): Promise<string | null> {
  if (!refreshPromise || refreshVersion !== version) {
    refreshVersion = version;
    refreshPromise = refreshClient
      .post<ApiEnvelope<{ accessToken: string }>>('/auth/refresh')
      .then((response) => {
        if (useSessionStore.getState().version !== version) return null;
        const token = readRefreshTokenPayload(response.data);
        useSessionStore.getState().setAccessToken(token.accessToken, token.expiresIn);
        return token.accessToken;
      })
      .catch(() => {
        if (useSessionStore.getState().version === version) useSessionStore.getState().clear();
        return null;
      })
      .finally(() => {
        if (refreshVersion === version) refreshPromise = null;
      });
  }
  return refreshPromise;
}

/** 仅把网络不可用或服务端错误视为演示数据回退，权限和业务错误必须继续抛出。 */
export function isRecoverableApiError(error: unknown): boolean {
  if (!import.meta.env.DEV) return false;
  if (axios.isAxiosError(error)) return !error.response || error.response.status >= 500;
  return error instanceof Error && error.message === 'API 响应格式无效';
}

httpClient.interceptors.request.use((config) => {
  const request = config as SessionRequestConfig;
  request._sessionVersion ??= useSessionStore.getState().version;
  if (request._sessionVersion !== useSessionStore.getState().version) throw new CanceledError();
  const accessToken = getAccessToken();
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`);
  if (!config.headers.get('X-Request-Id')) config.headers.set('X-Request-Id', crypto.randomUUID());
  return config;
});

httpClient.interceptors.response.use(
  (response) => {
    if ((response.config as SessionRequestConfig)._sessionVersion !== useSessionStore.getState().version) {
      throw new CanceledError();
    }
    const payload: unknown = response.data;
    if (
      typeof payload === 'string' ||
      !payload ||
      typeof payload !== 'object' ||
      !('data' in payload)
    ) {
      return Promise.reject(new Error('API 响应格式无效'));
    }
    return response;
  },
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || error.response?.status !== 401 || !error.config) {
      return Promise.reject(error);
    }
    const requestConfig = error.config as SessionRequestConfig;
    if (requestConfig._sessionVersion !== useSessionStore.getState().version) {
      throw new CanceledError();
    }
    const requestUrl = requestConfig.url ?? '';
    if (
      requestConfig._liteshopRetried ||
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/refresh') ||
      requestUrl.includes('/auth/logout')
    ) {
      return Promise.reject(error);
    }
    const accessToken = await refreshAccessToken(requestConfig._sessionVersion);
    if (!accessToken) return Promise.reject(error);
    requestConfig._liteshopRetried = true;
    requestConfig.headers.set('Authorization', `Bearer ${accessToken}`);
    return httpClient.request(requestConfig);
  },
);
