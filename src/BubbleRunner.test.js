import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { io } from 'socket.io-client';
import BubbleRunner from './BubbleRunner';
import GameEngine from './game/core/GameEngine';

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
        else if (event === 'world:bootstrap') {
          const world = { worldId: 'test-world', generatorVersion: 'cubert-chunks-v1', config: { chunkWidth: 1024 } };
          callback({ world, chunks: [{ worldId: world.worldId, generatorVersion: world.generatorVersion, chunkIndex: 0, startX: 0, width: 1024, objects: [] }] });
        } else if (event === 'world:chunks:request') callback({ worldId: 'test-world', chunks: [] });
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
let missionSnapshot;
let missionEventResponse;

function initialMissionSnapshot() {
  return {
    balance: 42,
    stateRevision: 0,
    distanceReward: { intervalMeters: 300, rewardCoins: 10 },
    data: [
      { missionKey: 'dist', title: 'Distance Runner', description: 'Run 300 m', eventType: 'run_distance_m', targetValue: 300, rewardCoins: 100, progressValue: 0, completionCount: 0, available: true },
      { missionKey: 'orbs', title: 'Orb Collector', description: 'Collect orbs', eventType: 'orb_collected', targetValue: 15, rewardCoins: 80, progressValue: 0, completionCount: 0, available: true },
      { missionKey: 'hits', title: 'Arena Fighter', description: 'Land hits', eventType: 'arena_hit_confirmed', targetValue: 20, rewardCoins: 150, progressValue: 0, completionCount: 0, available: false },
      { missionKey: 'pk', title: 'Player Hunter', description: 'Defeat a player', eventType: 'arena_player_defeated', targetValue: 1, rewardCoins: 250, progressValue: 0, completionCount: 0, available: false }
    ]
  };
}

beforeEach(() => {
  io.mockClear();
  missionSnapshot = initialMissionSnapshot();
  missionEventResponse = null;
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
        else if (event === 'world:bootstrap') {
          const world = { worldId: 'test-world', generatorVersion: 'cubert-chunks-v1', config: { chunkWidth: 1024 } };
          callback({ world, chunks: [{ worldId: world.worldId, generatorVersion: world.generatorVersion, chunkIndex: 0, startX: 0, width: 1024, objects: [] }] });
        } else if (event === 'world:chunks:request') callback({ worldId: 'test-world', chunks: [] });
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
  global.fetch = jest.fn((url, options = {}) => {
    if (url === '/api/catalog/weapons') {
      return Promise.resolve({ ok: true, json: async () => ({ data: [
        { weaponKey: 'fist', name: 'Fists', icon: '👊', price: 0, damage: 8 },
        { weaponKey: 'sword', name: 'Sword', icon: '🗡️', price: 800, damage: 20 }
      ] }) });
    }
    if (url === '/api/catalog/hats') {
      return Promise.resolve({ ok: true, json: async () => ({ data: [
        { hatKey: 'none', name: 'No Hat', price: 0, renderKey: 'none' },
        { hatKey: 'cap', name: 'Red Cap', price: 40, renderKey: 'cap' }
      ] }) });
    }
    if (url === '/api/missions') {
      return Promise.resolve({ ok: true, json: async () => missionSnapshot });
    }
    if (url === '/api/game/purchase') {
      return Promise.resolve({ ok: true, json: async () => ({ balance: 2, inventory: ['cap'] }) });
    }
    if (url === '/api/missions/run-sessions') {
      const { sessionId } = JSON.parse(options.body);
      return Promise.resolve({ ok: true, status: 201, json: async () => ({ sessionId, nextSequence: 1 }) });
    }
    if (url === '/api/missions/events') {
      const event = JSON.parse(options.body);
      const eventResult = missionEventResponse ? missionEventResponse(event) : {};
      return Promise.resolve({ ok: true, json: async () => ({
        balance: 42, data: missionSnapshot.data, rewards: [], missionRewardCoins: 0,
        stateRevision: event.sequence, nextSequence: event.sequence + 1, ...eventResult
      }) });
    }
    if (url.includes('/api/missions/run-sessions/') && url.endsWith('/end')) {
      return Promise.resolve({ ok: true, json: async () => ({ ended: true }) });
    }
    if (url === '/api/game/progress' && options.method === 'PUT') {
      return Promise.resolve({ ok: true, json: async () => ({}) });
    }
    return Promise.resolve({ ok: true, json: async () => ({ coins: 42 }) });
  });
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
  expect(screen.queryByText('Duck Lobby')).not.toBeInTheDocument();
  expect(screen.getByLabelText('42 duckcoins')).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Health' })).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'Fists' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'SAVE' })).toBeInTheDocument();

  unmount();
  expect(cancel).toHaveBeenCalledWith(1);
});

test('manual save persists equipment without sending client-controlled balances or inventory', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
  fireEvent.click(screen.getByRole('button', { name: 'SAVE' }));

  await waitFor(() => {
    expect(global.fetch).toHaveBeenCalledWith('/api/game/progress', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ player_equpement: { weapon: 'fist', hat: 'none' } })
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
    body: JSON.stringify({ player_equpement: { weapon: 'fist', hat: 'none' } })
  }));
});

test('subscribes to the public room directory and refreshes occupancy from server snapshots', async () => {
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  const socket = io.mock.results[0].value;
  const emit = jest.spyOn(socket, 'emit');

  act(() => {
    socket.connected = true;
    socket.handlers.connect();
  });
  expect(emit).toHaveBeenCalledWith('rooms:subscribe', {}, expect.any(Function));

  act(() => socket.handlers['rooms:snapshot']({
    serverTime: new Date().toISOString(),
    rooms: [{
      id: 'lobby-1', visibility: 'public', playerCount: 1, maxPlayers: 8, isFull: false,
      players: [{ id: 42, username: 'Bob', playerColor: '#123ABC', scene: 'run' }],
      sceneCounts: { lobby: 0, arena: 0, run: 1 }
    }]
  }));
  expect(screen.getByRole('button', { name: 'Join Lobby 1, 1 of 8' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Show Lobby 1 player details' }));
  expect(screen.getByText('Bob')).toBeInTheDocument();

  act(() => socket.handlers['rooms:update']({
    serverTime: new Date().toISOString(),
    rooms: [{ id: 'lobby-1', visibility: 'public', playerCount: 8, maxPlayers: 8, isFull: true, players: [], sceneCounts: { lobby: 8, arena: 0, run: 0 } }]
  }));
  expect(screen.getByRole('button', { name: 'Join Lobby 1, 8 of 8, full' })).toBeDisabled();
  unmount();
  expect(emit).toHaveBeenCalledWith('rooms:unsubscribe');
});

test('bootstraps the shared world after joining a multiplayer room', async () => {
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  const socket = io.mock.results[0].value;
  const emit = jest.spyOn(socket, 'emit');
  act(() => {
    socket.connected = true;
    socket.handlers.connect();
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Create Room' }));

  await screen.findByRole('button', { name: 'Leave room' });
  expect(emit).toHaveBeenCalledWith('world:bootstrap', {}, expect.any(Function));
  unmount();
});

test('leaving Arena returns to the lobby without leaving the multiplayer room', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  const socket = io.mock.results[0].value;
  act(() => {
    socket.connected = true;
    socket.handlers.connect();
  });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Create Room' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Create Room' }));
  await screen.findByRole('button', { name: 'Leave room' });

  act(() => {
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 0; frame < 203; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'KeyE' });
    fireEvent.keyUp(window, { code: 'KeyE' });
  });

  expect(await screen.findByRole('button', { name: 'Leave Arena' })).toBeInTheDocument();
  const emit = jest.spyOn(socket, 'emit');
  fireEvent.click(screen.getByRole('button', { name: 'Leave Arena' }));

  expect(await screen.findByRole('button', { name: 'Leave room' })).toBeInTheDocument();
  expect(screen.getByLabelText('Game HUD')).toBeInTheDocument();
  expect(screen.getAllByText('Room a1b2c3d4 · 1/8')).toHaveLength(1);
  expect(emit.mock.calls.some(([event]) => event === 'room:leave')).toBe(false);
});

test('starts a run session and sends ordered server-managed distance events', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));

  act(() => {
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 0; frame < 244; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'KeyE' });
    fireEvent.keyUp(window, { code: 'KeyE' });
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 244; frame < 350; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
  });

  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/missions/run-sessions', expect.objectContaining({ method: 'POST' })));
  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/missions/events', expect.objectContaining({ method: 'POST' })));
  expect(await screen.findByRole('group', { name: 'Mission tracker' })).toHaveTextContent('+10 🦆 AT 300m');
  const sessionCall = global.fetch.mock.calls.find(([url]) => url === '/api/missions/run-sessions');
  const eventCalls = global.fetch.mock.calls.filter(([url]) => url === '/api/missions/events');
  const sessionId = JSON.parse(sessionCall[1].body).sessionId;
  expect(eventCalls.length).toBeGreaterThan(0);
  const events = eventCalls.map(([, options]) => JSON.parse(options.body));
  expect(events.every(event => event.sessionId === sessionId && event.type === 'run_distance_m' && event.distanceMeters > 0)).toBe(true);
  expect(events.map(event => event.sequence)).toEqual(events.map((event, index) => index + 1));
  expect(events.some(event => Object.prototype.hasOwnProperty.call(event, 'coins') || Object.prototype.hasOwnProperty.call(event, 'delta'))).toBe(false);

  fireEvent.click(await screen.findByRole('button', { name: 'Leave Bubble Run' }));
  await waitFor(() => expect(global.fetch.mock.calls.some(([url]) => url === `/api/missions/run-sessions/${sessionId}/end`)).toBe(true));
  expect(await screen.findByRole('button', { name: 'Leave room' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Single Player' })).not.toBeInTheDocument();
});

test('shows confirmed mission completion once, keeps the wallet server-owned, and does not replay on reconnect', async () => {
  let firstEvent = true;
  missionEventResponse = event => {
    const data = missionSnapshot.data.map(mission => mission.missionKey === 'dist'
      ? { ...mission, progressValue: 0, completionCount: 1 }
      : mission);
    missionSnapshot = { ...missionSnapshot, balance: 152, stateRevision: event.sequence, data };
    if (firstEvent) {
      firstEvent = false;
      return {
        balance: 152,
        stateRevision: event.sequence,
        data,
        rewards: [{ missionKey: 'dist', rewardCoins: 100, completionSequence: 1 }],
        missionRewardCoins: 100,
        distanceMilestones: 1,
        distanceRewardCoins: 10,
        distanceRewardTargetMeters: 300
      };
    }
    return { balance: 152, stateRevision: event.sequence, data };
  };
  const sound = jest.spyOn(GameEngine.prototype, 'playSound');
  const showToast = jest.spyOn(GameEngine.prototype, 'showToast');
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));

  act(() => {
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 0; frame < 244; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'KeyE' });
    fireEvent.keyUp(window, { code: 'KeyE' });
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 244; frame < 350; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
  });

  await waitFor(() => expect(sound.mock.calls.filter(([name]) => name === 'win')).toHaveLength(1));
  expect(showToast).toHaveBeenCalledWith('Run milestone +10 duckcoins · Mission complete! +100 duckcoins');
  expect(await screen.findByLabelText('152 duckcoins')).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Mission tracker' })).toHaveTextContent('DISTANCE · COMPLETE 300m/300m');

  const socket = io.mock.results[0].value;
  act(() => {
    socket.connected = true;
    socket.handlers.connect();
    socket.handlers.connect();
  });
  await waitFor(() => expect(global.fetch.mock.calls.filter(([url]) => url === '/api/missions').length).toBeGreaterThan(1));
  expect(sound.mock.calls.filter(([name]) => name === 'win')).toHaveLength(1);
  expect(showToast.mock.calls.filter(([message]) => message.startsWith('Run milestone')).length).toBe(1);

  await act(async () => new Promise(resolve => setTimeout(resolve, 1250)));
  expect(screen.queryByText('DISTANCE · COMPLETE 300m/300m')).not.toBeInTheDocument();
  expect(screen.getByLabelText('152 duckcoins')).toBeInTheDocument();
  unmount();
  sound.mockRestore();
  showToast.mockRestore();
});

test('keeps a newer wallet snapshot while still announcing a delayed confirmed completion once', async () => {
  const normalFetch = global.fetch;
  let releaseEvent;
  global.fetch = jest.fn((url, options) => {
    if (url === '/api/missions/events' && !releaseEvent) {
      const event = JSON.parse(options.body);
      return new Promise(resolve => {
        releaseEvent = () => resolve({ ok: true, json: async () => ({
          balance: 52, stateRevision: 1, data: missionSnapshot.data, nextSequence: event.sequence + 1,
          rewards: [{ missionKey: 'dist', rewardCoins: 10, completionSequence: 1 }], missionRewardCoins: 10
        }) });
      });
    }
    return normalFetch(url, options);
  });
  const sound = jest.spyOn(GameEngine.prototype, 'playSound');
  const toast = jest.spyOn(GameEngine.prototype, 'showToast');
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
  act(() => {
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 0; frame < 244; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'KeyE' });
    fireEvent.keyUp(window, { code: 'KeyE' });
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 244; frame < 350; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
  });
  await waitFor(() => expect(releaseEvent).toBeDefined());
  missionSnapshot = { ...missionSnapshot, balance: 100, stateRevision: 10 };
  const socket = io.mock.results[0].value;
  act(() => { socket.connected = true; socket.handlers.connect(); socket.handlers.connect(); });
  await screen.findByLabelText('100 duckcoins');
  await act(async () => { releaseEvent(); });
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Mission complete! +10 duckcoins'));
  expect(sound.mock.calls.filter(([name]) => name === 'win')).toHaveLength(1);
  expect(screen.getByLabelText('100 duckcoins')).toBeInTheDocument();
  unmount();
  sound.mockRestore();
  toast.mockRestore();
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
  fireEvent.click(await screen.findByRole('button', { name: 'Buy · 40' }));
  await waitFor(() => {
    expect(global.fetch).toHaveBeenCalledWith('/api/game/purchase', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ itemType: 'hat', itemKey: 'cap' })
    }));
    const saveCall = global.fetch.mock.calls.find(([url, options]) => url === '/api/game/progress' && options && options.method === 'PUT');
    expect(saveCall).toBeDefined();
    expect(JSON.parse(saveCall[1].body)).toEqual({ player_equpement: { weapon: 'fist', hat: 'cap' } });
  });
  expect(screen.getByLabelText('2 duckcoins')).toBeInTheDocument();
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
  expect(screen.getAllByText('Room a1b2c3d4 · 1/8')).toHaveLength(1);
  expect(screen.getByLabelText('Game HUD')).toBeInTheDocument();
  const emit = jest.spyOn(socket, 'emit');
  socket.connected = false;
  fireEvent.click(screen.getByRole('button', { name: 'Leave room' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeInTheDocument());
  expect(cancel).toHaveBeenCalledWith(1);
  expect(global.fetch).toHaveBeenCalledWith('/api/game/progress', expect.objectContaining({
    method: 'PUT',
    body: JSON.stringify({ player_equpement: { weapon: 'fist', hat: 'none' } })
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