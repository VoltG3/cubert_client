import { drawHat, drawWeapon } from './GameEquipment';
import { drawPlayerVisualEffects } from '../effects/PlayerVisualEffects';

export function drawPlayerTrail(ctx, trail, camera = 0) {
  if (!Array.isArray(trail) || trail.length === 0) return;
  ctx.save();
  trail.forEach(sample => {
    ctx.fillStyle = `rgba(0,255,255,${sample.a})`;
    ctx.fillRect(sample.x - camera - 10, sample.y - 10, 20, 20);
  });
  ctx.restore();
}

export default function drawPlayer(ctx, {
  x,
  y,
  face = 1,
  color = '#00FFFF',
  name = '',
  scene = 'lobby',
  hp,
  maxHp,
  spawnProtectionUntil,
  lifecycle = 'active',
  spawnEffectStartedAt,
  healingEffectUntil,
  cosmeticEffects,
  hatId = 'none',
  accessoryId = 'duck_beak',
  weaponId = 'fist',
  showWeapon = true,
  trail,
  camera = 0,
  blink = false
}) {
  drawPlayerTrail(ctx, trail, camera);
  if (blink) return;
  const now = Date.now();
  const reduceMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const spawnProgress = lifecycle === 'spawning' && Number.isFinite(spawnEffectStartedAt)
    ? Math.max(0, Math.min(1, (now - spawnEffectStartedAt) / 600))
    : 1;
  const spawnAlpha = lifecycle === 'spawning' ? (reduceMotion ? 0.8 : 0.15 + spawnProgress * 0.85) : 1;
  const protectedNow = Number.isFinite(spawnProtectionUntil) && spawnProtectionUntil > now;
  const protectionPulse = protectedNow && !reduceMotion ? 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(now / 140)) : 1;
  ctx.save();
  ctx.shadowBlur = 12;
  ctx.shadowColor = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = spawnAlpha * protectionPulse;
  ctx.fillRect(x - 10, y - 10, 20, 20);
  ctx.globalAlpha = spawnAlpha;
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,.24)';
  ctx.fillRect(x - 7, y + 5, 3, 3);
  ctx.fillRect(x + 4, y - 7, 3, 3);
  ctx.fillStyle = '#111';
  ctx.fillRect(x + (face > 0 ? 2 : -6), y - 4, 4, 4);
  if (accessoryId !== 'none' && accessoryId !== null) {
    ctx.fillStyle = '#fd0';
    ctx.beginPath();
    ctx.moveTo(x + face * 8, y + 1);
    ctx.lineTo(x + face * 15, y + 3);
    ctx.lineTo(x + face * 8, y + 5);
    ctx.fill();
  }
  if (scene === 'arena' && Number.isFinite(hp) && Number.isFinite(maxHp)) {
    ctx.fillStyle = '#111';
    ctx.fillRect(x - 12, y - 25, 24, 3);
    ctx.fillStyle = '#0f8';
    ctx.fillRect(x - 12, y - 25, 24 * Math.max(0, Math.min(1, hp / Math.max(1, maxHp))), 3);
  }
  drawPlayerVisualEffects(ctx, { scene, spawnProtectionUntil, cosmeticEffects, healingEffectUntil }, x, y, now);
  drawHat(ctx, hatId, x, y);
  if (showWeapon) drawWeapon(ctx, weaponId, x + face * 14, y + 9);
  ctx.fillStyle = '#fff';
  ctx.font = '11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(name, x, y - (hatId && hatId !== 'none' ? 36 : 20));
  ctx.restore();
}