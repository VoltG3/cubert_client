import { mergeRewardNotifications } from './rewardQueue';

test('mission completions sort ahead of milestones and pickups in stable category order', () => {
  const queued = mergeRewardNotifications([], [
    { id: 'pickup:1', kind: 'pickup', queueOrder: 0 },
    { id: 'mission:player', kind: 'mission', categoryKey: 'player_hunter', queueOrder: 1 },
    { id: 'milestone:1', kind: 'milestone', queueOrder: 2 },
    { id: 'mission:orb', kind: 'mission', categoryKey: 'orbs', queueOrder: 3 },
    { id: 'mission:distance', kind: 'mission', categoryKey: 'distance', queueOrder: 4 }
  ]);

  expect(queued.map(item => item.id)).toEqual([
    'mission:distance', 'mission:orb', 'mission:player', 'milestone:1', 'pickup:1'
  ]);
});

test('active mission is not interrupted and duplicate IDs are discarded', () => {
  const active = { id: 'mission:active', kind: 'mission', categoryKey: 'orbs', queueOrder: 0 };
  const queued = mergeRewardNotifications([active], [
    { id: 'pickup:1', kind: 'pickup', queueOrder: 1 },
    { id: 'mission:active', kind: 'mission', categoryKey: 'orbs', queueOrder: 2 },
    { id: 'mission:distance', kind: 'mission', categoryKey: 'distance', queueOrder: 3 }
  ]);

  expect(queued[0]).toBe(active);
  expect(queued.map(item => item.id)).toEqual(['mission:active', 'mission:distance', 'pickup:1']);
});