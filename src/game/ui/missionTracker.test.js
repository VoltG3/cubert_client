import { categoryKeyForEvent, formatDistance, selectMissionRows } from './missionTracker';

test.each([
  [0, '0m'],
  [201, '201m'],
  [999, '999m'],
  [1000, '1,000km'],
  [1201, '1,201km'],
  [12540, '12,540km']
])('formats %i meters as %s', (meters, expected) => {
  expect(formatDistance(meters)).toBe(expected);
});

test('shows per-run rewards only in Bubble Run and keeps the persistent distance tier visible in other scenes', () => {
  const state = {
    distanceReward: { intervalMeters: 300, rewardCoins: 10 },
    categories: [{
      categoryKey: 'distance', title: 'Distance Runner', eventType: 'run_distance_m', available: true,
      cumulativeProgress: 201,
      tiers: [{ missionKey: 'dist', tier: 1, targetValue: 300, rewardCoins: 10, isCurrent: true, available: true }]
    }],
    data: []
  };
  expect(selectMissionRows(state, 'run', 0)[0]).toMatchObject({
    key: 'distance-milestone', label: 'RUN COINS +10', targetLabel: '300m', progress: 0, target: 300
  });
  expect(selectMissionRows(state, 'run', 201)[0]).toMatchObject({ progress: 201, targetLabel: '300m' });
  expect(selectMissionRows(state, 'run', 301)[0]).toMatchObject({ progress: 1, targetLabel: '600m' });
  expect(selectMissionRows(state, 'lobby', 301)).toMatchObject([
    { key: 'dist', categoryKey: 'distance', progressLabel: '201m/300m', progress: 201, target: 300 }
  ]);
  expect(selectMissionRows(state, 'lobby', 301).some(row => row.key === 'distance-milestone')).toBe(false);
});

test('keeps the next run-coin target authoritative after a previous milestone response', () => {
  const state = {
    distanceReward: { intervalMeters: 300, rewardCoins: 10 },
    distanceMilestoneFeedback: { targetMeters: 300, rewardCoins: 10, milestones: 1 },
    data: []
  };

  expect(selectMissionRows(state, 'run', 301)[0]).toMatchObject({
    targetLabel: '600m',
    progress: 1,
    target: 300,
    completed: false
  });
});

test.each([
  ['run_distance_m', 'distance'],
  ['orb_collected', 'orbs'],
  ['arena_hit_confirmed', 'hits'],
  ['arena_player_defeated', 'player_hunter'],
  ['unknown_event', null]
])('maps %s events to their stable mission category', (eventType, categoryKey) => {
  expect(categoryKeyForEvent(eventType)).toBe(categoryKey);
});

test('renders only available progressing missions after the milestone in server order, with generic future types', () => {
  const state = {
    distanceReward: { intervalMeters: 300, rewardCoins: 10 },
    data: [
      { missionKey: 'orbs', title: 'Orb Collector', eventType: 'orb_collected', targetValue: 15, rewardCoins: 80, progressValue: 3, available: true },
      { missionKey: 'hits', eventType: 'arena_hit_confirmed', targetValue: 20, rewardCoins: 150, progressValue: 1, available: false },
      { missionKey: 'new_type', title: 'New Event', eventType: 'future_event', targetValue: 4, rewardCoins: 7, progressValue: 2, available: true },
      { missionKey: 'dist', eventType: 'run_distance_m', targetValue: 300, rewardCoins: 100, progressValue: 0, available: true }
    ]
  };
  expect(selectMissionRows(state, 'run', 201).map(row => row.key)).toEqual(['distance-milestone', 'orbs', 'new_type']);
  expect(selectMissionRows(state, 'run', 201)[2]).toMatchObject({ label: 'NEW_TYPE', progressLabel: '2/4', rewardCoins: 7 });
  expect(selectMissionRows(state, 'lobby', 201).map(row => row.key)).toEqual(['orbs', 'new_type']);
});

test('keeps distinct distance milestone and distance mission rewards and displays server-confirmed completion temporarily', () => {
  const state = {
    distanceReward: { intervalMeters: 300, rewardCoins: 10 },
    recentlyCompleted: ['dist'],
    distanceMilestoneFeedback: { targetMeters: 300, rewardCoins: 10, milestones: 1 },
    data: [{ missionKey: 'dist', eventType: 'run_distance_m', targetValue: 300, rewardCoins: 100, progressValue: 0, available: true }]
  };
  const rows = selectMissionRows(state, 'run', 301);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({ key: 'distance-milestone', label: 'RUN COINS +10', targetLabel: '600m', completed: false, progress: 1 });
  expect(rows[1]).toMatchObject({ key: 'dist', label: 'DISTANCE', progressLabel: '300m/300m', rewardCoins: 100, completed: true });
});

test('uses server category tiers, cumulative targets and actual completed reward without replaying on hydration', () => {
  const firstTier = {
    missionKey: 'dist', title: 'Distance Runner', eventType: 'run_distance_m', targetValue: 300,
    rewardCoins: 10, awardedCoins: 100, tier: 1, completed: true, isCurrent: false, available: true
  };
  const secondTier = {
    missionKey: 'dist_02', title: 'Distance Runner', eventType: 'run_distance_m', targetValue: 600,
    rewardCoins: 11, awardedCoins: null, tier: 2, completed: false, isCurrent: true, available: true
  };
  const state = {
    distanceReward: { intervalMeters: 300, rewardCoins: 10 },
    categories: [
      { categoryKey: 'distance', title: 'Distance Runner', eventType: 'run_distance_m', available: true, cumulativeProgress: 300, tiers: [firstTier, secondTier] },
      { categoryKey: 'orbs', title: 'Orb Collector', eventType: 'orb_collected', available: true, cumulativeProgress: 1, tiers: [{ missionKey: 'orbs', title: 'Orb Collector', eventType: 'orb_collected', targetValue: 15, rewardCoins: 10, tier: 1, completed: false, isCurrent: true, available: true }] },
      { categoryKey: 'hits', title: 'Arena Fighter', eventType: 'arena_hit_confirmed', available: false, cumulativeProgress: 7, tiers: [{ missionKey: 'hits', targetValue: 20, rewardCoins: 10, tier: 1, completed: false, isCurrent: true, available: false }] }
    ],
    recentlyCompleted: ['dist']
  };
  const feedbackRows = selectMissionRows(state, 'run', 301);
  expect(feedbackRows.map(row => row.key)).toEqual(['distance-milestone', 'dist', 'orbs', 'hits']);
  expect(feedbackRows[1]).toMatchObject({ label: 'DISTANCE RUNNER I', progressLabel: '300m/300m', rewardCoins: 100, completed: true });
  expect(feedbackRows[3]).toMatchObject({ progressLabel: '7/20', progress: 7, target: 20, statusLabel: 'UNAVAILABLE' });

  const hydratedRows = selectMissionRows({ ...state, recentlyCompleted: [] }, 'run', 301);
  expect(hydratedRows[1]).toMatchObject({ label: 'DISTANCE RUNNER II', progressLabel: '300m/600m', rewardCoins: 11, completed: false });
  expect(selectMissionRows({ ...state, recentlyCompleted: [], distanceReward: undefined }, 'lobby', 301).map(row => row.key)).toEqual([
    'dist_02',
    'orbs',
    'hits'
  ]);
});

test('renders future category event types from their API tier data', () => {
  const rows = selectMissionRows({ categories: [{
    categoryKey: 'future', title: 'Future Trial', eventType: 'future_event', available: true,
    cumulativeProgress: 2,
    tiers: [{ missionKey: 'future_01', title: 'Future Trial', tier: 1, targetValue: 4, rewardCoins: 7, completed: false, isCurrent: true, available: true }]
  }] }, 'lobby', 0);
  expect(rows).toMatchObject([{ label: 'FUTURE TRIAL I', progressLabel: '2/4', rewardCoins: 7 }]);
});

test('shows zero-progress current tiers and every concurrently completed tier', () => {
  const tiers = [
    { missionKey: 'dist', tier: 1, targetValue: 300, rewardCoins: 10, awardedCoins: 10, completed: true },
    { missionKey: 'dist_02', tier: 2, targetValue: 600, rewardCoins: 11, awardedCoins: 11, completed: true },
    { missionKey: 'dist_03', tier: 3, targetValue: 900, rewardCoins: 12, completed: false, isCurrent: true }
  ];
  const category = { categoryKey: 'distance', title: 'Distance Runner', eventType: 'run_distance_m', available: true, cumulativeProgress: 610, tiers };
  const base = { distanceReward: { intervalMeters: 300, rewardCoins: 10 }, categories: [category] };
  expect(selectMissionRows({ ...base, categories: [{ ...category, cumulativeProgress: 0 }] }, 'run', 0)).toMatchObject([
    { key: 'distance-milestone' },
    { key: 'dist_03', progress: 0, target: 900, progressLabel: '0m/900m' }
  ]);
  const completedRows = selectMissionRows({ ...base, recentlyCompleted: ['dist', 'dist_02'] }, 'run', 610);
  expect(completedRows.map(row => row.key)).toEqual(['distance-milestone', 'dist', 'dist_02']);
  expect(completedRows.slice(1)).toMatchObject([
    { progress: 300, target: 300, rewardCoins: 10, completed: true },
    { progress: 600, target: 600, rewardCoins: 11, completed: true }
  ]);
  expect(selectMissionRows(base, 'run', 610)[1]).toMatchObject({ key: 'dist_03', progress: 610, target: 900, completed: false });
});

test('uses the distance formatter for distance mission targets and reveals confirmed combat rows only when available', () => {
  const rows = selectMissionRows({ data: [
    { missionKey: 'dist', eventType: 'run_distance_m', targetValue: 2000, rewardCoins: 100, progressValue: 1201, available: true },
    { missionKey: 'hits', eventType: 'arena_hit_confirmed', targetValue: 20, rewardCoins: 150, progressValue: 1, available: true },
    { missionKey: 'pk', eventType: 'arena_player_defeated', targetValue: 5, rewardCoins: 250, progressValue: 1, available: true }
  ] }, 'lobby', 0);
  expect(rows.map(row => row.label)).toEqual(['DISTANCE', 'HITS', 'KILLS']);
  expect(rows[0].progressLabel).toBe('1,201km/2,000km');
  expect(rows[1]).toMatchObject({ progressLabel: '1/20', rewardCoins: 150 });
  expect(rows[2]).toMatchObject({ progressLabel: '1/5', rewardCoins: 250 });
});