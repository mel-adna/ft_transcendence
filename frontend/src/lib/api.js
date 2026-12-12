import axios from 'axios';
import { socketClient } from '../infrastructure/socket/SocketClient';

const EXPIRY_KEY = 'accessTokenExpiresAt';
const RENEW_BEFORE_EXPIRY_MS = 60 * 1000;
const RENEW_SPREAD_MS = 30 * 1000;
const RENEW_RETRY_MS = 15 * 1000;
const REFRESH_LOCK = 'teampulse-token-refresh';

let renewTimer = null;

const baseURL = import.meta.env.VITE_CORE_API_URL ?? 'http://localhost:8080/api/v1';

export const CHAT_API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5005/api';

const AUTH_PATHS = [
  '/auth/login',
  '/auth/signup',
  '/auth/verify-email',
  '/auth/google',
  '/auth/refresh',
  '/auth/logout',
  '/auth/csrf',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/resend-verification',
];

export function getTokenExpiry() {
  const expiry = Number(localStorage.getItem(EXPIRY_KEY));

  return Number.isFinite(expiry) && expiry > 0 ? expiry : null;
}

export function setTokenExpiry(value) {
  if (Number.isFinite(value) && value > 0) {
    localStorage.setItem(EXPIRY_KEY, String(value));
    scheduleRenewal();
  }
}

// The server stamps the expiry with its own clock. Move it onto this browser's clock, using
// the Date header of the same response, so a clock difference cannot make a new token look
// expired (renewing in a loop) or an expired one look valid.
export function tokenExpiryOf(response) {
  const expiresAt = Number(response?.data?.accessTokenExpiresAt);
  const serverNow = Date.parse(response?.headers?.date ?? '');

  return Number.isFinite(serverNow) ? expiresAt + Date.now() - serverNow : expiresAt;
}

export function clearToken() {
  clearTimeout(renewTimer);
  localStorage.removeItem(EXPIRY_KEY);
}

function expiresSoon() {
  const expiry = getTokenExpiry();
  return expiry !== null && expiry - Date.now() < RENEW_BEFORE_EXPIRY_MS;
}

function scheduleRenewal() {
  clearTimeout(renewTimer);
  const expiry = getTokenExpiry();
  if (expiry === null)
    return;

  const delay = expiry - Date.now()
    - RENEW_BEFORE_EXPIRY_MS
    - Math.random() * RENEW_SPREAD_MS;
  renewTimer = setTimeout(
    () => renew(expiry),
    Math.max(delay, 0)
  );
}

function canRetryRenewal(error) {
  const status = error?.response?.status;
  return !status || status === 429 || status >= 500;
}

function renew(expiry) {
  if (getTokenExpiry() !== expiry) {
    scheduleRenewal();
    return;
  }

  refreshAccessToken().catch((error) => {
    if (getTokenExpiry() !== expiry) return;

    if (!canRetryRenewal(error)) {
      goToLogin();
      return;
    }

    renewTimer = setTimeout(
      () => renew(expiry),
      RENEW_RETRY_MS + Math.random() * RENEW_RETRY_MS
    );
  });
}

export function postWithoutSession(path, body) {
  return api.post(path, body);
}

export async function revokeRefreshToken() {
  if (refreshPromise) {
    await refreshPromise.catch(() => {});
  }

  try {
    await api.post('/auth/logout');
  } catch {
    // Sign out of this browser even when the server does not answer.
  } finally {
    clearToken();
  }
}

const api = axios.create({
  baseURL,
  withCredentials: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  headers: { 'Content-Type': 'application/json' },
});

export async function initializeCsrf() {
  await api.get('/auth/csrf');
}

api.interceptors.request.use(async (config) => {
  if (!isAuthPath(config.url) && expiresSoon()) {
    await refreshAccessToken().catch(() => { });
  }

  const method = (config.method ?? 'get').toUpperCase();

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!document.cookie.split(';').some(
      cookie => cookie.trim().startsWith('XSRF-TOKEN=')
    )) {
      await initializeCsrf();
    }
  }

  return config;
});

function isAuthPath(url) {
  return AUTH_PATHS.some((path) => String(url ?? '').includes(path));
}

function isSessionExpired({ status }) {
  return status === 401;
}

export function isEmailNotVerified(error) {
  const response = error?.response;
  if (response?.status !== 403) return false;
  if (response.data?.errors?.errorCode === 'EMAIL_NOT_VERIFIED') return true;
  return /not verified|account is disabled/i.test(String(response.data?.message ?? ''));
}

function shouldRefresh({ status, url, hasRetried }) {
  if (!isSessionExpired({ status }))
    return false;
  if (hasRetried)
    return false;
  if (isAuthPath(url))
    return false;
  return Boolean(getTokenExpiry());
}

function goToLogin() {
  clearToken();
  if (window.location.pathname !== '/login') {
    window.location.replace('/login');
  }
}

let refreshPromise = null;

function requestRefresh() {
  return api.post('/auth/refresh').then((response) => {
    setTokenExpiry(tokenExpiryOf(response));
    socketClient.updateToken();
    return response.data;
  });
}

function refreshAcrossTabs() {
  const expiryBefore = getTokenExpiry();
  if (!navigator.locks) return requestRefresh();

  return navigator.locks.request(REFRESH_LOCK, () => {
    const expiry = getTokenExpiry();
    if (expiry !== null && expiry !== expiryBefore && !expiresSoon()) {
      scheduleRenewal();
      socketClient.updateToken();
      return { accessTokenExpiresAt: expiry };
    }
    return requestRefresh();
  });
}

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = refreshAcrossTabs().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (!original || !isSessionExpired({ status })) {
      return Promise.reject(error);
    }

    if (!shouldRefresh({
      status,
      url: original.url,
      hasRetried: original.hasRetried,
    })) {
      return Promise.reject(error);
    }

    original.hasRetried = true;

    try {
      await refreshAccessToken();
      return api(original);
    } catch (refreshError) {
      if ([400, 401, 403].includes(
        refreshError.response?.status
      )) {
        goToLogin();
      }
      return Promise.reject(refreshError);
    }
  },
);

function waitLabel(seconds) {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

export function getErrorMessage(error) {
  const status = error?.response?.status;
  const data = error?.response?.data;

  if (status === 429) {
    const seconds = Number(data?.errors?.retryAfterSeconds);
    if (Number.isFinite(seconds) && seconds > 0) {
      return `Too many attempts. Try again in ${waitLabel(seconds)}.`;
    }
    return 'Too many attempts. Please wait a moment and try again.';
  }

  const text = typeof data === 'string' ? data.trim() : '';
  if (text && !text.startsWith('<')) return text;
  const fieldError = data?.errors && typeof data.errors === 'object' ? Object.values(data.errors)[0] : null;
  // For a validation error the field message says what to fix; the top-level one only says "Validation failed".
  if (fieldError && data?.message === 'Validation failed') return String(fieldError);
  if (data?.message) return data.message;
  if (fieldError) return String(fieldError);
  if (error?.message === 'Network Error' || [502, 503, 504].includes(status)) {
    return 'Cannot reach the server. Check that the backend is running.';
  }
  return 'Something went wrong. Please try again.';
}

scheduleRenewal();

export default api;
