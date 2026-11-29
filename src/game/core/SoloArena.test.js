import SoloArena from './SoloArena';
import { HATS } from '../data/hats';
import { DEFAULT_ARENA_BOT_PROFILES } from './ArenaBotProfiles';

const SPAWN_POINTS = Array.from({ length: 8 }, (_, index) => ({
  spawnKey: `arena_${String(index + 1).padStart(2, '0')}`,
  x: index === 0 || index === 7 ? 100 : 125,
  y: 190
}));
const TEST_PROFILES = DEFAULT_ARENA_BOT_PROFILES.map(profile => ({
  ...profile,
  enabled: profile.profileKey === 'aggressive',
  spawnWeight: profile.profileKey === 'aggressive' ? 1 : 0,
  spawnProtectionMs: 0
}));

function createArena(overrides = {}) {
  return new SoloArena({
    playerSpawnX: 100,
    botSpawnX: 125,
    worldWidth: 500,
    groundY: 200,
    now: 0,
    spawnProtectionMs: 0,
    spawnPoints: SPAWN_POINTS,
    botProfiles: TEST_PROFILES,
    random: () => 0.99,
    ...overrides
  });
}

test('creates a pursuing arena opponent with the fist weapon and attacks within range', () => {
  const arena = createArena({ playerMaxHp: 20, botDamage: 10, botAttackCooldownMs: 500 });

  expect(arena.getBotState()).toEqual(expect.objectContaining({ weaponId: 'fist', alive: true, hp: 100 }));
  expect(arena.getPlayerState().lifecycle).toBe('spawning');
  const state = arena.update({ x: 100, y: 190 }, 0, 1 / 60);
  expect(state.player.hp).toBe(10);
  expect(state.playerHitBy).toEqual({ botId: state.bot.id, weaponId: 'fist' });
  expect(state.bot.x).toBeLessThan(125);
  expect(state.bot.face).toBe(-1);
});

test('bot profiles control respawn and protection timing at every spawn', () => {
  const profiles = DEFAULT_ARENA_BOT_PROFILES.map(profile => ({
    ...profile,
    enabled: profile.profileKey === 'explorer',
    spawnWeight: profile.profileKey === 'explorer' ? 1 : 0,
    respawnDelayMs: 200,
    spawnProtectionMs: 321
  }));
  const arena = createArena({
    botProfiles: profiles,
    botMaxHp: 1,
    playerDamage: 100,
    playerAttackCooldownMs: 1
  });
  arena.wave = 2;
  arena.spawnWave(0);
  arena.bots.forEach(bot => { bot.spawnProtectionUntil = 0; });
  const defeated = arena.playerAttack({ x: 100, y: 190 }, 1, 'fist');

  expect(defeated.botDefeated).toBe(true);
  expect(arena.bots.find(bot => bot.id === defeated.botId).respawnAt).toBe(201);
  const respawn = arena.update({ x: 100, y: 190 }, 201);

  expect(respawn.botRespawned).toBe(true);
  expect(respawn.bots.find(bot => bot.id === defeated.botId)).toEqual(expect.objectContaining({ hp: 1, spawnProtectionUntil: 522, lifecycle: 'spawning' }));
});

test('player attacks respect cooldown and advance to the next wave', () => {
  const arena = createArena({ botMaxHp: 25, playerDamage: 25, respawnDelayMs: 1000, spawnProtectionMs: 300 });

  expect(arena.playerAttack({ x: 100, y: 190 }, 300)).toEqual(expect.objectContaining({ accepted: true, hit: true, botDefeated: true, rewardCoins: 10 }));
  expect(arena.getBotsState().map(bot => bot.weaponId)).toEqual(['fist', 'death']);
  expect(arena.playerAttack({ x: 100, y: 190 }, 400)).toEqual({ accepted: false, hit: false, botDefeated: false });
  expect(arena.update({ x: 100, y: 190 }, 1299).bots.every(bot => bot.alive)).toBe(true);
});

test('player is knocked out by the bot and respawns with temporary protection', () => {
  const arena = createArena({ now: -400, playerMaxHp: 10, botDamage: 10, botAttackCooldownMs: 500, respawnDelayMs: 1000, spawnProtectionMs: 400 });

  const knockedOut = arena.update({ x: 100, y: 190 }, 0);
  expect(knockedOut.player).toEqual(expect.objectContaining({ alive: false, hp: 0, respawnAt: 1000 }));
  expect(arena.update({ x: 100, y: 190 }, 999).player.alive).toBe(false);

  const respawn = arena.update({ x: 100, y: 190 }, 1000);
  expect(respawn.player).toEqual(expect.objectContaining({ alive: true, hp: 10, respawnAt: null, spawnProtectionUntil: 1400, lifeId: 'solo-player-2' }));
  expect(respawn.playerRespawned).toBe(true);
});

test('player attacks use the equipped weapon damage and reach', () => {
  const arena = createArena({ botMaxHp: 100, playerAttackCooldownMs: 1 });

  expect(arena.playerAttack({ x: 100, y: 190 }, 1, 'sword')).toEqual(expect.objectContaining({ accepted: true, hit: true, botDefeated: false }));
  expect(arena.getBotState().hp).toBe(80);
  expect(arena.playerAttack({ x: 100, y: 190 }, 2, 'ray')).toEqual(expect.objectContaining({ accepted: true, hit: true }));
  expect(arena.getBotState().hp).toBe(66);
});

test('solo bot cosmetic hit feedback accepts only known short-lived effects', () => {
  const arena = createArena();
  const bot = arena.bots[0];
  const effect = { eventId: 'hit-1', effectKey: 'frost_overlay', startedAt: 100, expiresAt: 500 };

  expect(arena.addBotCosmeticEffect(bot.id, effect)).toBe(true);
  expect(bot.cosmeticEffects).toContainEqual(effect);
  expect(arena.addBotCosmeticEffect(bot.id, { ...effect, effectKey: 'realistic-injury' })).toBe(false);
});

test('bot attacks miss 30 percent of the time', () => {
  const arena = createArena({ random: () => 0.1, playerMaxHp: 100, botAttackCooldownMs: 1 });
  arena.bots[0].random = () => 0.1;

  const missed = arena.update({ x: 100, y: 190 }, 1);
  expect(missed.player.hp).toBe(100);
  expect(missed.playerHit).toBe(false);
});

test('the 30 percent miss boundary is inclusive only below the threshold', () => {
  const createWithAttackRoll = attackRoll => {
    const arena = createArena({ playerMaxHp: 100, botAttackCooldownMs: 1 });
    arena.bots[0].random = () => attackRoll;
    return arena;
  };

  const missed = createWithAttackRoll(0.299).update({ x: 100, y: 190 }, 1);
  const hit = createWithAttackRoll(0.3).update({ x: 100, y: 190 }, 1);
  expect(missed.player.hp).toBe(100);
  expect(hit.player.hp).toBe(92);
});

test('bots jump at imperfect intervals and retreat while their weapon energy is empty', () => {
  const arena = createArena({
    random: () => 0,
    initialBotWeaponId: 'ray',
    botAttackCooldownMs: 1,
    botJumpIntervalMs: 1,
    botWeaponEnergyMax: 10,
    botWeaponEnergyCost: 10,
    botWeaponEnergyRegenPerSecond: 5
  });
  arena.bots[0].random = () => 0;
  arena.bots[0].nextJumpAt = 0;
  const startingX = arena.getBotState().x;

  const firstAttack = arena.update({ x: 100, y: 190 }, 1);
  expect(firstAttack.bot.weaponEnergy).toBe(0);
  expect(firstAttack.bot.y).toBeLessThan(190);

  const retreat = arena.update({ x: 100, y: 190 }, 101);
  expect(Math.abs(retreat.bot.x - firstAttack.bot.x)).toBeGreaterThan(0);
  expect(retreat.bot.mode).toBe('retreat');

  const regenerated = arena.update({ x: retreat.bot.x - 20, y: 190 }, 2100);
  expect(regenerated.bot.weaponEnergy).toBe(0);
  expect(regenerated.bot.mode).toBe('attack');
});

test('cleared waves add one bot, preserve each bot loadout on respawn, and expose configurable rewards', () => {
  const arena = createArena({
    botMaxHp: 10,
    randomBotWeaponIds: ['sword'],
    playerAttackCooldownMs: 1,
    respawnDelayMs: 10,
    rewardConfig: { fist: 10, sword: 11 }
  });
  const firstKill = arena.playerAttack({ x: 125, y: 190 }, 1, 'sword');
  expect(firstKill).toEqual(expect.objectContaining({ botDefeated: true, rewardCoins: 10 }));
  expect(arena.getBotsState().map(bot => bot.weaponId)).toEqual(['fist', 'sword']);
  arena.getBotsState().forEach(bot => {
    expect(HATS.some(hat => hat.id === bot.hatId)).toBe(true);
    expect(['none', 'duck_beak']).toContain(bot.accessoryId);
  });

  const waveTwoFist = arena.getBotsState().find(bot => bot.weaponId === 'fist');
  const fistHatId = waveTwoFist.hatId;
  const fistAccessoryId = waveTwoFist.accessoryId;
  arena.playerAttack({ x: waveTwoFist.x, y: waveTwoFist.y }, 2, 'sword');
  expect(arena.getBotsState().find(bot => bot.weaponId === 'fist')).toEqual(expect.objectContaining({ alive: false, hatId: fistHatId, accessoryId: fistAccessoryId }));
  arena.update({ x: 125, y: 190 }, 12);
  expect(arena.getBotsState().find(bot => bot.weaponId === 'fist')).toEqual(expect.objectContaining({ alive: true, hatId: fistHatId, accessoryId: fistAccessoryId }));

  const waveTwoSword = arena.getBotsState().find(bot => bot.weaponId === 'sword');
  const swordKill = arena.playerAttack({ x: waveTwoSword.x, y: waveTwoSword.y }, 20, 'sword');
  expect(swordKill).toEqual(expect.objectContaining({ botDefeated: true, rewardCoins: 11 }));
  expect(arena.getBotsState().map(bot => bot.weaponId)).toEqual(['fist', 'sword', 'sword']);
});

test('spawns the player and simultaneous bots at distinct configured arena markers', () => {
  const arena = createArena({ maxBotCount: 8 });
  arena.wave = 20;
  arena.spawnWave(10);
  const occupiedKeys = [arena.player.spawnKey, ...arena.bots.map(bot => bot.spawnKey)];

  expect(arena.bots.length).toBeLessThanOrEqual(8);
  expect(new Set(occupiedKeys).size).toBe(occupiedKeys.length);
  expect(occupiedKeys.every(key => SPAWN_POINTS.some(point => point.spawnKey === key))).toBe(true);
});

test('respects the configured simultaneous bot cap even when later waves grow', () => {
  const arena = createArena({ maxBotCount: 3 });
  arena.wave = 20;
  arena.spawnWave(10);

  expect(arena.bots).toHaveLength(3);
  expect(arena.bots.every(bot => bot.profile.profileKey === 'aggressive')).toBe(true);
});

test('does not silently create an opponent when arena spawn markers are missing', () => {
  const arena = createArena({ spawnPoints: [] });

  expect(arena.getBotsState()).toEqual([]);
});

test('profile speed, wandering, and platform landing update bot state independently of player movement', () => {
  const profiles = DEFAULT_ARENA_BOT_PROFILES.map(profile => ({ ...profile, enabled: profile.profileKey === 'explorer', spawnWeight: profile.profileKey === 'explorer' ? 1 : 0 }));
  const arena = createArena({
    botProfiles: profiles,
    platforms: [{ id: 'upper-platform', x: 150, y: 100, width: 60, height: 10 }],
    random: () => 0
  });
  const bot = arena.bots[0];
  bot.nextDecisionAt = 0;
  bot.nextJumpAt = 0;
  bot.random = () => 0.5;
  let landedOnPlatform = false;
  for (let frame = 0; frame < 180; frame += 1) {
    const state = arena.update({ x: 100, y: 190 }, frame * 16.7, 1 / 60);
    landedOnPlatform = landedOnPlatform || state.bots[0].groundSupport === 'upper-platform';
  }

  expect(bot.profile.profileKey).toBe('explorer');
  expect(landedOnPlatform).toBe(true);
});

test('Explorer bots use a second mid-air jump and reset their jump state after landing', () => {
  const profiles = DEFAULT_ARENA_BOT_PROFILES.map(profile => ({
    ...profile,
    enabled: profile.profileKey === 'explorer',
    spawnWeight: profile.profileKey === 'explorer' ? 1 : 0
  }));
  const arena = createArena({
    botProfiles: profiles,
    platforms: [{ id: 'raised', x: 100, y: 100, width: 100, height: 10 }]
  });
  const bot = arena.bots[0];
  bot.platformTargetId = 'raised';
  bot.movementTargetX = bot.x;
  bot.movementTargetY = 90;
  bot.vy = 0;
  bot.jumpCount = 1;
  bot.groundSupport = null;
  bot.nextDecisionAt = 100000;
  bot.nextJumpAt = 0;
  bot.random = () => 0.5;

  arena.update({ x: 100, y: 190 }, 1, 1 / 60);
  expect(bot.jumpCount).toBe(2);

  bot.x = 150;
  bot.y = 90;
  bot.vy = 1;
  arena.applyBotPlatforms(bot, 80);
  expect(bot.groundSupport).toBe('raised');
  expect(bot.jumpCount).toBe(0);
});

test('all five enabled profiles produce their configured movement styles and Unpredictable varies', () => {
  const platform = { id: 'explore-platform', x: 150, y: 100, width: 60, height: 10 };
  const movementFor = (profileKey, randomValue) => {
    const profiles = DEFAULT_ARENA_BOT_PROFILES.map(profile => ({
      ...profile,
      enabled: profile.profileKey === profileKey,
      spawnWeight: profile.profileKey === profileKey ? 1 : 0
    }));
    const arena = createArena({ botProfiles: profiles, platforms: [platform] });
    const bot = arena.bots[0];
    bot.nextDecisionAt = 0;
    bot.random = () => randomValue;
    arena.chooseMovement(bot, { x: 200, y: 190 }, 0);
    return bot.mode;
  };
  const unpredictableStates = new Set([0.1, 0.4, 0.7, 0.9].map(value => movementFor('unpredictable', value)));

  expect(movementFor('aggressive', 0.9)).toBe('pursue');
  expect(movementFor('passive', 0.9)).toBe('wander');
  expect(movementFor('explorer', 0.5)).toBe('explore');
  expect(movementFor('defensive', 0.9)).toBe('relocate');
  expect(unpredictableStates.size).toBeGreaterThanOrEqual(3);
});

test('bots pass through platform sides but recover from stationary jumps below an unreachable platform', () => {
  const sideArena = createArena({ platforms: [{ id: 'side-platform', x: 150, y: 100, width: 80, height: 10 }] });
  const sideBot = sideArena.bots[0];
  sideBot.x = 120;
  sideBot.y = 100;
  sideBot.vy = 0;
  sideBot.groundSupport = 'ground';
  sideBot.nextDecisionAt = 100000;
  sideBot.nextJumpAt = 100000;
  sideBot.movementTargetX = 190;
  for (let frame = 1; frame <= 30; frame += 1) sideArena.update({ x: 190, y: 100 }, frame * 16.7, 1 / 60);

  expect(sideBot.x).toBeGreaterThan(150);
  expect(sideBot.groundSupport).not.toBe('side-platform');

  const profiles = DEFAULT_ARENA_BOT_PROFILES.map(profile => ({
    ...profile,
    enabled: profile.profileKey === 'explorer',
    spawnWeight: profile.profileKey === 'explorer' ? 1 : 0,
    jumpProbability: 1
  }));
  const stuckArena = createArena({
    botProfiles: profiles,
    platforms: [{ id: 'unreachable', x: 75, y: 140, width: 100, height: 10 }]
  });
  const stuckBot = stuckArena.bots[0];
  stuckBot.platformTargetId = 'unreachable';
  stuckBot.movementTargetX = stuckBot.x;
  stuckBot.movementTargetY = 50;
  stuckBot.nextDecisionAt = 100000;
  stuckBot.nextJumpAt = 0;
  stuckBot.random = () => 0.5;
  for (let frame = 0; frame < 210; frame += 1) stuckArena.update({ x: 400, y: 190 }, frame * 16.7, 1 / 60);

  expect(stuckBot.failedPlatformJumps).toBeGreaterThan(0);
  expect(stuckBot.platformTargetId).toBeNull();
});

test('three bots use independent timing and soft separation without hard collision locking', () => {
  const arena = createArena();
  arena.wave = 3;
  arena.spawnWave(0);
  arena.bots.forEach(bot => { bot.x = 200; bot.y = 190; bot.vy = 0; bot.groundSupport = 'ground'; });
  expect(new Set(arena.bots.map(bot => bot.randomStateSeed)).size).toBe(3);
  expect(new Set(arena.bots.map(bot => bot.nextDecisionAt)).size).toBeGreaterThan(1);

  for (let frame = 0; frame < 60; frame += 1) arena.update({ x: 100, y: 190 }, frame * 16.7, 1 / 60);

  const separations = arena.bots.flatMap((bot, index) => arena.bots.slice(index + 1).map(other => Math.abs(bot.x - other.x)));
  expect(Math.min(...separations)).toBeGreaterThanOrEqual(30);
  expect(arena.bots.every(bot => bot.x >= 10 && bot.x <= 490)).toBe(true);
});

test('ground-height changes leave platform-supported bots in place and landing resets jumps', () => {
  const arena = createArena({ platforms: [{ id: 'raised', x: 100, y: 80, width: 100, height: 10 }] });
  const bot = arena.bots[0];
  bot.x = 150;
  bot.y = 100;
  bot.vy = 0;
  bot.jumpCount = 0;
  bot.groundSupport = 'raised';

  arena.setGroundY(220);

  expect(bot.y).toBe(120);
  expect(bot.groundSupport).toBe('raised');
  bot.vy = 1;
  bot.jumpCount = 2;
  arena.applyBotPlatforms(bot, 120);
  expect(bot.groundSupport).toBe('raised');
  expect(bot.jumpCount).toBe(0);
});

test('bot movement distance remains stable across 30 Hz and 60 Hz simulation steps', () => {
  const at60Hz = createArena();
  const at30Hz = createArena();
  const bot60 = at60Hz.bots[0];
  const bot30 = at30Hz.bots[0];
  bot60.nextDecisionAt = 100000;
  bot30.nextDecisionAt = 100000;
  bot60.movementTargetX = 400;
  bot30.movementTargetX = 400;
  for (let frame = 1; frame <= 60; frame += 1) at60Hz.update({ x: 400, y: 190 }, frame * (1000 / 60), 1 / 60);
  for (let frame = 1; frame <= 30; frame += 1) at30Hz.update({ x: 400, y: 190 }, frame * (1000 / 30), 1 / 30);

  expect(Math.abs(bot60.x - bot30.x)).toBeLessThan(3);
});

test('session scoreboard advances confirmed solo frag and death counts once per life', () => {
  const arena = createArena({ botMaxHp: 1, playerDamage: 100, playerAttackCooldownMs: 1 });
  const kill = arena.playerAttack({ x: 100, y: 190 }, 1, 'fist');
  const scoreAfterKill = arena.getScoreboard();
  arena.bots.forEach(bot => { bot.x = 400; });
  const attackAgain = arena.playerAttack({ x: 100, y: 190 }, 2, 'fist');

  expect(kill.botDefeated).toBe(true);
  expect(scoreAfterKill).toEqual(expect.objectContaining({ playerFrags: 1, wave: 2 }));
  expect(attackAgain.botDefeated).toBe(false);
  expect(arena.getScoreboard().playerFrags).toBe(1);
});