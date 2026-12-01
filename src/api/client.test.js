import { apiFetch, createAuthenticatedEventSource, resetApiSession, resolveApiUrl, setUnauthorizedHandler } from './client';

const originalFetch = global.fetch;

afterEach(() => {
  resetApiSession();
  setUnauthorizedHandler(null);
  global.fetch = originalFetch;
});

test('state-changing requests bootstrap CSRF and always send cookies, never bearer credentials', async () => {
  const csrfToken = 'A'.repeat(43);
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ csrfToken }) })
    .mockResolvedValueOnce({ ok: true, status: 200 });

  await apiFetch('/api/game/progress', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer should-not-be-sent' },
    body: '{}'
  });

  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(global.fetch.mock.calls[0][1].credentials).toBe('include');
  expect(global.fetch.mock.calls[1][0]).toBe(resolveApiUrl('/api/game/progress'));
  expect(global.fetch.mock.calls[1][1].credentials).toBe('include');
  expect(new Headers(global.fetch.mock.calls[1][1].headers).get('X-CSRF-Token')).toBe(csrfToken);
  expect(new Headers(global.fetch.mock.calls[1][1].headers).has('Authorization')).toBe(false);
});

test('unauthorized protected API responses clear cached session requests and notify auth state', async () => {
  const onUnauthorized = jest.fn();
  setUnauthorizedHandler(onUnauthorized);
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401 });

  const response = await apiFetch('/api/game/progress');
  expect(response.status).toBe(401);
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

test('presence EventSource is credentialed and API URLs reject non-API paths', () => {
  const originalEventSource = global.EventSource;
  const source = jest.fn();
  global.EventSource = source;
  try {
    createAuthenticatedEventSource('/api/auth/presence');
    expect(source).toHaveBeenCalledWith(resolveApiUrl('/api/auth/presence'), { withCredentials: true });
    expect(() => resolveApiUrl('https://attacker.example/api')).toThrow();
  } finally {
    global.EventSource = originalEventSource;
  }
});

test('session reset aborts in-flight requests', async () => {
  global.fetch = jest.fn((_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  }));
  const request = apiFetch('/api/game/progress');
  await Promise.resolve();
  resetApiSession();
  await expect(request).rejects.toHaveProperty('name', 'AbortError');
});