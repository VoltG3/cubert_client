import { WEAPON_REGISTRY, validateWeaponRegistry } from './WeaponRegistry';
import { drawWeaponEffect } from './WeaponRenderer';
import EffectManager from '../effects/EffectManager';
import { drawPlayerVisualEffects, validPlayerVisualEffect } from '../effects/PlayerVisualEffects';

function makeContext() {
  return new Proxy({ calls: [], save() { this.calls.push('save'); }, restore() { this.calls.push('restore'); } }, {
    get(target, key) {
      if (key in target) return target[key];
      const method = jest.fn(function recordCall() { target.calls.push(key); });
      target[key] = method;
      return method;
    },
    set(target, key, value) { target[key] = value; return true; }
  });
}

test('registers 21 unique catalog IDs, display names, icons, and effect modules', () => {
  const catalog = WEAPON_REGISTRY.map(weapon => ({
    weaponKey: weapon.weaponKey, name: weapon.displayName, icon: weapon.icon, attackSound: { soundKey: weapon.soundKey }
  }));
  expect(WEAPON_REGISTRY).toHaveLength(21);
  expect(new Set(WEAPON_REGISTRY.map(weapon => weapon.weaponKey)).size).toBe(21);
  expect(new Set(WEAPON_REGISTRY.map(weapon => weapon.effectKey)).size).toBe(21);
  expect(new Set(WEAPON_REGISTRY.map(weapon => weapon.soundKey)).size).toBe(21);
  expect(new Set(WEAPON_REGISTRY.map(weapon => weapon.draw)).size).toBe(21);
  expect(validateWeaponRegistry(catalog)).toBe(true);
  expect(validateWeaponRegistry(catalog.slice(1))).toBe(false);
});

test('renders each registered weapon effect with bounded canvas context state', () => {
  const ctx = makeContext();
  const point = { startX: 100, startY: 100, endX: 180, endY: 90, viewportWidth: 800, viewportHeight: 600, ageMs: 200 };
  WEAPON_REGISTRY.forEach(weapon => {
    ctx.save();
    expect(drawWeaponEffect(ctx, {
      eventId: weapon.weaponKey, weaponKey: weapon.weaponKey, effectKey: weapon.effectKey,
      projectileCount: 3, projectileColor: '#88eeff'
    }, 0.4, point)).toBe(true);
    ctx.restore();
  });
  expect(drawWeaponEffect(ctx, { weaponKey: 'unknown', effectKey: 'missing' }, 0.4, point)).toBe(false);
  expect(ctx.calls.filter(call => call === 'save').length).toBeGreaterThanOrEqual(21);
  expect(ctx.calls.filter(call => call === 'save')).toHaveLength(ctx.calls.filter(call => call === 'restore').length);
});

test('deduplicates room effects, bounds particles, and clears all visuals when leaving the arena', () => {
  const manager = new EffectManager({ maxEffects: 2, maxParticles: 8 });
  const ctx = makeContext();
  const effect = {
    eventId: 'attack-event-1', roomId: 'lobby-1', worldId: 'world-1', scope: 'room',
    weaponKey: 'sword', effectKey: 'sword', x: 100, y: 10, targetX: 150, targetY: 10,
    startedAt: 1000, expiresAt: 2000, projectileCount: 4, projectileColor: '#53f7ff'
  };
  manager.setContext('lobby-1', 'world-1', 'arena');
  expect(manager.add(effect, 1500)).toBe(true);
  expect(manager.add(effect, 1500)).toBe(false);
  expect(manager.add({ ...effect, eventId: 'wrong-room', roomId: 'lobby-2' }, 1500)).toBe(false);
  expect(manager.effects.size).toBe(1);
  expect(manager.particles.particles.length).toBeLessThanOrEqual(8);
  manager.draw(ctx, { now: 1500, camera: 0, groundY: 400, width: 800, height: 600 });
  expect(ctx.calls).toContain('stroke');

  expect(manager.receiveSnapshot({ roomId: 'lobby-1', worldId: 'world-1', effects: [effect] }, 'arena', 1500)).toBe(true);
  expect(manager.effects.size).toBe(1);
  manager.setContext('lobby-1', 'world-1', 'lobby');
  expect(manager.effects.size).toBe(0);
  expect(manager.particles.particles).toHaveLength(0);
});

test('composes bounded non-occluding player overlays without changing persisted color', () => {
  const ctx = makeContext();
  const player = {
    scene: 'arena', playerColor: '#123ABC', spawnProtectionUntil: 5000,
    cosmeticEffects: [
      'energy_mark', 'frost_overlay', 'electric_overlay', 'cosmic_overlay', 'impact_flash', 'pixel_marks'
    ].map((effectKey, index) => ({ effectKey, startedAt: 1000, expiresAt: 4000 + index }))
  };
  drawPlayerVisualEffects(ctx, player, 200, 200, 2000);
  expect(ctx.calls).toContain('strokeRect');
  expect(ctx.calls.filter(call => call === 'save')).toHaveLength(1);
  expect(ctx.calls.filter(call => call === 'restore')).toHaveLength(1);
  expect(player.playerColor).toBe('#123ABC');
  expect(validPlayerVisualEffect('frost_overlay')).toBe(true);
  expect(validPlayerVisualEffect('blood')).toBe(false);
});

test('keeps weapon effects static and omits particles when reduced motion is requested', () => {
  const originalMatchMedia = window.matchMedia;
  window.matchMedia = jest.fn(() => ({ matches: true }));
  const manager = new EffectManager();
  const effect = {
    eventId: 'reduced-motion-event', roomId: 'lobby-1', worldId: 'world-1', scope: 'room',
    weaponKey: 'sword', effectKey: 'sword', x: 100, y: 10, targetX: 150, targetY: 10,
    startedAt: 1000, expiresAt: 2000, projectileCount: 1, projectileColor: '#53f7ff'
  };
  manager.setContext('lobby-1', 'world-1', 'arena');
  manager.add(effect, 1100);
  const ctx = makeContext();
  const drawParticles = jest.spyOn(manager.particles, 'draw');
  try {
    manager.draw(ctx, { now: 1100, groundY: 400, width: 800, height: 600 });
    const firstGeometry = ctx.calls.filter(call => ['moveTo', 'lineTo', 'arc', 'strokeRect'].includes(call));
    ctx.calls.length = 0;
    manager.draw(ctx, { now: 1800, groundY: 400, width: 800, height: 600 });
    expect(ctx.calls.filter(call => ['moveTo', 'lineTo', 'arc', 'strokeRect'].includes(call))).toEqual(firstGeometry);
    expect(drawParticles).not.toHaveBeenCalled();
  } finally {
    manager.clear();
    if (originalMatchMedia) window.matchMedia = originalMatchMedia;
    else delete window.matchMedia;
  }
});