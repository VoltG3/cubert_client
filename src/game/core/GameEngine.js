import { drawHat, drawWeapon } from './GameEquipment';
import GameAudio from './GameAudio';
import EffectManager from '../effects/EffectManager';
import { drawPlayerVisualEffects } from '../effects/PlayerVisualEffects';

const STEP = 1 / 60;
const SCENES = ['lobby', 'arena', 'run'];
const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);
const TEXT_INPUTS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const PLAYER_COLOR = /^#[0-9a-fA-F]{6}$/;
const PLAYER_SIZE = 20;
const STATION_ICONS = {
  'hat-shop': '🎩',
  'weapon-shop': '⚔️',
  missions: '📋',
  arena: '🥊',
  'bubble-run': '🏃'
};

function seededRandom(seed, namespace, ordinal) {
  let state = 2166136261;
  const input = `${seed}:${namespace}:${ordinal}`;
  for (let index = 0; index < input.length; index += 1) {
    state ^= input.charCodeAt(index);
    state = Math.imul(state, 16777619);
  }
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

function validGameCatalog(catalog) {
  if (!catalog || catalog.source === 'fallback' || !Array.isArray(catalog.levels) || !Array.isArray(catalog.patterns) || !Array.isArray(catalog.definitions)) return false;
  const levels = new Map(catalog.levels.map(level => [level.levelKey, level]));
  const definitions = new Map(catalog.definitions.map(definition => [definition.objectKey, definition]));
  if (['lobby', 'arena', 'run'].some(key => !levels.has(key)) || definitions.size !== catalog.definitions.length) return false;
  for (const key of ['lobby', 'arena', 'run']) {
    const level = levels.get(key);
    if (!level || level.isActive === false || !level.musicSequence || !Array.isArray(level.musicSequence.sequence && level.musicSequence.sequence.notes) ||
      !level.musicSequence.sequence.notes.length || level.musicSequence.sequence.notes.some(note => !Number.isFinite(Number(note)) || Number(note) <= 0 || Number(note) > 20000) ||
      !Number.isFinite(Number(level.musicSequence.intervalMs)) || Number(level.musicSequence.intervalMs) <= 0 ||
      (level.musicSequence.sequence.noteDurationMs !== undefined && (!Number.isFinite(Number(level.musicSequence.sequence.noteDurationMs)) || Number(level.musicSequence.sequence.noteDurationMs) <= 0 || Number(level.musicSequence.sequence.noteDurationMs) > 10000)) ||
      (level.musicSequence.sequence.volume !== undefined && (!Number.isFinite(Number(level.musicSequence.sequence.volume)) || Number(level.musicSequence.sequence.volume) < 0 || Number(level.musicSequence.sequence.volume) > 1)) ||
      (level.musicSequence.sequence.type !== undefined && !['sine', 'square', 'sawtooth', 'triangle'].includes(level.musicSequence.sequence.type)) ||
      (level.musicSequence.sequence.frequencyMultiplier !== undefined && (!Number.isFinite(Number(level.musicSequence.sequence.frequencyMultiplier)) || Number(level.musicSequence.sequence.frequencyMultiplier) <= 0 || Number(level.musicSequence.sequence.frequencyMultiplier) > 8)) ||
      !Number.isFinite(Number(level.settings && level.settings.groundOffset)) || Number(level.settings.groundOffset) < 0 ||
      !level.spawns || !level.spawns.start || !Number.isFinite(Number(level.spawns.start.x)) || !Number.isFinite(Number(level.spawns.start.y))) return false;
    if (key !== 'run' && (!Number.isFinite(Number(level.worldWidth)) || Number(level.worldWidth) <= 0 || Number(level.spawns.start.x) < PLAYER_SIZE / 2 || Number(level.spawns.start.x) + PLAYER_SIZE / 2 > Number(level.worldWidth))) return false;
    if (key === 'lobby' && (!level.spawns.return_from_arena || !level.spawns.return_from_run)) return false;
    if (!level.placements.every(placement => {
      const marker = placement.categoryKey === 'marker';
      return Number.isFinite(Number(placement.x)) && Number.isFinite(Number(placement.y)) &&
        Number.isFinite(Number(placement.width)) && Number.isFinite(Number(placement.height)) &&
        (marker || (Number(placement.width) > 0 && Number(placement.height) > 0)) &&
        definitions.has(placement.objectKey);
    })) return false;
  }
  const activePatterns = catalog.patterns.filter(pattern => pattern.levelKey === 'run' && pattern.isActive);
  const required = ['default-generation', 'stair-challenge', 'floating-platforms', 'orb-bonus', 'empty-road', 'custom-challenge'];
  if (activePatterns.length !== required.length || required.some(key => !activePatterns.some(pattern => pattern.patternKey === key))) return false;
  return activePatterns.some(pattern => Number.isFinite(Number(pattern.weight)) && Number(pattern.weight) > 0) && activePatterns.every(pattern => {
    const weight = Number(pattern.weight);
    const width = Number(pattern.width);
    if (!Number.isFinite(weight) || weight < 0 || !Number.isFinite(width) || width < 1 || width > 10000 ||
      !['fixed', 'procedural'].includes(pattern.patternType) || !Array.isArray(pattern.placements)) return false;
    if (!pattern.placements.every(placement => Number.isFinite(Number(placement.x)) && Number.isFinite(Number(placement.y)) &&
      Number.isFinite(Number(placement.width)) && Number(placement.width) > 0 && Number.isFinite(Number(placement.height)) &&
      Number(placement.height) > 0 && Number(placement.x) >= 0 && Number(placement.y) >= 0 &&
      Number(placement.x) + Number(placement.width) <= width && definitions.has(placement.objectKey))) return false;
    if (pattern.patternType === 'fixed') return Object.keys(pattern.pattern || {}).length === 0;
    const rules = pattern.pattern || {};
    const hazardWeights = Array.isArray(rules.hazardWeights) ? rules.hazardWeights.map(Number) : [];
    const hazardWeightTotal = hazardWeights.reduce((total, weight) => total + weight, 0);
    return Array.isArray(rules.hazardKeys) && rules.hazardKeys.length > 0 && Array.isArray(rules.hazardWeights) &&
      rules.hazardWeights.length === rules.hazardKeys.length && rules.hazardKeys.every(key => definitions.has(key)) &&
      hazardWeights.every(weight => Number.isFinite(weight) && weight >= 0) && Number.isFinite(hazardWeightTotal) && hazardWeightTotal > 0 && Number(rules.y) === 0 &&
      Number.isFinite(Number(rules.xMin)) && Number.isFinite(Number(rules.xMax)) && Number(rules.xMin) >= 0 &&
      Number(rules.xMax) >= Number(rules.xMin) && Number(rules.xMax) < width &&
      Number.isFinite(Number(rules.orbChance)) && Number(rules.orbChance) >= 0 && Number(rules.orbChance) <= 1 &&
      Number.isFinite(Number(rules.orbCenterYMin)) && Number.isFinite(Number(rules.orbCenterYMax)) && Number(rules.orbCenterYMin) >= 0 && Number(rules.orbCenterYMax) >= Number(rules.orbCenterYMin) &&
      Number.isFinite(Number(rules.orbX)) && definitions.has('orb_cyan');
  });
}

export default class GameEngine {
  constructor(canvas, { onChange = () => {}, onStationInteract = () => {}, onOrbCollected = () => {}, onSharedOrbCollected = () => Promise.reject(new Error('Shared orb collection is unavailable.')), onWorldChunksNeeded = () => {}, onArenaAttack = () => {}, onWeaponSelect = () => {}, audio = new GameAudio() } = {}) {
    if (!canvas) throw new Error('GameEngine requires a canvas');
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas 2D context is unavailable');
    this.onChange = onChange;
    this.onStationInteract = onStationInteract;
    this.onOrbCollected = onOrbCollected;
    this.onSharedOrbCollected = onSharedOrbCollected;
    this.onWorldChunksNeeded = onWorldChunksNeeded;
    this.onArenaAttack = onArenaAttack;
    this.onWeaponSelect = onWeaponSelect;
    this.effectManager = new EffectManager();
    this.pendingArenaSnapshot = null;
    this.availableWeaponIds = [];
    this.audio = audio;
    this.muted = false;
    this.inputBlocked = false;
    this.running = false;
    this.frameId = null;
    this.lastTime = null;
    this.accumulator = 0;
    this.frameCount = 0;
    this.keys = new Set();
    this.scene = 'lobby';
    this.name = 'Duck';
    this.playerColor = '#00FFFF';
    this.catalog = null;
    this.catalogError = '';
    this.coins = 0;
    this.equipment = { weapon: 'fist', hat: 'none' };
    this.arenaState = null;
    this.remotePlayers = [];
    this.remotePositions = new Map();
    this.camera = 0;
    this.toastMessage = '';
    this.toastUntil = 0;
    this.lastPublishFrame = -Infinity;
    this.runDistance = 0;
    this.runDistancePixels = 0;
    this.lastRunX = 0;
    this.lastMilestone = 0;
    this.orbsCollected = 0;
    this.nextOrbId = 1;
    this.orbs = [];
    this.pendingSharedOrbIds = new Set();
    this.sharedOrbRetryAt = new Map();
    this.playedOrbPickupSoundIds = new Set();
    this.obstacles = [];
    this.runPlatforms = [];
    this.localPatternX = 0;
    this.localPatternOrdinal = 0;
    this.localRunSeed = this.createLocalRunSeed();
    this.transitionReason = 'login/new_game';
    this.sharedRoomId = '';
    this.sharedWorld = null;
    this.sharedWorldActive = false;
    this.sharedWorldConnected = false;
    this.sharedWorldChunks = new Map();
    this.backgroundStars = Array.from({ length: 70 }, (_, index) => ({
      x: this.backgroundNoise(index * 3 + 1),
      y: this.backgroundNoise(index * 3 + 2),
      phase: this.backgroundNoise(index * 3 + 3) * Math.PI * 2
    }));
    this.backgroundBubbles = Array.from({ length: 18 }, (_, index) => index);
    this.player = this.makePlayer();
    this.tick = this.tick.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleAudioUnlock = this.handleAudioUnlock.bind(this);
    this.handlePointerDown = this.handlePointerDown.bind(this);
    window.addEventListener('pointerdown', this.handleAudioUnlock);
    if (typeof canvas.addEventListener === 'function') canvas.addEventListener('pointerdown', this.handlePointerDown);
  }

  makePlayer() {
    return { x: 0, y: 0, vx: 0, vy: 0, health: 100, maxHealth: 100, jumps: 2, face: 1, invulnerable: 0, trail: [] };
  }

  createLocalRunSeed() {
    const values = new Uint32Array(2);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') window.crypto.getRandomValues(values);
    else {
      values[0] = Date.now() >>> 0;
      values[1] = Math.floor(performance.now() * 1000) >>> 0;
    }
    return `${values[0]}-${values[1]}`;
  }

  getLevel(scene = this.scene) {
    const configuration = this.sharedWorldActive ? this.sharedWorld && this.sharedWorld.config : this.catalog;
    return configuration && Array.isArray(configuration.levels)
      ? configuration.levels.find(level => level.levelKey === scene) || null
      : null;
  }

  getWorldPatterns() {
    const configuration = this.sharedWorldActive ? this.sharedWorld && this.sharedWorld.config : this.catalog;
    return configuration && Array.isArray(configuration.patterns)
      ? configuration.patterns.filter(pattern => pattern.levelKey === 'run' && pattern.isActive && Number(pattern.weight) > 0)
        .slice().sort((left, right) => left.patternKey.localeCompare(right.patternKey))
      : [];
  }

  getDefinition(objectKey) {
    const configuration = this.sharedWorldActive ? this.sharedWorld && this.sharedWorld.config : this.catalog;
    return configuration && Array.isArray(configuration.definitions)
      ? configuration.definitions.find(definition => definition.objectKey === objectKey && definition.isActive !== false) || null
      : null;
  }

  getPlacements(scene = this.scene) {
    const level = this.getLevel(scene);
    return level && Array.isArray(level.placements) ? level.placements : [];
  }

  get width() {
    return this.canvas.width || 800;
  }

  get height() {
    return this.canvas.height || 600;
  }

  groundY() {
    const level = this.getLevel();
    const offset = Number(level && level.settings && level.settings.groundOffset);
    return this.height - (Number.isFinite(offset) && offset >= 0 ? offset : 60);
  }

  worldWidth(scene = this.scene) {
    const level = this.getLevel(scene);
    return level && Number.isFinite(Number(level.worldWidth)) && Number(level.worldWidth) > 0 ? Number(level.worldWidth) : Infinity;
  }

  stations() {
    const level = this.getLevel('lobby');
    if (!level) return [];
    return level.placements.filter(placement => placement.categoryKey === 'station').map(placement => {
      const action = placement.properties && (placement.properties.scene
        ? { type: 'scene', target: placement.properties.scene }
        : placement.properties.interaction ? { type: 'modal', target: placement.properties.interaction } : null);
      return {
        ...placement,
        x: placement.x + placement.width / 2,
        n: placement.name.toUpperCase(),
        e: STATION_ICONS[placement.iconKey] || placement.iconKey || '•',
        a: action
      };
    }).filter(station => station.a);
  }

  resize(width, height) {
    const previousGround = this.groundY();
    const previousHeight = this.height;
    if (width > 0) this.canvas.width = Math.round(width);
    if (height > 0) this.canvas.height = Math.round(height);
    if (this.height !== previousHeight) this.player.y += this.groundY() - previousGround;
    this.render();
  }

  setCoins(coins) {
    if (!Number.isSafeInteger(coins) || coins < 0) return;
    this.coins = coins;
    this.publish(true);
  }

  backgroundNoise(seed) {
    const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  setEquipment(equipment = {}) {
    this.equipment = {
      weapon: typeof equipment.weapon === 'string' ? equipment.weapon : 'fist',
      hat: typeof equipment.hat === 'string' ? equipment.hat : 'none'
    };
    this.render();
  }

  setAvailableWeapons(weaponIds) {
    this.availableWeaponIds = Array.isArray(weaponIds) ? Array.from(new Set(weaponIds.filter(id => typeof id === 'string').slice(0, 9))) : [];
  }

  setArenaSnapshot(snapshot) {
    if (!snapshot || typeof snapshot.roomId !== 'string' || typeof snapshot.worldId !== 'string') return false;
    this.pendingArenaSnapshot = snapshot;
    if (!this.sharedRoomId || snapshot.roomId !== this.sharedRoomId || !this.sharedWorld || snapshot.worldId !== this.sharedWorld.worldId) return false;
    return this.effectManager.receiveSnapshot(snapshot, this.scene);
  }

  setArenaEffect(effect) {
    if (!this.sharedRoomId || !this.sharedWorld) return false;
    this.effectManager.setContext(this.sharedRoomId, this.sharedWorld.worldId, this.scene);
    return this.effectManager.add(effect);
  }

  clearArenaEffects() {
    this.pendingArenaSnapshot = null;
    this.effectManager.clear();
    this.effectManager.setContext(this.sharedRoomId, this.sharedWorld && this.sharedWorld.worldId, this.scene);
  }

  playWeaponSound(soundKey) {
    if (typeof soundKey !== 'string' || !/^weapon_[a-z0-9_]{1,48}$/.test(soundKey)) return false;
    this.audio.play(soundKey);
    return true;
  }

  requestArenaAttack() {
    if (!this.running || this.inputBlocked || this.scene !== 'arena' || (this.arenaState && !this.arenaState.alive)) return false;
    if (!this.sharedRoomId) {
      this.showToast('Join a multiplayer room to use arena combat');
      return false;
    }
    this.onArenaAttack();
    return true;
  }

  setArenaPlayerState(player) {
    if (!player) {
      this.arenaState = null;
      return;
    }
    const sceneChanged = SCENES.includes(player.scene) && player.scene !== this.scene;
    const previousLifeId = this.arenaState && this.arenaState.lifeId;
    if (sceneChanged) this.changeScene(player.scene, true, 'server_sync');
    if (player.scene !== 'arena') {
      const wasInArena = Boolean(this.arenaState);
      this.arenaState = null;
      if (sceneChanged || wasInArena) {
        if (Number.isFinite(player.x) && Number.isFinite(player.y)) {
          this.player.x = player.x;
          this.player.y = this.groundY() - player.y;
        }
        this.player.health = 100;
        this.player.maxHealth = 100;
        this.render();
        this.publish(true);
      }
      return;
    }
    this.arenaState = {
      hp: Number.isFinite(player.hp) ? player.hp : 0,
      maxHp: Number.isFinite(player.maxHp) ? player.maxHp : 100,
      alive: player.arenaAlive === true,
      respawnAt: Number.isFinite(player.respawnAt) ? player.respawnAt : null,
      spawnProtectionUntil: Number.isFinite(player.spawnProtectionUntil) ? player.spawnProtectionUntil : null,
      lifeId: typeof player.arenaLifeId === 'string' ? player.arenaLifeId : '',
      cosmeticEffects: Array.isArray(player.cosmeticEffects) ? player.cosmeticEffects.slice(0, 8) : []
    };
    this.player.health = this.arenaState.hp;
    this.player.maxHealth = this.arenaState.maxHp;
    if (sceneChanged || !previousLifeId || previousLifeId !== this.arenaState.lifeId) {
      if (Number.isFinite(player.x) && Number.isFinite(player.y)) {
        this.player.x = player.x;
        this.player.y = this.groundY() - player.y;
      }
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.jumps = 2;
      this.player.trail = [];
      this.camera = Math.max(0, Math.min(this.worldWidth() - this.width, this.player.x - this.width / 3));
    }
    this.render();
    this.publish(true);
  }

  setPlayerColor(color) {
    if (typeof color !== 'string' || !PLAYER_COLOR.test(color)) return false;
    this.playerColor = color;
    this.render();
    return true;
  }

  setCatalog(catalog) {
    this.catalog = validGameCatalog(catalog) ? catalog : null;
    if (!this.sharedWorldActive) this.catalogError = this.catalog ? '' : (catalog && catalog.error) || 'Game catalog is unavailable.';
  }

  setAudioCatalog(catalog) {
    this.audio.setCatalog(catalog);
    const level = this.getLevel();
    if (level && typeof this.audio.setScene === 'function') this.audio.setScene(this.scene, level.musicSequence);
  }

  setSharedWorld(snapshot) {
    const roomId = snapshot && typeof snapshot.roomId === 'string' ? snapshot.roomId : '';
    if (!roomId) {
      this.sharedRoomId = '';
      this.sharedWorld = null;
      this.sharedWorldActive = false;
      this.catalogError = this.catalog ? '' : this.catalogError;
      this.sharedWorldConnected = false;
      this.sharedWorldChunks.clear();
      this.pendingSharedOrbIds.clear();
      this.sharedOrbRetryAt.clear();
      this.obstacles = [];
      this.orbs = [];
      this.runPlatforms = [];
      this.pendingArenaSnapshot = null;
      this.effectManager.setContext('', '', this.scene);
      this.render();
      return;
    }
    if (roomId !== this.sharedRoomId) {
      this.sharedWorld = null;
      this.pendingArenaSnapshot = null;
      this.effectManager.setContext(roomId, '', this.scene);
      this.sharedWorldChunks.clear();
      this.pendingSharedOrbIds.clear();
      this.sharedOrbRetryAt.clear();
    }
    this.sharedRoomId = roomId;
    this.sharedWorldActive = true;
    this.catalogError = '';
    this.sharedWorldConnected = Boolean(snapshot.connected);
    const world = snapshot.world;
    if (world && typeof world.worldId === 'string' && world.config && Number.isInteger(world.config.chunkWidth) &&
      typeof world.snapshotId === 'string' && world.config.snapshotId === world.snapshotId &&
      Array.isArray(world.config.levels) && Array.isArray(world.config.patterns) && Array.isArray(world.config.definitions)) {
      this.sharedWorldChunks.clear();
      this.sharedWorld = world;
      this.effectManager.setContext(roomId, world.worldId, this.scene);
      if (this.pendingArenaSnapshot && this.pendingArenaSnapshot.roomId === roomId && this.pendingArenaSnapshot.worldId === world.worldId) {
        this.effectManager.receiveSnapshot(this.pendingArenaSnapshot, this.scene);
      }
      (Array.isArray(snapshot.chunks) ? snapshot.chunks : []).forEach(chunk => {
        if (chunk && chunk.worldId === world.worldId && chunk.generatorVersion === world.generatorVersion &&
          Number.isInteger(chunk.chunkIndex) && chunk.width === world.config.chunkWidth &&
          chunk.startX === chunk.chunkIndex * world.config.chunkWidth && Array.isArray(chunk.objects)) {
          this.sharedWorldChunks.set(chunk.chunkIndex, chunk);
        }
      });
    } else if (snapshot.world === null) {
      this.sharedWorld = null;
      this.sharedWorldChunks.clear();
    }
    this.refreshSharedRunObjects();
    this.render();
  }

  refreshSharedRunObjects() {
    if (!this.sharedWorldActive || !this.sharedWorld || !this.sharedWorldConnected) {
      this.obstacles = [];
      this.orbs = [];
      this.runPlatforms = [];
      return;
    }
    const objects = Array.from(this.sharedWorldChunks.values()).flatMap(chunk => chunk.objects);
    this.obstacles = objects.filter(object => object.type === 'spike')
      .map(object => ({ ...object, centerX: Number.isFinite(object.centerX) ? object.centerX : object.x + (object.width || 0) / 2 }));
    this.orbs = objects.filter(object => object.type === 'orb' && Number.isFinite(object.x) && Number.isFinite(object.heightAboveGround))
      .map(object => ({ ...object, x: Number.isFinite(object.centerX) ? object.centerX : object.x + (object.width || 0) / 2, y: this.groundY() - object.heightAboveGround }));
    this.runPlatforms = objects.filter(object => object.type === 'platform')
      .map(object => ({ ...object, oneWay: Boolean(object.oneWay), isSolid: Boolean(object.isSolid) }));
  }

  setOrbsCollected(count) {
    if (!Number.isSafeInteger(count) || count < 0) return;
    this.orbsCollected = count;
    this.publish(true);
  }

  setRemotePlayers(players) {
    this.remotePlayers = Array.isArray(players) ? players.filter(player => (
      player && Number.isFinite(player.x) && Number.isFinite(player.y) &&
      typeof player.username === 'string' && SCENES.includes(player.scene)
    )).map(player => ({
      ...player,
      playerColor: typeof player.playerColor === 'string' && PLAYER_COLOR.test(player.playerColor) ? player.playerColor : '#00FFFF',
      displayName: typeof player.displayName === 'string' ? player.displayName : player.username,
      equippedHatId: typeof player.equippedHatId === 'string' ? player.equippedHatId : 'none',
      equippedWeaponId: typeof player.equippedWeaponId === 'string' ? player.equippedWeaponId : 'fist'
    })) : [];
    const activeIds = new Set();
    this.remotePlayers.forEach(player => {
      const id = String(player.id);
      activeIds.add(id);
      const position = this.remotePositions.get(id);
      if (!position || position.scene !== player.scene) {
        this.remotePositions.set(id, { x: player.x, y: player.y, targetX: player.x, targetY: player.y, scene: player.scene });
      } else {
        position.targetX = player.x;
        position.targetY = player.y;
      }
    });
    this.remotePositions.forEach((position, id) => {
      if (!activeIds.has(id)) this.remotePositions.delete(id);
    });
    this.render();
  }

  setInputBlocked(blocked) {
    this.inputBlocked = Boolean(blocked);
    this.keys.clear();
  }

  getNetworkState() {
    const state = { x: this.player.x, y: this.groundY() - this.player.y, face: this.player.face, scene: this.scene, transitionReason: this.transitionReason };
    if (this.scene === 'arena' && this.arenaState && this.arenaState.lifeId) state.arenaLifeId = this.arenaState.lifeId;
    return state;
  }

  handleAudioUnlock() {
    this.audio.unlock();
  }

  playSound(name) {
    this.audio.play(name);
  }

  playOrbPickupSound(pickupId) {
    if (typeof pickupId !== 'string' || this.playedOrbPickupSoundIds.has(pickupId)) return;
    this.playedOrbPickupSoundIds.add(pickupId);
    if (this.playedOrbPickupSoundIds.size > 1024) {
      this.playedOrbPickupSoundIds = new Set(Array.from(this.playedOrbPickupSoundIds).slice(-512));
    }
    this.playSound('coin');
  }

  toggleSound() {
    this.audio.unlock();
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.showToast(this.muted ? 'Sound off' : 'Sound on');
    this.publish(true);
  }

  start(scene = 'lobby', name = 'Duck') {
    if (this.running) return;
    this.audio.unlock();
    this.name = String(name || 'Duck').trim().slice(0, 12) || 'Duck';
    if (!this.changeScene(SCENES.includes(scene) ? scene : 'lobby', false, 'login/new_game')) return;
    this.running = true;
    this.lastTime = null;
    this.accumulator = 0;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.render();
    this.publish(true);
    this.frameId = window.requestAnimationFrame(this.tick);
    return true;
  }

  stop() {
    this.inputBlocked = false;
    if (!this.running) return;
    this.running = false;
    if (this.frameId !== null) window.cancelAnimationFrame(this.frameId);
    this.frameId = null;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.keys.clear();
    this.lastTime = null;
    this.accumulator = 0;
  }

  destroy() {
    this.stop();
    window.removeEventListener('pointerdown', this.handleAudioUnlock);
    if (typeof this.canvas.removeEventListener === 'function') this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.clearArenaEffects();
    this.audio.destroy();
  }

  tick(timestamp) {
    if (!this.running) return;
    if (this.lastTime === null) this.lastTime = timestamp;
    const elapsed = Math.min(Math.max(0, (timestamp - this.lastTime) / 1000), 0.1);
    this.lastTime = timestamp;
    this.accumulator += elapsed;
    while (this.accumulator >= STEP) {
      this.update();
      this.accumulator -= STEP;
    }
    this.render();
    this.publish();
    this.frameId = window.requestAnimationFrame(this.tick);
  }

  handleKeyDown(event) {
    if (!this.running || this.inputBlocked || (event.target && TEXT_INPUTS.has(event.target.tagName))) return;
    if (event.repeat || this.keys.has(event.code)) return;
    this.audio.unlock();
    if (event.code === 'KeyM') {
      this.toggleSound();
      return;
    }
    if (event.code === 'KeyJ') {
      event.preventDefault();
      this.requestArenaAttack();
      return;
    }
    if (/^Digit[1-9]$/.test(event.code)) {
      const weaponId = this.availableWeaponIds[Number(event.code.slice(-1)) - 1];
      if (weaponId) this.onWeaponSelect(weaponId);
      return;
    }
    this.keys.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(event.code)) event.preventDefault();
    if (JUMP_KEYS.has(event.code)) this.jump();
    if (event.code === 'KeyE') this.interact();
    if (event.code === 'KeyQ' && this.scene !== 'lobby') {
      this.playSound('click');
      this.changeScene('lobby', true, this.scene === 'run' ? 'leave_run' : 'leave_arena');
    }
  }

  handleKeyUp(event) {
    this.keys.delete(event.code);
  }

  handlePointerDown(event) {
    if (!this.running || (event && event.button !== undefined && event.button !== 0)) return;
    this.audio.unlock();
    this.requestArenaAttack();
  }

  jump() {
    if (this.player.jumps <= 0) return;
    this.player.vy = -12;
    this.player.jumps -= 1;
    this.playSound('jump');
  }

  interact() {
    if (this.scene !== 'lobby') return;
    const level = this.getLevel('lobby');
    const interactionDistance = Number(level && level.settings && level.settings.interactionDistance) || 60;
    const station = this.stations().find(item => Math.abs(item.x - this.player.x) < interactionDistance);
    if (!station) return;
    this.playSound('click');
    if (station.a.type === 'scene') {
      const transition = station.a.target === 'arena' ? 'enter_arena' : 'enter_run';
      if (!this.changeScene(station.a.target, true, transition)) return;
      this.showToast(station.a.target === 'arena' ? 'Solo practice · multiplayer combat is unavailable' : 'Bubble Run · collect bubbles and avoid spikes');
    } else {
      this.onStationInteract(station);
    }
  }

  changeScene(scene, reset = true, transitionReason) {
    if (!SCENES.includes(scene)) return false;
    const previousScene = this.scene;
    const level = this.getLevel(scene);
    if (!level) {
      this.catalogError = `The ${scene} level is unavailable in the active world snapshot.`;
      this.publish(true);
      return false;
    }
    const reason = transitionReason || (scene === 'lobby'
      ? previousScene === 'run' ? 'leave_run' : previousScene === 'arena' ? 'leave_arena' : 'login/new_game'
      : scene === 'arena' ? 'enter_arena' : 'enter_run');
    const spawnKey = scene !== 'lobby' ? 'start' : reason === 'leave_arena' ? 'return_from_arena' : reason === 'leave_run' ? 'return_from_run' : 'start';
    const spawn = level.spawns && level.spawns[spawnKey];
    if (!spawn || !Number.isFinite(Number(spawn.x)) || !Number.isFinite(Number(spawn.y))) {
      this.catalogError = `The ${scene}.${spawnKey} spawn is unavailable in the active world snapshot.`;
      this.publish(true);
      return false;
    }
    if (scene === 'run' && !this.sharedWorldActive && this.getWorldPatterns().length === 0) {
      this.catalogError = 'Bubble Run patterns are unavailable in the active catalog.';
      this.publish(true);
      return false;
    }
    if (previousScene === 'run' && scene !== 'run') this.publish(true);
    this.scene = scene;
    this.transitionReason = reason;
    if (scene !== 'arena') this.arenaState = null;
    this.effectManager.setContext(this.sharedRoomId, this.sharedWorld && this.sharedWorld.worldId, scene);
    if (scene === 'arena' && this.pendingArenaSnapshot && this.pendingArenaSnapshot.roomId === this.sharedRoomId && this.sharedWorld && this.pendingArenaSnapshot.worldId === this.sharedWorld.worldId) {
      this.effectManager.receiveSnapshot(this.pendingArenaSnapshot, scene);
    }
    if (this.audio && typeof this.audio.setScene === 'function') this.audio.setScene(scene, level.musicSequence);
    if (reset) {
      this.player = this.makePlayer();
      this.camera = 0;
      this.runDistance = 0;
      this.runDistancePixels = 0;
      this.lastRunX = scene === 'run' ? this.player.x : 0;
      this.lastMilestone = 0;
      this.nextOrbId = 1;
      this.playedOrbPickupSoundIds.clear();
    }
    this.player.x = Number(spawn.x);
    this.player.y = this.groundY() - Number(spawn.y) - PLAYER_SIZE / 2;
    this.lastRunX = this.player.x;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.jumps = 2;
    this.localPatternX = Number(this.getLevel('run')?.settings?.safeWidth) || 300;
    this.localPatternOrdinal = 0;
    this.orbs = [];
    this.obstacles = [];
    this.runPlatforms = [];
    this.catalogError = '';
    this.publish(true);
    return true;
  }

  showToast(message) {
    this.toastMessage = message;
    this.toastUntil = this.frameCount + 180;
    this.publish(true);
  }

  update() {
    this.frameCount += 1;
    if (!this.getLevel()) {
      this.catalogError = `The ${this.scene} level is unavailable in the active world snapshot.`;
      this.publish(true);
      return;
    }
    if (this.scene === 'arena' && this.arenaState && !this.arenaState.alive) return;
    const player = this.player;
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    if (right) {
      player.vx += 1.2;
      player.face = 1;
    } else if (left) {
      player.vx -= 1.2;
      player.face = -1;
    } else {
      player.vx *= 0.85;
    }
    player.vx = Math.max(-8, Math.min(8, player.vx));
    player.vy += 0.6;
    const previousFeet = player.y + PLAYER_SIZE / 2;
    const nextX = player.x + player.vx;
    if (this.scene === 'run' && this.sharedWorldActive) {
      this.onWorldChunksNeeded(player.x, this.width);
      const chunkWidth = this.sharedWorld && this.sharedWorld.config.chunkWidth;
      const currentIndex = chunkWidth ? Math.floor(Math.max(0, player.x) / chunkWidth) : -1;
      const nextIndex = chunkWidth ? Math.floor(Math.max(0, nextX) / chunkWidth) : -1;
      if (!this.sharedWorldConnected || !this.sharedWorld || !this.sharedWorldChunks.has(currentIndex) || !this.sharedWorldChunks.has(nextIndex)) {
        player.vx = 0;
      } else {
        player.x = nextX;
      }
    } else {
      player.x = nextX;
    }
    player.y += player.vy;
    this.collidePlatforms(previousFeet);
    const ground = this.groundY();
    if (player.y + PLAYER_SIZE / 2 > ground) {
      player.y = ground - PLAYER_SIZE / 2;
      player.vy = 0;
      player.jumps = 2;
    }
    const worldWidth = this.worldWidth();
    player.x = Math.max(PLAYER_SIZE / 2, Math.min(worldWidth - PLAYER_SIZE / 2, player.x));
    const targetCamera = this.width < worldWidth ? Math.max(0, Math.min(worldWidth - this.width, player.x - this.width / 3)) : (worldWidth - this.width) / 2;
    this.camera += (targetCamera - this.camera) * 0.12;
    if (player.invulnerable > 0) player.invulnerable -= 1;
    player.trail = player.trail.map(sample => ({ ...sample, a: sample.a - 0.05 })).filter(sample => sample.a > 0);
    if (Math.abs(player.vx) > 0.1 || Math.abs(player.vy) > 0.1) {
      player.trail.push({ x: player.x, y: player.y, a: 0.5 });
      if (player.trail.length > 10) player.trail.splice(0, player.trail.length - 10);
    }
    if (this.scene === 'run') this.updateRun();
  }

  collidePlatforms(previousFeet) {
    const player = this.player;
    const ground = this.groundY();
    const platforms = this.getPlacements().filter(placement => placement.categoryKey === 'platform' && placement.isSolid)
      .concat(this.scene === 'run' ? this.runPlatforms.filter(platform => platform.isSolid) : []);
    platforms.forEach(platform => {
      const top = ground - (platform.y + platform.height);
      const bottom = ground - platform.y;
      const left = platform.x;
      const right = platform.x + platform.width;
      const feet = player.y + PLAYER_SIZE / 2;
      const playerTop = player.y - PLAYER_SIZE / 2;
      const oneWay = Boolean(platform.oneWay || (platform.properties && platform.properties.oneWay));
      if (player.x + PLAYER_SIZE / 2 <= left || player.x - PLAYER_SIZE / 2 >= right) return;
      if (player.vy >= 0 && feet >= top && previousFeet <= top + 2) {
        player.y = top - PLAYER_SIZE / 2;
        player.vy = 0;
        player.jumps = 2;
      } else if (!oneWay && playerTop < bottom && feet > top) {
        player.x = player.x < left + platform.width / 2 ? left - PLAYER_SIZE / 2 : right + PLAYER_SIZE / 2;
        player.vx = 0;
      }
    });
  }

  updateRun() {
    const ground = this.groundY();
    this.runDistancePixels += Math.max(0, this.player.x - this.lastRunX);
    this.lastRunX = this.player.x;
    const distance = Math.floor(this.runDistancePixels / 10);
    this.runDistance = distance;
    const milestone = Math.floor(distance / 300);
    if (milestone > this.lastMilestone) {
      this.lastMilestone = milestone;
    }
    if (this.sharedWorldActive) {
      this.onWorldChunksNeeded(this.player.x, this.width);
      this.refreshSharedRunObjects();
    } else {
      this.generateLocalRunUntil(this.camera + this.width + 600);
    }
    this.orbs = this.orbs.filter(orb => {
      if (Math.hypot(orb.x - this.player.x, orb.y - this.player.y) < 18) {
        const pickupId = typeof orb.id === 'string' && orb.id ? orb.id : `orb-${this.nextOrbId++}`;
        this.playOrbPickupSound(pickupId);
        if (this.sharedWorldActive) {
          if (!this.pendingSharedOrbIds.has(orb.id)) {
            if ((this.sharedOrbRetryAt.get(orb.id) || 0) <= Date.now()) {
              this.pendingSharedOrbIds.add(orb.id);
              try {
                Promise.resolve(this.onSharedOrbCollected({
                  worldId: this.sharedWorld && this.sharedWorld.worldId,
                  pickupId,
                  distanceMeters: this.runDistance,
                  position: { x: this.player.x, y: ground - this.player.y }
                })).then(() => {
                  this.pendingSharedOrbIds.delete(orb.id);
                  this.sharedOrbRetryAt.delete(orb.id);
                }, () => {
                  this.pendingSharedOrbIds.delete(orb.id);
                  this.sharedOrbRetryAt.set(orb.id, Date.now() + 1000);
                });
              } catch (error) {
                this.pendingSharedOrbIds.delete(orb.id);
                this.sharedOrbRetryAt.set(orb.id, Date.now() + 1000);
              }
            }
          }
          return true;
        }
        this.orbsCollected += 1;
        this.onOrbCollected({ pickupId, distanceMeters: this.runDistance });
        this.publish(true);
        return false;
      }
      return orb.x > this.camera - 100;
    });
    this.obstacles.forEach(obstacle => {
      const centerX = Number.isFinite(obstacle.centerX) ? obstacle.centerX : obstacle.x + (obstacle.width || 0) / 2;
      const top = ground - (Number(obstacle.y) + obstacle.height);
      const overlapsX = Math.abs(centerX - this.player.x) < PLAYER_SIZE / 2 + (obstacle.width || 24) / 2;
      if (this.player.invulnerable === 0 && overlapsX && this.player.y + PLAYER_SIZE / 2 > top + 3) {
        const damage = obstacle.damage === undefined ? (obstacle.height > 40 ? 30 : 25) : obstacle.damage;
        this.player.health = Math.max(0, this.player.health - damage);
        this.player.invulnerable = 30;
        this.playSound('hurt');
        this.showToast('Spike hit · jump to avoid obstacles');
        if (this.player.health === 0) {
          this.changeScene('lobby', true, 'run_defeat');
          this.showToast('Run over · back to the lobby');
        }
      }
    });
    this.obstacles = this.obstacles.filter(obstacle => (obstacle.centerX || obstacle.x) > this.camera - 100);
    this.runPlatforms = this.runPlatforms.filter(platform => platform.x + platform.width > this.camera - 100);
  }

  generateLocalRunUntil(targetX) {
    const patterns = this.getWorldPatterns();
    const totalWeight = patterns.reduce((total, pattern) => total + Number(pattern.weight), 0);
    if (!patterns.length || !Number.isFinite(totalWeight) || totalWeight <= 0) return;
    let generated = 0;
    while (this.localPatternX < targetX && generated < 10000) {
      const ordinal = this.localPatternOrdinal;
      const choose = seededRandom(this.localRunSeed, 'pattern-choice', ordinal);
      let roll = choose() * totalWeight;
      let pattern = patterns[patterns.length - 1];
      for (const candidate of patterns) {
        roll -= Number(candidate.weight);
        if (roll < 0) { pattern = candidate; break; }
      }
      const startX = this.localPatternX;
      const nextX = startX + Number(pattern.width);
      if (pattern.patternType === 'procedural') this.generateLocalProceduralPattern(pattern, ordinal, startX);
      else (Array.isArray(pattern.placements) ? pattern.placements : []).forEach(placement => this.addLocalPatternObject(pattern, ordinal, placement, startX));
      this.localPatternX = nextX;
      this.localPatternOrdinal += 1;
      generated += 1;
    }
  }

  generateLocalProceduralPattern(pattern, ordinal, startX) {
    const rules = pattern.pattern || {};
    const keys = Array.isArray(rules.hazardKeys) ? rules.hazardKeys : [];
    const weights = Array.isArray(rules.hazardWeights) ? rules.hazardWeights.map(Number) : [];
    const totalWeight = weights.reduce((total, weight) => total + weight, 0);
    if (!keys.length || keys.length !== weights.length || !Number.isFinite(totalWeight) || totalWeight <= 0) return;
    const content = seededRandom(this.localRunSeed, 'pattern-content', ordinal);
    let roll = content() * totalWeight;
    let hazardKey = keys[keys.length - 1];
    for (let index = 0; index < keys.length; index += 1) {
      roll -= weights[index];
      if (roll < 0) { hazardKey = keys[index]; break; }
    }
    const hazard = this.getDefinition(hazardKey);
    if (!hazard) return;
    const hazardX = Number(rules.xMin) + Math.floor(content() * (Number(rules.xMax) - Number(rules.xMin) + 1));
    this.addLocalPatternObject(pattern, ordinal, {
      id: 'hazard', objectKey: hazardKey, x: hazardX, y: Number(rules.y),
      width: hazard.width, height: hazard.height, properties: hazard.properties
    }, startX);
    const orbRandom = seededRandom(this.localRunSeed, 'pattern-orb', ordinal);
    if (orbRandom() < Number(rules.orbChance)) {
      const orb = this.getDefinition('orb_cyan');
      if (!orb) return;
      const centerY = Number(rules.orbCenterYMin) + Math.floor(orbRandom() * (Number(rules.orbCenterYMax) - Number(rules.orbCenterYMin) + 1));
      this.addLocalPatternObject(pattern, ordinal, {
        id: 'orb', objectKey: 'orb_cyan', x: Number(rules.orbX) - Number(orb.width) / 2,
        y: centerY - Number(orb.height) / 2, width: orb.width, height: orb.height, properties: orb.properties
      }, startX);
    }
  }

  addLocalPatternObject(pattern, ordinal, placement, startX) {
    const definition = this.getDefinition(placement.objectKey);
    if (!definition) return;
    const width = Number(placement.width || definition.width);
    const height = Number(placement.height || definition.height);
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return;
    const properties = Object.assign({}, definition.properties || {}, placement.properties || {});
    const x = startX + Number(placement.x);
    const y = Number(placement.y);
    const id = `local:${this.localRunSeed}:pattern:${ordinal}:placement:${placement.id}`;
    if (definition.categoryKey === 'hazard') {
      this.obstacles.push({ id, objectKey: definition.objectKey, patternKey: pattern.patternKey, x, centerX: x + width / 2, y, width, height, damage: Number(properties.damage) || 0, color: definition.color });
    } else if (definition.categoryKey === 'collectible') {
      this.orbs.push({ id: `${id}:cycle:0`, objectKey: definition.objectKey, x: x + width / 2, y: this.groundY() - y - height / 2, heightAboveGround: y + height / 2, coinReward: Number(properties.coinReward) || 1 });
    } else if (definition.categoryKey === 'platform') {
      this.runPlatforms.push({ id, objectKey: definition.objectKey, x, y, width, height, isSolid: Boolean(definition.isSolid), oneWay: Boolean(properties.oneWay), color: definition.color, properties });
    }
  }

  publish(force = false) {
    if (!force && this.frameCount - this.lastPublishFrame < 6) return;
    this.lastPublishFrame = this.frameCount;
    const level = this.getLevel();
    this.onChange({
      scene: this.scene,
      sceneLabel: level ? level.name : this.scene,
      configurationError: this.catalogError,
      coins: this.coins,
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      arenaState: this.arenaState,
      muted: this.muted,
      distance: this.scene === 'run' ? this.runDistance : 0,
      orbsCollected: this.orbsCollected,
      toast: this.frameCount < this.toastUntil ? this.toastMessage : '',
    });
  }

  render() {
    const ctx = this.ctx;
    const width = this.width;
    const height = this.height;
    const ground = this.groundY();
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, this.scene === 'arena' ? '#2a0510' : '#050510');
    gradient.addColorStop(1, this.scene === 'arena' ? '#401020' : '#1a1a2e');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    this.drawBackground(ctx, width, height);
    if (this.scene === 'lobby') this.drawStations(ctx, ground);
    this.drawPlatforms(ctx, ground);
    this.drawRunObjects(ctx, ground);
    this.effectManager.draw(ctx, { now: Date.now(), camera: this.camera, groundY: ground, width: width, height: height });
    this.drawRemotePlayers(ctx);
    this.drawPlayer(ctx);
    ctx.strokeStyle = this.scene === 'arena' ? '#f05' : '#0ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, ground);
    ctx.lineTo(width, ground);
    ctx.stroke();
  }

  drawBackground(ctx, width, height) {
    ctx.fillStyle = '#fff';
    this.backgroundStars.forEach(star => {
      let x = (star.x * width - this.camera * 0.05) % width;
      if (x < 0) x += width;
      ctx.globalAlpha = 0.3 + 0.2 * Math.sin(this.frameCount / 40 + star.phase);
      ctx.beginPath();
      ctx.arc(x, star.y * Math.max(1, height - 100), 1.2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    this.backgroundBubbles.forEach(bubble => {
      const travelWidth = width + 100;
      const x = ((bubble * 211 - this.camera * 0.4) % travelWidth + travelWidth) % travelWidth - 50;
      const y = height - ((this.frameCount + bubble * 97) % height);
      ctx.strokeStyle = '#0ff4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 6 + (bubble % 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
    });
    if (this.scene === 'lobby') {
      ctx.fillStyle = '#0ff3';
      ctx.font = 'bold 54px monospace';
      ctx.textAlign = 'center';
      const lobby = this.getLevel('lobby');
      ctx.fillText(String(lobby && lobby.name || 'LOBBY').toUpperCase(), (Number(lobby && lobby.worldWidth) || 2300) / 2 - this.camera, 110);
    }
  }

  drawStations(ctx, ground) {
    this.stations().forEach(station => {
      const x = station.x - this.camera;
      ctx.fillStyle = '#16213e';
      ctx.fillRect(x - station.width / 2, ground - station.height, station.width, station.height);
      ctx.strokeStyle = station.color || '#0ff';
      ctx.strokeRect(x - station.width / 2, ground - station.height, station.width, station.height);
      ctx.textAlign = 'center';
      ctx.font = '34px serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(station.e, x, ground - station.height / 2 + 10);
      ctx.fillStyle = station.color || '#0ff';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(station.n, x, ground - station.height - 8);
      const level = this.getLevel('lobby');
      const interactionDistance = Number(level && level.settings && level.settings.interactionDistance) || 60;
      if (Math.abs(this.player.x - station.x) < interactionDistance) {
        ctx.fillStyle = '#fd0';
        ctx.fillText('[E] OPEN', x, ground - station.height - 24);
      }
    });
  }

  drawPlatforms(ctx, ground) {
    const platforms = this.getPlacements().filter(placement => placement.categoryKey === 'platform')
      .concat(this.scene === 'run' ? this.runPlatforms : []);
    platforms.forEach(platform => {
      const x = platform.x - this.camera;
      const top = ground - platform.y - platform.height;
      ctx.fillStyle = platform.color || '#2a3a6a';
      ctx.fillRect(x, top, platform.width, platform.height);
      ctx.fillStyle = '#0ff';
      ctx.fillRect(x, top, platform.width, 3);
      const goldOrb = platform.properties && platform.properties.goldOrb;
      if (goldOrb) {
        ctx.fillStyle = '#fd0';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#fd0';
        ctx.beginPath();
        ctx.arc(x + platform.width / 2, top - 12, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    });
  }

  drawRunObjects(ctx, ground) {
    this.orbs.forEach(orb => {
      ctx.shadowBlur = 12;
      ctx.shadowColor = '#0ff';
      ctx.fillStyle = '#0ff';
      ctx.beginPath();
      ctx.arc(orb.x - this.camera, orb.y, 8, 0, Math.PI * 2);
      ctx.fill();
    });
    this.obstacles.forEach(obstacle => {
      const x = (Number.isFinite(obstacle.centerX) ? obstacle.centerX : obstacle.x + (obstacle.width || 0) / 2) - this.camera;
      const top = ground - obstacle.y - obstacle.height;
      const color = obstacle.color || (obstacle.height > 40 ? '#f90' : '#f05');
      ctx.fillStyle = color;
      ctx.shadowBlur = 8;
      ctx.shadowColor = color;
      ctx.beginPath();
      ctx.moveTo(x - 12, ground);
      ctx.lineTo(x, top);
      ctx.lineTo(x + 12, ground);
      ctx.fill();
    });
    ctx.shadowBlur = 0;
  }

  drawRemotePlayers(ctx) {
    this.remotePlayers.forEach(player => {
      if (player.scene !== this.scene) return;
      const position = this.remotePositions.get(String(player.id));
      if (!position) return;
      position.x += (position.targetX - position.x) * 0.35;
      position.y += (position.targetY - position.y) * 0.35;
      if (Math.abs(position.targetX - position.x) < 0.05) position.x = position.targetX;
      if (Math.abs(position.targetY - position.y) < 0.05) position.y = position.targetY;
      const x = position.x - this.camera;
      const y = this.groundY() - position.y;
      ctx.save();
      ctx.shadowBlur = 12;
      ctx.shadowColor = player.playerColor;
      ctx.fillStyle = player.playerColor;
      ctx.fillRect(x - 10, y - 10, 20, 20);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#111';
      ctx.fillRect(x + (player.face > 0 ? 2 : -6), y - 4, 4, 4);
      ctx.fillStyle = '#fd0';
      ctx.beginPath();
      ctx.moveTo(x + player.face * 8, y + 1);
      ctx.lineTo(x + player.face * 15, y + 3);
      ctx.lineTo(x + player.face * 8, y + 5);
      ctx.fill();
      if (player.scene === 'arena' && Number.isFinite(player.hp) && Number.isFinite(player.maxHp)) {
        ctx.fillStyle = '#111';
        ctx.fillRect(x - 12, y - 25, 24, 3);
        ctx.fillStyle = '#0f8';
        ctx.fillRect(x - 12, y - 25, 24 * Math.max(0, Math.min(1, player.hp / Math.max(1, player.maxHp))), 3);
      }
      drawPlayerVisualEffects(ctx, player, x, y);
      drawHat(ctx, player.equippedHatId, x, y);
      drawWeapon(ctx, player.equippedWeaponId, x + player.face * 14, y + 9);
      ctx.fillStyle = '#fff';
      ctx.font = '11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(player.displayName, x, y - (player.equippedHatId !== 'none' ? 36 : 20));
      ctx.restore();
    });
  }

  drawPlayer(ctx) {
    const x = this.player.x - this.camera;
    const y = this.player.y;
    if (this.player.trail.length > 0) {
      ctx.save();
      this.player.trail.forEach(sample => {
        ctx.fillStyle = `rgba(0,255,255,${sample.a})`;
        ctx.fillRect(sample.x - this.camera - 10, sample.y - 10, 20, 20);
      });
      ctx.restore();
    }
    if (this.player.invulnerable > 0 && this.player.invulnerable % 4 >= 2) return;
    ctx.save();
    ctx.shadowBlur = 14;
    ctx.shadowColor = this.playerColor;
    ctx.fillStyle = this.playerColor;
    if (this.arenaState && !this.arenaState.alive) ctx.globalAlpha = 0.4;
    ctx.fillRect(x - 10, y - 10, 20, 20);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#111';
    ctx.fillRect(x + (this.player.face > 0 ? 2 : -6), y - 4, 4, 4);
    ctx.fillStyle = '#fd0';
    ctx.beginPath();
    ctx.moveTo(x + this.player.face * 8, y + 1);
    ctx.lineTo(x + this.player.face * 15, y + 3);
    ctx.lineTo(x + this.player.face * 8, y + 5);
    ctx.fill();
    if (this.scene === 'arena' && this.arenaState) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#111';
      ctx.fillRect(x - 12, y - 25, 24, 3);
      ctx.fillStyle = '#0f8';
      ctx.fillRect(x - 12, y - 25, 24 * Math.max(0, Math.min(1, this.arenaState.hp / Math.max(1, this.arenaState.maxHp))), 3);
    }
    drawPlayerVisualEffects(ctx, {
      scene: this.scene,
      spawnProtectionUntil: this.arenaState && this.arenaState.spawnProtectionUntil,
      cosmeticEffects: this.arenaState && this.arenaState.cosmeticEffects
    }, x, y);
    drawHat(ctx, this.equipment.hat, x, y);
    drawWeapon(ctx, this.equipment.weapon, x + this.player.face * 14, y + 9);
    ctx.fillStyle = '#fff';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(this.name, x, y - (this.equipment.hat !== 'none' ? 36 : 20));
    ctx.restore();
  }
}