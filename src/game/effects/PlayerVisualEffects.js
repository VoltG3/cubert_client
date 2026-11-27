function activeEffects(player, now) {
  return Array.isArray(player && player.cosmeticEffects)
    ? player.cosmeticEffects.filter(effect => effect && typeof effect.effectKey === 'string' &&
      Number.isFinite(effect.startedAt) && Number.isFinite(effect.expiresAt) && effect.expiresAt > now).slice(0, 8)
    : [];
}

export function drawPlayerVisualEffects(ctx, player, x, y, now = Date.now()) {
  if (!player || player.scene !== 'arena') return;
  ctx.save();
  if (Number.isFinite(player.spawnProtectionUntil) && player.spawnProtectionUntil > now) {
    ctx.strokeStyle = '#9ff';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.stroke();
  }
  activeEffects(player, now).forEach(effect => {
    const progress = Math.max(0, Math.min(1, (now - effect.startedAt) / Math.max(1, effect.expiresAt - effect.startedAt)));
    ctx.globalAlpha = (1 - progress) * 0.8;
    if (effect.effectKey === 'energy_mark') {
      ctx.strokeStyle = '#75f8ff';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 15, y - 15, 30, 30);
      ctx.fillStyle = '#b7ffff';
      ctx.fillRect(x - 17, y + 10, 3, 3);
      ctx.fillRect(x + 14, y - 13, 3, 3);
    } else if (effect.effectKey === 'frost_overlay') {
      ctx.strokeStyle = '#b7eaff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 17 + progress * 3, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.fillStyle = '#d9f7ff';
      ctx.fillRect(x - 16, y - 18, 3, 3);
    } else if (effect.effectKey === 'electric_overlay') {
      ctx.strokeStyle = '#7cecff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 13, y - 12);
      ctx.lineTo(x + 18, y - 5);
      ctx.lineTo(x + 12, y + 1);
      ctx.lineTo(x + 17, y + 9);
      ctx.stroke();
    } else if (effect.effectKey === 'cosmic_overlay') {
      ctx.strokeStyle = '#c894ff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 18, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 16, y - 16, 2, 2);
      ctx.fillRect(x + 14, y + 12, 2, 2);
    } else if (effect.effectKey === 'impact_flash') {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 13, y - 13, 26, 26);
    } else if (effect.effectKey === 'pixel_marks') {
      ctx.fillStyle = '#baff65';
      ctx.fillRect(x - 16, y - 18 - progress * 5, 3, 3);
      ctx.fillRect(x + 13, y - 16 + progress * 4, 3, 3);
      ctx.fillRect(x - 14, y + 14 - progress * 3, 2, 2);
    }
  });
  ctx.restore();
}

export function validPlayerVisualEffect(effectKey) {
  return ['energy_mark', 'frost_overlay', 'electric_overlay', 'cosmic_overlay', 'impact_flash', 'pixel_marks', 'spawn_protection'].includes(effectKey);
}