import { HATS } from '../data/hats';
import { WP } from '../data/weapons';
import {
  chooseArenaBotProfile,
  createBotRandom,
  normalizeArenaBotProfiles,
  normalizeArenaMaxBots
} from './ArenaBotProfiles';

const PLAYER_SIZE = 20;
const ACCESSORY_IDS = ['none', 'duck_beak'];
const WEAPON_BY_ID = new Map(WP.map(weapon => [weapon.id, weapon]));
const DEFAULT_REWARDS = Object.freeze(Object.fromEntries(WP.map((weapon, index) => [weapon.id, 10 + index])));
const GRAVITY = 0.6;
const JUMP_VELOCITY = -9;
const BOT_SEPARATION = 34;

export const SOLO_ARENA_REWARDS = DEFAULT_REWARDS;

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function positiveNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function randomValue(random) {
  const value = Number(random());
  return Number.isFinite(value) ? clamp(value, 0, 0.999999999) : 0.5;
}

function randomItem(items, random) {
  return items[Math.floor(randomValue(random) * items.length)];
}

function getWeapon(weaponId) {
  return WEAPON_BY_ID.get(weaponId) || WEAPON_BY_ID.get('fist');
}

function attackRange(weapon) {
  return weapon.t === 'm' ? positiveNumber(weapon.r, 48) : 520;
}

export default class SoloArena {
  constructor({
    playerSpawnX = 100,
    botSpawnX,
    worldWidth = 1700,
    groundY = 500,
    now = Date.now(),
    playerMaxHp = 100,
    botMaxHp = 100,
    playerDamage = null,
    botDamage = null,
    attackRange: configuredAttackRange = 48,
    playerAttackCooldownMs = null,
    botAttackCooldownMs = 1100,
    respawnDelayMs = null,
    spawnProtectionMs = 1500,
    botSpeed = 95,
    random = Math.random,
    seed = 'solo-arena',
    spawnPoints = [],
    platforms = [],
    botProfiles,
    maxBotCount = 8,
    initialBotWeaponId = 'fist',
    randomBotWeaponIds,
    botJumpChance = 0.4,
    botJumpIntervalMs = 1400,
    botWeaponEnergyMax = 100,
    botWeaponEnergyCost = 25,
    botWeaponEnergyRegenPerSecond = 20,
    rewardConfig = DEFAULT_REWARDS,
    onPlayerReserveUsed = () => {}
  } = {}) {
    const startedAt = Number.isFinite(now) ? now : Date.now();
    this.random = typeof random === 'function' ? random : Math.random;
    this.seed = String(seed);
    this.worldWidth = positiveNumber(worldWidth, 1700);
    const maximumX = Math.max(PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
    this.playerSpawnX = clamp(Number(playerSpawnX) || PLAYER_SIZE / 2, PLAYER_SIZE / 2, maximumX);
    const defaultBotX = this.playerSpawnX + 180 <= maximumX ? this.playerSpawnX + 180 : this.playerSpawnX - 180;
    this.botSpawnX = clamp(Number(botSpawnX) || defaultBotX, PLAYER_SIZE / 2, maximumX);
    this.groundY = Number.isFinite(Number(groundY)) ? Number(groundY) : 500;
    this.playerMaxHp = positiveNumber(playerMaxHp, 100);
    this.botMaxHp = positiveNumber(botMaxHp, 100);
    this.playerDamage = Number.isFinite(Number(playerDamage)) && Number(playerDamage) > 0 ? Number(playerDamage) : null;
    this.botDamage = Number.isFinite(Number(botDamage)) && Number(botDamage) > 0 ? Number(botDamage) : null;
    this.attackRange = positiveNumber(configuredAttackRange, 48);
    this.playerAttackCooldownMs = Number.isFinite(Number(playerAttackCooldownMs)) && Number(playerAttackCooldownMs) > 0 ? Number(playerAttackCooldownMs) : null;
    this.botAttackCooldownMs = positiveNumber(botAttackCooldownMs, 1100);
    this.respawnDelayOverride = Number.isFinite(Number(respawnDelayMs)) && Number(respawnDelayMs) > 0 ? Number(respawnDelayMs) : null;
    this.respawnDelayMs = positiveNumber(respawnDelayMs, 3000);
    this.spawnProtectionMs = Math.max(0, Number(spawnProtectionMs) || 0);
    this.botSpeed = positiveNumber(botSpeed, 95);
    this.botJumpChance = clamp(Number(botJumpChance) || 0, 0, 1);
    this.botJumpIntervalMs = positiveNumber(botJumpIntervalMs, 1400);
    this.botWeaponEnergyMax = positiveNumber(botWeaponEnergyMax, 100);
    this.botWeaponEnergyCost = positiveNumber(botWeaponEnergyCost, 25);
    this.botWeaponEnergyRegenPerSecond = Math.max(0, Number(botWeaponEnergyRegenPerSecond) || 0);
    this.rewardConfig = rewardConfig && typeof rewardConfig === 'object' ? rewardConfig : DEFAULT_REWARDS;
    this.onPlayerReserveUsed = typeof onPlayerReserveUsed === 'function' ? onPlayerReserveUsed : () => {};
    this.botProfiles = normalizeArenaBotProfiles(botProfiles);
    this.maxBotCount = normalizeArenaMaxBots(maxBotCount);
    this.spawnPoints = Array.isArray(spawnPoints) ? spawnPoints.filter(point => point && typeof point.spawnKey === 'string' &&
      /^arena_\d{2}$/.test(point.spawnKey) && Number.isFinite(Number(point.x)) && Number.isFinite(Number(point.y))) : [];
    this.platforms = Array.isArray(platforms) ? platforms.filter(platform => Number.isFinite(Number(platform.x)) &&
      Number.isFinite(Number(platform.y)) && Number.isFinite(Number(platform.width)) && Number(platform.width) > 0 &&
      Number.isFinite(Number(platform.height)) && Number(platform.height) > 0).map(platform => ({ ...platform })) : [];
    const validRandomWeaponIds = Array.isArray(randomBotWeaponIds)
      ? randomBotWeaponIds.filter(id => id !== 'fist' && WEAPON_BY_ID.has(id))
      : WP.filter(weapon => weapon.id !== 'fist').map(weapon => weapon.id);
    this.randomBotWeaponIds = validRandomWeaponIds.length ? validRandomWeaponIds : WP.filter(weapon => weapon.id !== 'fist').map(weapon => weapon.id);
    this.playerLife = 1;
    this.healingReceipts = new Map();
    this.wave = 1;
    this.defeatedThisWave = new Set();
    this.playerFrags = 0;
    this.botFrags = 0;
    this.playerDeaths = 0;
    this.lifecycleEvents = [];
    const playerSpawn = this.chooseSpawnPoint();
    this.player = {
      hp: this.playerMaxHp,
      baseHp: this.playerMaxHp,
      reserveHp: 0,
      reserveItemKey: null,
      reserveHealAmount: 0,
      reserveCapacity: 0,
      reserveConsumedUnits: 0,
      maxHp: this.playerMaxHp,
      alive: true,
      lifecycle: 'spawning',
      x: playerSpawn ? Number(playerSpawn.x) : this.playerSpawnX,
      y: playerSpawn ? Number(playerSpawn.y) : this.groundY - PLAYER_SIZE / 2,
      respawnAt: null,
      spawnProtectionUntil: startedAt + this.spawnProtectionMs,
      spawnEffectStartedAt: startedAt,
      spawnKey: playerSpawn ? playerSpawn.spawnKey : null,
      healingEvent: null,
      groundSupport: 'ground'
    };
    this.lifecycleEvents.push({ type: 'spawn', entityId: 'solo-player', lifeId: 'solo-player-1', x: this.player.x, y: this.player.y, color: '#00ffff', at: startedAt });
    this.nextPlayerAttackAt = startedAt;
    this.nextBotAttackAt = startedAt;
    this.bots = [];
    this.spawnWave(startedAt, initialBotWeaponId);
  }

  chooseSpawnPoint(excluded = new Set()) {
    const candidates = this.spawnPoints.filter(point => !excluded.has(point.spawnKey));
    if (!candidates.length) return null;
    return candidates[Math.floor(randomValue(this.random) * candidates.length)];
  }

  createBot(index, wave, now, weaponId, spawnPoint, life = 1) {
    const weapon = getWeapon(weaponId);
    const botRandom = createBotRandom(`${this.seed}:${wave}:${index}:${life}`);
    const profile = chooseArenaBotProfile(this.botProfiles, botRandom);
    const spawnX = spawnPoint ? Number(spawnPoint.x) : this.botSpawnX;
    const spawnY = spawnPoint ? Number(spawnPoint.y) : this.groundY - PLAYER_SIZE / 2;
    const hatIds = HATS.map(hat => hat.id);
    const botId = `solo-wave-${wave}-bot-${index + 1}`;
    return {
      id: botId,
      life,
      x: spawnX,
      y: spawnY,
      vy: 0,
      jumpCount: 0,
      face: -1,
      hp: this.botMaxHp,
      maxHp: this.botMaxHp,
      alive: true,
      lifecycle: 'spawning',
      respawnAt: null,
      defeatedAt: null,
      spawnProtectionUntil: now + profile.spawnProtectionMs,
      spawnEffectStartedAt: now,
      spawnKey: spawnPoint ? spawnPoint.spawnKey : null,
      weaponId: weapon.id,
      hatId: randomItem(hatIds, botRandom),
      accessoryId: randomItem(ACCESSORY_IDS, botRandom),
      cosmeticEffects: [],
      profile,
      random: botRandom,
      randomStateSeed: `${this.seed}:${wave}:${index}:${life}`,
      direction: botRandom() < 0.5 ? -1 : 1,
      nextDecisionAt: now + profile.directionChangeIntervalMs * (0.7 + botRandom() * 0.6),
      idleUntil: 0,
      movementTargetX: null,
      platformTargetId: null,
      lastProgressX: spawnX,
      lastProgressY: spawnY,
      lastProgressAt: now,
      stuckSince: null,
      failedPlatformJumps: 0,
      groundSupport: 'ground',
      weaponEnergy: this.botWeaponEnergyMax,
      maxWeaponEnergy: this.botWeaponEnergyMax,
      lastEnergyUpdateAt: now,
      nextAttackAt: now,
      nextJumpAt: now + this.botJumpIntervalMs * (0.65 + botRandom() * 0.7),
      mode: profile.behaviorKey
    };
  }

  spawnWave(now, firstWeaponId = 'fist') {
    const availableSpawns = this.shuffledSpawnPoints().filter(point => point.spawnKey !== this.player.spawnKey);
    const count = Math.min(this.wave, this.maxBotCount, availableSpawns.length);
    if (!count) {
      this.bots = [];
      this.defeatedThisWave.clear();
      return;
    }
    const weaponIds = [getWeapon(firstWeaponId).id];
    for (let index = 1; index < count; index += 1) weaponIds.push(randomItem(this.randomBotWeaponIds, this.random));
    this.bots = weaponIds.map((weaponId, index) => {
      const spawnIndex = Math.floor(randomValue(this.random) * availableSpawns.length);
      const [spawnPoint] = availableSpawns.splice(spawnIndex, 1);
      return this.createBot(index, this.wave, now, weaponId, spawnPoint);
    });
    this.bots.forEach(bot => this.lifecycleEvents.push({ type: 'spawn', entityId: bot.id, lifeId: `${bot.id}-life-${bot.life}`, x: bot.x, y: bot.y, color: '#ff5a78', at: now }));
    this.defeatedThisWave.clear();
  }

  shuffledSpawnPoints() {
    const points = this.spawnPoints.slice();
    for (let index = points.length - 1; index > 0; index -= 1) {
      const target = Math.floor(randomValue(this.random) * (index + 1));
      [points[index], points[target]] = [points[target], points[index]];
    }
    return points;
  }

  setGroundY(groundY) {
    if (!Number.isFinite(groundY)) return;
    const previousGroundY = this.groundY;
    const difference = groundY - this.groundY;
    this.groundY = groundY;
    this.bots.forEach(bot => {
      if (bot.vy !== 0) return;
      if (bot.groundSupport === 'ground') {
        bot.y += difference;
        return;
      }
      const platform = this.platforms.find(item => item.id === bot.groundSupport);
      if (platform) {
        const previousTop = previousGroundY - Number(platform.y) - Number(platform.height);
        const nextTop = this.groundY - Number(platform.y) - Number(platform.height);
        bot.y += nextTop - previousTop;
      }
    });
    if (this.player.lifecycle === 'active' && this.player.groundSupport === 'ground') this.player.y += difference;
  }

  setPlatforms(platforms) {
    this.platforms = Array.isArray(platforms) ? platforms.filter(platform => Number.isFinite(Number(platform.x)) &&
      Number.isFinite(Number(platform.y)) && Number.isFinite(Number(platform.width)) && Number(platform.width) > 0 &&
      Number.isFinite(Number(platform.height)) && Number(platform.height) > 0).map(platform => ({ ...platform })) : [];
  }

  playerAttack(playerPosition, now = Date.now(), weaponId = 'fist') {
    const weapon = getWeapon(weaponId);
    const cooldownMs = this.playerAttackCooldownMs || weapon.cd * (1000 / 60);
    if (!this.player.alive || !playerPosition || !Number.isFinite(playerPosition.x) || !Number.isFinite(playerPosition.y) || now < this.nextPlayerAttackAt) {
      return { accepted: false, hit: false, botDefeated: false };
    }
    this.nextPlayerAttackAt = now + cooldownMs;
    const range = weapon.t === 'm' ? positiveNumber(weapon.r, this.attackRange) : this.worldWidth;
    const facing = Number(playerPosition.face) < 0 ? -1 : 1;
    const target = this.bots.filter(bot => bot.alive && now >= bot.spawnProtectionUntil)
      .filter(bot => Math.abs(bot.y - playerPosition.y) <= Math.max(this.attackRange, weapon.t === 'r' ? 100 : this.attackRange))
      .filter(bot => Math.abs(bot.x - playerPosition.x) <= range)
      .filter(bot => weapon.t !== 'r' || Math.sign(bot.x - playerPosition.x || facing) === facing)
      .sort((left, right) => Math.abs(left.x - playerPosition.x) - Math.abs(right.x - playerPosition.x))[0];
    if (!target) return {
      accepted: true,
      hit: false,
      botDefeated: false,
      targetX: playerPosition.x + facing * Math.min(range, 520),
      targetY: playerPosition.y
    };
    const damage = weaponId === 'fist' && this.playerDamage
      ? this.playerDamage
      : (weapon.t === 'm' ? weapon.d : weapon.d * Math.max(1, Number(weapon.n2) || 1));
    const targetX = target.x;
    const targetY = target.y;
    target.hp = Math.max(0, target.hp - damage);
    if (target.hp !== 0) return { accepted: true, hit: true, botDefeated: false, botId: target.id, damage, targetX, targetY };

    target.alive = false;
    target.lifecycle = 'defeated';
    target.defeatedAt = now;
    target.respawnAt = now + (this.respawnDelayOverride || target.profile.respawnDelayMs);
    target.defeatPosition = { x: target.x, y: target.y, color: '#ff5a78', eventId: `${target.id}-life-${target.life}-defeat`, at: now };
    this.lifecycleEvents.push({ type: 'defeat', entityId: target.id, lifeId: `${target.id}-life-${target.life}`, ...target.defeatPosition });
    this.playerFrags += 1;
    this.defeatedThisWave.add(target.id);
    const configuredReward = Number(this.rewardConfig[target.weaponId]);
    const rewardCoins = Number.isFinite(configuredReward) && configuredReward >= 0 ? configuredReward : DEFAULT_REWARDS[target.weaponId] || 10;
    if (this.defeatedThisWave.size >= this.bots.length) {
      this.wave += 1;
      this.spawnWave(now, 'fist');
    }
    return { accepted: true, hit: true, botDefeated: true, botId: target.id, rewardCoins, wave: this.wave, targetX, targetY };
  }

  updatePlayer(currentTime) {
    if (!this.player.alive && this.player.lifecycle === 'defeated' && Number.isFinite(this.player.defeatedAt) && currentTime - this.player.defeatedAt >= 500) {
      this.player.lifecycle = 'hidden';
    }
    if (this.player.alive || !Number.isFinite(this.player.respawnAt) || currentTime < this.player.respawnAt) return false;
    this.player.lifecycle = 'respawning';
    const spawnPoint = this.chooseAvailableSpawn(this.player.spawnKey);
    if (!spawnPoint) return false;
    this.playerLife += 1;
    this.player.hp = this.player.maxHp;
    this.player.baseHp = this.player.maxHp;
    this.player.reserveHp = 0;
    this.player.reserveItemKey = null;
    this.player.reserveHealAmount = 0;
    this.player.reserveCapacity = 0;
    this.player.reserveConsumedUnits = 0;
    this.player.alive = true;
    this.player.lifecycle = 'spawning';
    this.player.defeatedAt = null;
    this.player.x = Number(spawnPoint.x);
    this.player.y = Number(spawnPoint.y);
    this.player.spawnKey = spawnPoint.spawnKey;
    this.player.groundSupport = 'ground';
    this.player.respawnAt = null;
    this.player.spawnProtectionUntil = currentTime + this.spawnProtectionMs;
    this.player.spawnEffectStartedAt = currentTime;
    this.player.healingEvent = null;
    this.lifecycleEvents.push({ type: 'spawn', entityId: 'solo-player', lifeId: `solo-player-${this.playerLife}`, x: this.player.x, y: this.player.y, color: '#00ffff', at: currentTime });
    return true;
  }

  chooseAvailableSpawn(preferredKey) {
    const occupied = this.bots.filter(bot => bot.alive).map(bot => bot.spawnKey);
    const available = this.spawnPoints.filter(point => !occupied.includes(point.spawnKey));
    if (!available.length) return null;
    const preferred = available.find(point => point.spawnKey === preferredKey);
    const candidates = preferred && available.length > 1 ? available.filter(point => point.spawnKey !== preferredKey) : available;
    return candidates[Math.floor(randomValue(this.random) * candidates.length)];
  }

  setPlayerReserve(itemKey, quantity, healAmount) {
    if (itemKey === null) {
      this.player.hp = this.player.baseHp;
      this.player.reserveHp = 0;
      this.player.reserveItemKey = null;
      this.player.reserveHealAmount = 0;
      this.player.reserveCapacity = 0;
      this.player.reserveConsumedUnits = 0;
      return this.getPlayerState();
    }
    const count = Number(quantity);
    const amount = Number(healAmount);
    if (typeof itemKey !== 'string' || !Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(amount) || amount < 1) return null;
    this.player.reserveItemKey = itemKey;
    this.player.reserveHealAmount = amount;
    this.player.reserveCapacity = count * amount;
    this.player.reserveHp = this.player.reserveCapacity;
    this.player.reserveConsumedUnits = 0;
    this.player.hp = this.player.baseHp + this.player.reserveHp;
    return this.getPlayerState();
  }

  damagePlayer(amount) {
    let remaining = Math.max(0, Number(amount) || 0);
    const absorbed = Math.min(this.player.reserveHp, remaining);
    this.player.reserveHp -= absorbed;
    remaining -= absorbed;
    this.player.baseHp = Math.max(0, this.player.baseHp - remaining);
    this.player.hp = this.player.baseHp + this.player.reserveHp;
    if (absorbed > 0 && this.player.reserveItemKey && this.player.reserveHealAmount > 0) {
      const consumed = Math.min(Math.ceil(this.player.reserveCapacity / this.player.reserveHealAmount),
        Math.ceil((this.player.reserveCapacity - this.player.reserveHp) / this.player.reserveHealAmount)) - this.player.reserveConsumedUnits;
      if (consumed > 0) {
        this.player.reserveConsumedUnits += consumed;
        this.onPlayerReserveUsed({ itemKey: this.player.reserveItemKey, quantity: consumed });
      }
    }
    if (this.player.reserveHp <= 0) {
      this.player.reserveHp = 0;
      this.player.reserveItemKey = null;
      this.player.reserveHealAmount = 0;
      this.player.reserveCapacity = 0;
      this.player.reserveConsumedUnits = 0;
    }
    return this.player.hp;
  }

  chooseMovement(bot, playerPosition, currentTime) {
    if (currentTime < bot.nextDecisionAt) return;
    const profile = bot.profile;
    const random = bot.random;
    const playerX = Number.isFinite(playerPosition && playerPosition.x) ? playerPosition.x : bot.x;
    const movementOptions = ['wander', 'idle', 'pursue', 'relocate'];
    const profileKey = profile.behaviorKey;
    let behavior = profileKey;
    if (profileKey === 'unpredictable') behavior = randomItem(movementOptions, random);
    bot.nextDecisionAt = currentTime + profile.directionChangeIntervalMs * (0.7 + random() * 0.6);
    bot.platformTargetId = null;

    if ((behavior === 'aggressive' && random() >= profile.wanderProbability) || behavior === 'pursue') {
      bot.mode = 'pursue';
      bot.movementTargetX = playerX;
      bot.direction = Math.sign(playerX - bot.x) || bot.direction;
    } else if ((behavior === 'explorer' || profileKey === 'unpredictable') && random() < profile.platformUsage) {
      const platforms = this.platforms.filter(platform => {
        const top = this.groundY - Number(platform.y) - Number(platform.height);
        return top < bot.y - PLAYER_SIZE && bot.y - top < 125 && Math.abs(Number(platform.x) + Number(platform.width) / 2 - bot.x) < 420;
      });
      if (platforms.length) {
        const platform = platforms[Math.floor(random() * platforms.length)];
        bot.mode = 'explore';
        bot.platformTargetId = platform.id;
        bot.movementTargetX = Number(platform.x) + Number(platform.width) / 2;
        bot.movementTargetY = this.groundY - Number(platform.y) - Number(platform.height);
      } else {
        bot.mode = 'wander';
        bot.direction = random() < 0.5 ? -1 : 1;
        bot.movementTargetX = clamp(bot.x + bot.direction * (80 + random() * 180), PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
      }
    } else if ((behavior === 'defensive' || behavior === 'relocate') && Math.abs(playerX - bot.x) < 220) {
      bot.mode = 'relocate';
      bot.direction = playerX < bot.x ? 1 : -1;
      bot.movementTargetX = clamp(bot.x + bot.direction * (100 + random() * 120), PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
    } else if (behavior === 'idle' || profileKey === 'passive' && random() < profile.wanderProbability * 0.45) {
      bot.mode = random() < 0.3 ? 'idle' : 'wander';
      bot.idleUntil = bot.mode === 'idle' ? currentTime + profile.idleDurationMs * (0.6 + random() * 0.8) : 0;
      bot.direction = random() < 0.5 ? -1 : 1;
      bot.movementTargetX = clamp(bot.x + bot.direction * (50 + random() * 160), PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
    } else if (behavior === 'wander' || behavior === 'passive' || profileKey === 'passive') {
      bot.mode = random() < 0.3 ? 'idle' : 'wander';
      bot.idleUntil = bot.mode === 'idle' ? currentTime + profile.idleDurationMs * (0.6 + random() * 0.8) : 0;
      bot.direction = random() < 0.5 ? -1 : 1;
      bot.movementTargetX = clamp(bot.x + bot.direction * (50 + random() * 160), PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
    } else if (profileKey === 'aggressive' && random() < profile.wanderProbability) {
      bot.mode = 'wander';
      bot.direction = random() < 0.5 ? -1 : 1;
      bot.movementTargetX = clamp(bot.x + bot.direction * (60 + random() * 140), PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
    } else if (behavior === 'defensive') {
      bot.mode = 'wander';
      bot.direction = random() < 0.5 ? -1 : 1;
      bot.movementTargetX = clamp(bot.x + bot.direction * (100 + random() * 100), PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
    } else {
      bot.mode = 'pursue';
      bot.movementTargetX = playerX;
      bot.direction = Math.sign(playerX - bot.x) || bot.direction;
    }
  }

  applyBotPlatforms(bot, previousFeet) {
    let landed = null;
    const feet = bot.y + PLAYER_SIZE / 2;
    this.platforms.forEach(platform => {
      const top = this.groundY - Number(platform.y) - Number(platform.height);
      const left = Number(platform.x);
      const right = left + Number(platform.width);
      if (bot.x + PLAYER_SIZE / 2 <= left || bot.x - PLAYER_SIZE / 2 >= right) return;
      if (bot.vy >= 0 && feet >= top && previousFeet <= top + 2) landed = { id: platform.id, top };
    });
    if (landed) {
      bot.y = landed.top - PLAYER_SIZE / 2;
      bot.vy = 0;
      bot.jumpCount = 0;
      bot.groundSupport = landed.id || 'platform';
      bot.failedPlatformJumps = 0;
      if (bot.platformTargetId === landed.id) bot.platformTargetId = null;
      return true;
    }
    const groundTop = this.groundY - PLAYER_SIZE / 2;
    if (bot.vy >= 0 && bot.y >= groundTop) {
      bot.y = groundTop;
      bot.vy = 0;
      bot.jumpCount = 0;
      bot.groundSupport = 'ground';
      return true;
    }
    return false;
  }

  separateBots() {
    const active = this.bots.filter(bot => bot.alive && bot.profile.separationEnabled);
    for (let first = 0; first < active.length; first += 1) {
      for (let second = first + 1; second < active.length; second += 1) {
        const left = active[first];
        const right = active[second];
        if (Math.abs(left.y - right.y) > 24) continue;
        const difference = right.x - left.x;
        const distance = Math.abs(difference);
        if (distance >= BOT_SEPARATION) continue;
        const push = Math.min((BOT_SEPARATION - distance) * 0.45, 3);
        const sign = difference === 0 ? (left.random() < 0.5 ? -1 : 1) : Math.sign(difference);
        left.x = clamp(left.x - sign * push, PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
        right.x = clamp(right.x + sign * push, PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
      }
    }
  }

  updateBot(bot, playerPosition, currentTime, delta) {
    if (!bot.alive) {
      if (bot.lifecycle === 'defeated' && Number.isFinite(bot.defeatedAt) && currentTime - bot.defeatedAt >= 500) bot.lifecycle = 'hidden';
      if (Number.isFinite(bot.respawnAt) && currentTime >= bot.respawnAt) {
        bot.lifecycle = 'respawning';
        const point = this.chooseAvailableSpawn(bot.spawnKey);
        if (!point) {
          bot.respawnAt = currentTime + 250;
          return { botRespawned: false, playerHit: false, botAttackMissed: false };
        }
        const index = this.bots.indexOf(bot);
        const life = bot.life + 1;
        const hatId = bot.hatId;
        const accessoryId = bot.accessoryId;
        const respawned = this.createBot(index, this.wave, currentTime, bot.weaponId, point, life);
        Object.assign(bot, respawned, { hatId: hatId, accessoryId: accessoryId });
        return { botRespawned: true, playerHit: false, botAttackMissed: false };
      }
      return { botRespawned: false, playerHit: false, botAttackMissed: false };
    }

    if (bot.lifecycle === 'spawning' && currentTime - bot.spawnEffectStartedAt >= 600) bot.lifecycle = 'active';

    const elapsedMs = Math.max(0, currentTime - bot.lastEnergyUpdateAt);
    bot.weaponEnergy = Math.min(bot.maxWeaponEnergy, bot.weaponEnergy + elapsedMs * this.botWeaponEnergyRegenPerSecond / 1000);
    bot.lastEnergyUpdateAt = currentTime;
    let playerHit = false;
    let botAttackMissed = false;
    if (!playerPosition || !Number.isFinite(playerPosition.x) || !Number.isFinite(playerPosition.y)) return { botRespawned: false, playerHit, botAttackMissed };

    const difference = playerPosition.x - bot.x;
    const distance = Math.abs(difference);
    const weapon = getWeapon(bot.weaponId);
    const attackReach = attackRange(weapon);
    const hasEnergy = bot.weaponEnergy >= this.botWeaponEnergyCost;
    const retreat = !hasEnergy;
    this.chooseMovement(bot, playerPosition, currentTime);
    if (retreat) {
      bot.mode = 'retreat';
      bot.movementTargetX = clamp(bot.x - Math.sign(difference || bot.face) * 180, PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
    } else if (bot.mode === 'pursue' && distance <= Math.min(attackReach * 0.7, this.attackRange)) {
      bot.mode = 'attack';
    }
    bot.face = difference < 0 ? -1 : 1;

    const previousFeet = bot.y + PLAYER_SIZE / 2;
    const wasGrounded = bot.vy === 0;
    const targetX = Number.isFinite(bot.movementTargetX) ? bot.movementTargetX : playerPosition.x;
    const targetDirection = Math.sign(targetX - bot.x);
    const shouldMove = bot.mode !== 'idle' || currentTime >= bot.idleUntil;
    if (shouldMove && targetDirection) {
      const speed = Number(bot.profile.movementSpeed) || this.botSpeed;
      bot.x = clamp(bot.x + targetDirection * Math.min(Math.abs(targetX - bot.x), speed * delta), PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
    }

    const targetPlatform = this.platforms.find(platform => platform.id === bot.platformTargetId);
    const targetTop = targetPlatform ? this.groundY - Number(targetPlatform.y) - Number(targetPlatform.height) : null;
    const needsPlatformJump = targetPlatform && targetTop < bot.y - PLAYER_SIZE && Math.abs(targetX - bot.x) < 70;
    const jumpProbability = Number(bot.profile.jumpProbability);
    const jumpDue = currentTime >= bot.nextJumpAt;
    const grounded = wasGrounded && Boolean(bot.groundSupport);
    if (grounded && jumpDue && (needsPlatformJump || bot.random() < jumpProbability)) {
      bot.vy = JUMP_VELOCITY * (0.8 + bot.random() * 0.4);
      bot.jumpCount = 1;
      bot.groundSupport = null;
      bot.nextJumpAt = currentTime + Number(bot.profile.directionChangeIntervalMs) * (0.5 + bot.random());
    } else if (!grounded && needsPlatformJump && bot.profile.doubleJumpEnabled && bot.jumpCount < 2 && bot.vy > -1) {
      bot.vy = JUMP_VELOCITY * 0.9;
      bot.jumpCount += 1;
      bot.nextJumpAt = currentTime + 700;
    } else if (jumpDue) {
      bot.nextJumpAt = currentTime + Number(bot.profile.directionChangeIntervalMs) * (0.5 + bot.random());
    }

    bot.vy += GRAVITY * delta * 60;
    bot.y += bot.vy * delta * 60;
    const landed = this.applyBotPlatforms(bot, previousFeet);

    if (currentTime - bot.lastProgressAt >= 1500) {
      const horizontalProgress = Math.abs(bot.x - bot.lastProgressX);
      const blockedByPlatform = bot.platformTargetId && Number.isFinite(bot.movementTargetY) && bot.y > bot.movementTargetY + PLAYER_SIZE;
      const progress = horizontalProgress + (blockedByPlatform ? 0 : Math.abs(bot.y - bot.lastProgressY));
      if ((progress < 10 || blockedByPlatform && horizontalProgress < 10) && bot.mode !== 'idle') {
        bot.failedPlatformJumps += 1;
        bot.platformTargetId = null;
        bot.movementTargetX = clamp(bot.x + (bot.random() < 0.5 ? -1 : 1) * (80 + bot.random() * 100), PLAYER_SIZE / 2, this.worldWidth - PLAYER_SIZE / 2);
        bot.mode = 'wander';
        bot.nextDecisionAt = currentTime + Number(bot.profile.directionChangeIntervalMs);
        if (bot.failedPlatformJumps >= 2 && !landed) bot.nextJumpAt = currentTime + 1200;
      }
      bot.lastProgressX = bot.x;
      bot.lastProgressY = bot.y;
      bot.lastProgressAt = currentTime;
    }

    const nextDifference = playerPosition.x - bot.x;
    const nextDistance = Math.abs(nextDifference);
    const isInRange = nextDistance <= attackReach && Math.abs(bot.y - playerPosition.y) <= (weapon.t === 'r' ? 100 : this.attackRange);
    if (this.player.alive && !retreat && isInRange && currentTime >= bot.nextAttackAt && currentTime >= this.player.spawnProtectionUntil) {
      bot.nextAttackAt = currentTime + this.botAttackCooldownMs;
      bot.weaponEnergy = Math.max(0, bot.weaponEnergy - this.botWeaponEnergyCost);
      if (bot.random() < 0.3) botAttackMissed = true;
      else {
        playerHit = true;
        const damage = this.botDamage || weapon.d;
        this.damagePlayer(damage);
        this.player.healingEvent = null;
        if (this.player.hp === 0) {
          this.player.alive = false;
          this.player.lifecycle = 'defeated';
          this.player.defeatedAt = currentTime;
          this.player.respawnAt = currentTime + this.respawnDelayMs;
          this.playerDeaths += 1;
          this.botFrags += 1;
          this.lifecycleEvents.push({ type: 'defeat', entityId: 'solo-player', lifeId: `solo-player-${this.playerLife}`, x: this.player.x, y: this.player.y, color: '#00ffff', eventId: `solo-player-${this.playerLife}-defeat`, at: currentTime });
        }
      }
    }
    if (nextDistance < attackReach) bot.mode = retreat ? 'retreat' : 'attack';
    return { botRespawned: false, playerHit, botAttackMissed, playerHitBy: playerHit ? { botId: bot.id, weaponId: bot.weaponId } : null };
  }

  getBotSpawnX(bot) {
    const point = this.spawnPoints.find(spawn => spawn.spawnKey === bot.spawnKey);
    return point ? Number(point.x) : bot.x;
  }

  update(playerPosition, now = Date.now(), deltaSeconds = 1 / 60) {
    const currentTime = Number.isFinite(now) ? now : Date.now();
    const delta = Number.isFinite(deltaSeconds) ? clamp(deltaSeconds, 0, 0.1) : 1 / 60;
    if (this.player.lifecycle === 'spawning' && currentTime - this.player.spawnEffectStartedAt >= 600) this.player.lifecycle = 'active';
    const playerRespawned = this.updatePlayer(currentTime);
    let botRespawned = false;
    let playerHit = false;
    let botAttackMissed = false;
    let playerHitBy = null;
    if (this.player.alive && playerPosition && Number.isFinite(playerPosition.x) && Number.isFinite(playerPosition.y)) {
      this.player.x = playerPosition.x;
      this.player.y = playerPosition.y;
    }
    this.bots.forEach(bot => {
      const result = this.updateBot(bot, playerPosition, currentTime, delta);
      botRespawned = botRespawned || result.botRespawned;
      playerHit = playerHit || result.playerHit;
      botAttackMissed = botAttackMissed || result.botAttackMissed;
      if (result.playerHitBy) playerHitBy = result.playerHitBy;
    });
    this.separateBots();
    const events = this.lifecycleEvents.splice(0, this.lifecycleEvents.length);
    return { playerRespawned, botRespawned, playerHit, botAttackMissed, playerHitBy, player: this.getPlayerState(), bot: this.getBotState(), bots: this.getBotsState(), wave: this.wave, events, scoreboard: this.getScoreboard() };
  }

  getPlayerState() {
    return { ...this.player, lifeId: `solo-player-${this.playerLife}` };
  }

  healPlayer(amount, eventId, itemKey, now = Date.now()) {
    if (typeof eventId !== 'string' || this.healingReceipts.has(eventId)) {
      return this.healingReceipts.get(eventId) || { error: 'Healing event is invalid.' };
    }
    if (!this.player.alive || this.player.hp <= 0) return { error: 'Defeated players cannot heal.' };
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000 || typeof itemKey !== 'string') return { error: 'Healing item is invalid.' };
    if (this.player.maxHp - this.player.hp < amount) return { error: 'Not enough missing health for this item.' };
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + amount);
    this.player.healingEvent = { eventId, itemKey, hp: this.player.hp, maxHp: this.player.maxHp, healedAmount: amount, startedAt: now, expiresAt: now + 900 };
    const result = { eventId, hp: this.player.hp, maxHp: this.player.maxHp, healedAmount: amount, lifeId: `solo-player-${this.playerLife}`, healingEvent: { ...this.player.healingEvent } };
    this.healingReceipts.set(eventId, result);
    while (this.healingReceipts.size > 64) this.healingReceipts.delete(this.healingReceipts.keys().next().value);
    return result;
  }

  getBotsState() {
    return this.bots.map(bot => ({ ...bot, lifeId: `${bot.id}-life-${bot.life}` }));
  }

  getBotState() {
    return this.getBotsState()[0] || null;
  }

  addBotCosmeticEffect(botId, effect) {
    const bot = this.bots.find(item => item.id === botId && item.alive);
    const allowed = ['energy_mark', 'frost_overlay', 'electric_overlay', 'cosmic_overlay', 'impact_flash', 'pixel_marks'];
    if (!bot || !effect || !allowed.includes(effect.effectKey) || !Number.isFinite(effect.startedAt) ||
      !Number.isFinite(effect.expiresAt) || effect.expiresAt <= effect.startedAt) return false;
    bot.cosmeticEffects = (Array.isArray(bot.cosmeticEffects) ? bot.cosmeticEffects : [])
      .filter(existing => existing.expiresAt > effect.startedAt && existing.eventId !== effect.eventId)
      .concat({ ...effect }).slice(-8);
    return true;
  }

  getScoreboard() {
    return {
      wave: this.wave,
      botsAlive: this.bots.filter(bot => bot.alive).length,
      botsTotal: this.bots.length,
      playerFrags: this.playerFrags,
      botFrags: this.botFrags,
      playerDeaths: this.playerDeaths,
      kdRatio: this.playerDeaths ? this.playerFrags / this.playerDeaths : null
    };
  }
}