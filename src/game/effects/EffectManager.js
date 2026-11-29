import ParticleSystem from './ParticleSystem';
import { drawWeaponEffect } from '../weapons/WeaponRenderer';
import { getWeaponEffect } from '../weapons/WeaponRegistry';

const MAX_ACTIVE_EFFECTS = 128;
const MAX_SEEN_EVENTS = 1024;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function validEffect(effect, roomId, worldId) {
  if (!effect || typeof effect.eventId !== 'string' || effect.eventId.length > 128 || effect.scope !== 'room' ||
    effect.roomId !== roomId || effect.worldId !== worldId || typeof effect.weaponKey !== 'string' ||
    !getWeaponEffect(effect.effectKey) || !Number.isFinite(effect.x) || !Number.isFinite(effect.y) ||
    !Number.isFinite(effect.targetX) || !Number.isFinite(effect.targetY) ||
    !Number.isFinite(effect.startedAt) || !Number.isFinite(effect.expiresAt)) return false;
  return effect.expiresAt > effect.startedAt && effect.expiresAt - effect.startedAt <= 60000;
}

export default class EffectManager {
  constructor({ maxEffects = MAX_ACTIVE_EFFECTS, maxParticles } = {}) {
    this.maxEffects = Math.max(1, Math.min(MAX_ACTIVE_EFFECTS, Math.floor(maxEffects)));
    this.effects = new Map();
    this.seenEventIds = new Set();
    this.particles = new ParticleSystem(maxParticles);
    this.roomId = '';
    this.worldId = '';
    this.scene = 'lobby';
  }

  setContext(roomId, worldId, scene) {
    const nextRoomId = typeof roomId === 'string' ? roomId : '';
    const nextWorldId = typeof worldId === 'string' ? worldId : '';
    const nextScene = typeof scene === 'string' ? scene : 'lobby';
    if (this.roomId !== nextRoomId || this.worldId !== nextWorldId || this.scene !== nextScene) this.clear();
    this.roomId = nextRoomId;
    this.worldId = nextWorldId;
    this.scene = nextScene;
  }

  add(effect, now = Date.now()) {
    if (this.scene !== 'arena' || !validEffect(effect, this.roomId, this.worldId) || effect.expiresAt <= now) return false;
    if (this.seenEventIds.has(effect.eventId)) return false;
    if (this.effects.size >= this.maxEffects) {
      const oldest = this.effects.keys().next().value;
      this.effects.delete(oldest);
    }
    this.effects.set(effect.eventId, Object.assign({}, effect));
    this.seenEventIds.add(effect.eventId);
    if (this.seenEventIds.size > MAX_SEEN_EVENTS) this.seenEventIds = new Set(Array.from(this.seenEventIds).slice(-MAX_SEEN_EVENTS / 2));
    this.particles.emit(effect);
    return true;
  }

  receiveSnapshot(snapshot, scene = 'arena', now = Date.now()) {
    if (!snapshot || typeof snapshot.roomId !== 'string' || typeof snapshot.worldId !== 'string') return false;
    this.setContext(snapshot.roomId, snapshot.worldId, scene);
    if (scene !== 'arena') return true;
    const active = Array.isArray(snapshot.effects) ? snapshot.effects : [];
    const activeIds = new Set(active.map(effect => effect && effect.eventId));
    this.effects.forEach((effect, eventId) => {
      if (effect.roomId === this.roomId && effect.worldId === this.worldId && !activeIds.has(eventId) && effect.expiresAt <= now) this.effects.delete(eventId);
    });
    active.forEach(effect => this.add(effect, now));
    this.effects.forEach((effect, eventId) => { if (effect.expiresAt <= now) this.effects.delete(eventId); });
    return true;
  }

  draw(ctx, { now = Date.now(), camera = 0, groundY = 0, width = 0, height = 0 } = {}) {
    if (this.scene !== 'arena') return;
    const reduceMotion = prefersReducedMotion();
    this.effects.forEach((effect, eventId) => {
      if (effect.expiresAt <= now) {
        this.effects.delete(eventId);
        return;
      }
      const duration = Math.max(1, effect.expiresAt - effect.startedAt);
      const progress = reduceMotion ? 0.5 : Math.max(0, Math.min(1, (now - effect.startedAt) / duration));
      const point = {
        startX: effect.x - camera,
        startY: groundY - effect.y,
        endX: effect.targetX - camera,
        endY: groundY - effect.targetY,
        viewportWidth: width,
        viewportHeight: height,
        ageMs: reduceMotion ? 0 : Math.max(0, now - effect.startedAt)
      };
      ctx.save();
      drawWeaponEffect(ctx, effect, progress, point);
      ctx.restore();
    });
    if (!reduceMotion) this.particles.draw(ctx, { now: now, camera: camera, groundY: groundY });
  }

  clear() {
    this.effects.clear();
    this.seenEventIds.clear();
    this.particles.clear();
  }
}