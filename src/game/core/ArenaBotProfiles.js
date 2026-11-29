const PROFILE_DEFAULTS = [
  { profileKey: 'aggressive', name: 'Aggressive', enabled: true, spawnWeight: 3, movementSpeed: 115, jumpProbability: 0.3, doubleJumpEnabled: true, platformUsage: 0.35, wanderProbability: 0.25, idleDurationMs: 350, directionChangeIntervalMs: 800, separationEnabled: true, respawnDelayMs: 3000, spawnProtectionMs: 3000, behaviorKey: 'aggressive' },
  { profileKey: 'passive', name: 'Passive', enabled: true, spawnWeight: 2, movementSpeed: 65, jumpProbability: 0.12, doubleJumpEnabled: false, platformUsage: 0.2, wanderProbability: 0.55, idleDurationMs: 1800, directionChangeIntervalMs: 2400, separationEnabled: true, respawnDelayMs: 3000, spawnProtectionMs: 3000, behaviorKey: 'passive' },
  { profileKey: 'explorer', name: 'Explorer', enabled: true, spawnWeight: 2, movementSpeed: 90, jumpProbability: 0.62, doubleJumpEnabled: true, platformUsage: 0.9, wanderProbability: 0.4, idleDurationMs: 650, directionChangeIntervalMs: 1500, separationEnabled: true, respawnDelayMs: 3000, spawnProtectionMs: 3000, behaviorKey: 'explorer' },
  { profileKey: 'defensive', name: 'Defensive', enabled: true, spawnWeight: 1, movementSpeed: 55, jumpProbability: 0.2, doubleJumpEnabled: true, platformUsage: 0.45, wanderProbability: 0.25, idleDurationMs: 900, directionChangeIntervalMs: 2100, separationEnabled: true, respawnDelayMs: 3000, spawnProtectionMs: 3000, behaviorKey: 'defensive' },
  { profileKey: 'unpredictable', name: 'Unpredictable', enabled: true, spawnWeight: 2, movementSpeed: 100, jumpProbability: 0.45, doubleJumpEnabled: true, platformUsage: 0.65, wanderProbability: 0.65, idleDurationMs: 500, directionChangeIntervalMs: 700, separationEnabled: true, respawnDelayMs: 3000, spawnProtectionMs: 3000, behaviorKey: 'unpredictable' }
];

const BOUNDS = {
  spawnWeight: [0, 100],
  movementSpeed: [20, 220],
  jumpProbability: [0, 1],
  platformUsage: [0, 1],
  wanderProbability: [0, 1],
  idleDurationMs: [0, 10000],
  directionChangeIntervalMs: [100, 10000],
  respawnDelayMs: [100, 60000],
  spawnProtectionMs: [0, 30000]
};

function finiteInRange(value, bounds) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= bounds[0] && parsed <= bounds[1];
}

export function normalizeArenaBotProfiles(profiles) {
  const source = Array.isArray(profiles) ? profiles : PROFILE_DEFAULTS;
  const normalized = source.map(profile => {
    const defaults = PROFILE_DEFAULTS.find(item => item.profileKey === (profile && profile.profileKey));
    if (!defaults || !profile || typeof profile !== 'object') return null;
    const result = { ...defaults };
    Object.keys(BOUNDS).forEach(key => {
      if (profile[key] !== undefined && finiteInRange(profile[key], BOUNDS[key])) result[key] = Number(profile[key]);
    });
    if (typeof profile.name === 'string' && profile.name.trim() && profile.name.length <= 48) result.name = profile.name.trim();
    if (['aggressive', 'passive', 'explorer', 'defensive', 'unpredictable'].includes(profile.behaviorKey)) result.behaviorKey = profile.behaviorKey;
    if (typeof profile.enabled === 'boolean') result.enabled = profile.enabled;
    if (typeof profile.doubleJumpEnabled === 'boolean') result.doubleJumpEnabled = profile.doubleJumpEnabled;
    if (typeof profile.separationEnabled === 'boolean') result.separationEnabled = profile.separationEnabled;
    return result;
  }).filter(Boolean);
  const profilesByKey = new Map(normalized.map(profile => [profile.profileKey, profile]));
  const result = PROFILE_DEFAULTS.map(profile => profilesByKey.get(profile.profileKey) || { ...profile });
  return result.some(profile => profile.enabled && profile.spawnWeight > 0) ? result : PROFILE_DEFAULTS.map(profile => ({ ...profile }));
}

export function chooseArenaBotProfile(profiles, random = Math.random) {
  const enabled = normalizeArenaBotProfiles(profiles).filter(profile => profile.enabled && profile.spawnWeight > 0);
  const total = enabled.reduce((sum, profile) => sum + profile.spawnWeight, 0);
  const randomValue = Number(random());
  let roll = (Number.isFinite(randomValue) ? Math.max(0, Math.min(0.999999999, randomValue)) : 0.5) * total;
  for (const profile of enabled) {
    roll -= profile.spawnWeight;
    if (roll < 0) return profile;
  }
  return enabled[enabled.length - 1];
}

export function createBotRandom(seed) {
  let state = 2166136261;
  const input = String(seed);
  for (let index = 0; index < input.length; index += 1) {
    state ^= input.charCodeAt(index);
    state = Math.imul(state, 16777619);
  }
  if (!state) state = 0x6d2b79f5;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

export const DEFAULT_ARENA_BOT_PROFILES = Object.freeze(PROFILE_DEFAULTS.map(profile => Object.freeze({ ...profile })));
export const DEFAULT_ARENA_MAX_BOTS = 8;

export function normalizeArenaMaxBots(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= 32 ? parsed : DEFAULT_ARENA_MAX_BOTS;
}