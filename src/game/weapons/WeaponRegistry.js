import drawFistsEffect from './effects/FistsEffect';
import drawSwordEffect from './effects/SwordEffect';
import drawKatanaEffect from './effects/KatanaEffect';
import drawSimpleSpearEffect from './effects/SimpleSpearEffect';
import drawRayGunEffect from './effects/RayGunEffect';
import drawScatterRayEffect from './effects/ScatterRayEffect';
import drawPlasmaCannonEffect from './effects/PlasmaCannonEffect';
import drawRandomCannonEffect from './effects/RandomCannonEffect';
import drawTridentEffect from './effects/TridentEffect';
import drawLaserSpotEffect from './effects/LaserSpotEffect';
import drawFrostRayEffect from './effects/FrostRayEffect';
import drawOrbitalStormEffect from './effects/OrbitalStormEffect';
import drawNovaBlasterEffect from './effects/NovaBlasterEffect';
import drawPixelBugsEffect from './effects/PixelBugsEffect';
import drawPulseTileEffect from './effects/PulseTileEffect';
import drawLongbowEffect from './effects/LongbowEffect';
import drawDuckBlasterEffect from './effects/DuckBlasterEffect';
import drawBoomShotgunEffect from './effects/BoomShotgunEffect';
import drawTeslaCoilEffect from './effects/TeslaCoilEffect';
import drawCosmicBladeEffect from './effects/CosmicBladeEffect';
import drawDeathRayEffect from './effects/DeathRayEffect';

export const WEAPON_REGISTRY = Object.freeze([
  { weaponKey: 'fist', displayName: 'Fists', icon: '👊', effectKey: 'fists', soundKey: 'weapon_fists', draw: drawFistsEffect },
  { weaponKey: 'sword', displayName: 'Sword', icon: '🗡️', effectKey: 'sword', soundKey: 'weapon_sword_slash', draw: drawSwordEffect },
  { weaponKey: 'katana', displayName: 'Katana', icon: '⚔️', effectKey: 'katana', soundKey: 'weapon_katana_arc', draw: drawKatanaEffect },
  { weaponKey: 'hammer', displayName: 'Simple Spear', icon: '🔰', effectKey: 'simple_spear', soundKey: 'weapon_simple_spear', draw: drawSimpleSpearEffect },
  { weaponKey: 'ray', displayName: 'Ray Gun', icon: '🔫', effectKey: 'ray_gun', soundKey: 'weapon_ray_gun', draw: drawRayGunEffect },
  { weaponKey: 'spread', displayName: 'Scatter Ray', icon: '💥', effectKey: 'scatter_ray', soundKey: 'weapon_scatter_ray', draw: drawScatterRayEffect },
  { weaponKey: 'plasma', displayName: 'Plasma Cannon', icon: '☄️', effectKey: 'plasma_cannon', soundKey: 'weapon_plasma_cannon', draw: drawPlasmaCannonEffect },
  { weaponKey: 'dagger', displayName: 'Random Cannon', icon: '🎱', effectKey: 'random_cannon', soundKey: 'weapon_random_cannon', draw: drawRandomCannonEffect },
  { weaponKey: 'spear', displayName: 'Trident', icon: '🔱', effectKey: 'trident', soundKey: 'weapon_trident', draw: drawTridentEffect },
  { weaponKey: 'laser', displayName: 'Laser Spot', icon: '☁️', effectKey: 'laser_spot', soundKey: 'weapon_laser_spot', draw: drawLaserSpotEffect },
  { weaponKey: 'frost', displayName: 'Frost Ray', icon: '❄️', effectKey: 'frost_ray', soundKey: 'weapon_frost_ray', draw: drawFrostRayEffect },
  { weaponKey: 'rail', displayName: 'Orbital Storm', icon: '🛰️', effectKey: 'orbital_storm', soundKey: 'weapon_orbital_storm', draw: drawOrbitalStormEffect },
  { weaponKey: 'nova', displayName: 'Nova Blaster', icon: '🌟', effectKey: 'nova_blaster', soundKey: 'weapon_nova_blaster', draw: drawNovaBlasterEffect },
  { weaponKey: 'axe', displayName: 'Pixel Bugs', icon: '🐛', effectKey: 'pixel_bugs', soundKey: 'weapon_pixel_bugs', draw: drawPixelBugsEffect },
  { weaponKey: 'saw', displayName: 'Pulse Tile', icon: '🟪', effectKey: 'pulse_tile', soundKey: 'weapon_pulse_tile', draw: drawPulseTileEffect },
  { weaponKey: 'bow', displayName: 'Longbow', icon: '🏹', effectKey: 'longbow', soundKey: 'weapon_longbow', draw: drawLongbowEffect },
  { weaponKey: 'duck', displayName: 'Duck Blaster', icon: '🦆', effectKey: 'duck_blaster', soundKey: 'weapon_duck_blaster', draw: drawDuckBlasterEffect },
  { weaponKey: 'boom', displayName: 'Boom Shotgun', icon: '🧨', effectKey: 'boom_shotgun', soundKey: 'weapon_boom_shotgun', draw: drawBoomShotgunEffect },
  { weaponKey: 'tesla', displayName: 'Tesla Coil', icon: '⚡', effectKey: 'tesla_coil', soundKey: 'weapon_tesla_coil', draw: drawTeslaCoilEffect },
  { weaponKey: 'cosmic', displayName: 'Cosmic Blade', icon: '🌌', effectKey: 'cosmic_blade', soundKey: 'weapon_cosmic_blade', draw: drawCosmicBladeEffect },
  { weaponKey: 'death', displayName: 'Death Ray', icon: '💀', effectKey: 'death_ray', soundKey: 'weapon_death_ray', draw: drawDeathRayEffect }
]);

const WEAPON_BY_ID = new Map(WEAPON_REGISTRY.map(weapon => [weapon.weaponKey, weapon]));
const WEAPON_BY_EFFECT = new Map(WEAPON_REGISTRY.map(weapon => [weapon.effectKey, weapon]));

export function getWeaponDefinition(weaponKey) {
  return WEAPON_BY_ID.get(weaponKey) || null;
}

export function getWeaponEffect(effectKey) {
  return WEAPON_BY_EFFECT.get(effectKey) || null;
}

export function validateWeaponRegistry(catalog) {
  if (!Array.isArray(catalog) || catalog.length !== WEAPON_REGISTRY.length) return false;
  const keys = new Set(catalog.map(weapon => weapon.weaponKey));
  const icons = new Set(catalog.map(weapon => weapon.icon));
  const sounds = new Set(WEAPON_REGISTRY.map(weapon => weapon.soundKey));
  return keys.size === WEAPON_REGISTRY.length && icons.size === WEAPON_REGISTRY.length && sounds.size === WEAPON_REGISTRY.length && WEAPON_REGISTRY.every(weapon => {
    const catalogWeapon = catalog.find(item => item.weaponKey === weapon.weaponKey);
    return catalogWeapon && catalogWeapon.name === weapon.displayName && catalogWeapon.icon === weapon.icon &&
      catalogWeapon.attackSound && catalogWeapon.attackSound.soundKey === weapon.soundKey && typeof weapon.draw === 'function';
  });
}