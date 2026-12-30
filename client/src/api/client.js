const TOKEN_KEY = 'sprintiq_token';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export function resolveApiUrl(path) {
  if (!API_BASE || /^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export function resolveWsUrl(token) {
  const explicitWs = (import.meta.env.VITE_WS_URL || '').replace(/\/$/, '');
  const encoded = encodeURIComponent(token);
  if (explicitWs) {
    return `${explicitWs}/ws?token=${encoded}`;
  }
  if (API_BASE && /^https?:\/\//i.test(API_BASE)) {
    const wsBase = API_BASE.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
    return `${wsBase}/ws?token=${encoded}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?token=${encoded}`;
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

const WAKE_RETRY_STATUSES = new Set([502, 503, 504]);
const WAKE_RETRY_DELAYS = [2000, 4000, 6000];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function apiRequest(path, options = {}) {
  const { retryOnWake, ...fetchOptions } = options;
  const token = getToken();
  const method = String(fetchOptions.method || 'GET').toUpperCase();
  const isFormData = fetchOptions.body instanceof FormData;
  const hasBody = fetchOptions.body !== undefined && fetchOptions.body !== null;
  const isHealthCheck =
    path === '/api/health' ||
    path.startsWith('/api/health?') ||
    path === '/api/live' ||
    path.startsWith('/api/live?');

  const shouldRetryOnWake =
    typeof retryOnWake === 'boolean'
      ? retryOnWake
      : !isHealthCheck && (method === 'GET' || method === 'HEAD' || path === '/api/auth/login');

  const headers = {
    ...(hasBody && !isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(token && !isHealthCheck ? { Authorization: `Bearer ${token}` } : {}),
    ...(fetchOptions.headers || {}),
  };

  const requestInit = {
    ...fetchOptions,
    headers,
    body: isFormData
      ? fetchOptions.body
      : fetchOptions.body !== undefined && typeof fetchOptions.body !== 'string'
      ? JSON.stringify(fetchOptions.body)
      : fetchOptions.body,
  };

  const maxAttempts = shouldRetryOnWake ? WAKE_RETRY_DELAYS.length + 1 : 1;
  let response;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      response = await fetch(resolveApiUrl(path), requestInit);
      if (
        shouldRetryOnWake &&
        WAKE_RETRY_STATUSES.has(response.status) &&
        attempt < maxAttempts - 1
      ) {
        await sleep(WAKE_RETRY_DELAYS[attempt]);
        continue;
      }
      break;
    } catch {
      if (shouldRetryOnWake && attempt < maxAttempts - 1) {
        await sleep(WAKE_RETRY_DELAYS[attempt]);
        continue;
      }
      throw new ApiError(
        'Unable to reach the server. The backend may be waking up — please wait a few seconds and try again.',
        0
      );
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    if (response.status === 401 && !path.includes('/api/auth/login')) {
      setToken(null);
      window.dispatchEvent(new CustomEvent('sprintiq:unauthorized'));
    }
    const fallbackError =
      WAKE_RETRY_STATUSES.has(response.status)
        ? `Backend API is starting up or temporarily unavailable (HTTP ${response.status}). Please wait a moment and try again.`
        : `Request failed with status ${response.status}`;
    throw new ApiError(
      data?.error || fallbackError,
      response.status,
      data
    );
  }

  return data;
}

export const api = {
  get: (path) => apiRequest(path, { method: 'GET' }),
  post: (path, body) => apiRequest(path, { method: 'POST', body }),
  put: (path, body) => apiRequest(path, { method: 'PUT', body }),
  del: (path) => apiRequest(path, { method: 'DELETE' }),
  upload: (path, formData) => apiRequest(path, { method: 'POST', body: formData }),
};
