import axios from 'axios';
import { setApiBaseMeta } from './db';

// In-memory access token storage
let accessToken = null;
let authFailureHandler = null;

export const setAccessToken = (token) => {
  accessToken = token;
};

export const getAccessToken = () => accessToken;

export const setAuthFailureHandler = (handler) => {
  authFailureHandler = handler;
};

const rawApiUrl = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/+$/, '')
  : '';

const computedBaseUrl = rawApiUrl ? `${rawApiUrl}/api/v1` : '/api/v1';
setApiBaseMeta(computedBaseUrl).catch(() => {});

const api = axios.create({
  baseURL: computedBaseUrl,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

api.interceptors.request.use(
  (config) => {
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let isRefreshing = false;
let failedQueue = [];
let inflightRefreshPromise = null;

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

export const refreshAccessToken = async () => {
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }

  inflightRefreshPromise = (async () => {
    const refreshResponse = await axios.post(
      api.defaults.baseURL + '/auth/refresh',
      {},
      {
        withCredentials: true,
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      }
    );
    const payload = refreshResponse.data?.data;
    if (payload?.accessToken) {
      setAccessToken(payload.accessToken);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth:token-refreshed', { detail: { token: payload.accessToken } }));
      }
    }
    return payload;
  })().finally(() => {
    inflightRefreshPromise = null;
  });

  return inflightRefreshPromise;
};

export function isOfflineNetworkError(err) {
  if (!err) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (err.response) return false;
  return Boolean(err.isNetworkError || err.code === 'ERR_NETWORK' || err.message === 'Network Error');
}

api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config;

    const reqUrl = originalRequest?.url || '';
    const isAuthLifecycleReq =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/refresh') ||
      reqUrl.includes('/auth/logout');

    if (error.response?.status === 401 && !originalRequest._retry && !isAuthLifecycleReq) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const payload = await refreshAccessToken();
        const newAccessToken = payload?.accessToken;
        processQueue(null, newAccessToken);
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        setAccessToken(null);
        if (typeof authFailureHandler === 'function') {
          authFailureHandler();
        }
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    const baseMsg = error.response?.data?.message || error.message || 'Something went wrong';
    const fieldMsg = Array.isArray(error.response?.data?.errors) && error.response.data.errors[0]?.message;
    const message = fieldMsg ? `${baseMsg} ${fieldMsg}` : baseMsg;

    const normalizedError = new Error(message);
    normalizedError.response = error.response;
    normalizedError.status = error.response?.status;
    normalizedError.code = error.response?.data?.code || error.code;
    normalizedError.isNetworkError = !error.response;
    return Promise.reject(normalizedError);
  }
);

export default api;
