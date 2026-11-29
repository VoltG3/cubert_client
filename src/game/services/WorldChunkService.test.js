import WorldChunkService from './WorldChunkService';

function makeWorld(worldId = 'world-1') {
  return {
    worldId,
    generatorVersion: 'cubert-patterns-v2',
    snapshotId: 'snapshot-1',
    config: { chunkWidth: 1024, snapshotId: 'snapshot-1', levels: [], patterns: [], definitions: [] }
  };
}

function makeChunk(world, chunkIndex) {
  return {
    worldId: world.worldId,
    generatorVersion: world.generatorVersion,
    snapshotId: world.snapshotId,
    chunkIndex,
    startX: chunkIndex * world.config.chunkWidth,
    width: world.config.chunkWidth,
    objects: []
  };
}

async function flushPromises() {
  for (let index = 0; index < 20; index += 1) await Promise.resolve();
}

function makeSocket(world = makeWorld()) {
  const requests = [];
  const socket = {
    connected: true,
    requests,
    emit: jest.fn((event, payload, callback) => {
      requests.push({ event, payload });
      if (event === 'world:bootstrap') callback({ world, chunks: [makeChunk(world, 0)] });
      else if (event === 'world:chunks:request') callback({
        worldId: world.worldId,
        chunks: payload.chunkIndices.map(index => makeChunk(world, index))
      });
    })
  };
  return socket;
}

test('bootstraps a room, batches bounded chunk requests, and keeps a bounded cache', async () => {
  const socket = makeSocket();
  const service = new WorldChunkService({ socket, maxChunks: 12 });
  await service.setRoom('lobby-1');

  expect(service.snapshot()).toMatchObject({ roomId: 'lobby-1', connected: true, world: { worldId: 'world-1' } });
  service.ensureAround(0, 9000);
  await flushPromises();

  const requests = socket.requests.filter(request => request.event === 'world:chunks:request');
  expect(requests.map(request => request.payload.chunkIndices.length)).toEqual([5, 4]);
  expect(requests.every(request => request.payload.worldId === 'world-1')).toBe(true);
  expect(service.chunks.size).toBeLessThanOrEqual(12);
  expect(service.chunks.has(0)).toBe(true);
});

test('collects a world orb through the server and keeps it removed after bootstrap', async () => {
  const world = { ...makeWorld(), collectedOrbIds: [] };
  const chunk = makeChunk(world, 0);
  chunk.objects = [{ id: 'orb-1', type: 'orb', x: 292, centerX: 300, y: 52, width: 16, height: 16, heightAboveGround: 60 }];
  const handlers = new Map();
  const onOrbCollected = jest.fn();
  const socket = {
    connected: true,
    on: jest.fn((event, handler) => handlers.set(event, handler)),
    off: jest.fn((event, handler) => {
      if (handlers.get(event) === handler) handlers.delete(event);
    }),
    emit: jest.fn((event, payload, callback) => {
      if (event === 'world:bootstrap') callback({ world, chunks: [chunk] });
      if (event === 'world:orb:collect') {
        handlers.get('world:orb:collected')({ worldId: payload.worldId, orbId: payload.orbId, collectorId: 7 });
        callback({ worldId: payload.worldId, orbId: payload.orbId, balance: 1, data: [] });
      }
    })
  };
  const service = new WorldChunkService({ socket, onOrbCollected });
  await service.setRoom('lobby-1');

  const result = await service.collectOrb('orb-1', { x: 300, y: 60 });
  expect(result.balance).toBe(1);
  expect(onOrbCollected).toHaveBeenCalledWith({ worldId: 'world-1', orbId: 'orb-1', collectorId: 7 });
  expect(socket.emit).toHaveBeenLastCalledWith('world:orb:collect', {
    worldId: 'world-1', orbId: 'orb-1', position: { x: 300, y: 60 }
  }, expect.any(Function));
  expect(service.snapshot().chunks[0].objects).toEqual([]);
  await expect(service.collectOrb('orb-1')).rejects.toThrow('Orb is no longer available.');

  world.collectedOrbIds = ['orb-1'];
  await service.setRoom('lobby-1');
  expect(service.snapshot().chunks[0].objects).toEqual([]);
  service.dispose();
  expect(handlers.has('world:orb:collected')).toBe(false);
});

test('removes an orb already collected by another player without returning a reward', async () => {
  const world = { ...makeWorld(), collectedOrbIds: [] };
  const chunk = makeChunk(world, 0);
  chunk.objects = [{ id: 'orb-1', type: 'orb', x: 292, centerX: 300, y: 52, width: 16, height: 16, heightAboveGround: 60 }];
  const onOrbCollected = jest.fn();
  const socket = {
    connected: true,
    on: jest.fn(),
    off: jest.fn(),
    emit: jest.fn((event, _payload, callback) => {
      if (event === 'world:bootstrap') callback({ world, chunks: [chunk] });
      if (event === 'world:orb:collect') callback({
        worldId: world.worldId, orbId: 'orb-1', alreadyCollected: true, collectorId: 9
      });
    })
  };
  const service = new WorldChunkService({ socket, onOrbCollected });
  await service.setRoom('lobby-1');

  await expect(service.collectOrb('orb-1', { x: 300, y: 60 })).resolves.toBeNull();
  expect(service.snapshot().chunks[0].objects).toEqual([]);
  expect(onOrbCollected).toHaveBeenCalledWith({ worldId: 'world-1', orbId: 'orb-1', collectorId: 9 });
  service.dispose();
});

test('claims a generated healing pickup once and removes it when any room member collects it', async () => {
  const world = { ...makeWorld(), collectedHealingItemIds: [] };
  const pickup = { id: 'world-1:0:default:1:healing-apple', type: 'healing_item', itemKey: 'apple', x: 90, centerX: 100, heightAboveGround: 10 };
  const chunk = makeChunk(world, 0);
  chunk.objects = [pickup];
  const handlers = new Map();
  const onHealingItemCollected = jest.fn();
  const socket = {
    connected: true,
    on: jest.fn((event, handler) => handlers.set(event, handler)),
    off: jest.fn((event, handler) => { if (handlers.get(event) === handler) handlers.delete(event); }),
    emit: jest.fn((event, payload, callback) => {
      if (event === 'world:bootstrap') callback({ world, chunks: [chunk] });
      if (event === 'world:item:collect') {
        handlers.get('world:item:collected')({ worldId: payload.worldId, pickupId: payload.pickupId, collectorId: '4', itemKey: 'apple' });
        callback({ worldId: payload.worldId, pickupId: payload.pickupId, collectorId: '4', itemKey: 'apple', inventory: [{ itemKey: 'apple', quantity: 1 }] });
      }
    })
  };
  const service = new WorldChunkService({ socket, onHealingItemCollected });
  await service.setRoom('lobby-1');

  const result = await service.collectHealingItem(pickup.id);
  expect(result.inventory).toEqual([{ itemKey: 'apple', quantity: 1 }]);
  expect(socket.emit).toHaveBeenLastCalledWith('world:item:collect', { worldId: 'world-1', pickupId: pickup.id }, expect.any(Function));
  expect(onHealingItemCollected).toHaveBeenCalledWith({ worldId: 'world-1', pickupId: pickup.id, collectorId: '4', itemKey: 'apple' });
  expect(service.snapshot().chunks[0].objects).toEqual([]);
  await expect(service.collectHealingItem(pickup.id)).rejects.toThrow('Healing item is no longer available.');
  service.dispose();
  expect(handlers.has('world:item:collected')).toBe(false);
});

test('personal single-player world bootstraps and resumes through the same bounded chunk service', async () => {
  const socket = makeSocket();
  const service = new WorldChunkService({ socket });
  await service.setSoloWorld('4');

  expect(service.snapshot()).toMatchObject({ roomId: 'solo-run:4', soloWorld: true, connected: true, world: { worldId: 'world-1' } });
  expect(socket.requests[0]).toEqual({ event: 'world:bootstrap', payload: { solo: true } });
  expect(service.updateSoloPosition({ x: 300, y: 20 })).toBe(true);
  expect(socket.requests.some(request => request.event === 'world:solo:position' && request.payload.x === 300)).toBe(true);

  service.setConnected(false);
  service.setConnected(true);
  await flushPromises();
  expect(socket.requests.filter(request => request.event === 'world:bootstrap').every(request => request.payload.solo === true)).toBe(true);
  service.dispose();
});

test('rejects invalid current positions before sending an orb collection request', async () => {
  const socket = makeSocket();
  const service = new WorldChunkService({ socket });
  await service.setRoom('lobby-1');

  await expect(service.collectOrb('orb-1', { x: -1, y: 60 })).rejects.toThrow('Orb collection position is invalid.');
  expect(socket.requests.some(request => request.event === 'world:orb:collect')).toBe(false);
  service.dispose();
});

test('ignores a late bootstrap response after changing rooms', async () => {
  const callbacks = [];
  const socket = {
    connected: true,
    emit: jest.fn((event, _payload, callback) => callbacks.push(callback))
  };
  const service = new WorldChunkService({ socket });
  const firstRoom = service.setRoom('lobby-1');
  const secondRoom = service.setRoom('lobby-2');
  const firstWorld = makeWorld('old-world');
  const secondWorld = makeWorld('current-world');
  callbacks[0]({ world: firstWorld, chunks: [makeChunk(firstWorld, 0)] });
  callbacks[1]({ world: secondWorld, chunks: [makeChunk(secondWorld, 0)] });
  await Promise.all([firstRoom, secondRoom]);

  expect(service.snapshot()).toMatchObject({ roomId: 'lobby-2', world: { worldId: 'current-world' } });
  expect(Array.from(service.chunks.values()).every(chunk => chunk.worldId === 'current-world')).toBe(true);
  service.dispose();
});

test('calls browser timers with the global receiver for retries and cancellation', async () => {
  const scheduled = new Map();
  let nextTimerId = 0;
  const setTimeoutSpy = jest.spyOn(globalThis, 'setTimeout').mockImplementation(function (callback, delay) {
    if (this !== globalThis) throw new TypeError('Illegal invocation');
    const timerId = ++nextTimerId;
    scheduled.set(timerId, { callback, delay });
    return timerId;
  });
  const clearTimeoutSpy = jest.spyOn(globalThis, 'clearTimeout').mockImplementation(function (timerId) {
    if (this !== globalThis) throw new TypeError('Illegal invocation');
    scheduled.delete(timerId);
  });

  try {
    const world = makeWorld();
    let bootstrapCount = 0;
    const socket = {
      connected: true,
      emit: jest.fn((event, _payload, callback) => {
        if (event !== 'world:bootstrap') return;
        bootstrapCount += 1;
        if (bootstrapCount === 1) callback({ error: 'temporary bootstrap failure' });
        else if (bootstrapCount === 2) callback({ world, chunks: [makeChunk(world, 0)] });
      })
    };
    const service = new WorldChunkService({ socket });

    await service.setRoom('lobby-1');
    const retry = Array.from(scheduled.entries()).find(([, timer]) => timer.delay === 500);
    expect(retry).toBeDefined();
    scheduled.delete(retry[0]);
    retry[1].callback();
    await flushPromises();

    expect(bootstrapCount).toBe(2);
    expect(service.snapshot().connected).toBe(true);
    expect(setTimeoutSpy).toHaveBeenCalled();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    const pendingBootstrap = service.setRoom('lobby-2');
    expect(scheduled.size).toBe(1);
    service.setConnected(false);
    await pendingBootstrap;
    expect(scheduled.size).toBe(0);
    service.dispose();
  } finally {
    jest.restoreAllMocks();
  }
});

test('retries a failed world bootstrap with a bounded delay', async () => {
  jest.useFakeTimers();
  const world = makeWorld();
  let bootstrapCount = 0;
  const socket = {
    connected: true,
    emit: jest.fn((event, _payload, callback) => {
      if (event !== 'world:bootstrap') return;
      bootstrapCount += 1;
      if (bootstrapCount === 1) callback({ error: 'temporary bootstrap failure' });
      else callback({ world, chunks: [makeChunk(world, 0)] });
    })
  };
  const service = new WorldChunkService({ socket });
  await service.setRoom('lobby-1');
  expect(service.snapshot().connected).toBe(false);
  expect(bootstrapCount).toBe(1);

  jest.advanceTimersByTime(500);
  await flushPromises();
  expect(bootstrapCount).toBe(2);
  expect(service.snapshot()).toMatchObject({ connected: true, world: { worldId: 'world-1' } });
  service.dispose();
  jest.useRealTimers();
});

test('retries failed chunk requests and reboots the current room after reconnect', async () => {
  jest.useFakeTimers();
  const world = makeWorld();
  let chunkRequestCount = 0;
  let bootstrapCount = 0;
  const socket = {
    connected: true,
    emit: jest.fn((event, payload, callback) => {
      if (event === 'world:bootstrap') {
        bootstrapCount += 1;
        callback({ world, chunks: [makeChunk(world, 0)] });
      } else if (event === 'world:chunks:request') {
        chunkRequestCount += 1;
        if (chunkRequestCount === 1) callback({ error: 'temporary failure' });
        else callback({ worldId: world.worldId, chunks: payload.chunkIndices.map(index => makeChunk(world, index)) });
      }
    })
  };
  const service = new WorldChunkService({ socket });
  await service.setRoom('lobby-1');
  service.ensureAround(0, 0);
  await flushPromises();
  expect(chunkRequestCount).toBe(1);

  jest.advanceTimersByTime(500);
  await flushPromises();
  expect(chunkRequestCount).toBe(2);
  expect(service.chunks.has(1)).toBe(true);

  service.setConnected(false);
  expect(service.snapshot().connected).toBe(false);
  service.setConnected(true);
  expect(service.snapshot().connected).toBe(false);
  await service.setRoom('lobby-1');
  expect(bootstrapCount).toBe(2);
  service.dispose();
  jest.useRealTimers();
});