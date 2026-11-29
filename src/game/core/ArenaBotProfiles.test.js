import {
  chooseArenaBotProfile,
  createBotRandom,
  DEFAULT_ARENA_BOT_PROFILES,
  normalizeArenaBotProfiles,
  normalizeArenaMaxBots
} from './ArenaBotProfiles';

test('weighted profile selection respects enabled profiles and configured weights', () => {
  const profiles = DEFAULT_ARENA_BOT_PROFILES.map(profile => ({
    ...profile,
    enabled: profile.profileKey === 'explorer',
    spawnWeight: profile.profileKey === 'explorer' ? 100 : 0
  }));

  expect(chooseArenaBotProfile(profiles, () => 0).profileKey).toBe('explorer');
});

test('profile normalization rejects out-of-range values and restores a safe enabled set', () => {
  const invalid = DEFAULT_ARENA_BOT_PROFILES.map(profile => ({ ...profile, enabled: false, spawnWeight: -1 }));
  const normalized = normalizeArenaBotProfiles(invalid);

  expect(normalized.some(profile => profile.enabled && profile.spawnWeight > 0)).toBe(true);
  expect(normalized.every(profile => profile.movementSpeed >= 20 && profile.movementSpeed <= 220)).toBe(true);
  expect(normalizeArenaMaxBots(100)).toBe(8);
  expect(normalizeArenaMaxBots(6)).toBe(6);
});

test('each bot random stream is reproducible and independent by seed', () => {
  const first = createBotRandom('wave-1-bot-1');
  const replay = createBotRandom('wave-1-bot-1');
  const other = createBotRandom('wave-1-bot-2');

  expect([first(), first(), first()]).toEqual([replay(), replay(), replay()]);
  expect(createBotRandom('wave-1-bot-1')()).not.toBe(other());
});