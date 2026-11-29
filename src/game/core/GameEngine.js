import drawPlayer from './PlayerRenderer';
import GameAudio from './GameAudio';
import EffectManager from '../effects/EffectManager';
import SoloArena from './SoloArena';
import { WP } from '../data/weapons';
import { getWeaponDefinition } from '../weapons/WeaponRegistry';
import { drawWeaponEffect } from '../weapons/WeaponRenderer';

const STEP = 1 / 60;
const SCENES = ['lobby', 'arena', 'run'];
const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);
const TEXT_INPUTS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const PLAYER_COLOR = /^#[0-9a-fA-F]{6}$/;
const PLAYER_SIZE = 20;
const STATION_ICONS = {
  'hat-shop': '🎩',
  'accessory-shop': '🪶',
  'items-shop': '🎒',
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
  constructor(canvas, { onChange = () => {}, onStationInteract = () => {}, onOrbCollected = () => {}, onSharedOrbCollected = () => Promise.reject(new Error('Shared orb collection is unavailable.')), onHealingItemCollected = () => {}, onSharedHealingItemCollected = () => Promise.reject(new Error('Shared healing item collection is unavailable.')), onHealingReserveUsed = () => {}, onWorldChunksNeeded = () => {}, onArenaAttack = () => {}, onArenaEnter = () => {}, onArenaEntryCancel = () => {}, onWeaponSelect = () => {}, onMeaningfulInput = () => {}, audio = new GameAudio() } = {}) {
    if (!canvas) throw new Error('GameEngine requires a canvas');
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas 2D context is unavailable');
    this.onChange = onChange;
    this.onStationInteract = onStationInteract;
    this.onOrbCollected = onOrbCollected;
    this.onSharedOrbCollected = onSharedOrbCollected;
    this.onHealingItemCollected = onHealingItemCollected;
    this.onSharedHealingItemCollected = onSharedHealingItemCollected;
    this.onHealingReserveUsed = onHealingReserveUsed;
    this.onWorldChunksNeeded = onWorldChunksNeeded;
    this.onArenaAttack = onArenaAttack;
    this.onArenaEnter = onArenaEnter;
    this.onArenaEntryCancel = onArenaEntryCancel;
    this.onWeaponSelect = onWeaponSelect;
    this.onMeaningfulInput = onMeaningfulInput;
    this.effectManager = new EffectManager();
    this.pendingArenaSnapshot = null;
    this.availableWeaponIds = [];
    this.audio = audio;
    this.muted = false;
    this.inputBlocked = false;
    this.healingPending = false;
    this.localHealingReceipts = new Map();
    this.running = false;
    this.frameId = null;
    this.lastTime = null;
    this.accumulator = 0;
    this.frameCount = 0;
    this.keys = new Set();
    this.scene = 'lobby';
    this.roomSceneCounts = { lobby: 0, arena: 0, run: 0 };
    this.name = 'Duck';
    this.playerColor = '#00FFFF';
    this.catalog = null;
    this.catalogError = '';
    this.coins = 0;
    this.equipment = { weapon: 'fist', hat: 'none', accessory: 'duck_beak' };
    this.weaponOverlayVisible = true;
    this.arenaState = null;
    this.healingEvent = null;
    this.healingEventHistory = [];
    this.healingEventIds = new Set();
    this.soloArena = null;
    this.soloArenaEffects = [];
    this.arenaLifecycleEffects = new Map();
    this.arenaScoreboard = null;
    this.expandedArenaScoreboard = false;
    this.arenaSessionId = null;
    this.arenaBotProfiles = null;
    this.arenaMaxBotCount = 8;
    this.arenaEntry = { status: 'idle', message: '', requestId: 0 };
    this.lastArenaServerTime = -Infinity;
    this.lastRemoteSnapshotServerTime = -Infinity;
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
    this.sharedWorldSessionId = '';
    this.sharedWorldSolo = false;
    this.sharedWorld = null;
    this.sharedWorldActive = false;
    this.sharedWorldConnected = false;
    this.sharedWorldChunks = new Map();
    this.healingPickups = [];
    this.pendingSharedHealingItemIds = new Set();
    this.sharedHealingItemRetryAt = new Map();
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
    return { x: 0, y: 0, vx: 0, vy: 0, health: 100, baseHealth: 100, reserveHealth: 0, reserveItemKey: null, reserveHealAmount: 0, reserveCapacity: 0, reserveConsumedUnits: 0, maxHealth: 100, jumps: 2, face: 1, invulnerable: 0, trail: [], healingEffectUntil: null };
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

  getSoloArenaSpawns(level) {
    const spawns = level && level.spawns && typeof level.spawns === 'object' ? level.spawns : {};
    const levelWidth = Number(level && level.worldWidth);
    const groundOffset = Number(level && level.settings && level.settings.groundOffset);
    const levelGroundY = this.height - (Number.isFinite(groundOffset) && groundOffset >= 0 ? groundOffset : 60);
    const points = Object.entries(spawns).map(([key, point]) => {
      const match = /^(?:arena|deathmatch|pvp)[_-]?(?:spawn)?[_-]?(\d{1,2})$/i.exec(key);
      return match && point ? { sourceKey: key, order: Number(match[1]), point } : null;
    }).filter(Boolean).sort((left, right) => left.order - right.order);
    if (points.length !== 8 || new Set(points.map(point => point.order)).size !== 8) return null;
    const result = points.map(({ point }, index) => {
      const spawnKey = `arena_${String(index + 1).padStart(2, '0')}`;
      if (!Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y))) return null;
      const y = levelGroundY - Number(point.y) - PLAYER_SIZE / 2;
      if (!Number.isFinite(levelWidth) || Number(point.x) < PLAYER_SIZE / 2 || Number(point.x) > levelWidth - PLAYER_SIZE / 2 || y < 0 || y > levelGroundY) return null;
      return { spawnKey, x: Number(point.x), y };
    });
    return result.every(Boolean) ? result : null;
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

  setRoomSceneCounts(sceneCounts) {
    const nextCounts = { lobby: 0, arena: 0, run: 0 };
    if (sceneCounts && typeof sceneCounts === 'object') {
      Object.keys(nextCounts).forEach(scene => {
        const count = Number(sceneCounts[scene]);
        nextCounts[scene] = Number.isSafeInteger(count) ? Math.max(0, Math.min(8, count)) : 0;
      });
    }
    if (Object.keys(nextCounts).every(scene => nextCounts[scene] === this.roomSceneCounts[scene])) return false;
    this.roomSceneCounts = nextCounts;
    this.render();
    return true;
  }

  backgroundNoise(seed) {
    const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  setEquipment(equipment = {}) {
    this.equipment = {
      weapon: typeof equipment.weapon === 'string' ? equipment.weapon : 'fist',
      hat: typeof equipment.hat === 'string' ? equipment.hat : 'none',
      accessory: typeof equipment.accessory === 'string' ? equipment.accessory : 'duck_beak'
    };
    this.render();
  }

  setAvailableWeapons(weaponIds) {
    this.availableWeaponIds = Array.isArray(weaponIds) ? Array.from(new Set(weaponIds.filter(id => typeof id === 'string').slice(0, 21))) : [];
  }

  setWeaponOverlayVisible(visible) {
    this.weaponOverlayVisible = visible !== false;
    this.render();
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
    this.soloArenaEffects = [];
    this.arenaLifecycleEffects.clear();
    this.arenaScoreboard = null;
    this.expandedArenaScoreboard = false;
    this.effectManager.setContext(this.sharedRoomId, this.sharedWorld && this.sharedWorld.worldId, this.scene);
  }

  playWeaponSound(soundKey) {
    if (typeof soundKey !== 'string' || !/^weapon_[a-z0-9_]{1,48}$/.test(soundKey)) return false;
    this.audio.play(soundKey);
    return true;
  }

  requestArenaAttack() {
    if (!this.running || this.inputBlocked || this.healingPending || this.scene !== 'arena' || (this.arenaState && !this.arenaState.alive)) return false;
    if (this.soloArena) {
      const weaponId = this.availableWeaponIds.includes(this.equipment.weapon) ? this.equipment.weapon : 'fist';
      const now = Date.now();
      const attack = this.soloArena.playerAttack({ ...this.player, face: this.player.face }, now, weaponId);
      if (!attack.accepted) return false;
      const definition = getWeaponDefinition(weaponId);
      if (definition) this.playWeaponSound(definition.soundKey);
      if (attack.hit && !attack.botDefeated && attack.botId && this.soloArena) {
        const now = Date.now();
        this.soloArena.addBotCosmeticEffect(attack.botId, {
          eventId: `solo-hit-${this.frameCount}-${now}`,
          effectKey: definition && definition.cosmeticEffectKey || 'impact_flash',
          startedAt: now,
          expiresAt: now + 500
        });
      }
      this.addSoloArenaEffect(weaponId, attack, now);
      if (attack.botDefeated) this.showToast(`Bot defeated · +${attack.rewardCoins} practice Duckcoin · Wave ${attack.wave}`);
      else if (attack.hit) this.showToast('Hit');
      return true;
    }
    if (!this.sharedRoomId) {
      this.showToast('Join a multiplayer room to use arena combat');
      return false;
    }
    this.onArenaAttack();
    return true;
  }

  addSoloArenaEffect(weaponId, attack, now) {
    const definition = getWeaponDefinition(weaponId);
    if (!definition || !this.soloArena) return;
    const ground = this.groundY();
    const targetX = Number.isFinite(attack.targetX) ? attack.targetX : this.player.x + this.player.face * 120;
    const targetY = Number.isFinite(attack.targetY) ? attack.targetY : this.player.y;
    this.soloArenaEffects.push({
      eventId: `solo-${this.frameCount}-${now}`,
      scope: 'room',
      roomId: 'solo',
      worldId: 'solo',
      weaponKey: definition.weaponKey,
      effectKey: definition.effectKey,
      x: this.player.x,
      y: ground - this.player.y,
      targetX,
      targetY: ground - targetY,
      startedAt: now,
      expiresAt: now + 600
    });
    if (this.soloArenaEffects.length > 32) this.soloArenaEffects.shift();
  }

  requestArenaEntry() {
    if (!this.running || this.inputBlocked || this.scene !== 'lobby') return false;
    if (!this.sharedRoomId) {
      if (!this.changeScene('arena', true, 'enter_arena')) return false;
      this.showToast('Solo practice · defeat the fist bot');
      return true;
    }
    if (this.arenaEntry.status === 'connecting') return false;
    const requestId = this.arenaEntry.requestId + 1;
    this.arenaEntry = { status: 'connecting', message: 'Connecting to the arena…', requestId };
    this.publish(true);
    this.onArenaEnter(requestId);
    return true;
  }

  completeArenaEntry(requestId, result) {
    if (this.scene !== 'lobby' || this.arenaEntry.status !== 'connecting' || this.arenaEntry.requestId !== requestId) return false;
    const error = result && typeof result.error === 'string' ? result.error : '';
    this.arenaEntry = { status: error ? 'error' : 'ready', message: error || 'Arena connection ready.', requestId };
    this.publish(true);
    return true;
  }

  cancelArenaEntry() {
    if (this.arenaEntry.status !== 'connecting') return false;
    const requestId = this.arenaEntry.requestId;
    this.arenaEntry = { status: 'cancelled', message: 'Arena connection cancelled.', requestId: requestId + 1 };
    this.onArenaEntryCancel(requestId);
    this.publish(true);
    return true;
  }

  dismissArenaEntry() {
    if (this.arenaEntry.status !== 'ready' && this.arenaEntry.status !== 'cancelled') return false;
    this.arenaEntry = { status: 'idle', message: '', requestId: this.arenaEntry.requestId };
    this.publish(true);
    return true;
  }

  setArenaPlayerState(player, serverTime) {
    if (!player) {
      this.arenaState = null;
      this.healingEvent = null;
      this.healingEventHistory = [];
      this.player.healingEffectUntil = null;
      this.player.health = this.player.baseHealth;
      this.player.reserveHealth = 0;
      this.player.reserveItemKey = null;
      this.player.reserveHealAmount = 0;
      this.player.reserveCapacity = 0;
      this.player.reserveConsumedUnits = 0;
      this.lastArenaServerTime = -Infinity;
      return;
    }
    if (player.scene === 'arena' && Number.isFinite(serverTime) && serverTime < this.lastArenaServerTime) return;
    if (player.scene === 'arena' && Number.isFinite(serverTime)) this.lastArenaServerTime = serverTime;
    const sceneChanged = SCENES.includes(player.scene) && player.scene !== this.scene;
    const previousArenaState = this.arenaState;
    const previousLifeId = this.arenaState && this.arenaState.lifeId;
    if (sceneChanged) this.changeScene(player.scene, true, 'server_sync');
    if (player.scene !== 'arena') {
      const wasInArena = Boolean(this.arenaState);
      this.arenaState = null;
      this.healingEvent = null;
      this.healingEventHistory = [];
      this.player.healingEffectUntil = null;
      if (sceneChanged || wasInArena) {
        if (Number.isFinite(player.x) && Number.isFinite(player.y)) {
          this.player.x = player.x;
          this.player.y = this.groundY() - player.y;
        }
        this.player.health = 100;
        this.player.baseHealth = 100;
        this.player.reserveHealth = 0;
        this.player.reserveItemKey = null;
        this.player.reserveHealAmount = 0;
        this.player.reserveCapacity = 0;
        this.player.reserveConsumedUnits = 0;
        this.player.maxHealth = 100;
        this.render();
        this.publish(true);
      }
      return;
    }
    this.arenaState = {
      hp: Number.isFinite(player.hp) ? player.hp : 0,
      baseHp: Number.isFinite(player.arenaBaseHp) ? player.arenaBaseHp : Number.isFinite(player.hp) ? Math.min(player.hp, Number(player.maxHp) || 100) : 0,
      reserveHp: Number.isFinite(player.arenaReserveHp) ? player.arenaReserveHp : 0,
      reserveItemKey: typeof player.arenaReserveItemKey === 'string' ? player.arenaReserveItemKey : null,
      reserveHealAmount: Number.isFinite(player.arenaReserveHealAmount) ? player.arenaReserveHealAmount : 0,
      reserveCapacity: Number.isFinite(player.arenaReserveCapacity) ? player.arenaReserveCapacity : 0,
      reserveConsumedUnits: Number.isSafeInteger(player.arenaReserveConsumedUnits) ? player.arenaReserveConsumedUnits : 0,
      maxHp: Number.isFinite(player.maxHp) ? player.maxHp : 100,
      hpRevision: Number.isSafeInteger(player.arenaHpRevision) ? player.arenaHpRevision : 0,
      alive: player.arenaAlive === true,
      respawnAt: Number.isFinite(player.respawnAt) ? player.respawnAt : null,
      spawnProtectionUntil: Number.isFinite(player.spawnProtectionUntil) ? player.spawnProtectionUntil : null,
      lifeId: typeof player.arenaLifeId === 'string' ? player.arenaLifeId : '',
      lifecycle: typeof player.arenaLifecycle === 'string' ? player.arenaLifecycle : (player.arenaAlive === true ? 'active' : 'defeated'),
      spawnEffectStartedAt: Number.isFinite(player.arenaSpawnEffectStartedAt) ? player.arenaSpawnEffectStartedAt : null,
      healingEvent: player.arenaHealingEvent && typeof player.arenaHealingEvent.eventId === 'string'
        ? Object.assign({}, player.arenaHealingEvent) : null,
      arenaSessionId: typeof player.arenaSessionId === 'string' ? player.arenaSessionId : null,
      frags: Number.isSafeInteger(Number(player.arenaFrags)) ? Number(player.arenaFrags) : 0,
      deaths: Number.isSafeInteger(Number(player.arenaDeaths)) ? Number(player.arenaDeaths) : 0,
      kdRatio: player.arenaKdRatio !== null && player.arenaKdRatio !== undefined && Number.isFinite(Number(player.arenaKdRatio))
        ? Number(player.arenaKdRatio) : null,
      arenaSessionScores: Array.isArray(player.arenaSessionScores) ? player.arenaSessionScores.filter(row => row &&
        typeof row.userId === 'string' && typeof row.name === 'string' && Number.isSafeInteger(Number(row.frags)) &&
        Number.isSafeInteger(Number(row.deaths))).slice(0, 8).map(row => ({
        userId: row.userId,
        name: row.name.slice(0, 48),
        color: typeof row.color === 'string' && PLAYER_COLOR.test(row.color) ? row.color : '#00ffff',
        frags: Number(row.frags),
        deaths: Number(row.deaths),
        kdRatio: row.kdRatio !== null && row.kdRatio !== undefined && Number.isFinite(Number(row.kdRatio))
          ? Number(row.kdRatio) : null
      })) : [],
      spawnProtectionUntilLocal: Number.isFinite(player.spawnProtectionUntil)
        ? player.spawnProtectionUntil - ((Number.isFinite(serverTime) ? serverTime : Date.now()) - Date.now())
        : null,
      spawnEffectStartedAtLocal: Number.isFinite(player.arenaSpawnEffectStartedAt)
        ? player.arenaSpawnEffectStartedAt - ((Number.isFinite(serverTime) ? serverTime : Date.now()) - Date.now())
        : null,
      cosmeticEffects: Array.isArray(player.cosmeticEffects) ? player.cosmeticEffects.slice(0, 8) : []
    };
    this.player.health = this.arenaState.hp;
    this.player.baseHealth = this.arenaState.baseHp;
    this.player.reserveHealth = this.arenaState.reserveHp;
    this.player.reserveItemKey = this.arenaState.reserveItemKey;
    this.player.reserveHealAmount = this.arenaState.reserveHealAmount;
    this.player.reserveCapacity = this.arenaState.reserveCapacity;
    this.player.reserveConsumedUnits = this.arenaState.reserveConsumedUnits;
    this.player.maxHealth = this.arenaState.maxHp;
    if (previousArenaState && previousArenaState.alive && !this.arenaState.alive) {
      this.player.trail = [];
      this.soloArenaEffects = [];
      this.arenaState.cosmeticEffects = [];
    }
    const lifecycleEvent = player.arenaLifecycleEvent;
    if (lifecycleEvent && typeof lifecycleEvent === 'object') {
      this.addArenaLifecycleEffect({ ...lifecycleEvent, y: this.groundY() - lifecycleEvent.y, at: Date.now() });
    }
    const lifeId = this.arenaState.lifeId || String(player.id || 'local-player');
    if (previousArenaState && previousArenaState.alive && !this.arenaState.alive) {
      this.addArenaLifecycleEffect({ type: 'defeat', entityId: String(player.id || 'local-player'), lifeId: previousLifeId || lifeId,
        x: this.player.x, y: this.player.y, color: this.playerColor, at: Date.now() });
    } else if (this.arenaState.alive && (sceneChanged || !previousLifeId || previousLifeId !== this.arenaState.lifeId)) {
      this.addArenaLifecycleEffect({ type: 'spawn', entityId: String(player.id || 'local-player'), lifeId,
        x: Number.isFinite(player.x) ? player.x : this.player.x,
        y: Number.isFinite(player.y) ? this.groundY() - player.y : this.player.y,
        color: this.playerColor, at: Date.now() });
    }
    this.player.health = this.arenaState.hp;
    this.player.maxHealth = this.arenaState.maxHp;
    const arenaHealingEvent = this.arenaState.healingEvent;
    if (arenaHealingEvent && arenaHealingEvent.lifeId === this.arenaState.lifeId && Number.isFinite(arenaHealingEvent.expiresAt)) {
      const localExpiry = arenaHealingEvent.expiresAt - ((Number.isFinite(serverTime) ? serverTime : Date.now()) - Date.now());
      if (localExpiry > Date.now()) {
        this.player.healingEffectUntil = localExpiry;
        if (!this.healingEvent || this.healingEvent.eventId !== arenaHealingEvent.eventId) {
          this.healingEvent = { ...arenaHealingEvent, scene: 'arena', expiresAt: localExpiry, hp: this.arenaState.hp, maxHp: this.arenaState.maxHp };
          if (this.recordHealingEvent(this.healingEvent)) this.playSound('heal');
        }
      }
    } else if (this.healingEvent && this.healingEvent.scene === 'arena') {
      this.healingEvent = null;
      this.player.healingEffectUntil = null;
    }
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

  setPlayerIdentity(userId, username) {
    this.userId = userId === undefined || userId === null ? null : String(userId);
    if (typeof username === 'string' && username.trim()) this.name = username.slice(0, 24);
    this.render();
  }

  setArenaScoreboardExpanded(expanded) {
    this.expandedArenaScoreboard = this.scene === 'arena' && Boolean(expanded);
    this.publish(true);
  }

  setCatalog(catalog) {
    this.catalog = validGameCatalog(catalog) ? catalog : null;
    this.arenaBotProfiles = this.catalog && this.catalog.arenaBots ? this.catalog.arenaBots.profiles : null;
    this.arenaMaxBotCount = this.catalog && this.catalog.arenaBots ? this.catalog.arenaBots.maxBotCount : 8;
    if (!this.sharedWorldActive) this.catalogError = this.catalog ? '' : (catalog && catalog.error) || 'Game catalog is unavailable.';
  }

  setAudioCatalog(catalog) {
    this.audio.setCatalog(catalog);
    const level = this.getLevel();
    if (level && typeof this.audio.setScene === 'function') this.audio.setScene(this.scene, level.musicSequence);
  }

  setSharedWorld(snapshot) {
    const roomId = snapshot && typeof snapshot.roomId === 'string' ? snapshot.roomId : '';
    const soloWorld = Boolean(snapshot && snapshot.soloWorld && roomId);
    if (!roomId) {
      this.sharedRoomId = '';
      this.sharedWorldSessionId = '';
      this.sharedWorldSolo = false;
      this.sharedWorld = null;
      this.sharedWorldActive = false;
      this.catalogError = this.catalog ? '' : this.catalogError;
      this.sharedWorldConnected = false;
      this.sharedWorldChunks.clear();
      this.pendingSharedOrbIds.clear();
      this.sharedOrbRetryAt.clear();
      this.healingPickups = [];
      this.pendingSharedHealingItemIds.clear();
      this.sharedHealingItemRetryAt.clear();
      this.obstacles = [];
      this.orbs = [];
      this.runPlatforms = [];
      this.pendingArenaSnapshot = null;
      this.arenaLifecycleEffects.clear();
      this.arenaScoreboard = null;
      this.expandedArenaScoreboard = false;
      this.effectManager.setContext('', '', this.scene);
      this.render();
      return;
    }
    if (roomId !== this.sharedWorldSessionId || soloWorld !== this.sharedWorldSolo) {
      this.sharedWorld = null;
      this.pendingArenaSnapshot = null;
      this.arenaLifecycleEffects.clear();
      this.arenaScoreboard = null;
      this.expandedArenaScoreboard = false;
      this.effectManager.setContext(soloWorld ? '' : roomId, '', this.scene);
      this.sharedWorldChunks.clear();
      this.pendingSharedOrbIds.clear();
      this.sharedOrbRetryAt.clear();
      this.healingPickups = [];
      this.pendingSharedHealingItemIds.clear();
      this.sharedHealingItemRetryAt.clear();
    }
    if (!soloWorld) {
      this.soloArena = null;
      this.soloArenaEffects = [];
    }
    this.sharedWorldSessionId = roomId;
    this.sharedWorldSolo = soloWorld;
    this.sharedRoomId = soloWorld ? '' : roomId;
    this.sharedWorldActive = !soloWorld;
    this.catalogError = '';
    this.sharedWorldConnected = Boolean(snapshot.connected);
    const world = snapshot.world;
    if (world && typeof world.worldId === 'string' && world.config && Number.isInteger(world.config.chunkWidth) &&
      typeof world.snapshotId === 'string' && world.config.snapshotId === world.snapshotId &&
      Array.isArray(world.config.levels) && Array.isArray(world.config.patterns) && Array.isArray(world.config.definitions)) {
      this.sharedWorldChunks.clear();
      this.sharedWorld = world;
      if (soloWorld) this.sharedWorldActive = this.scene === 'run' && this.sharedWorldConnected;
      this.effectManager.setContext(soloWorld ? '' : roomId, world.worldId, this.scene);
      if (!soloWorld && this.pendingArenaSnapshot && this.pendingArenaSnapshot.roomId === roomId && this.pendingArenaSnapshot.worldId === world.worldId) {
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
      this.healingPickups = [];
    }
    this.refreshSharedRunObjects();
    this.render();
  }

  refreshSharedRunObjects() {
    if (!this.sharedWorldActive || !this.sharedWorld || !this.sharedWorldConnected) {
      this.obstacles = [];
      this.orbs = [];
      this.healingPickups = [];
      this.runPlatforms = [];
      return;
    }
    const objects = Array.from(this.sharedWorldChunks.values()).flatMap(chunk => chunk.objects);
    this.obstacles = objects.filter(object => object.type === 'spike')
      .map(object => ({ ...object, centerX: Number.isFinite(object.centerX) ? object.centerX : object.x + (object.width || 0) / 2 }));
    this.orbs = objects.filter(object => object.type === 'orb' && Number.isFinite(object.x) && Number.isFinite(object.heightAboveGround))
      .map(object => ({ ...object, x: Number.isFinite(object.centerX) ? object.centerX : object.x + (object.width || 0) / 2, y: this.groundY() - object.heightAboveGround }));
    this.healingPickups = objects.filter(object => object.type === 'healing_item' && typeof object.itemKey === 'string' &&
      typeof object.id === 'string' && Number.isFinite(object.x) && Number.isFinite(object.heightAboveGround))
      .map(object => ({ ...object, x: Number.isFinite(object.centerX) ? object.centerX : object.x + (object.width || 0) / 2, y: this.groundY() - object.heightAboveGround }));
    this.runPlatforms = objects.filter(object => object.type === 'platform')
      .map(object => ({ ...object, oneWay: Boolean(object.oneWay), isSolid: Boolean(object.isSolid) }));
  }

  setOrbsCollected(count) {
    if (!Number.isSafeInteger(count) || count < 0) return;
    this.orbsCollected = count;
    this.publish(true);
  }

  applyLocalHealing({ healAmount, itemKey, eventId }) {
    const amount = Number(healAmount);
    if (typeof eventId === 'string' && this.localHealingReceipts.has(eventId)) return { ...this.localHealingReceipts.get(eventId), duplicate: true };
    if (this.scene === 'arena' && this.sharedRoomId) return { error: 'Multiplayer arena healing must be server-confirmed.' };
    if (!['arena', 'run'].includes(this.scene) || this.scene === 'arena' && !this.soloArena) return { error: 'Healing is unavailable in this scene.' };
    if (this.scene === 'arena' && (!this.arenaState || !this.arenaState.alive)) return { error: 'Defeated players cannot heal.' };
    if (this.player.health <= 0) return { error: 'Defeated players cannot heal.' };
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000 || typeof itemKey !== 'string' || typeof eventId !== 'string') {
      return { error: 'Healing item data is invalid.' };
    }
    if (this.player.maxHealth - this.player.health < amount) return { error: 'Not enough missing health for this item.' };
    let result;
    if (this.scene === 'arena') {
      result = this.soloArena.healPlayer(amount, eventId, itemKey, Date.now());
      if (result.error) return result;
      this.arenaState = { ...this.arenaState, ...this.soloArena.getPlayerState() };
      this.player.health = result.hp;
      this.player.maxHealth = result.maxHp;
    } else {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + amount);
      result = { eventId, hp: this.player.health, maxHp: this.player.maxHealth, healedAmount: amount, itemKey };
    }
    this.confirmHealing(result, this.scene);
    this.localHealingReceipts.set(eventId, result);
    while (this.localHealingReceipts.size > 64) this.localHealingReceipts.delete(this.localHealingReceipts.keys().next().value);
    return result;
  }

  setHealingReserve(itemKey, quantity = 0, healAmount = 0) {
    const player = this.player;
    if (itemKey === null) {
      if (this.soloArena) this.soloArena.setPlayerReserve(null, 0, 0);
      player.health = player.baseHealth;
      player.reserveHealth = 0;
      player.reserveItemKey = null;
      player.reserveHealAmount = 0;
      player.reserveCapacity = 0;
      player.reserveConsumedUnits = 0;
    } else {
      const count = Number(quantity);
      const amount = Number(healAmount);
      if (typeof itemKey !== 'string' || !Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(amount) || amount < 1) return false;
      if (player.reserveItemKey === itemKey && player.reserveHealth > 0) return false;
      if (this.soloArena) this.soloArena.setPlayerReserve(itemKey, count, amount);
      player.reserveItemKey = itemKey;
      player.reserveHealAmount = amount;
      player.reserveCapacity = count * amount;
      player.reserveHealth = player.reserveCapacity;
      player.reserveConsumedUnits = 0;
      player.health = player.baseHealth + player.reserveHealth;
    }
    if (this.soloArena) {
      const state = this.soloArena.getPlayerState();
      this.arenaState = { ...this.arenaState, ...state };
      player.baseHealth = state.baseHp;
      player.reserveHealth = state.reserveHp;
      player.health = state.hp;
    }
    this.publish(true);
    this.render();
    return true;
  }

  restoreHealingReserve(state) {
    if (!state || !Number.isFinite(state.hp) || !Number.isFinite(state.baseHp) || !Number.isFinite(state.reserveHp)) return false;
    this.player.health = state.hp;
    this.player.baseHealth = state.baseHp;
    this.player.reserveHealth = state.reserveHp;
    this.player.reserveItemKey = typeof state.reserveItemKey === 'string' ? state.reserveItemKey : null;
    this.player.reserveHealAmount = Number(state.reserveHealAmount) || 0;
    this.player.reserveCapacity = Number(state.reserveCapacity) || 0;
    this.player.reserveConsumedUnits = Number(state.reserveConsumedUnits) || 0;
    if (this.arenaState) {
      this.arenaState = { ...this.arenaState, hp: state.hp, baseHp: state.baseHp, reserveHp: state.reserveHp,
        reserveItemKey: this.player.reserveItemKey, reserveHealAmount: this.player.reserveHealAmount,
        reserveCapacity: this.player.reserveCapacity, reserveConsumedUnits: this.player.reserveConsumedUnits };
    }
    this.publish(true);
    this.render();
    return true;
  }

  applyPlayerDamage(amount) {
    const damage = Number(amount);
    if (!Number.isFinite(damage) || damage <= 0) return this.player.health;
    const player = this.player;
    const absorbed = Math.min(player.reserveHealth, damage);
    player.reserveHealth -= absorbed;
    const remaining = damage - absorbed;
    player.baseHealth = Math.max(0, player.baseHealth - remaining);
    player.health = player.baseHealth + player.reserveHealth;
    if (absorbed > 0 && player.reserveItemKey && player.reserveHealAmount > 0) {
      const consumedNow = Math.min(Math.ceil(player.reserveCapacity / player.reserveHealAmount),
        Math.ceil((player.reserveCapacity - player.reserveHealth) / player.reserveHealAmount)) - player.reserveConsumedUnits;
      if (consumedNow > 0) {
        player.reserveConsumedUnits += consumedNow;
        try { this.onHealingReserveUsed({ itemKey: player.reserveItemKey, quantity: consumedNow }); } catch (error) {}
      }
    }
    if (player.reserveHealth <= 0) {
      player.reserveHealth = 0;
      player.reserveItemKey = null;
      player.reserveHealAmount = 0;
      player.reserveCapacity = 0;
      player.reserveConsumedUnits = 0;
    }
    return player.health;
  }

  confirmHealing(result, scene) {
    if (!result || typeof result.eventId !== 'string' || !Number.isFinite(result.hp) || !Number.isFinite(result.maxHp)) return;
    const startedAt = Number.isFinite(result.healingEvent && result.healingEvent.startedAt) ? result.healingEvent.startedAt : Date.now();
    const expiresAt = Number.isFinite(result.healingEvent && result.healingEvent.expiresAt) ? result.healingEvent.expiresAt : startedAt + 900;
    this.healingEvent = { ...result, scene, startedAt, expiresAt };
    this.player.healingEffectUntil = expiresAt;
    if (this.recordHealingEvent(this.healingEvent)) this.playSound('heal');
    this.publish(true);
    this.render();
  }

  recordHealingEvent(event) {
    if (!event || typeof event.eventId !== 'string' || this.healingEventIds.has(event.eventId)) return false;
    this.healingEventIds.add(event.eventId);
    if (this.healingEventIds.size > 128) this.healingEventIds.delete(this.healingEventIds.values().next().value);
    this.healingEventHistory.push({ ...event, receivedAt: Date.now() });
    if (this.healingEventHistory.length > 32) this.healingEventHistory.shift();
    return true;
  }

  setRemotePlayers(players, serverTime) {
    if (Number.isFinite(serverTime) && serverTime < this.lastRemoteSnapshotServerTime) return;
    if (Number.isFinite(serverTime)) this.lastRemoteSnapshotServerTime = serverTime;
    const previousPlayers = new Map(this.remotePlayers.map(player => [String(player.id), player]));
    this.remotePlayers = Array.isArray(players) ? players.filter(player => (
      player && Number.isFinite(player.x) && Number.isFinite(player.y) &&
      typeof player.username === 'string' && SCENES.includes(player.scene)
    )).map(player => ({
      ...player,
      playerColor: typeof player.playerColor === 'string' && PLAYER_COLOR.test(player.playerColor) ? player.playerColor : '#00FFFF',
      displayName: typeof player.displayName === 'string' ? player.displayName : player.username,
      equippedHatId: typeof player.equippedHatId === 'string' ? player.equippedHatId : 'none',
      equippedWeaponId: typeof player.equippedWeaponId === 'string' ? player.equippedWeaponId : 'fist',
      equippedAccessoryId: typeof player.equippedAccessoryId === 'string' ? player.equippedAccessoryId : 'duck_beak',
      spawnProtectionUntilLocal: Number.isFinite(player.spawnProtectionUntil)
        ? player.spawnProtectionUntil - ((Number.isFinite(serverTime) ? serverTime : Date.now()) - Date.now())
        : null,
      spawnEffectStartedAtLocal: Number.isFinite(player.arenaSpawnEffectStartedAt)
        ? player.arenaSpawnEffectStartedAt - ((Number.isFinite(serverTime) ? serverTime : Date.now()) - Date.now())
        : null,
      healingEffectUntilLocal: player.arenaHealingEvent && Number.isFinite(player.arenaHealingEvent.expiresAt)
        ? player.arenaHealingEvent.expiresAt - ((Number.isFinite(serverTime) ? serverTime : Date.now()) - Date.now())
        : null
    })) : [];
    if (this.scene === 'arena' && !this.soloArena) {
      const sessionId = this.arenaState && this.arenaState.arenaSessionId;
      const rows = new Map();
      const sessionScores = this.arenaState && this.arenaState.arenaSessionScores;
      if (sessionId && Array.isArray(sessionScores) && sessionScores.length) {
        sessionScores.forEach(row => {
          const id = String(row.userId);
          rows.set(id, {
            id,
            name: row.name,
            color: row.color,
            frags: row.frags,
            deaths: row.deaths,
            kdRatio: row.kdRatio,
            isLocal: id === String(this.userId)
          });
        });
      } else if (sessionId && this.arenaState) {
        rows.set(String(this.userId || 'local-player'), {
          id: String(this.userId || 'local-player'), name: this.name, color: this.playerColor,
          frags: this.arenaState.frags, deaths: this.arenaState.deaths,
          kdRatio: this.arenaState.deaths ? this.arenaState.frags / this.arenaState.deaths : null, isLocal: true
        });
      }
      this.remotePlayers.forEach(player => {
        if (String(player.id) === String(this.userId) || player.scene !== 'arena' || !sessionId || player.arenaSessionId !== sessionId) return;
        rows.set(String(player.id), {
          id: String(player.id), name: player.displayName || player.username, color: player.playerColor,
          frags: Number(player.arenaFrags) || 0, deaths: Number(player.arenaDeaths) || 0,
          kdRatio: player.arenaKdRatio !== null && player.arenaKdRatio !== undefined && Number.isFinite(Number(player.arenaKdRatio))
            ? Number(player.arenaKdRatio) : null, isLocal: false
        });
      });
      this.arenaScoreboard = sessionId ? { mode: 'multiplayer', rows: Array.from(rows.values()).sort((left, right) =>
        right.frags - left.frags || left.deaths - right.deaths || left.name.localeCompare(right.name)) } : null;
      if (!sessionId) this.expandedArenaScoreboard = false;
    }
    const activeIds = new Set();
    this.remotePlayers.forEach(player => {
      const id = String(player.id);
      activeIds.add(id);
      const position = this.remotePositions.get(id);
      const previous = previousPlayers.get(id);
      const alive = player.arenaAlive !== false;
      const previousAlive = !previous || previous.arenaAlive !== false;
      const lifeId = typeof player.arenaLifeId === 'string' ? player.arenaLifeId : '';
      if (player.arenaLifecycleEvent && typeof player.arenaLifecycleEvent === 'object') {
        this.addArenaLifecycleEffect({ ...player.arenaLifecycleEvent, y: this.groundY() - player.arenaLifecycleEvent.y, at: Date.now() });
      }
      if (previous && previous.scene === 'arena' && player.scene !== 'arena') {
        this.arenaLifecycleEffects.forEach((effect, effectKey) => {
          if (effect.entityId === id) this.arenaLifecycleEffects.delete(effectKey);
        });
      }
      if (previous && previous.scene === 'arena' && previousAlive && !alive) {
        const lastPosition = position || { x: player.x, y: player.y };
        this.addArenaLifecycleEffect({ type: 'defeat', entityId: id, lifeId: previous.arenaLifeId || id,
          x: lastPosition.x, y: this.groundY() - lastPosition.y, color: player.playerColor, at: Date.now() });
      } else if (player.scene === 'arena' && alive && (!previous || previous.scene !== 'arena' || !previousAlive || previous.arenaLifeId !== lifeId)) {
        this.addArenaLifecycleEffect({ type: 'spawn', entityId: id, lifeId,
          x: player.x, y: this.groundY() - player.y, color: player.playerColor, at: Date.now() });
      }
      if (!position || position.scene !== player.scene || (player.scene === 'arena' && position.lifeId !== player.arenaLifeId)) {
        this.remotePositions.set(id, { x: player.x, y: player.y, targetX: player.x, targetY: player.y, scene: player.scene, lifeId: player.arenaLifeId });
      } else {
        position.targetX = player.x;
        position.targetY = player.y;
      }
    });
    this.remotePositions.forEach((position, id) => {
      if (!activeIds.has(id)) this.remotePositions.delete(id);
    });
    previousPlayers.forEach((_player, id) => {
      if (activeIds.has(id)) return;
      this.arenaLifecycleEffects.forEach((effect, effectKey) => {
        if (effect.entityId === id) this.arenaLifecycleEffects.delete(effectKey);
      });
    });
    this.render();
    this.publish(true);
  }

  addArenaLifecycleEffect(event) {
    if (!event || !['spawn', 'defeat'].includes(event.type) || !event.entityId || !event.lifeId ||
      !Number.isFinite(event.x) || !Number.isFinite(event.y)) return false;
    const key = `${event.entityId}:${event.lifeId}:${event.type}`;
    if (this.arenaLifecycleEffects.has(key)) return false;
    if (event.type === 'spawn') {
      this.arenaLifecycleEffects.forEach((effect, effectKey) => {
        if (effect.entityId === event.entityId) this.arenaLifecycleEffects.delete(effectKey);
      });
    }
    const durationMs = event.type === 'spawn' ? 600 : 500;
    const random = seededRandom(`${event.entityId}:${event.lifeId}`, event.type, 1);
    const particles = Array.from({ length: 16 }, (_, index) => ({
      angle: random() * Math.PI * 2,
      distance: 8 + random() * 22,
      size: index % 3 === 0 ? 4 : 3,
      delay: random() * 0.35
    }));
    this.arenaLifecycleEffects.set(key, {
      ...event,
      key,
      color: typeof event.color === 'string' && PLAYER_COLOR.test(event.color) ? event.color : '#00ffff',
      startedAt: Number.isFinite(event.at) ? event.at : Date.now(),
      expiresAt: (Number.isFinite(event.at) ? event.at : Date.now()) + durationMs,
      durationMs,
      particles
    });
    while (this.arenaLifecycleEffects.size > 64) this.arenaLifecycleEffects.delete(this.arenaLifecycleEffects.keys().next().value);
    return true;
  }

  setInputBlocked(blocked) {
    this.inputBlocked = Boolean(blocked);
    this.keys.clear();
  }

  setHealingPending(pending) {
    this.healingPending = Boolean(pending);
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

  setAudioVolume(channel, volume) {
    if (typeof this.audio.setVolume !== 'function') return;
    this.audio.setVolume(channel, volume);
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
      if (!this.healingPending) this.update();
      this.accumulator -= STEP;
    }
    this.render();
    this.publish();
    this.frameId = window.requestAnimationFrame(this.tick);
  }

  handleKeyDown(event) {
    const target = event.target;
    const isGameUiControl = target && (
      TEXT_INPUTS.has(target.tagName) || target.isContentEditable ||
      (typeof target.closest === 'function' && target.closest('[data-game-ui-control]'))
    );
    if (!this.running || this.inputBlocked || this.healingPending || isGameUiControl) return;
    if (event.code === 'Tab' && this.scene === 'arena') {
      event.preventDefault();
      if (!event.repeat) {
        this.expandedArenaScoreboard = !this.expandedArenaScoreboard;
        this.publish(true);
      }
      return;
    }
    if (event.repeat || this.keys.has(event.code)) return;
    this.audio.unlock();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'KeyE', 'KeyQ', 'KeyW'].includes(event.code)) {
      this.onMeaningfulInput(event.code);
    }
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
    const target = event && event.target;
    if (target && typeof target.closest === 'function' && target.closest('[data-game-ui-control]')) return;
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
    const station = this.stations().reduce((nearest, item) => {
      const distance = Math.abs(item.x - this.player.x);
      return distance < interactionDistance && (!nearest || distance < nearest.distance) ? { item, distance } : nearest;
    }, null)?.item;
    if (!station) return;
    this.playSound('click');
    if (station.a.type === 'scene') {
      if (station.a.target === 'arena') {
        this.requestArenaEntry();
        return;
      }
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
    let soloArenaSpawns = null;
    if (scene === 'arena' && !this.sharedRoomId) {
      soloArenaSpawns = this.getSoloArenaSpawns(level);
      if (!soloArenaSpawns) {
        this.catalogError = 'Single Arena requires all eight valid arena spawn markers in the active world catalog.';
        this.publish(true);
        return false;
      }
    }
    if (scene === 'run' && !this.sharedWorldActive && this.getWorldPatterns().length === 0) {
      this.catalogError = 'Bubble Run patterns are unavailable in the active catalog.';
      this.publish(true);
      return false;
    }
    if (previousScene !== scene && this.arenaEntry.status === 'connecting' && scene !== 'arena') this.cancelArenaEntry();
    if (previousScene === 'run' && scene !== 'run') this.publish(true);
    if (previousScene !== scene) this.soloArenaEffects = [];
    if (previousScene !== scene) {
      this.healingEvent = null;
      this.healingEventHistory = [];
      this.player.healingEffectUntil = null;
      this.player.health = this.player.baseHealth;
      this.player.reserveHealth = 0;
      this.player.reserveItemKey = null;
      this.player.reserveHealAmount = 0;
      this.player.reserveCapacity = 0;
      this.player.reserveConsumedUnits = 0;
    }
    if (previousScene === 'arena' && scene !== 'arena') {
      this.arenaLifecycleEffects.clear();
      this.arenaScoreboard = null;
      this.expandedArenaScoreboard = false;
    }
    if (scene !== 'arena') this.soloArena = null;
    this.scene = scene;
    if (this.sharedWorldSolo) this.sharedWorldActive = scene === 'run' && Boolean(this.sharedWorld && this.sharedWorldConnected);
    this.transitionReason = reason;
    if (scene === 'arena' && this.arenaEntry.status === 'connecting') {
      this.arenaEntry = { status: 'ready', message: 'Connected to the arena.', requestId: this.arenaEntry.requestId };
    } else if (scene !== 'arena') {
      this.arenaEntry = { status: 'idle', message: '', requestId: this.arenaEntry.requestId };
    }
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
    if (scene === 'arena' && !this.sharedRoomId) {
      const arenaPlatforms = this.getPlacements('arena').filter(placement => placement.categoryKey === 'platform')
        .map(placement => ({ id: placement.id, x: Number(placement.x), y: Number(placement.y), width: Number(placement.width), height: Number(placement.height) }));
      this.soloArena = new SoloArena({
        playerSpawnX: this.player.x,
        worldWidth: this.worldWidth(),
        groundY: this.groundY(),
        now: Date.now(),
        seed: this.createLocalRunSeed(),
        spawnPoints: soloArenaSpawns,
        platforms: arenaPlatforms,
        botProfiles: this.arenaBotProfiles,
        maxBotCount: this.arenaMaxBotCount,
        spawnProtectionMs: 1500,
        onPlayerReserveUsed: this.onHealingReserveUsed
      });
      this.arenaState = { ...this.soloArena.getPlayerState(), cosmeticEffects: [] };
      this.player.x = this.arenaState.x;
      this.player.y = this.arenaState.y;
      this.player.health = this.arenaState.hp;
      this.player.baseHealth = this.arenaState.baseHp;
      this.player.reserveHealth = this.arenaState.reserveHp;
      this.player.reserveItemKey = this.arenaState.reserveItemKey;
      this.player.reserveHealAmount = this.arenaState.reserveHealAmount;
      this.player.reserveCapacity = this.arenaState.reserveCapacity;
      this.player.reserveConsumedUnits = this.arenaState.reserveConsumedUnits;
      this.player.maxHealth = this.arenaState.maxHp;
    } else if (scene === 'arena') {
      this.soloArena = null;
    }
    this.localPatternX = Number(this.getLevel('run')?.settings?.safeWidth) || 300;
    this.localPatternOrdinal = 0;
    this.orbs = [];
    this.obstacles = [];
    this.runPlatforms = [];
    this.refreshSharedRunObjects();
    this.catalogError = '';
    this.publish(true);
    return true;
  }

  showToast(message) {
    this.toastMessage = message;
    this.toastUntil = this.frameCount + 180;
    this.publish(true);
  }

  syncSoloArena(state) {
    if (!this.soloArena || !state || !state.player) return;
    const wasAlive = Boolean(this.arenaState && this.arenaState.alive);
    (state.events || []).forEach(event => this.addArenaLifecycleEffect(event));
    this.arenaScoreboard = { mode: 'solo', ...(state.scoreboard || this.soloArena.getScoreboard()) };
    this.arenaState = { ...state.player, cosmeticEffects: this.arenaState && this.arenaState.cosmeticEffects || [] };
    if (!state.player.healingEvent && this.healingEvent && this.healingEvent.scene === 'arena') {
      this.healingEvent = null;
      this.player.healingEffectUntil = null;
    }
    if (wasAlive && !state.player.alive) {
      this.player.trail = [];
      this.soloArenaEffects = [];
      this.arenaState.cosmeticEffects = [];
    }
    this.player.health = state.player.hp;
    this.player.baseHealth = Number.isFinite(state.player.baseHp) ? state.player.baseHp : Math.min(state.player.hp, state.player.maxHp);
    this.player.reserveHealth = Number.isFinite(state.player.reserveHp) ? state.player.reserveHp : 0;
    this.player.reserveItemKey = typeof state.player.reserveItemKey === 'string' ? state.player.reserveItemKey : null;
    this.player.reserveHealAmount = Number(state.player.reserveHealAmount) || 0;
    this.player.reserveCapacity = Number(state.player.reserveCapacity) || 0;
    this.player.reserveConsumedUnits = Number(state.player.reserveConsumedUnits) || 0;
    this.player.maxHealth = state.player.maxHp;
    if (state.playerHit) {
      this.playSound('hurt');
      const now = Date.now();
      const hitWeapon = state.playerHitBy && getWeaponDefinition(state.playerHitBy.weaponId);
      const effectId = `solo-player-hit-${state.player.lifeId}-${now}`;
      this.arenaState.cosmeticEffects = this.arenaState.cosmeticEffects.concat({
        effectKey: hitWeapon && hitWeapon.cosmeticEffectKey || 'impact_flash',
        eventId: effectId,
        startedAt: now,
        expiresAt: now + 500
      }).slice(-8);
    }
    if (state.playerRespawned) {
      this.arenaState.cosmeticEffects = [];
      this.player.x = state.player.x;
      this.player.y = state.player.y;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.jumps = 2;
      this.player.trail = [];
      this.player.invulnerable = 0;
      this.camera = this.width < this.worldWidth()
        ? Math.max(0, Math.min(this.worldWidth() - this.width, this.player.x - this.width / 3))
        : (this.worldWidth() - this.width) / 2;
      this.showToast('Respawned · spawn protection active');
    } else if (wasAlive && !state.player.alive) {
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.trail = [];
      this.showToast('Knocked out · respawning shortly');
    }
    if (state.botRespawned) this.showToast('Bot respawned');
    this.arenaState.cosmeticEffects = this.arenaState.cosmeticEffects.filter(effect => !Number.isFinite(effect.expiresAt) || effect.expiresAt > Date.now());
  }

  update() {
    this.frameCount += 1;
    if (!this.getLevel()) {
      this.catalogError = `The ${this.scene} level is unavailable in the active world snapshot.`;
      this.publish(true);
      return;
    }
    if (this.scene === 'arena' && this.arenaState && !this.arenaState.alive) {
      if (!this.soloArena) return;
      this.syncSoloArena(this.soloArena.update(this.player, Date.now(), STEP));
      if (!this.arenaState.alive) return;
    }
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
    if (this.scene === 'arena' && this.soloArena) {
      this.syncSoloArena(this.soloArena.update(player, Date.now(), STEP));
    }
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
    this.healingPickups.forEach(pickup => {
      if (Math.hypot(pickup.x - this.player.x, pickup.y - this.player.y) >= 20 || this.pendingSharedHealingItemIds.has(pickup.id) ||
        (this.sharedHealingItemRetryAt.get(pickup.id) || 0) > Date.now()) return;
      this.pendingSharedHealingItemIds.add(pickup.id);
      try {
        Promise.resolve(this.onSharedHealingItemCollected({
          worldId: this.sharedWorld && this.sharedWorld.worldId,
          pickupId: pickup.id
        })).then(result => {
          this.pendingSharedHealingItemIds.delete(pickup.id);
          this.sharedHealingItemRetryAt.delete(pickup.id);
          if (!result) return;
          this.onHealingItemCollected(result);
          this.playSound('coin');
          this.showToast(`${pickup.itemKey.replace(/_/g, ' ')} collected`);
        }, () => {
          this.pendingSharedHealingItemIds.delete(pickup.id);
          this.sharedHealingItemRetryAt.set(pickup.id, Date.now() + 1200);
        });
      } catch (error) {
        this.pendingSharedHealingItemIds.delete(pickup.id);
        this.sharedHealingItemRetryAt.set(pickup.id, Date.now() + 1200);
      }
    });
    this.obstacles.forEach(obstacle => {
      const centerX = Number.isFinite(obstacle.centerX) ? obstacle.centerX : obstacle.x + (obstacle.width || 0) / 2;
      const top = ground - (Number(obstacle.y) + obstacle.height);
      const overlapsX = Math.abs(centerX - this.player.x) < PLAYER_SIZE / 2 + (obstacle.width || 24) / 2;
      if (this.player.invulnerable === 0 && overlapsX && this.player.y + PLAYER_SIZE / 2 > top + 3) {
        const damage = obstacle.damage === undefined ? (obstacle.height > 40 ? 30 : 25) : obstacle.damage;
        this.applyPlayerDamage(damage);
        this.healingEvent = null;
        this.player.healingEffectUntil = null;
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
      reserveHp: this.player.reserveHealth,
      reserveItemKey: this.player.reserveItemKey,
      arenaState: this.arenaState,
      arenaEntry: this.arenaEntry,
      arenaScoreboard: this.arenaScoreboard,
      expandedArenaScoreboard: this.expandedArenaScoreboard,
      muted: this.muted,
      soundVolume: this.audio.soundVolume === undefined ? 1 : this.audio.soundVolume,
      musicVolume: this.audio.musicVolume === undefined ? 1 : this.audio.musicVolume,
      distance: this.scene === 'run' ? this.runDistance : 0,
      orbsCollected: this.orbsCollected,
      healingEvent: this.healingEvent && this.healingEvent.scene === this.scene && this.healingEvent.expiresAt > Date.now() ? this.healingEvent : null,
      healingEvents: this.healingEventHistory.filter(event => event.scene === this.scene && event.receivedAt > Date.now() - 1200),
      transitionReason: this.transitionReason,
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
    this.drawSoloArenaBot(ctx);
    this.drawSoloArenaEffects(ctx, ground);
    this.drawPlayer(ctx);
    this.drawArenaLifecycleEffects(ctx);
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
      ctx.font = 'bold 54px monospace';
      const lobby = this.getLevel('lobby');
      const publicRoom = /^lobby-([1-6])$/.exec(this.sharedRoomId);
      const title = publicRoom
        ? [{ text: 'LOBBY ', color: '#0ff3' }, { text: publicRoom[1], color: '#ffd700' }]
        : this.sharedRoomId
          ? [{ text: 'LOBBY ', color: '#0ff3' }, { text: `ROOM ID ${this.sharedRoomId}`, color: '#ffd700' }]
          : [{ text: 'LOBBY ', color: '#0ff3' }, { text: 'SINGLE', color: '#ffd700' }];
      const width = title.reduce((total, segment) => total + (typeof ctx.measureText === 'function'
        ? ctx.measureText(segment.text).width
        : segment.text.length * 32), 0);
      let x = (Number(lobby && lobby.worldWidth) || 2300) / 2 - this.camera - width / 2;
      ctx.textAlign = 'left';
      title.forEach(segment => {
        ctx.fillStyle = segment.color;
        ctx.fillText(segment.text, x, 110);
        x += typeof ctx.measureText === 'function' ? ctx.measureText(segment.text).width : segment.text.length * 32;
      });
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
      if (station.a && ['arena', 'run'].includes(station.a.target)) {
        ctx.fillStyle = '#d6faff';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`${this.roomSceneCounts[station.a.target]}/8`, x, ground - station.height - 25);
      }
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
    this.healingPickups.forEach(pickup => {
      const x = pickup.x - this.camera;
      const y = pickup.y + Math.sin(Date.now() / 260 + (pickup.id.length % 8)) * 3;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (pickup.iconKey === 'medkit') {
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#54f58b';
        ctx.fillStyle = '#eaf8ed';
        ctx.fillRect(x - 9, y - 8, 18, 16);
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#d33';
        ctx.fillRect(x - 5, y - 2, 10, 4);
        ctx.fillRect(x - 2, y - 6, 4, 12);
      } else {
        ctx.font = '20px serif';
        ctx.fillText(pickup.iconKey === 'apple' ? '🍎' : pickup.iconKey === 'chicken-leg' ? '🍗' : '✚', x, y);
      }
      ctx.restore();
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
      if (player.scene === 'arena' && player.arenaAlive === false) return;
      const position = this.remotePositions.get(String(player.id));
      if (!position) return;
      position.x += (position.targetX - position.x) * 0.35;
      position.y += (position.targetY - position.y) * 0.35;
      if (Math.abs(position.targetX - position.x) < 0.05) position.x = position.targetX;
      if (Math.abs(position.targetY - position.y) < 0.05) position.y = position.targetY;
      const x = position.x - this.camera;
      const y = this.groundY() - position.y;
      drawPlayer(ctx, {
        x, y, face: player.face, color: player.playerColor, name: player.displayName || player.username,
        scene: player.scene, hp: player.hp, maxHp: player.maxHp,
        spawnProtectionUntil: player.spawnProtectionUntilLocal, lifecycle: player.arenaLifecycle,
        spawnEffectStartedAt: player.spawnEffectStartedAtLocal,
        healingEffectUntil: player.healingEffectUntilLocal,
        cosmeticEffects: player.cosmeticEffects, hatId: player.equippedHatId, accessoryId: player.equippedAccessoryId,
        weaponId: player.equippedWeaponId
      });
    });
  }

  drawSoloArenaBot(ctx) {
    if (!this.soloArena) return;
    this.soloArena.getBotsState().forEach(bot => {
      if (!bot.alive) return;
      const weapon = WP.find(item => item.id === bot.weaponId) || WP[0];
      drawPlayer(ctx, {
        x: bot.x - this.camera,
        y: bot.y,
        face: bot.face,
        color: '#ff5a78',
        name: `${weapon.n} Bot`,
        scene: 'arena',
        hp: bot.hp,
        maxHp: bot.maxHp,
        spawnProtectionUntil: bot.spawnProtectionUntil,
        lifecycle: bot.lifecycle,
        spawnEffectStartedAt: bot.spawnEffectStartedAt,
        cosmeticEffects: bot.cosmeticEffects,
        hatId: bot.hatId,
        accessoryId: bot.accessoryId,
        weaponId: bot.weaponId,
        showWeapon: this.weaponOverlayVisible
      });
    });
  }

  drawSoloArenaEffects(ctx, ground) {
    if (!this.soloArena || this.scene !== 'arena') return;
    const now = Date.now();
    const reduceMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.soloArenaEffects = this.soloArenaEffects.filter(effect => effect.expiresAt > now);
    this.soloArenaEffects.forEach(effect => {
      const duration = Math.max(1, effect.expiresAt - effect.startedAt);
      const progress = reduceMotion ? 0.5 : Math.max(0, Math.min(1, (now - effect.startedAt) / duration));
      ctx.save();
      drawWeaponEffect(ctx, effect, progress, {
        startX: effect.x - this.camera,
        startY: ground - effect.y,
        endX: effect.targetX - this.camera,
        endY: ground - effect.targetY,
        viewportWidth: this.width,
        viewportHeight: this.height,
        ageMs: reduceMotion ? 0 : Math.max(0, now - effect.startedAt)
      });
      ctx.restore();
    });
  }

  drawArenaLifecycleEffects(ctx) {
    if (this.scene !== 'arena') return;
    const now = Date.now();
    const reduceMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.arenaLifecycleEffects.forEach((effect, key) => {
      if (effect.expiresAt <= now) {
        this.arenaLifecycleEffects.delete(key);
        return;
      }
      const progress = reduceMotion ? 0.6 : Math.max(0, Math.min(1, (now - effect.startedAt) / effect.durationMs));
      const centerX = effect.x - this.camera;
      const centerY = effect.y;
      ctx.save();
      effect.particles.forEach((particle, index) => {
        const delayedProgress = Math.max(0, Math.min(1, (progress - particle.delay) / (1 - particle.delay)));
        const spread = effect.type === 'spawn' ? (1 - delayedProgress) : delayedProgress;
        const angle = particle.angle + index * 0.07;
        const x = centerX + Math.cos(angle) * particle.distance * spread;
        const y = centerY + Math.sin(angle) * particle.distance * spread;
        ctx.fillStyle = effect.color;
        ctx.globalAlpha = reduceMotion ? 0.75 : (effect.type === 'spawn' ? 0.8 - delayedProgress * 0.35 : 1 - progress);
        ctx.fillRect(x - particle.size / 2, y - particle.size / 2, particle.size, particle.size);
      });
      if (effect.type === 'spawn' && progress >= 0.72) {
        ctx.globalAlpha = reduceMotion ? 0.45 : (progress - 0.72) / 0.28 * 0.45;
        ctx.fillStyle = effect.color;
        ctx.fillRect(centerX - 10, centerY - 10, 20, 20);
      }
      ctx.restore();
    });
  }

  drawPlayer(ctx) {
    if (this.scene === 'arena' && this.arenaState && !this.arenaState.alive) return;
    const x = this.player.x - this.camera;
    const y = this.player.y;
    const hp = this.arenaState;
    drawPlayer(ctx, {
      x, y, face: this.player.face, color: this.playerColor, name: this.name, scene: this.scene,
      hp: hp && hp.hp, maxHp: hp && hp.maxHp,
      spawnProtectionUntil: hp && (Number.isFinite(hp.spawnProtectionUntilLocal) ? hp.spawnProtectionUntilLocal : hp.spawnProtectionUntil),
      lifecycle: hp && hp.lifecycle,
      spawnEffectStartedAt: hp && (Number.isFinite(hp.spawnEffectStartedAtLocal) ? hp.spawnEffectStartedAtLocal : hp.spawnEffectStartedAt),
      healingEffectUntil: this.player.healingEffectUntil,
      cosmeticEffects: hp && hp.cosmeticEffects, hatId: this.equipment.hat,
      accessoryId: this.equipment.accessory, weaponId: this.equipment.weapon,
      showWeapon: this.weaponOverlayVisible, trail: this.player.trail, camera: this.camera,
      blink: this.player.invulnerable > 0 && this.player.invulnerable % 4 >= 2
    });
  }
}