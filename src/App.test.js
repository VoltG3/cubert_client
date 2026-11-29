import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { io } from 'socket.io-client';
import App from './App';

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
  global.EventSource = jest.fn().mockImplementation(url => {
    const source = { url, close: jest.fn() };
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

test('returns to login when presence disconnects and the next session check is expired', async () => {
  let sessionChecks = 0;
  global.fetch = jest.fn(async url => {
    if (url === '/api/auth/me') {
      sessionChecks += 1;
      return sessionChecks <= 2
        ? { ok: true, status: 200, json: async () => ({ user: { id: 1, username: 'Alice', role: 'user' } }) }
        : { ok: false, status: 401 };
    }
    if (url === '/api/chat/restriction') return { ok: true, json: async () => ({ data: null }) };
    if (url === '/api/game/progress') return { ok: true, json: async () => ({ coins: 0, inventory: [], equipment: {}, missions: { progress: {}, completed: [] } }) };
    return { ok: true, json: async () => ({ balance: 0, data: [] }) };
  });
  render(<App />);
  await screen.findByRole('heading', { name: 'BUBBLE RUNNER' });
  const source = sources[0];
  act(() => source.onerror());
  await waitFor(() => expect(screen.getByLabelText('User presence')).toHaveTextContent('Disconnected'));
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  await screen.findByRole('button', { name: 'Sign in' });
  expect(screen.queryByRole('heading', { name: 'BUBBLE RUNNER' })).not.toBeInTheDocument();
  expect(source.close).toHaveBeenCalled();
});

test('rechecks the session on focus without treating server errors as expiration', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ user: { id: 1, username: 'Alice', role: 'user' } }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ balance: 0, data: [] }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: null }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ coins: 0 }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) })
    .mockResolvedValueOnce({ ok: false, status: 500 })
    .mockResolvedValueOnce({ ok: false, status: 401 });
  render(<App />);
  await screen.findByRole('heading', { name: 'BUBBLE RUNNER' });
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(screen.getByRole('heading', { name: 'BUBBLE RUNNER' })).toBeInTheDocument();
  await act(async () => { window.dispatchEvent(new Event('focus')); });
  expect(screen.queryByRole('heading', { name: 'BUBBLE RUNNER' })).not.toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Your session has expired');
});

test('refreshes the authenticated player when another tab broadcasts a session change', async () => {
  let sessionChecks = 0;
  global.fetch = jest.fn(async url => {
    if (url === '/api/auth/me') {
      sessionChecks += 1;
      return { ok: true, json: async () => ({ user: sessionChecks === 1
        ? { id: 1, username: 'Alice', role: 'user' }
        : { id: 2, username: 'Bob', role: 'user' } }) };
    }
    if (url === '/api/game/progress') return { ok: true, json: async () => ({ coins: 0, inventory: [], equipment: {}, missions: { progress: {}, completed: [] } }) };
    if (url === '/api/chat/restriction') return { ok: true, json: async () => ({ data: null }) };
    return { ok: true, json: async () => ({ data: [] }) };
  });
  render(<App />);
  await screen.findByText('Alice · user');
  await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: 'cubert-auth-session-change' })));
  await screen.findByText('Bob · user');
  expect(global.fetch).toHaveBeenCalledWith('/api/auth/me', { cache: 'no-store' });
});

test('renders login form', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401 });
  render(<App />);
  expect(screen.getByLabelText('Username')).toBeInTheDocument();
  expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  expect(global.EventSource).not.toHaveBeenCalled();
});

test('shows presence snapshots and connection status, and closes on logout', async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ user: { id: 1, username: 'Alice', role: 'user' } }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ balance: 0, data: [] }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: null }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ coins: 0 }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) })
    .mockResolvedValueOnce({ ok: true, status: 200 })
    .mockResolvedValueOnce({ ok: true });
  render(<App />);
  await screen.findByText('Alice · user');
  expect(global.EventSource).toHaveBeenCalledWith('/api/auth/presence');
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
  global.fetch = jest.fn(async (url, options = {}) => {
    if (url === '/api/auth/me') {
      sessionChecks += 1;
      return sessionChecks === 1 ? { ok: false, status: 401 } : { ok: true, status: 200, json: async () => ({ user }) };
    }
    if (url === '/api/auth/login') return { ok: true, json: async () => ({ user }) };
    if (url === '/api/chat/restriction') return { ok: true, json: async () => ({ data: null }) };
    if (url === '/api/game/progress') return { ok: true, json: async () => ({ coins: 0, inventory: [], equipment: {}, missions: { progress: {}, completed: [] } }) };
    return { ok: true, json: async () => ({ balance: 0, data: [] }) };
  });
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
