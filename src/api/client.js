const configuredApiBase = (process.env.REACT_APP_API_BASE || '').trim().replace(/\/+$/, '');

if (configuredApiBase) {
  const parsedApiBase = new URL(configuredApiBase);
  if (parsedApiBase.origin !== configuredApiBase || parsedApiBase.username || parsedApiBase.password ||
    (process.env.NODE_ENV === 'production' && parsedApiBase.protocol !== 'https:')) {
    throw new Error('REACT_APP_API_BASE must be an HTTPS API origin without a path or credentials.');
  }
} else if (process.env.NODE_ENV === 'production') {
  throw new Error('REACT_APP_API_BASE must be set for production builds.');
}

export const API_BASE_URL = configuredApiBase;

let sessionController = new AbortController();
let csrfToken = null;
let csrfRequest = null;
let unauthorizedHandler = null;

export function resolveApiUrl(path) {
  if (typeof path !== 'string' || !/^\/api(?:\/|$)/.test(path)) throw new Error('Only same-application API paths are allowed.');
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

export function resetApiSession() {
  sessionController.abort();
  sessionController = new AbortController();
  csrfToken = null;
  csrfRequest = null;
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  if (csrfRequest) return csrfRequest;
  const controller = sessionController;
  csrfRequest = globalThis.fetch(resolveApiUrl('/api/auth/csrf'), {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    signal: controller.signal
  }).then(async response => {
    if (!response.ok) throw new Error('Could not establish a secure request token.');
    const data = await response.json();
    if (!data || typeof data.csrfToken !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(data.csrfToken)) {
      throw new Error('The server returned an invalid request token.');
    }
    if (sessionController !== controller) throw new DOMException('Session changed.', 'AbortError');
    csrfToken = data.csrfToken;
    return csrfToken;
  }).finally(() => {
    if (sessionController === controller) csrfRequest = null;
  });
  return csrfRequest;
}

function abortControllerFor(signal, sessionSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (sessionSignal.aborted || (signal && signal.aborted)) controller.abort();
  else {
    sessionSignal.addEventListener('abort', abort, { once: true });
    if (signal) signal.addEventListener('abort', abort, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      sessionSignal.removeEventListener('abort', abort);
      if (signal) signal.removeEventListener('abort', abort);
    }
  };
}

export async function apiFetch(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const sessionAtStart = sessionController;
  const signal = abortControllerFor(options.signal, sessionAtStart.signal);
  const headers = new Headers(options.headers || {});
  headers.delete('Authorization');
  try {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) headers.set('X-CSRF-Token', await getCsrfToken());
    if (sessionController !== sessionAtStart || signal.signal.aborted) throw new DOMException('Session changed.', 'AbortError');
    const response = await globalThis.fetch(resolveApiUrl(path), {
      ...options,
      method,
      headers,
      credentials: 'include',
      signal: signal.signal
    });
    if (response.status === 401 && !path.startsWith('/api/auth/')) {
      resetApiSession();
      if (unauthorizedHandler) unauthorizedHandler();
    }
    return response;
  } finally {
    signal.cleanup();
  }
}

export function createAuthenticatedEventSource(path) {
  return new EventSource(resolveApiUrl(path), { withCredentials: true });
}