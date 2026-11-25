import { MAPD } from '../data/maps';
import { ST } from '../data/stations';
import { drawHat } from './GameEquipment';
import GameAudio from './GameAudio';

const STEP = 1 / 60;
const SCENES = ['lobby', 'arena', 'run'];
const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);
const TEXT_INPUTS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const PLAYER_COLOR = /^#[0-9a-fA-F]{6}$/;

export default class GameEngine {
  constructor(canvas, { onChange = () => {}, onStationInteract = () => {}, onOrbCollected = () => {}, onSharedOrbCollected = () => Promise.reject(new Error('Shared orb collection is unavailable.')), onWorldChunksNeeded = () => {}, audio = new GameAudio() } = {}) {
    if (!canvas) throw new Error('GameEngine requires a canvas');
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) throw new Error('Canvas 2D context is unavailable');
    this.onChange = onChange;
    this.onStationInteract = onStationInteract;
    this.onOrbCollected = onOrbCollected;
    this.onSharedOrbCollected = onSharedOrbCollected;
    this.onWorldChunksNeeded = onWorldChunksNeeded;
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
    this.playerColor = '#0ff';
    this.catalog = null;
    this.coins = 0;
    this.equipment = { weapon: 'fist', hat: 'none' };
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
    this.generationX = 500;
    this.orbs = [];
    this.pendingSharedOrbIds = new Set();
    this.sharedOrbRetryAt = new Map();
    this.obstacles = [];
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
    window.addEventListener('pointerdown', this.handleAudioUnlock);
  }

  makePlayer() {
    return { x: 150, y: 0, vx: 0, vy: 0, health: 100, maxHealth: 100, jumps: 2, face: 1, invulnerable: 0, trail: [] };
  }

  get width() {
    return this.canvas.width || 800;
  }

  get height() {
    return this.canvas.height || 600;
  }

  groundY() {
    return this.height - 60;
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

  setPlayerColor(color) {
    if (typeof color !== 'string' || !PLAYER_COLOR.test(color)) return false;
    this.playerColor = color;
    this.render();
    return true;
  }

  setCatalog(catalog) {
    this.catalog = catalog && typeof catalog === 'object' ? catalog : null;
  }

  setSharedWorld(snapshot) {
    const roomId = snapshot && typeof snapshot.roomId === 'string' ? snapshot.roomId : '';
    if (!roomId) {
      this.sharedRoomId = '';
      this.sharedWorld = null;
      this.sharedWorldActive = false;
      this.sharedWorldConnected = false;
      this.sharedWorldChunks.clear();
      this.pendingSharedOrbIds.clear();
      this.sharedOrbRetryAt.clear();
      this.obstacles = [];
      this.orbs = [];
      this.render();
      return;
    }
    if (roomId !== this.sharedRoomId) {
      this.sharedWorld = null;
      this.sharedWorldChunks.clear();
      this.pendingSharedOrbIds.clear();
      this.sharedOrbRetryAt.clear();
    }
    this.sharedRoomId = roomId;
    this.sharedWorldActive = true;
    this.sharedWorldConnected = Boolean(snapshot.connected);
    const world = snapshot.world;
    if (world && typeof world.worldId === 'string' && world.config && Number.isInteger(world.config.chunkWidth)) {
      this.sharedWorldChunks.clear();
      this.sharedWorld = world;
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
      return;
    }
    this.obstacles = Array.from(this.sharedWorldChunks.values()).flatMap(chunk => chunk.objects)
      .filter(object => object.type === 'spike')
      .map(object => ({
        id: object.id,
        x: object.x,
        height: object.height,
        damage: object.damage,
        color: object.height > 40 ? '#f90' : '#f05'
      }));
    this.orbs = Array.from(this.sharedWorldChunks.values()).flatMap(chunk => chunk.objects)
      .filter(object => object.type === 'orb' && Number.isFinite(object.x) && Number.isFinite(object.heightAboveGround))
      .map(object => ({ id: object.id, x: object.x, y: this.groundY() - object.heightAboveGround }));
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
      playerColor: typeof player.playerColor === 'string' && PLAYER_COLOR.test(player.playerColor) ? player.playerColor : '#f0f'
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
    return { x: this.player.x, y: this.groundY() - this.player.y, face: this.player.face, scene: this.scene };
  }

  handleAudioUnlock() {
    this.audio.unlock();
  }

  playSound(name) {
    this.audio.play(name);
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
    this.changeScene(SCENES.includes(scene) ? scene : 'lobby', false);
    this.running = true;
    this.lastTime = null;
    this.accumulator = 0;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.render();
    this.publish(true);
    this.frameId = window.requestAnimationFrame(this.tick);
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
    this.keys.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(event.code)) event.preventDefault();
    if (JUMP_KEYS.has(event.code)) this.jump();
    if (event.code === 'KeyE') this.interact();
    if (event.code === 'KeyQ' && this.scene !== 'lobby') {
      this.playSound('click');
      this.changeScene('lobby');
    }
  }

  handleKeyUp(event) {
    this.keys.delete(event.code);
  }

  jump() {
    if (this.player.jumps <= 0) return;
    this.player.vy = -12;
    this.player.jumps -= 1;
    this.playSound('jump');
  }

  interact() {
    if (this.scene !== 'lobby') return;
    const station = ST.find(item => Math.abs(item.x - this.player.x) < 60);
    if (!station) return;
    this.playSound('click');
    if (station.a.type === 'scene') {
      this.changeScene(station.a.target);
      this.showToast(station.a.target === 'arena' ? 'Solo practice · multiplayer combat is unavailable' : 'Bubble Run · collect bubbles and avoid spikes');
    } else {
      this.onStationInteract(station);
    }
  }

  changeScene(scene, reset = true) {
    this.scene = scene;
    if (this.audio && typeof this.audio.setScene === 'function') this.audio.setScene(scene);
    if (reset) {
      this.player = this.makePlayer();
      this.player.x = scene === 'lobby' ? 150 : 100;
      this.camera = 0;
      this.runDistance = 0;
      this.runDistancePixels = 0;
      this.lastRunX = scene === 'run' ? this.player.x : 0;
      this.lastMilestone = 0;
      this.nextOrbId = 1;
    }
    this.player.y = this.groundY() - 10;
    this.player.jumps = 2;
    this.generationX = 500;
    this.orbs = [];
    this.obstacles = [];
    this.publish(true);
  }

  showToast(message) {
    this.toastMessage = message;
    this.toastUntil = this.frameCount + 180;
    this.publish(true);
  }

  update() {
    this.frameCount += 1;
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
    const previousFeet = player.y + 10;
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
    if (player.y + 10 > ground) {
      player.y = ground - 10;
      player.vy = 0;
      player.jumps = 2;
    }
    const worldWidth = this.scene === 'lobby' ? 2300 : this.scene === 'arena' ? 1700 : Infinity;
    player.x = Math.max(15, Math.min(worldWidth - 15, player.x));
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
    const platforms = MAPD[this.scene] || [];
    platforms.forEach(platform => {
      const top = ground - platform.t;
      const left = platform.x;
      const right = platform.x + platform.w;
      const feet = player.y + 10;
      if (player.x + 10 <= left || player.x - 10 >= right) return;
      if (player.vy >= 0 && feet >= top && (previousFeet <= top + 2 || (!platform.h && feet <= top + 26))) {
        player.y = top - 10;
        player.vy = 0;
        player.jumps = 2;
      } else if (!platform.h && feet > top + 26) {
        player.x = player.x < left + platform.w / 2 ? left - 10 : right + 10;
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
      while (this.generationX < this.camera + this.width + 600) {
        this.generationX += 180 + Math.random() * 240;
        const height = Math.random() < 0.5 ? 18 : 44;
        this.obstacles.push({
          x: this.generationX + 60,
          height,
          color: height > 40 ? '#f90' : '#f05',
          damage: height > 40 ? 30 : 25
        });
        if (Math.random() < 0.55) {
          this.orbs.push({ id: `orb-${this.nextOrbId++}`, x: this.generationX + 120, y: ground - 60 - Math.random() * 110 });
        }
      }
    }
    this.orbs = this.orbs.filter(orb => {
      if (Math.hypot(orb.x - this.player.x, orb.y - this.player.y) < 18) {
        if (this.sharedWorldActive) {
          if (!this.pendingSharedOrbIds.has(orb.id)) {
            if ((this.sharedOrbRetryAt.get(orb.id) || 0) <= Date.now()) {
              this.pendingSharedOrbIds.add(orb.id);
              try {
                Promise.resolve(this.onSharedOrbCollected({
                  worldId: this.sharedWorld && this.sharedWorld.worldId,
                  pickupId: orb.id,
                  distanceMeters: this.runDistance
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
        this.onOrbCollected({ pickupId: orb.id || `orb-${this.nextOrbId++}`, distanceMeters: this.runDistance });
        this.publish(true);
        return false;
      }
      return orb.x > this.camera - 100;
    });
    this.obstacles.forEach(obstacle => {
      const top = ground - obstacle.height;
      if (this.player.invulnerable === 0 && Math.abs(obstacle.x - this.player.x) < 21 && this.player.y + 10 > top + 3) {
        const damage = obstacle.damage === undefined ? (obstacle.height > 40 ? 30 : 25) : obstacle.damage;
        this.player.health = Math.max(0, this.player.health - damage);
        this.player.invulnerable = 30;
        this.playSound('hurt');
        this.showToast('Spike hit · jump to avoid obstacles');
        if (this.player.health === 0) {
          this.changeScene('lobby');
          this.showToast('Run over · back to the lobby');
        }
      }
    });
    this.obstacles = this.obstacles.filter(obstacle => obstacle.x > this.camera - 100);
  }

  publish(force = false) {
    if (!force && this.frameCount - this.lastPublishFrame < 6) return;
    this.lastPublishFrame = this.frameCount;
    const labels = { lobby: 'Duck Lobby', arena: 'Arena · solo practice', run: 'Bubble Run' };
    this.onChange({
      scene: this.scene,
      sceneLabel: labels[this.scene],
      coins: this.coins,
      health: this.player.health,
      maxHealth: this.player.maxHealth,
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
      ctx.fillText('DUCK LOBBY', 1150 - this.camera, 110);
    }
  }

  drawStations(ctx, ground) {
    ST.forEach(station => {
      const x = station.x - this.camera;
      ctx.fillStyle = '#16213e';
      ctx.fillRect(x - 45, ground - 90, 90, 90);
      ctx.strokeStyle = '#0ff';
      ctx.strokeRect(x - 45, ground - 90, 90, 90);
      ctx.textAlign = 'center';
      ctx.font = '34px serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(station.e, x, ground - 40);
      ctx.fillStyle = '#0ff';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(station.n, x, ground - 98);
      if (Math.abs(this.player.x - station.x) < 60) {
        ctx.fillStyle = '#fd0';
        ctx.fillText('[E] OPEN', x, ground - 114);
      }
    });
  }

  drawPlatforms(ctx, ground) {
    (MAPD[this.scene] || []).forEach(platform => {
      const x = platform.x - this.camera;
      const top = ground - platform.t;
      ctx.fillStyle = '#2a3a6a';
      ctx.fillRect(x, top, platform.w, platform.h || platform.t);
      ctx.fillStyle = '#0ff';
      ctx.fillRect(x, top, platform.w, 3);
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
      const x = obstacle.x - this.camera;
      const top = ground - obstacle.height;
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
      ctx.fillStyle = '#fff';
      ctx.font = '11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(player.username, x, y - 20);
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
    drawHat(ctx, this.equipment.hat, x, y);
    ctx.fillStyle = '#fff';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(this.name, x, y - (this.equipment.hat !== 'none' ? 36 : 20));
    ctx.restore();
  }
}