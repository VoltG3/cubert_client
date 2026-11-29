import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { io } from 'socket.io-client';
import BubbleRunner from './BubbleRunner';
import GameEngine from './game/core/GameEngine';

const TEST_DEFINITIONS = [
  { objectKey: 'hazard_spike_small_red', categoryKey: 'hazard', name: 'Small spike', renderType: 'triangle', color: '#f05', width: 24, height: 18, isSolid: false, isCollectible: false, isHazard: true, isActive: true, properties: { damage: 25 } },
  { objectKey: 'hazard_spike_tall_orange', categoryKey: 'hazard', name: 'Tall spike', renderType: 'triangle', color: '#f90', width: 24, height: 44, isSolid: false, isCollectible: false, isHazard: true, isActive: true, properties: { damage: 30 } },
  { objectKey: 'orb_cyan', categoryKey: 'collectible', name: 'Cyan orb', renderType: 'orb', color: '#0ff', width: 16, height: 16, isSolid: false, isCollectible: true, isHazard: false, isActive: true, properties: { coinReward: 1 } },
  { objectKey: 'station_hat_shop', categoryKey: 'station', name: 'Hat shop', renderType: 'station', iconKey: 'hat-shop', color: '#0ff', width: 90, height: 90, isSolid: false, isCollectible: false, isHazard: false, isActive: true, properties: { interaction: 'hats' } },
  { objectKey: 'station_arena', categoryKey: 'station', name: 'Arena', renderType: 'station', iconKey: 'arena', color: '#0ff', width: 90, height: 90, isSolid: false, isCollectible: false, isHazard: false, isActive: true, properties: { scene: 'arena' } },
  { objectKey: 'station_bubble_run', categoryKey: 'station', name: 'Bubble Run', renderType: 'station', iconKey: 'bubble-run', color: '#0ff', width: 90, height: 90, isSolid: false, isCollectible: false, isHazard: false, isActive: true, properties: { scene: 'run' } }
];
const TEST_LEVELS = [
  { levelKey: 'lobby', name: 'Lobby', generationType: 'static', worldWidth: 2300, version: 2, isActive: true, settings: { groundOffset: 60 }, musicSequence: { sequenceId: '1', sequenceKey: 'background_lobby', intervalMs: 300, sequence: { notes: [110, 165] } }, spawns: { start: { x: 1044, y: 72 }, return_from_arena: { x: 1680, y: 0 }, return_from_run: { x: 2030, y: 0 } }, placements: [
    { id: 'hat-shop', objectKey: 'station_hat_shop', categoryKey: 'station', name: 'Hat shop', iconKey: 'hat-shop', color: '#0ff', x: 305, y: 0, width: 90, height: 90, properties: { interaction: 'hats' } },
    { id: 'arena-entry', objectKey: 'station_arena', categoryKey: 'station', name: 'Arena', iconKey: 'arena', color: '#0ff', x: 1705, y: 0, width: 90, height: 90, properties: { scene: 'arena' } },
    { id: 'run-entry', objectKey: 'station_bubble_run', categoryKey: 'station', name: 'Bubble Run', iconKey: 'bubble-run', color: '#0ff', x: 2055, y: 0, width: 90, height: 90, properties: { scene: 'run' } }
  ] },
  { levelKey: 'arena', name: 'Arena', generationType: 'static', worldWidth: 1700, version: 2, isActive: true, settings: { groundOffset: 60 }, musicSequence: { sequenceId: '2', sequenceKey: 'background_arena', intervalMs: 300, sequence: { notes: [110, 165] } }, spawns: { start: { x: 100, y: 0 } }, placements: [] },
  { levelKey: 'run', name: 'Bubble Run', generationType: 'procedural', worldWidth: null, version: 2, isActive: true, settings: { groundOffset: 60, safeWidth: 300 }, musicSequence: { sequenceId: '3', sequenceKey: 'background_run', intervalMs: 300, sequence: { notes: [110, 165] } }, spawns: { start: { x: 100, y: 0 } }, placements: [] }
];
const TEST_PATTERNS = [
  { id: '1', levelKey: 'run', patternKey: 'default-generation', name: 'Default', weight: 0, isActive: true, width: 300, patternType: 'procedural', version: 1, pattern: { hazardKeys: ['hazard_spike_small_red', 'hazard_spike_tall_orange'], hazardWeights: [50, 50], xMin: 80, xMax: 120, y: 0, orbChance: 0.55, orbX: 230, orbCenterYMin: 60, orbCenterYMax: 169 }, placements: [] },
  ...[['stair-challenge', 15, 400], ['floating-platforms', 12, 600], ['orb-bonus', 5, 300], ['empty-road', 10, 200], ['custom-challenge', 8, 500]]
    .map(([patternKey, weight, width]) => ({ id: patternKey, levelKey: 'run', patternKey, name: patternKey, weight: patternKey === 'empty-road' ? 100 : 0, isActive: true, width, patternType: 'fixed', version: 1, pattern: {}, placements: [] }))
];
const mockTestWorld = {
  worldId: 'test-world',
  generatorVersion: 'cubert-patterns-v2',
  snapshotId: 'test-snapshot',
  config: { generatorVersion: 'cubert-patterns-v2', snapshotId: 'test-snapshot', chunkWidth: 1024, safeWidth: 300, levels: TEST_LEVELS, patterns: TEST_PATTERNS, definitions: TEST_DEFINITIONS }
};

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
        if (event === 'room:create') callback({ roomId: 'a1b2c3d4', world: mockTestWorld, players: [{ id: 8, username: 'Alice', x: 1044, y: 82, face: 1, scene: 'lobby' }] });
        else if (event === 'room:join') callback({ roomId: payload.roomId, world: mockTestWorld, players: [{ id: 8, username: 'Alice', x: 1044, y: 82, face: 1, scene: 'lobby' }] });
        else if (event === 'arena:enter') callback({ roomId: 'a1b2c3d4', serverTime: Date.now(), players: [{ id: 8, username: 'Alice', x: 100, y: 10, face: 1, scene: 'arena', hp: 100, maxHp: 100, arenaAlive: true, arenaLifeId: 'test-life', spawnProtectionUntil: 0 }] });
        else if (event === 'world:bootstrap') {
          callback({ world: mockTestWorld, chunks: [{ worldId: mockTestWorld.worldId, generatorVersion: mockTestWorld.generatorVersion, snapshotId: mockTestWorld.snapshotId, chunkIndex: 0, startX: 0, width: 1024, objects: [] }] });
        } else if (event === 'world:chunks:request') callback({ worldId: mockTestWorld.worldId, chunks: [] });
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
let sharedOrbResponse;
let endedMissionSessionId;
let healingInventoryState;
let healingConsumeRequests;

function initialMissionSnapshot() {
  return {
    balance: 42,
    stateRevision: 0,
    distanceReward: { intervalMeters: 300, rewardCoins: 10 },
    data: [
      { missionKey: 'dist', categoryKey: 'distance', tier: 1, title: 'Distance Runner', description: 'Run 300 m', eventType: 'run_distance_m', targetValue: 300, rewardCoins: 100, progressValue: 0, completionCount: 0, available: true },
      { missionKey: 'orbs', categoryKey: 'orbs', tier: 1, title: 'Orb Collector', description: 'Collect orbs', eventType: 'orb_collected', targetValue: 15, rewardCoins: 80, progressValue: 0, completionCount: 0, available: true },
      { missionKey: 'hits', categoryKey: 'hits', tier: 1, title: 'Arena Fighter', description: 'Land hits', eventType: 'arena_hit_confirmed', targetValue: 20, rewardCoins: 150, progressValue: 0, completionCount: 0, available: false },
      { missionKey: 'pk', categoryKey: 'player_hunter', tier: 1, title: 'Player Hunter', description: 'Defeat a player', eventType: 'arena_player_defeated', targetValue: 1, rewardCoins: 250, progressValue: 0, completionCount: 0, available: false }
    ]
  };
}

async function startSinglePlayer() {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Single Player' }));
  await screen.findByLabelText('Game HUD');
}

beforeEach(() => {
  io.mockClear();
  missionSnapshot = initialMissionSnapshot();
  missionEventResponse = null;
  sharedOrbResponse = null;
  endedMissionSessionId = null;
  healingInventoryState = [];
  healingConsumeRequests = [];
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
        if (event === 'room:create') callback({ roomId: 'a1b2c3d4', world: mockTestWorld, players: [{ id: 8, username: 'Alice', x: 1044, y: 82, face: 1, scene: 'lobby' }] });
        else if (event === 'room:join') callback({ roomId: payload.roomId, world: mockTestWorld, players: [{ id: 8, username: 'Alice', x: 1044, y: 82, face: 1, scene: 'lobby' }] });
        else if (event === 'arena:enter') callback({ roomId: 'a1b2c3d4', serverTime: Date.now(), players: [{ id: 8, username: 'Alice', x: 100, y: 10, face: 1, scene: 'arena', hp: 100, maxHp: 100, arenaAlive: true, arenaLifeId: 'test-life', spawnProtectionUntil: 0 }] });
        else if (event === 'world:bootstrap') {
          callback({ world: mockTestWorld, chunks: [{ worldId: mockTestWorld.worldId, generatorVersion: mockTestWorld.generatorVersion, snapshotId: mockTestWorld.snapshotId, chunkIndex: 0, startX: 0, width: 1024, objects: [] }] });
        } else if (event === 'world:chunks:request') callback({ worldId: mockTestWorld.worldId, chunks: [] });
        else if (event === 'world:orb:collect') callback(sharedOrbResponse || {
          worldId: payload.worldId, orbId: payload.orbId, data: [], balance: 42
        });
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
    if (url === '/api/catalog/objects') return Promise.resolve({ ok: true, json: async () => ({ categories: [], definitions: TEST_DEFINITIONS }) });
    if (url === '/api/catalog/levels') return Promise.resolve({ ok: true, json: async () => ({ data: TEST_LEVELS }) });
    if (url === '/api/catalog/generation-patterns') return Promise.resolve({ ok: true, json: async () => ({ data: TEST_PATTERNS }) });
    if (url === '/api/catalog/sounds') return Promise.resolve({ ok: true, json: async () => ({ data: [], music: TEST_LEVELS.map(level => level.musicSequence) }) });
    if (url === '/api/catalog/objects') return Promise.resolve({ ok: true, json: async () => ({ categories: [], definitions: TEST_DEFINITIONS }) });
    if (url === '/api/catalog/levels') return Promise.resolve({ ok: true, json: async () => ({ data: TEST_LEVELS }) });
    if (url === '/api/catalog/generation-patterns') return Promise.resolve({ ok: true, json: async () => ({ data: TEST_PATTERNS }) });
    if (url === '/api/catalog/sounds') return Promise.resolve({ ok: true, json: async () => ({ data: [], music: TEST_LEVELS.map(level => level.musicSequence) }) });
    if (url === '/api/catalog/weapons') {
      return Promise.resolve({ ok: true, json: async () => ({ data: [
        { weaponKey: 'fist', name: 'Fists', icon: '👊', price: 0, damage: 8 },
        { weaponKey: 'sword', name: 'Sword', icon: '🗡️', price: 800, damage: 20 }
      ] }) });
    }
    if (url === '/api/catalog/healing-items') {
      return Promise.resolve({ ok: true, json: async () => ({ data: [
        { itemKey: 'apple', name: 'Apple', price: 5, healAmount: 5, sortOrder: 1, iconKey: 'apple' },
        { itemKey: 'chicken_leg', name: 'Chicken Leg', price: 10, healAmount: 15, sortOrder: 2, iconKey: 'chicken-leg' },
        { itemKey: 'medkit', name: 'Medkit', price: 50, healAmount: 50, sortOrder: 3, iconKey: 'medkit' }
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
    if (url === '/api/game/progress' && options.method !== 'PUT') {
      return Promise.resolve({ ok: true, json: async () => ({ coins: 42, healing_inventory: healingInventoryState }) });
    }
    if (url === '/api/game/items/consume') {
      const request = JSON.parse(options.body);
      healingConsumeRequests.push(request);
      const completeConsumption = () => {
        const amounts = { apple: 5, chicken_leg: 15, medkit: 50 };
        const entry = healingInventoryState.find(item => item.itemKey === request.itemKey);
        if (!entry || entry.quantity < 1) return { ok: false, status: 409, json: async () => ({ error: 'No healing items remain.' }) };
        const inventory = healingInventoryState.map(item => item.itemKey === request.itemKey
          ? { ...item, quantity: item.quantity - 1 } : item).filter(item => item.quantity > 0);
        healingInventoryState = inventory;
        return { ok: true, status: 200, json: async () => ({
          itemKey: request.itemKey, healAmount: amounts[request.itemKey], balance: 42, inventory
        }) };
      };
      return Promise.resolve(completeConsumption());
    }
    if (url === '/api/game/purchase') {
      return Promise.resolve({ ok: true, json: async () => ({ balance: 2, inventory: ['cap'] }) });
    }
    if (url === '/api/missions/run-sessions') {
      const { sessionId } = JSON.parse(options.body);
      if (sessionId === endedMissionSessionId) {
        return Promise.resolve({ ok: false, status: 410, json: async () => ({ error: 'Run session has already ended.' }) });
      }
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

  await startSinglePlayer();
  expect(screen.getByLabelText('Game HUD')).toBeInTheDocument();
  expect(screen.queryByText('Duck Lobby')).not.toBeInTheDocument();
  expect(screen.getByLabelText('42 duckcoins')).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Health' })).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'Fists' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'SAVE' })).toBeInTheDocument();

  unmount();
  expect(cancel).toHaveBeenCalledWith(1);
});

test('activating a reserve is free, damage consumes only the used item, and reactivation uses remaining stock', async () => {
  healingInventoryState = [{ itemKey: 'apple', quantity: 3 }];
  let engine;
  const hpUpdates = [];
  const publish = GameEngine.prototype.publish;
  const publishSpy = jest.spyOn(GameEngine.prototype, 'publish').mockImplementation(function(...args) {
    engine = this;
    if (this.player && hpUpdates[hpUpdates.length - 1] !== this.player.health) hpUpdates.push(this.player.health);
    return publish.apply(this, args);
  });
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);

  try {
    await startSinglePlayer();
    await screen.findByRole('button', { name: /Apple, 3 owned/ });
    expect(engine).toBeTruthy();
    engine.changeScene('run');
    fireEvent.click(screen.getByRole('button', { name: /Apple, 3 owned/ }));
    expect(engine.player.health).toBe(115);
    expect(screen.getByText('HP 115/100')).toBeInTheDocument();
    expect(healingConsumeRequests).toHaveLength(0);
    expect(healingInventoryState).toEqual([{ itemKey: 'apple', quantity: 3 }]);

    act(() => {
      engine.applyPlayerDamage(2);
      engine.publish(true);
    });
    expect(engine.player.health).toBe(113);
    await waitFor(() => expect(healingConsumeRequests).toHaveLength(1));
    await waitFor(() => expect(healingInventoryState).toEqual([{ itemKey: 'apple', quantity: 2 }]));
    expect(hpUpdates).toContain(113);

    fireEvent.click(screen.getByRole('button', { name: /Apple, 2 owned.*HP reserve is active/ }));
    expect(engine.player.health).toBe(100);
    expect(healingConsumeRequests).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Apple, 2 owned/ }));
    expect(engine.player.health).toBe(110);
    expect(healingConsumeRequests).toHaveLength(1);
  } finally {
    unmount();
    publishSpy.mockRestore();
  }
});

test('deactivating an unused reserve restores base HP without consuming any stock', async () => {
  healingInventoryState = [{ itemKey: 'apple', quantity: 3 }];
  let engine;
  const publish = GameEngine.prototype.publish;
  const publishSpy = jest.spyOn(GameEngine.prototype, 'publish').mockImplementation(function(...args) {
    engine = this;
    return publish.apply(this, args);
  });
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);

  try {
    await startSinglePlayer();
    await screen.findByRole('button', { name: /Apple, 3 owned/ });
    engine.changeScene('run');
    fireEvent.click(screen.getByRole('button', { name: /Apple, 3 owned/ }));
    expect(engine.player.health).toBe(115);
    expect(healingConsumeRequests).toHaveLength(0);
    expect(healingInventoryState).toEqual([{ itemKey: 'apple', quantity: 3 }]);
    fireEvent.click(screen.getByRole('button', { name: /Apple, 3 owned.*HP reserve is active/ }));
    expect(engine.player.health).toBe(100);
    expect(healingConsumeRequests).toHaveLength(0);
    expect(healingInventoryState).toEqual([{ itemKey: 'apple', quantity: 3 }]);
  } finally {
    unmount();
    publishSpy.mockRestore();
  }
});

test('resends a previously queued local pattern pickup identifier unchanged', async () => {
  const pickupId = 'local:4294967295-4294967295:pattern:123456:placement:1234567890123456789:cycle:0';
  const storageKey = 'cubert-mission-events-8';
  window.sessionStorage.setItem(storageKey, JSON.stringify([{
    kind: 'event',
    sessionId: '11111111-1111-4111-8111-111111111111',
    nextSequence: 1,
    lastQueuedDistance: 200,
    eventId: '22222222-2222-4222-8222-222222222222',
    type: 'orb_collected',
    distanceMeters: 200,
    pickupId
  }]));

  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/missions/events', expect.any(Object)));

  const eventRequest = global.fetch.mock.calls.find(([url]) => url === '/api/missions/events');
  expect(JSON.parse(eventRequest[1].body).pickupId).toBe(pickupId);
  await waitFor(() => expect(window.sessionStorage.getItem(storageKey)).toBeNull());
  unmount();
});

test('manual save persists equipment without sending client-controlled balances or inventory', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await startSinglePlayer();
  fireEvent.click(screen.getByRole('button', { name: 'SAVE' }));

  await waitFor(() => {
    expect(global.fetch).toHaveBeenCalledWith('/api/game/progress', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ player_equpement: { weapon: 'fist', hat: 'none', accessory: 'duck_beak' } })
    }));
  });
  expect(await screen.findByRole('button', { name: '✓ Saved' })).toBeInTheDocument();
});

test('allows leaving a single-player game and returns to the title screen', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await startSinglePlayer();

  fireEvent.click(await screen.findByRole('button', { name: 'Leave room' }));

  expect(await screen.findByRole('button', { name: 'Single Player' })).toBeInTheDocument();
  expect(cancel).toHaveBeenCalledWith(1);
  expect(global.fetch).toHaveBeenCalledWith('/api/game/progress', expect.objectContaining({
    method: 'PUT',
    body: JSON.stringify({ player_equpement: { weapon: 'fist', hat: 'none', accessory: 'duck_beak' } })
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
  expect(document.querySelector('[aria-label="Lobby 1 presence"]')).toHaveTextContent('Bob');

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

test('sends the current position and clears only an orb sync error when another player collected it', async () => {
  let engine;
  const originalSetSharedWorld = GameEngine.prototype.setSharedWorld;
  const setSharedWorldSpy = jest.spyOn(GameEngine.prototype, 'setSharedWorld').mockImplementation(function(world) {
    engine = this;
    return originalSetSharedWorld.call(this, world);
  });
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Create Room' })).toBeInTheDocument());
  const socket = io.mock.results[0].value;
  const emit = jest.spyOn(socket, 'emit');
  act(() => {
    socket.connected = true;
    socket.handlers.connect();
  });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Create Room' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Create Room' }));
  await screen.findByRole('button', { name: 'Leave room' });
  await waitFor(() => expect(engine).toBeDefined());

  sharedOrbResponse = { error: 'Orb is not available.' };
  await act(async () => {
    await expect(engine.onSharedOrbCollected({ pickupId: 'orb-1', position: { x: 1044, y: 82 } }))
      .rejects.toThrow('Orb is not available.');
  });
  expect(screen.getByRole('alert')).toHaveTextContent('Orb sync pending: Orb is not available.');

  act(() => {
    socket.handlers['world:orb:collected']({ worldId: 'test-world', orbId: 'orb-2', collectorId: 42 });
  });
  expect(screen.getByRole('alert')).toHaveTextContent('Orb sync pending: Orb is not available.');
  act(() => {
    socket.handlers['world:orb:collected']({ worldId: 'test-world', orbId: 'orb-1', collectorId: 42 });
  });
  expect(emit).toHaveBeenCalledWith('world:orb:collect', {
    worldId: 'test-world', orbId: 'orb-1', position: { x: 1044, y: 82 }
  }, expect.any(Function));
  expect(screen.queryByText('Orb sync pending: Orb is not available.')).not.toBeInTheDocument();

  unmount();
  setSharedWorldSpy.mockRestore();
});

test('does not replay the coin sound when a shared orb pickup notification is displayed', async () => {
  let engine;
  const originalSetSharedWorld = GameEngine.prototype.setSharedWorld;
  const setSharedWorldSpy = jest.spyOn(GameEngine.prototype, 'setSharedWorld').mockImplementation(function(world) {
    engine = this;
    return originalSetSharedWorld.call(this, world);
  });
  const playSoundSpy = jest.spyOn(GameEngine.prototype, 'playSound');
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Create Room' })).toBeInTheDocument());
  const socket = io.mock.results[0].value;
  act(() => {
    socket.connected = true;
    socket.handlers.connect();
  });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Create Room' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Create Room' }));
  await screen.findByRole('button', { name: 'Leave room' });
  await waitFor(() => expect(engine).toBeDefined());

  sharedOrbResponse = {
    worldId: 'test-world', orbId: 'orb-1', data: missionSnapshot.data, balance: 42, rewards: [], stateRevision: 1
  };
  await act(async () => {
    await engine.onSharedOrbCollected({ pickupId: 'orb-1', position: { x: 1044, y: 82 } });
  });

  expect(await screen.findByText('🦆 +1 duckcoin')).toBeInTheDocument();
  expect(playSoundSpy).not.toHaveBeenCalledWith('coin');

  unmount();
  setSharedWorldSpy.mockRestore();
  playSoundSpy.mockRestore();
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
    for (let frame = 0; frame < 91; frame += 1) rafCallback(frame * 17);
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
  await startSinglePlayer();

  act(() => {
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 0; frame < 130; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'KeyE' });
    fireEvent.keyUp(window, { code: 'KeyE' });
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 130; frame < 600; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
  });

  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/missions/run-sessions', expect.objectContaining({ method: 'POST' })));
  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/missions/events', expect.objectContaining({ method: 'POST' })));
  expect(await screen.findByRole('group', { name: 'Mission tracker' })).toHaveTextContent('+10 🦆 AT 600m');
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
  const requestOrder = global.fetch.mock.calls.map(([url]) => url);
  const endRequestIndex = requestOrder.indexOf(`/api/missions/run-sessions/${sessionId}/end`);
  const distanceRequestIndices = requestOrder.flatMap((url, index) => url === '/api/missions/events' ? [index] : []);
  expect(distanceRequestIndices.length).toBeGreaterThan(0);
  expect(Math.max(...distanceRequestIndices)).toBeLessThan(endRequestIndex);
  const finalDistanceEvent = JSON.parse(global.fetch.mock.calls[Math.max(...distanceRequestIndices)][1].body);
  expect(finalDistanceEvent).toMatchObject({ type: 'run_distance_m', sessionId });
  expect(await screen.findByRole('button', { name: 'Leave room' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Single Player' })).not.toBeInTheDocument();
});

test('discards queued events for an ended run and continues syncing later sessions', async () => {
  const endedSessionId = '11111111-1111-4111-8111-111111111111';
  const nextSessionId = '22222222-2222-4222-8222-222222222222';
  endedMissionSessionId = endedSessionId;
  window.sessionStorage.setItem('cubert-mission-events-8', JSON.stringify([
    {
      kind: 'event', sessionId: endedSessionId, nextSequence: 1, lastQueuedDistance: 100,
      eventId: 'ended-event-0001', type: 'run_distance_m', distanceMeters: 100
    },
    {
      kind: 'event', sessionId: nextSessionId, nextSequence: 1, lastQueuedDistance: 75,
      eventId: 'next-event-0001', type: 'run_distance_m', distanceMeters: 75
    }
  ]));

  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);

  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/api/missions/events', expect.objectContaining({ method: 'POST' })));
  await waitFor(() => expect(window.sessionStorage.getItem('cubert-mission-events-8')).toBeNull());
  expect(global.fetch.mock.calls.some(([url, options]) => url === '/api/missions/run-sessions' && JSON.parse(options.body).sessionId === endedSessionId)).toBe(true);
  expect(global.fetch.mock.calls.some(([url, options]) => url === '/api/missions/events' && JSON.parse(options.body).sessionId === nextSessionId)).toBe(true);
  expect(await screen.findByRole('alert')).toHaveTextContent('queued progress from an ended run could not be recovered');
});

test('shows confirmed mission completion once, keeps the wallet server-owned, and does not replay on reconnect', async () => {
  let firstEvent = true;
  missionEventResponse = event => {
    const data = missionSnapshot.data.map(mission => {
      if (mission.missionKey !== 'dist') return mission;
      const { categoryKey, ...legacyMission } = mission;
      return { ...legacyMission, progressValue: 0, completionCount: 1 };
    });
    missionSnapshot = { ...missionSnapshot, balance: 152, stateRevision: event.sequence, data };
    if (firstEvent) {
      firstEvent = false;
      return {
        balance: 152,
        stateRevision: event.sequence,
        data,
        rewards: [{ completionId: 'history-100', missionKey: 'dist', title: 'Distance Runner', eventType: 'run_distance_m', targetValue: 300, tier: 1, rewardCoins: 100, completionSequence: 1 }],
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
  await startSinglePlayer();

  act(() => {
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 0; frame < 130; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'KeyE' });
    fireEvent.keyUp(window, { code: 'KeyE' });
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 130; frame < 600; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
  });

  expect(await screen.findByRole('status', { name: /DISTANCE COMPLETE: Distance Runner · Tier I, target 300m, reward 100 duckcoins/ })).toBeInTheDocument();
  await waitFor(() => expect(sound.mock.calls.filter(([name]) => name === 'win')).toHaveLength(1));
  expect(showToast).not.toHaveBeenCalledWith(expect.stringContaining('Mission complete'));
  expect(await screen.findByLabelText('152 duckcoins')).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Mission tracker' })).toHaveTextContent('DISTANCE · COMPLETE');

  const socket = io.mock.results[0].value;
  act(() => {
    socket.connected = true;
    socket.handlers.connect();
    socket.handlers.connect();
  });
  await waitFor(() => expect(global.fetch.mock.calls.filter(([url]) => url === '/api/missions').length).toBeGreaterThan(1));
  expect(sound.mock.calls.filter(([name]) => name === 'win')).toHaveLength(1);
  expect(screen.getAllByRole('status').filter(element => element.getAttribute('data-category') === 'distance')).toHaveLength(1);

  await act(async () => new Promise(resolve => setTimeout(resolve, 1250)));
  expect(screen.queryByText('DISTANCE · COMPLETE')).not.toBeInTheDocument();
  expect(screen.getByLabelText('152 duckcoins')).toBeInTheDocument();
  unmount();
  sound.mockRestore();
  showToast.mockRestore();
});

test('does not celebrate completed missions from the initial hydrated snapshot', async () => {
  missionSnapshot.data = missionSnapshot.data.map(mission => mission.missionKey === 'dist'
    ? { ...mission, completed: true, completedAt: '2026-01-01T00:00:00Z', awardedCoins: 10, progressValue: 300 }
    : mission);
  const sound = jest.spyOn(GameEngine.prototype, 'playSound');
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);

  await startSinglePlayer();
  await screen.findByLabelText('42 duckcoins');
  expect(screen.queryByRole('status', { name: /MISSION COMPLETE|DISTANCE COMPLETE/ })).not.toBeInTheDocument();
  expect(sound.mock.calls.filter(([name]) => name === 'win')).toHaveLength(0);
  unmount();
  sound.mockRestore();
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
          rewards: [{ completionId: 'history-101', missionKey: 'dist', categoryKey: 'distance', title: 'Distance Runner', eventType: 'run_distance_m', targetValue: 300, tier: 1, rewardCoins: 10, completionSequence: 1 }], missionRewardCoins: 10
        }) });
      });
    }
    return normalFetch(url, options);
  });
  const sound = jest.spyOn(GameEngine.prototype, 'playSound');
  const toast = jest.spyOn(GameEngine.prototype, 'showToast');
  const { unmount } = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await startSinglePlayer();
  act(() => {
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 0; frame < 130; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'KeyE' });
    fireEvent.keyUp(window, { code: 'KeyE' });
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 130; frame < 600; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
  });
  await waitFor(() => expect(releaseEvent).toBeDefined());
  missionSnapshot = { ...missionSnapshot, balance: 100, stateRevision: 10 };
  const socket = io.mock.results[0].value;
  act(() => { socket.connected = true; socket.handlers.connect(); socket.handlers.connect(); });
  await screen.findByLabelText('100 duckcoins');
  await act(async () => { releaseEvent(); });
  expect(await screen.findByRole('status', { name: /DISTANCE COMPLETE: Distance Runner · Tier I, target 300m, reward 10 duckcoins/ })).toBeInTheDocument();
  expect(sound.mock.calls.filter(([name]) => name === 'win')).toHaveLength(1);
  expect(toast).not.toHaveBeenCalledWith(expect.stringContaining('Mission complete'));
  expect(screen.getByLabelText('100 duckcoins')).toBeInTheDocument();
  unmount();
  sound.mockRestore();
  toast.mockRestore();
});

test('does not show a pending account completion after the active player changes', async () => {
  const normalFetch = global.fetch;
  let releaseEvent;
  global.fetch = jest.fn((url, options) => {
    if (url === '/api/missions/events' && !releaseEvent) {
      const event = JSON.parse(options.body);
      return new Promise(resolve => {
        releaseEvent = () => resolve({ ok: true, json: async () => ({
          balance: 52, stateRevision: 1, data: missionSnapshot.data, nextSequence: event.sequence + 1,
          rewards: [{ completionId: 'history-account-1', missionKey: 'dist', categoryKey: 'distance', title: 'Distance Runner', eventType: 'run_distance_m', targetValue: 300, tier: 1, rewardCoins: 10 }],
          missionRewardCoins: 10
        }) });
      });
    }
    return normalFetch(url, options);
  });
  const sound = jest.spyOn(GameEngine.prototype, 'playSound');
  const view = render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await startSinglePlayer();
  act(() => {
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 0; frame < 130; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
    fireEvent.keyDown(window, { code: 'KeyE' });
    fireEvent.keyUp(window, { code: 'KeyE' });
    fireEvent.keyDown(window, { code: 'KeyD' });
    for (let frame = 130; frame < 600; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyD' });
  });
  await waitFor(() => expect(releaseEvent).toBeDefined());

  view.rerender(<BubbleRunner user={{ id: 9, username: 'Bob', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await act(async () => { releaseEvent(); });
  expect(screen.queryByRole('status', { name: /DISTANCE COMPLETE/ })).not.toBeInTheDocument();
  expect(sound.mock.calls.filter(([name]) => name === 'win')).toHaveLength(0);
  view.unmount();
  sound.mockRestore();
});

test('E opens the nearby hat shop and purchases are persisted', async () => {
  render(<BubbleRunner user={{ id: 8, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} />);
  await startSinglePlayer();

  act(() => {
    fireEvent.keyDown(window, { code: 'KeyA' });
    for (let frame = 0; frame < 90; frame += 1) rafCallback(frame * 17);
    fireEvent.keyUp(window, { code: 'KeyA' });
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
    expect(JSON.parse(saveCall[1].body)).toEqual({ player_equpement: { weapon: 'fist', hat: 'cap', accessory: 'duck_beak' } });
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
    body: JSON.stringify({ player_equpement: { weapon: 'fist', hat: 'none', accessory: 'duck_beak' } })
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