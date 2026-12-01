import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { io } from 'socket.io-client';
import App from './App';
import { apiFetch } from './api/client';
import { AuthProvider, useAuth } from './auth/AuthContext';

jest.mock('socket.io-client', () => ({
  io: jest.fn(() => {
    const handlers = {};
    return {
      connected: false,
      handlers,
      on(event, handler) { handlers[event] = handler; return this; },
      off(event) { delete handlers[event]; return this; },
      emit(event, payload, callback) {
        if (typeof payload === 'function') callback = payload;
        if (callback) callback({ error: 'offline' });
      },
      disconnect: jest.fn(),
    };
  }),
}));

let sources;
let canvasContext;
let animationFrame;
let cancelFrame;
const testCsrfToken = 'A'.repeat(43);

function apiResponse(body = {}, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function configureAppFetch(sessionResponse = () => apiResponse({ user: { id: 1, username: 'Alice', role: 'user' } })) {
  global.fetch = jest.fn(async url => {
    if (url === '/api/auth/csrf') return apiResponse({ csrfToken: testCsrfToken });
    if (url === '/api/auth/me') return sessionResponse();
    if (url === '/api/auth/login') return apiResponse({ user: { id: 1, username: 'Alice', role: 'user' } });
    if (url === '/api/auth/logout') return apiResponse({}, 204);
    if (url === '/api/game/progress') return apiResponse({ coins: 0, inventory: [], equipment: {}, missions: { progress: {}, completed: [] } });
    if (url === '/api/game/items') return apiResponse({ inventory: [] });
    if (url === '/api/game/profile') return apiResponse({ profile: {}, balance: 0, data: [] });
    if (url === '/api/chat/restriction') return apiResponse({ data: null });
    return apiResponse({ balance: 0, data: [], count: 0, inventory: [] });
  });
}

beforeEach(() => {
  io.mockClear();
  io.mockImplementation(() => {
    const handlers = {};
    return {
      connected: false,
      handlers,
      on(event, handler) { handlers[event] = handler; return this; },
      off(event) { delete handlers[event]; return this; },
      emit(event, payload, callback) {
        if (typeof payload === 'function') callback = payload;
        if (callback) callback({ error: 'offline' });
      },
      disconnect: jest.fn(),
    };
  });
  sources = [];
  const gradient = { addColorStop: jest.fn() };
  canvasContext = {
    beginPath: jest.fn(), arc: jest.fn(), ellipse: jest.fn(), fill: jest.fn(), fillRect: jest.fn(),
    stroke: jest.fn(), strokeRect: jest.fn(), moveTo: jest.fn(), lineTo: jest.fn(), fillText: jest.fn(),
    save: jest.fn(), restore: jest.fn(), createLinearGradient: jest.fn(() => gradient),
  };
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(canvasContext);
  animationFrame = jest.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
  cancelFrame = jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  global.EventSource = jest.fn().mockImplementation((url, options) => {
    const source = { url, options, close: jest.fn() };
    sources.push(source);
    return source;
  });
});

afterEach(() => {
  delete global.EventSource;
  delete global.fetch;
  HTMLCanvasElement.prototype.getContext.mockRestore();
  animationFrame.mockRestore();
  cancelFrame.mockRestore();
  window.history.replaceState({}, '', '/');
});

test('does not show the dashboard on a direct URL while session verification is pending or rejected', async () => {
  window.history.replaceState({}, '', '/dashboard');
  let resolveSession;
  global.fetch = jest.fn(() => new Promise(resolve => { resolveSession = resolve; }));
  render(<App />);
  expect(screen.queryByRole('heading', { name: 'BUBBLE RUNNER' })).not.toBeInTheDocument();
  expect(global.EventSource).not.toHaveBeenCalled();
  expect(screen.queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument();
  await act(async () => resolveSession({ ok: false, status: 401 }));
  expect(screen.queryByRole('heading', { name: 'BUBBLE RUNNER' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
});

test('marks presence disconnected when its credentialed stream fails', async () => {
  configureAppFetch();
  render(<App />);
  await screen.findByRole('heading', { name: 'BUBBLE RUNNER' });
  const source = sources[0];
  act(() => source.onerror());
  await waitFor(() => expect(screen.getByLabelText('User presence')).toHaveTextContent('Disconnected'));
});

test('a protected API 401 expires the centralized session and returns to login', async () => {
  configureAppFetch();
  const normalFetch = global.fetch;
  let protectedRequestsFail = false;
  global.fetch = jest.fn((url, options) => {
    if (url === '/api/game/progress' && protectedRequestsFail) return Promise.resolve(apiResponse({ error: 'Sign-in required.' }, 401));
    return normalFetch(url, options);
  });
  render(<App />);
  await screen.findByRole('heading', { name: 'BUBBLE RUNNER' });
  protectedRequestsFail = true;
  await act(async () => apiFetch('/api/game/progress'));
  await screen.findByRole('button', { name: 'Sign in' });
  expect(screen.queryByRole('heading', { name: 'BUBBLE RUNNER' })).not.toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired');
});

function AuthRefreshProbe() {
  const { user, refreshSession } = useAuth();
  return <section><p>{user ? `${user.username} · ${user.role}` : ''}</p><button onClick={() => refreshSession(false)}>Refresh session</button></section>;
}

test('central auth refreshes the account identity from the server session', async () => {
  let sessionChecks = 0;
  configureAppFetch(() => apiResponse({ user: ++sessionChecks === 1
    ? { id: 1, username: 'Alice', role: 'user' }
    : { id: 2, username: 'Bob', role: 'user' } }));
  render(<AuthProvider><AuthRefreshProbe /></AuthProvider>);
  await screen.findByText('Alice · user');
  fireEvent.click(screen.getByRole('button', { name: 'Refresh session' }));
  await screen.findByText('Bob · user');
  expect(global.fetch).toHaveBeenCalledWith('/api/auth/me', expect.objectContaining({ cache: 'no-store', credentials: 'include' }));
});

test('renders login form', async () => {
  configureAppFetch(() => apiResponse({ error: 'Sign-in required.' }, 401));
  render(<App />);
  expect(await screen.findByLabelText('Username')).toBeInTheDocument();
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  expect(global.EventSource).not.toHaveBeenCalled();
});

test('shows presence snapshots and connection status, and closes on logout', async () => {
  configureAppFetch();
  render(<App />);
  await screen.findByText('Alice · user');
  expect(global.EventSource).toHaveBeenCalledWith('/api/auth/presence', { withCredentials: true });
  const source = sources[0];
  expect(screen.getByLabelText('User presence')).toHaveTextContent('Connecting');
  act(() => source.onopen());
  expect(screen.getByLabelText('User presence')).toHaveTextContent('Connected');
  expect(screen.getByText('Waiting for the user list.')).toBeInTheDocument();
  act(() => source.onmessage({ data: JSON.stringify({ users: [{ id: 1, username: 'Alice' }, { id: 2, username: 'Bob' }] }) }));
  expect(screen.getByText('Online: Bob')).toBeInTheDocument();
  act(() => source.onmessage({ data: JSON.stringify({ users: [{ id: 1, username: 'Alice' }] }) }));
  expect(screen.getByText('No other users are online.')).toBeInTheDocument();
  act(() => source.onmessage({ data: 'invalid' }));
  expect(screen.getByText('No other users are online.')).toBeInTheDocument();
  act(() => source.onerror());
  expect(screen.getByLabelText('User presence')).toHaveTextContent('Disconnected');
  expect(screen.queryByText('No other users are online.')).not.toBeInTheDocument();
  act(() => source.onopen());
  expect(screen.getByText('Waiting for the user list.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
  await waitFor(() => expect(source.close).toHaveBeenCalledTimes(1));
  expect(screen.queryByLabelText('User presence')).not.toBeInTheDocument();
});

test('opens presence after login and closes it on unmount', async () => {
  const user = { id: 1, username: 'Alice', role: 'user' };
  let sessionChecks = 0;
  configureAppFetch(() => ++sessionChecks === 1 ? apiResponse({ error: 'Sign-in required.' }, 401) : apiResponse({ user }));
  const { unmount } = render(<App />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled());
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'Alice' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByText('Alice · user');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  expect(sources).toHaveLength(1);
  expect(screen.getByRole('heading', { name: 'BUBBLE RUNNER' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled();
  unmount();
  expect(sources[0].close).toHaveBeenCalledTimes(1);
});
