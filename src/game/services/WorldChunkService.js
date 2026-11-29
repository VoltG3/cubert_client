const MAX_CHUNK_INDEX = 100000;
const MAX_REQUEST_SIZE = 5;
const DEFAULT_CACHE_SIZE = 12;
const RETRY_DELAYS = [500, 1500];

function isValidWorld(world) {
  return Boolean(
    world && typeof world.worldId === 'string' && world.worldId.length > 0 &&
    typeof world.generatorVersion === 'string' &&
    typeof world.snapshotId === 'string' && world.snapshotId.length > 0 &&
    Number.isInteger(world.config && world.config.chunkWidth) && world.config.chunkWidth === 1024 &&
    world.config.snapshotId === world.snapshotId &&
    Array.isArray(world.config.levels) && Array.isArray(world.config.patterns) && Array.isArray(world.config.definitions)
  );
}

function isValidChunk(chunk, world) {
  return Boolean(
    chunk && chunk.worldId === world.worldId && chunk.generatorVersion === world.generatorVersion && chunk.snapshotId === world.snapshotId &&
    Number.isInteger(chunk.chunkIndex) && chunk.chunkIndex >= 0 && chunk.chunkIndex <= MAX_CHUNK_INDEX &&
    chunk.width === world.config.chunkWidth && chunk.startX === chunk.chunkIndex * world.config.chunkWidth &&
    Array.isArray(chunk.objects)
  );
}

export default class WorldChunkService {
  constructor({ socket, onChange = () => {}, onOrbCollected = () => {}, onHealingItemCollected = () => {}, requestTimeoutMs = 5000, maxChunks = DEFAULT_CACHE_SIZE, setTimeoutFn = (...args) => globalThis.setTimeout(...args), clearTimeoutFn = (...args) => globalThis.clearTimeout(...args) } = {}) {
    this.socket = socket || null;
    this.onChange = onChange;
    this.onOrbCollected = onOrbCollected;
    this.onHealingItemCollected = onHealingItemCollected;
    this.requestTimeoutMs = requestTimeoutMs;
    this.maxChunks = maxChunks;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.connected = Boolean(socket && socket.connected);
    this.roomReady = false;
    this.roomId = '';
    this.soloWorld = false;
    this.lastSoloPositionSentAt = 0;
    this.world = null;
    this.chunks = new Map();
    this.collectedOrbIds = new Set();
    this.pendingOrbIds = new Set();
    this.collectedHealingItemIds = new Set();
    this.pendingHealingItemIds = new Set();
    this.generation = 0;
    this.centerIndex = 0;
    this.protectedIndices = new Set();
    this.pendingIndices = new Set();
    this.chunkQueue = [];
    this.inFlight = false;
    this.retryTimer = null;
    this.pendingAcknowledgements = new Set();
    this.bootstrapAttempt = 0;
    this.error = '';
    this.orbCollectedHandler = payload => this.markOrbCollected(payload);
    this.healingItemCollectedHandler = payload => this.markHealingItemCollected(payload);
    if (this.socket && typeof this.socket.on === 'function') {
      this.socket.on('world:orb:collected', this.orbCollectedHandler);
      this.socket.on('world:item:collected', this.healingItemCollectedHandler);
    }
  }

  setConnected(connected) {
    const nextConnected = Boolean(connected);
    if (this.connected === nextConnected) return;
    this.connected = nextConnected;
    if (!nextConnected) {
      this.generation += 1;
      this.roomReady = false;
      this.clearRequests();
    }
    this.publish();
  }

  setRoom(roomId, options = {}) {
    const nextRoomId = typeof roomId === 'string' ? roomId : '';
    const isSameRoom = nextRoomId && nextRoomId === this.roomId;
    this.soloWorld = Boolean(options.solo && nextRoomId);
    this.generation += 1;
    this.clearRequests();
    this.roomId = nextRoomId;
    this.roomReady = false;
    this.bootstrapAttempt = 0;
    this.error = '';
    if (!isSameRoom) {
      this.world = null;
      this.chunks.clear();
      this.collectedOrbIds.clear();
      this.pendingOrbIds.clear();
      this.collectedHealingItemIds.clear();
      this.pendingHealingItemIds.clear();
      this.centerIndex = 0;
      this.protectedIndices.clear();
    }
    this.publish();
    return nextRoomId && this.connected ? this.bootstrap() : Promise.resolve(null);
  }

  leaveRoom() {
    return this.setRoom('');
  }

  setSoloWorld(userId) {
    if (userId === undefined || userId === null || !/^\d{1,20}$/.test(String(userId))) return Promise.reject(new Error('A signed-in player is required for a solo world.'));
    return this.setRoom(`solo-run:${String(userId)}`, { solo: true });
  }

  updateSoloPosition(position) {
    if (!this.soloWorld || !this.roomReady || !this.world || !this.connected || !position ||
      !Number.isFinite(position.x) || !Number.isFinite(position.y)) return false;
    const now = Date.now();
    if (now - this.lastSoloPositionSentAt < 50) return false;
    this.lastSoloPositionSentAt = now;
    this.socket.emit('world:solo:position', { worldId: this.world.worldId, x: position.x, y: position.y });
    return true;
  }

  bootstrap() {
    if (!this.roomId || !this.connected || !this.socket) return Promise.resolve(null);
    const generation = this.generation;
    return this.emitWithAck('world:bootstrap', this.soloWorld ? { solo: true } : {}).then(response => {
      if (generation !== this.generation || !this.roomId) return null;
      if (!response || !isValidWorld(response.world) || !Array.isArray(response.chunks)) {
        throw new Error('World bootstrap response is invalid.');
      }
      if (this.world && this.world.worldId !== response.world.worldId) this.chunks.clear();
      this.world = response.world;
      this.collectedOrbIds = new Set(Array.isArray(response.world.collectedOrbIds) ? response.world.collectedOrbIds.filter(id => typeof id === 'string') : []);
      this.collectedHealingItemIds = new Set(Array.isArray(response.world.collectedHealingItemIds) ? response.world.collectedHealingItemIds.filter(id => typeof id === 'string') : []);
      this.chunks.forEach((chunk, index) => {
        const filteredObjects = chunk.objects.filter(object =>
          (object.type !== 'orb' || !this.collectedOrbIds.has(object.id)) &&
          (object.type !== 'healing_item' || !this.collectedHealingItemIds.has(object.id))
        );
        if (filteredObjects.length !== chunk.objects.length) this.chunks.set(index, { ...chunk, objects: filteredObjects });
      });
      response.chunks.forEach(chunk => this.storeChunk(chunk));
      this.roomReady = true;
      this.bootstrapAttempt = 0;
      this.error = '';
      this.publish();
      this.pumpQueue(generation);
      return this.snapshot();
    }).catch(error => {
      if (generation === this.generation) {
        this.error = error.message || 'World bootstrap failed.';
        this.roomReady = false;
        this.publish();
        if (this.connected && this.roomId && this.bootstrapAttempt < RETRY_DELAYS.length) {
          const attempt = this.bootstrapAttempt;
          this.bootstrapAttempt += 1;
          this.retryTimer = this.setTimeoutFn(() => {
            this.retryTimer = null;
            if (generation === this.generation && this.connected && this.roomId) this.bootstrap();
          }, RETRY_DELAYS[attempt]);
        }
      }
      return null;
    });
  }

  ensureAround(worldX, viewportWidth = 800) {
    if (!this.world || !this.connected || !this.roomReady || !Number.isFinite(worldX)) return;
    const chunkWidth = this.world.config.chunkWidth;
    const first = Math.max(0, Math.floor(worldX / chunkWidth));
    const last = Math.min(
      MAX_CHUNK_INDEX,
      Math.floor((worldX + Math.max(0, viewportWidth) + chunkWidth) / chunkWidth),
      first + this.maxChunks - 1
    );
    this.centerIndex = first;
    this.protectedIndices = new Set();
    const requested = [];
    for (let index = first; index <= last; index += 1) {
      this.protectedIndices.add(index);
      if (!this.chunks.has(index) && !this.pendingIndices.has(index)) requested.push(index);
    }
    this.trimCache();
    this.queueChunks(requested);
  }

  snapshot() {
    return {
      roomId: this.roomId,
      soloWorld: this.soloWorld,
      connected: this.connected && this.roomReady,
      world: this.world,
      chunks: Array.from(this.chunks.values()),
      error: this.error
    };
  }

  collectOrb(orbId, position) {
    if (!this.roomId || !this.connected || !this.roomReady || !this.world || typeof orbId !== 'string') {
      return Promise.reject(new Error('Shared world is not ready to collect orbs.'));
    }
    if (this.collectedOrbIds.has(orbId)) return Promise.reject(new Error('Orb is no longer available.'));
    if (this.pendingOrbIds.has(orbId)) return Promise.reject(new Error('Orb collection is already pending.'));
    if (position !== undefined && (!position || !Number.isFinite(position.x) || position.x < 0 ||
      position.x > (MAX_CHUNK_INDEX + 1) * this.world.config.chunkWidth || !Number.isFinite(position.y) ||
      position.y < -10000 || position.y > 10000)) {
      return Promise.reject(new Error('Orb collection position is invalid.'));
    }
    const worldId = this.world.worldId;
    const generation = this.generation;
    this.pendingOrbIds.add(orbId);
    const request = { worldId, orbId };
    if (position !== undefined) request.position = { x: position.x, y: position.y };
    return this.emitWithAck('world:orb:collect', request).then(response => {
      if (generation !== this.generation) return null;
      if (response && response.alreadyCollected === true) {
        if (response.worldId !== worldId || response.orbId !== orbId ||
          (typeof response.collectorId !== 'string' && !Number.isSafeInteger(response.collectorId))) {
          throw new Error('Orb collection response is invalid.');
        }
        this.markOrbCollected({ worldId, orbId, collectorId: response.collectorId });
        return null;
      }
      if (!response || response.worldId !== worldId || response.orbId !== orbId || !Array.isArray(response.data)) {
        throw new Error('Orb collection response is invalid.');
      }
      this.markOrbCollected({ worldId, orbId });
      return response;
    }).finally(() => this.pendingOrbIds.delete(orbId));
  }

  markOrbCollected(payload) {
    if (!payload || !this.world || payload.worldId !== this.world.worldId || typeof payload.orbId !== 'string') return false;
    this.pendingOrbIds.delete(payload.orbId);
    const wasCollected = this.collectedOrbIds.has(payload.orbId);
    this.collectedOrbIds.add(payload.orbId);
    let changed = !wasCollected;
    this.chunks.forEach((chunk, index) => {
      const objects = chunk.objects.filter(object => object.type !== 'orb' || object.id !== payload.orbId);
      if (objects.length !== chunk.objects.length) {
        this.chunks.set(index, { ...chunk, objects });
        changed = true;
      }
    });
    if (changed) {
      this.publish();
      this.onOrbCollected(payload);
    }
    return changed;
  }

  collectHealingItem(pickupId) {
    if (!this.roomId || !this.connected || !this.roomReady || !this.world || typeof pickupId !== 'string') {
      return Promise.reject(new Error('Shared world is not ready to collect healing items.'));
    }
    if (this.collectedHealingItemIds.has(pickupId)) return Promise.reject(new Error('Healing item is no longer available.'));
    if (this.pendingHealingItemIds.has(pickupId)) return Promise.reject(new Error('Healing item collection is already pending.'));
    const worldId = this.world.worldId;
    const generation = this.generation;
    this.pendingHealingItemIds.add(pickupId);
    return this.emitWithAck('world:item:collect', { worldId, pickupId }).then(response => {
      if (generation !== this.generation) return null;
      if (!response || response.worldId !== worldId || response.pickupId !== pickupId) throw new Error('Healing item collection response is invalid.');
      if (response.alreadyCollected === true) {
        this.markHealingItemCollected({ worldId, pickupId, collectorId: response.collectorId, itemKey: response.itemKey });
        return null;
      }
      if (typeof response.itemKey !== 'string' || !Array.isArray(response.inventory)) throw new Error('Healing item collection response is invalid.');
      this.markHealingItemCollected({ worldId, pickupId, collectorId: response.collectorId, itemKey: response.itemKey });
      return response;
    }).finally(() => this.pendingHealingItemIds.delete(pickupId));
  }

  markHealingItemCollected(payload) {
    if (!payload || !this.world || payload.worldId !== this.world.worldId || typeof payload.pickupId !== 'string') return false;
    this.pendingHealingItemIds.delete(payload.pickupId);
    const wasCollected = this.collectedHealingItemIds.has(payload.pickupId);
    this.collectedHealingItemIds.add(payload.pickupId);
    let changed = !wasCollected;
    this.chunks.forEach((chunk, index) => {
      const objects = chunk.objects.filter(object => object.type !== 'healing_item' || object.id !== payload.pickupId);
      if (objects.length !== chunk.objects.length) {
        this.chunks.set(index, { ...chunk, objects });
        changed = true;
      }
    });
    if (changed) {
      this.publish();
      this.onHealingItemCollected(payload);
    }
    return changed;
  }

  dispose() {
    this.generation += 1;
    this.clearRequests();
    this.roomId = '';
    this.world = null;
    this.chunks.clear();
    this.collectedOrbIds.clear();
    this.pendingOrbIds.clear();
    this.collectedHealingItemIds.clear();
    this.pendingHealingItemIds.clear();
    if (this.socket && typeof this.socket.off === 'function') this.socket.off('world:orb:collected', this.orbCollectedHandler);
    if (this.socket && typeof this.socket.off === 'function') this.socket.off('world:item:collected', this.healingItemCollectedHandler);
  }

  publish() {
    this.onChange(this.snapshot());
  }

  emitWithAck(event, payload) {
    return new Promise((resolve, reject) => {
      let completed = false;
      const finish = callback => value => {
        if (completed) return;
        completed = true;
        this.clearTimeoutFn(timeout);
        this.pendingAcknowledgements.delete(cancel);
        callback(value);
      };
      const timeout = this.setTimeoutFn(() => {
        if (completed) return;
        completed = true;
        this.pendingAcknowledgements.delete(cancel);
        reject(new Error('World request timed out.'));
      }, this.requestTimeoutMs);
      const cancel = finish(reject);
      this.pendingAcknowledgements.add(cancel);
      try {
        this.socket.emit(event, payload, response => {
          if (response && response.error) finish(reject)(new Error(response.error));
          else finish(resolve)(response);
        });
      } catch (error) {
        finish(reject)(error);
      }
    });
  }

  storeChunk(chunk) {
    if (!isValidChunk(chunk, this.world)) return false;
    const objects = chunk.objects.filter(object =>
      (object.type !== 'orb' || !this.collectedOrbIds.has(object.id)) &&
      (object.type !== 'healing_item' || !this.collectedHealingItemIds.has(object.id))
    );
    if (objects.length !== chunk.objects.length) chunk = { ...chunk, objects };
    this.chunks.delete(chunk.chunkIndex);
    this.chunks.set(chunk.chunkIndex, chunk);
    this.trimCache();
    return true;
  }

  trimCache() {
    while (this.chunks.size > this.maxChunks) {
      const removable = Array.from(this.chunks.keys())
        .filter(index => !this.protectedIndices.has(index))
        .sort((left, right) => Math.abs(right - this.centerIndex) - Math.abs(left - this.centerIndex));
      const index = removable[0] === undefined
        ? Array.from(this.chunks.keys()).sort((left, right) => Math.abs(right - this.centerIndex) - Math.abs(left - this.centerIndex))[0]
        : removable[0];
      this.chunks.delete(index);
    }
  }

  queueChunks(indices) {
    indices.forEach(index => {
      if (Number.isInteger(index) && index >= 0 && index <= MAX_CHUNK_INDEX && !this.pendingIndices.has(index) && !this.chunks.has(index)) {
        this.pendingIndices.add(index);
        this.chunkQueue.push({ index, attempt: 0 });
      }
    });
    this.pumpQueue(this.generation);
  }

  pumpQueue(generation) {
    if (generation !== this.generation || this.inFlight || this.retryTimer || !this.connected || !this.roomReady || !this.world || !this.roomId || !this.chunkQueue.length) return;
    const batch = this.chunkQueue.splice(0, MAX_REQUEST_SIZE);
    this.inFlight = true;
    this.emitWithAck('world:chunks:request', {
      worldId: this.world.worldId,
      chunkIndices: batch.map(item => item.index)
    }).then(response => {
      if (generation !== this.generation) return;
      if (!response || response.worldId !== this.world.worldId || !Array.isArray(response.chunks)) {
        throw new Error('World chunk response is invalid.');
      }
      response.chunks.forEach(chunk => {
        if (batch.some(item => item.index === chunk.chunkIndex)) this.storeChunk(chunk);
      });
      batch.forEach(item => this.pendingIndices.delete(item.index));
      this.error = '';
      this.publish();
    }).catch(error => {
      if (generation !== this.generation) return;
      const retryable = batch.filter(item => item.attempt < RETRY_DELAYS.length);
      const failed = batch.filter(item => item.attempt >= RETRY_DELAYS.length);
      failed.forEach(item => this.pendingIndices.delete(item.index));
      if (failed.length) this.error = error.message || 'World chunks could not be loaded.';
      if (retryable.length) {
        retryable.forEach(item => { item.attempt += 1; });
        this.retryTimer = this.setTimeoutFn(() => {
          this.retryTimer = null;
          if (generation !== this.generation || !this.connected) return;
          this.chunkQueue.unshift(...retryable);
          this.pumpQueue(generation);
        }, RETRY_DELAYS[Math.min(...retryable.map(item => item.attempt)) - 1]);
      }
      if (failed.length) this.publish();
    }).finally(() => {
      if (generation !== this.generation) return;
      this.inFlight = false;
      this.pumpQueue(generation);
    });
  }

  clearRequests() {
    if (this.retryTimer) this.clearTimeoutFn(this.retryTimer);
    this.pendingAcknowledgements.forEach(cancel => cancel(new Error('World request cancelled.')));
    this.pendingAcknowledgements.clear();
    this.retryTimer = null;
    this.pendingIndices.clear();
    this.chunkQueue = [];
    this.inFlight = false;
  }
}