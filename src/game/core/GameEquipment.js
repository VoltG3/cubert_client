import { WP } from '../data/weapons';

const HAT_ICONS = {
  cap: '🧢',
  party: '🎉',
  top: '🎩',
  cow: '🤠',
  halo: '😇',
  prop: '🚁',
  wiz: '🧙',
  viking: '🪖',
  crown: '👑'
};

export function drawHat(ctx, hatId, x, y) {
  const icon = HAT_ICONS[hatId];
  if (!icon) return;
  ctx.save();
  ctx.font = '18px serif';
  ctx.textAlign = 'center';
  ctx.fillText(icon, x, y - 9);
  ctx.restore();
}

export function drawWeapon(ctx, weaponId, x, y) {
  const weapon = WP.find(item => item.id === weaponId) || WP[0];
  ctx.save();
  ctx.font = '20px serif';
  ctx.textAlign = 'center';
  ctx.fillText(weapon.i, x, y);
  ctx.restore();
}