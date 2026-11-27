import { getWeaponEffect } from './WeaponRegistry';

export function drawWeaponEffect(ctx, effect, progress, point) {
  const definition = effect && getWeaponEffect(effect.effectKey);
  if (!definition || effect.weaponKey !== definition.weaponKey) return false;
  definition.draw(ctx, effect, progress, point);
  return true;
}