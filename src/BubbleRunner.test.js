import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { io } from 'socket.io-client';
import BubbleRunner from './BubbleRunner';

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
        if (!callback) return;
        if (event === 'room:create') callback({ roomId: 'a1b2c3d4', players: [{ id: 8, username: 'Alice', x: 150, y: 540, face: 1, scene: 'lobby' }] });
        else if (event === 'room:join') callback({ roomId: payload.roomId, players: [{ id: 8, username: 'Alice', x: 150, y: 540, face: 1, scene: 'lobby' }] });
        else callback({ ok: true });
      },
      disconnect: jest.fn(),
    };
  }),
}));

let getContext;
let raf;
let cancel;
let rafCallback;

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
        if (!callback) return;
        if (event === 'room:create') callback({ roomId: 'a1b2c3d4', players: [{ id: 8, username: 'Alice', x: 150, y: 540, face: 1, scene: 'lobby' }] });
        else if (event === 'room:join') callback({ roomId: payload.roomId, players: [{ id: 8, username: 'Alice', x: 150, y: 540, face: 1, scene: 'lobby' }] });
        else callback({ ok: true });
      },
      disconnect: jest.fn(),
    };
  });
  const gradient = { addColorStop: jest.fn() };
  const context = {
    beginPath: jest.fn(), arc: jest.fn(), ellipse: jest.fn(), fill: jest.fn(), fillRect: jest.fn(),
    stroke: jest.fn(), strokeRect: jest.fn(), moveTo: jest.fn(), lineTo: jest.fn(), fillText: jest.fn(),
    save: jest.fn(), restore: jest.fn(), createLinearGradient: jest.fn(() => gradient),
  };
  getContext = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  rafCallback = null;
  raf = jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { rafCallback = callback; return 1; });
  cancel = jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ coins: 42 }) });
  global.EventSource = jest.fn().mockImplementation(() => ({ close: jest.fn() }));
});

afterEach(() => {
  delete global.fetch;
  delete global.EventSource;
  getContext.mockRestore();
  raf.mockRestore();
  cancel.mockRestore();
});

test('loads persisted coins and starts the single-player engine', async () => {
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);

  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
  expect(screen.getByLabelText('Game HUD')).toBeInTheDocument();
  expect(screen.getByText('Duck Lobby')).toBeInTheDocument();
  expect(screen.getByText('🦆 42')).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Health' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Save/ })).toBeInTheDocument();

  unmount();
  expect(cancel).toHaveBeenCalledWith(1);
});

test('manual save persists the complete current player progress', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
  fireEvent.click(screen.getByRole('button', { name: /Save/ }));

  await waitFor(() => {
    expect(global.fetch).toHaveBeenCalledWith('/api/game/progress', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({
        coins: 42,
        player_inventory: [],
        player_equpement: { weapon: 'fist', hat: 'none' },
        player_missions: { progress: { dist: 0, orbs: 0 }, completed: [] }
      })
    }));
  });
  expect(await screen.findByRole('button', { name: '✓ Saved' })).toBeInTheDocument();
});

test('allows leaving a single-player game and returns to the title screen', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));

  fireEvent.click(await screen.findByRole('button', { name: 'Leave room' }));

  expect(await screen.findByRole('button', { name: 'Single Player' })).toBeInTheDocument();
  expect(cancel).toHaveBeenCalledWith(1);
  expect(global.fetch).toHaveBeenCalledWith('/api/game/progress', expect.objectContaining({
    method: 'PUT',
    body: JSON.stringify({
      coins: 42,
      player_inventory: [],
      player_equpement: { weapon: 'fist', hat: 'none' },
      player_missions: { progress: { dist: 0, orbs: 0 }, completed: [] }
    })
  }));
});

test('E opens the nearby hat shop and purchases are persisted', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));

  act(() => {
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 0; frame < 28; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'KeyE' });
  });

  expect(await screen.findByRole('dialog', { name: 'Hat Shop' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Buy · 40' }));
  await waitFor(() => {
    const saveCall = global.fetch.mock.calls.find(([, options]) => options && options.method === 'PUT');
    expect(saveCall).toBeDefined();
    expect(JSON.parse(saveCall[1].body)).toEqual({
      coins: 2,
      player_inventory: ['cap'],
      player_equpement: { weapon: 'fist', hat: 'cap' },
      player_missions: { progress: { dist: 0, orbs: 0 }, completed: [] }
    });
  });
  expect(screen.getByText('🦆 2')).toBeInTheDocument();
  expect(getContext.mock.results[0].value.fillText).toHaveBeenCalledWith('🧢', expect.any(Number), expect.any(Number));
});

test('creates a live room and displays the authenticated room header', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  const socket = io.mock.results[0].value;
  act(() => {
    socket.connected = true;
    socket.handlers.connect();
  });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Create Room' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Create Room' }));
  expect(await screen.findByRole('button', { name: 'Leave room' })).toBeInTheDocument();
  expect(screen.getByText('Alice · user')).toBeInTheDocument();
  expect(screen.getAllByText('Room a1b2c3d4 · 1/8')).toHaveLength(2);
  expect(screen.getByLabelText('Game HUD')).toBeInTheDocument();
  const emit = jest.spyOn(socket, 'emit');
  socket.connected = false;
  fireEvent.click(screen.getByRole('button', { name: 'Leave room' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeInTheDocument());
  expect(cancel).toHaveBeenCalledWith(1);
  expect(global.fetch).toHaveBeenCalledWith('/api/game/progress', expect.objectContaining({
    method: 'PUT',
    body: JSON.stringify({
      coins: 42,
      player_inventory: [],
      player_equpement: { weapon: 'fist', hat: 'none' },
      player_missions: { progress: { dist: 0, orbs: 0 }, completed: [] }
    })
  }));
  emit.mockClear();
  act(() => {
    socket.connected = true;
    socket.handlers.connect();
  });
  expect(emit).not.toHaveBeenCalledWith('room:join', expect.anything(), expect.anything());
  fireEvent.click(screen.getByRole('button', { name: 'Create Room' }));
  expect(await screen.findByRole('button', { name: 'Leave room' })).toBeInTheDocument();
});