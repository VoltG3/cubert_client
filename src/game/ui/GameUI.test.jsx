import React, { createRef } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdminChatModerationPanel, DuckcoinTransferPanel, GameCanvas, GameChat, GameModal, GameRestrictionNotice, GameScope, Hotbar, HUD, ModalCard, ModalGrid, PlayerFeaturePanels, PlayerStatisticsPanel, PlayerLeaderboardPanel, TitleScreen } from './index';
import GameHeader from './GameHeader';
import StationPanel from './StationPanel';
import ArenaRespawnOverlay from './ArenaRespawnOverlay';
import ArenaConnectionOverlay from './ArenaConnectionOverlay';

const originalFetch = global.fetch;

beforeEach(() => {
  global.fetch = jest.fn(async url => ({
    ok: true,
    json: async () => ({
      data: url.endsWith('/weapons') ? [
        { weaponKey: 'fist', name: 'Fists', icon: '👊', price: 0, weaponType: 'melee', damage: 8 },
        { weaponKey: 'sword', name: 'Sword', icon: '🗡️', price: 800, weaponType: 'melee', damage: 20 },
        { weaponKey: 'katana', name: 'Katana', icon: '⚔️', price: 2000, weaponType: 'melee', damage: 15 }
        ] : url.endsWith('/healing-items') ? [
          { itemKey: 'apple', name: 'Apple', price: 5, healAmount: 5, sortOrder: 1, iconKey: 'apple' },
          { itemKey: 'chicken_leg', name: 'Chicken Leg', price: 10, healAmount: 15, sortOrder: 2, iconKey: 'chicken-leg' },
          { itemKey: 'medkit', name: 'Medkit', price: 50, healAmount: 50, sortOrder: 3, iconKey: 'medkit' }
        ] : url.endsWith('/accessories') ? [
          { accessoryKey: 'none', name: 'No Beak', price: 0, renderKey: 'none' },
          { accessoryKey: 'duck_beak', name: 'Duck Beak', price: 0, renderKey: 'duck_beak' }
        ] : [
        { hatKey: 'none', name: 'No Hat', price: 0, renderKey: 'none' },
        { hatKey: 'cap', name: 'Red Cap', price: 40, renderKey: 'cap' }
      ]
    })
  }));
});

afterEach(() => {
  if (originalFetch === undefined) delete global.fetch;
  else global.fetch = originalFetch;
});

function renderGame(element) {
  return render(<GameScope>{element}</GameScope>);
}

const MISSION_CATEGORY_FIXTURES = {
  distance: { title: 'Distance Runner', eventType: 'run_distance_m', missionKey: 'dist', targets: [300, 600, 900, 1200, 1500, 1800, 2100, 2400, 2700, 3000], rewards: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19], available: true },
  orbs: { title: 'Orb Collector', eventType: 'orb_collected', missionKey: 'orbs', targets: [15, 30, 45, 60, 75, 90, 105, 120, 135, 150], rewards: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19], available: true },
  hits: { title: 'Arena Fighter', eventType: 'arena_hit_confirmed', missionKey: 'hits', targets: [20, 40, 60, 80, 100, 120, 140, 160, 180, 200], rewards: [10, 12, 14, 16, 18, 20, 22, 24, 26, 28], available: false },
  player_hunter: { title: 'Player Hunter', eventType: 'arena_player_defeated', missionKey: 'pk', targets: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], rewards: [10, 15, 20, 25, 30, 35, 40, 45, 50, 55], available: false }
};

function makeMissionCategory(categoryKey, { cumulativeProgress = 0, completedCount = 0, legacyProgressCompletion = false } = {}) {
  const config = MISSION_CATEGORY_FIXTURES[categoryKey];
  const tiers = config.targets.map((targetValue, index) => {
    const tier = index + 1;
    const completed = tier <= completedCount;
    const isCurrent = !completedCount || completedCount < 10 ? tier === completedCount + 1 : false;
    const missionKey = tier === 1 ? config.missionKey : `${config.missionKey}_${String(tier).padStart(2, '0')}`;
    return {
      missionKey,
      title: config.title,
      description: config.eventType === 'run_distance_m' ? `Travel ${targetValue} m total in Bubble Run` : `${config.title} target ${targetValue}`,
      eventType: config.eventType,
      targetValue,
      rewardCoins: config.rewards[index],
      awardedCoins: completed ? (legacyProgressCompletion && tier === 1 ? 0 : tier === 1 && categoryKey === 'distance' ? 100 : config.rewards[index]) : null,
      provenance: completed ? (legacyProgressCompletion && tier === 1 ? 'legacy_progress' : 'legacy_history') : null,
      tier,
      available: config.available,
      completed,
      isCurrent,
      locked: !completed && !isCurrent,
      status: completed ? 'completed' : !isCurrent ? 'locked' : config.available ? 'current' : 'unavailable'
    };
  });
  return {
    categoryKey,
    title: config.title,
    eventType: config.eventType,
    available: config.available,
    sortOrder: Object.keys(MISSION_CATEGORY_FIXTURES).indexOf(categoryKey) + 1,
    cumulativeProgress,
    completedCount,
    totalCount: 10,
    currentTier: completedCount < 10 ? completedCount + 1 : null,
    tiers
  };
}

test('HUD keeps wallet and SAVE aligned, clamps health, and formats only Bubble Run distance', () => {
  const onSave = jest.fn();
  const { rerender } = renderGame(
    <HUD coins={330} health={100} maxHealth={100} scene="run" distanceMeters={1201} onSave={onSave} missions={{ distanceReward: { intervalMeters: 300, rewardCoins: 10 }, data: [] }} />
  );
  const hud = screen.getByRole('region', { name: 'Game HUD' });
  expect(hud).toHaveStyle({ top: '10px', left: '10px', width: 'min(232px, calc(100vw - 20px)' });
  expect(hud).toHaveTextContent('330');
  const saveButton = screen.getByRole('button', { name: 'SAVE' });
  expect(saveButton).toBeInTheDocument();
  expect(saveButton.parentElement).toBe(screen.getByLabelText('330 duckcoins').parentElement);
  expect(screen.getByText('1,201km')).toBeInTheDocument();
  expect(hud).not.toHaveTextContent('Duck Lobby');
  expect(hud).not.toHaveTextContent('DISTANCE');
  expect(screen.getByRole('progressbar', { name: 'Distance coin milestone' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'SAVE' }));
  expect(onSave).toHaveBeenCalledTimes(1);

  const health = screen.getByRole('progressbar', { name: 'Health' });
  expect(health).toHaveStyle({ height: '8px', width: '100%' });
  expect(health.nextElementSibling).toHaveStyle({ display: 'flex', justifyContent: 'space-between' });
  expect(health).toHaveAttribute('aria-valuenow', '100');
  expect(health.firstChild).toHaveStyle({ width: '100%' });
  rerender(<GameScope><HUD health={50} maxHealth={100} scene="lobby" distanceMeters={201} /></GameScope>);
  expect(screen.getByText('HP 50/100')).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Health' }).firstChild).toHaveStyle({ width: '50%' });
  expect(screen.queryByText('201m')).not.toBeInTheDocument();
  rerender(<GameScope><HUD health={0} maxHealth={140} scene="arena" /></GameScope>);
  expect(screen.getByText('HP 0/140')).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Health' })).toHaveAttribute('aria-valuemax', '140');
  expect(screen.getByRole('progressbar', { name: 'Health' }).firstChild).toHaveStyle({ width: '0%' });
});

test('healing HUD shows owned stock, active HP reserve, and continuous in-bar plus signs', () => {
  const onToggle = jest.fn();
  const items = [
    { itemKey: 'apple', name: 'Apple', healAmount: 5, iconKey: 'apple' },
    { itemKey: 'chicken_leg', name: 'Chicken Leg', healAmount: 15, iconKey: 'chicken-leg' },
    { itemKey: 'medkit', name: 'Medkit', healAmount: 50, iconKey: 'medkit' }
  ];
  const props = { healingItems: items, healingInventory: [{ itemKey: 'apple', quantity: 4 }, { itemKey: 'medkit', quantity: 1 }], onToggleAutoHeal: onToggle };
  const { rerender } = renderGame(<HUD {...props} scene="arena" health={70} maxHealth={100} healingEvent={{ eventId: 'heal-1', scene: 'arena' }} />);

  const apple = screen.getByRole('button', { name: /Apple, 4 owned, heals 5 HP/ });
  expect(apple).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByRole('button', { name: /Chicken Leg, 0 owned/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /Medkit, 1 owned/ })).toBeEnabled();
  expect(screen.getByRole('status', { name: 'Active HP reserve: 0 HP' })).toHaveTextContent('Reserve +0 HP');
  expect(screen.getByRole('group', { name: 'Healing items' })).toHaveStyle({ display: 'flex', gap: '4px', width: 'max-content', overflow: 'visible' });
  expect(apple).toHaveStyle({ width: '30px', height: '34px' });
  expect(apple.firstElementChild).toHaveStyle({ filter: 'none', opacity: '1' });
  const emptyChickenIcon = screen.getByRole('button', { name: /Chicken Leg, 0 owned/ }).firstElementChild;
  expect(emptyChickenIcon).toHaveStyle({ filter: 'grayscale(1)', opacity: '.38' });
  const medkitIcon = screen.getByRole('button', { name: /Medkit, 1 owned/ }).firstElementChild.firstElementChild;
  expect(medkitIcon).toHaveStyle({ boxSizing: 'border-box', width: '18px', height: '14px' });
  fireEvent.click(apple);
  expect(onToggle).toHaveBeenCalledWith('apple');
  rerender(<GameScope><HUD {...props} scene="arena" health={120} maxHealth={100} reserveHp={20} selectedHealingItemKey="apple" healingEvent={{ eventId: 'heal-1', scene: 'arena' }} /></GameScope>);
  const selectedApple = screen.getByRole('button', { name: /Apple, 4 owned.*HP reserve is active/ });
  expect(selectedApple).toHaveAttribute('aria-pressed', 'true');
  expect(selectedApple).toHaveStyle({ outline: '2px solid #a6ffb5' });
  const bar = screen.getByRole('progressbar', { name: 'Health' });
  expect(screen.getByText('HP 120/100')).toBeInTheDocument();
  expect(bar).toHaveAttribute('data-reserve-active', 'true');
  expect(bar.querySelectorAll('[data-reserve-plus]')).toHaveLength(6);
  expect(bar.querySelectorAll('[data-healing-plus]')).toHaveLength(3);
  expect(bar.firstChild).toHaveStyle({ transition: 'width 750ms ease-out' });
  expect(bar).toHaveStyle({ height: '8px', overflow: 'hidden' });

  rerender(<GameScope><HUD {...props} scene="arena" health={75} maxHealth={100} reserveHp={15} selectedHealingItemKey="apple" healingEvent={{ eventId: 'heal-2', scene: 'arena' }} healingEvents={[{ eventId: 'heal-1', scene: 'arena' }, { eventId: 'heal-2', scene: 'arena' }]} /></GameScope>);
  expect(bar.querySelectorAll('[data-reserve-plus]')).toHaveLength(6);
  expect(bar.querySelectorAll('[data-healing-plus]')).toHaveLength(6);
  expect(Array.from(bar.querySelectorAll('[data-reserve-plus]')).every(plus => plus.textContent === '+')).toBe(true);
  rerender(<GameScope><HUD {...props} scene="run" health={75} maxHealth={100} reserveHp={0} selectedHealingItemKey="apple" healingEvent={null} /></GameScope>);
  expect(screen.getByRole('progressbar', { name: 'Health' }).querySelectorAll('[data-reserve-plus]')).toHaveLength(0);
});

test('HUD mission tracker shows concurrent confirmed missions and hides unavailable or untouched definitions', () => {
  renderGame(
    <HUD
      scene="lobby"
      missions={{ data: [
        { missionKey: 'orbs', title: 'Orb Collector', eventType: 'orb_collected', targetValue: 15, rewardCoins: 80, progressValue: 1, available: true },
        { missionKey: 'hits', title: 'Arena Fighter', eventType: 'arena_hit_confirmed', targetValue: 20, rewardCoins: 150, progressValue: 1, available: false },
        { missionKey: 'pk', title: 'Player Hunter', eventType: 'arena_player_defeated', targetValue: 1, rewardCoins: 250, progressValue: 0, available: false },
        { missionKey: 'dist', title: 'Distance Runner', eventType: 'run_distance_m', targetValue: 300, rewardCoins: 100, progressValue: 1, available: true }
      ] }}
    />
  );
  expect(screen.getByText('ORBS 1/15')).toBeInTheDocument();
  expect(screen.getByText('+80', { exact: false })).toBeInTheDocument();
  expect(screen.getByText('DISTANCE 1m/300m')).toBeInTheDocument();
  expect(screen.getAllByRole('progressbar')).toHaveLength(3);
  expect(screen.queryByText('HITS 1/20')).not.toBeInTheDocument();
  expect(screen.queryByText('KILLS 0/1')).not.toBeInTheDocument();
});

test('mission slots stay fixed as a completion overlay appears and clears', () => {
  const missions = { data: [
    { missionKey: 'dist', categoryKey: 'distance', title: 'Distance Runner', eventType: 'run_distance_m', targetValue: 300, rewardCoins: 10, progressValue: 201, available: true },
    { missionKey: 'orbs', categoryKey: 'orbs', title: 'Orb Collector', eventType: 'orb_collected', targetValue: 15, rewardCoins: 10, progressValue: 1, available: true }
  ] };
  const props = { scene: 'run', distanceMeters: 201, missions };
  const { rerender } = renderGame(<HUD {...props} />);
  const slotSignature = () => Array.from(document.querySelectorAll('[data-mission-slot]')).map(slot => [slot.dataset.missionSlot, slot.style.minHeight]);
  const before = slotSignature();
  expect(before.map(([category]) => category)).toEqual(['distance', 'orbs', 'hits', 'player_hunter']);
  expect(screen.getAllByRole('progressbar')).toHaveLength(3);
  expect(Array.from(document.querySelectorAll('[data-mission-slot]')).every(slot => getComputedStyle(slot).minHeight === '25px')).toBe(true);

  rerender(<GameScope><HUD {...props} rewardNotification={{
    id: 'mission-orbs-1', kind: 'mission', categoryKey: 'orbs', title: 'Orb Collector', tier: 1, targetValue: 15, rewardCoins: 10
  }} /></GameScope>);
  expect(screen.getByRole('status', { name: /COLLECTION COMPLETE/ })).toBeInTheDocument();
  expect(slotSignature()).toEqual(before);

  rerender(<GameScope><HUD {...props} /></GameScope>);
  expect(slotSignature()).toEqual(before);
});

test('mission sidebar keeps all four categories visible without an empty gap or fabricated arena progress', () => {
  renderGame(
    <HUD
      scene="run"
      distanceMeters={0}
      missions={{
        distanceReward: { intervalMeters: 300, rewardCoins: 10 },
        categories: [
          makeMissionCategory('distance'),
          makeMissionCategory('orbs'),
          makeMissionCategory('hits'),
          makeMissionCategory('player_hunter')
        ]
      }}
    />
  );

  const tracker = screen.getByRole('group', { name: 'Mission tracker' });
  const slots = Array.from(tracker.querySelectorAll('[data-mission-slot]'));
  expect(slots.map(slot => slot.dataset.missionSlot)).toEqual(['distance', 'orbs', 'hits', 'player_hunter']);
  expect(slots.every(slot => getComputedStyle(slot).visibility !== 'hidden')).toBe(true);
  expect(slots[0]).toHaveTextContent('RUN COINS +10');
  expect(slots[1]).toHaveTextContent('ORB COLLECTOR I 0/15');
  expect(slots[2]).toHaveTextContent('ARENA FIGHTS');
  expect(slots[2]).toHaveTextContent('UNAVAILABLE');
  expect(slots[3]).toHaveTextContent('PLAYER HUNTS');
  expect(slots[3]).toHaveTextContent('UNAVAILABLE');
  expect(slots[2].querySelector('[role="progressbar"]')).toBeInTheDocument();
  expect(slots[3].querySelector('[role="progressbar"]')).toBeInTheDocument();
  expect(slots[1].previousElementSibling).toBe(slots[0]);
});

test('shop scene shows persistent progress for all four mission categories without the per-run milestone', () => {
  renderGame(
    <HUD
      scene="lobby"
      distanceMeters={201}
      missions={{
        distanceReward: { intervalMeters: 300, rewardCoins: 10 },
        categories: [
          makeMissionCategory('distance', { cumulativeProgress: 201 }),
          makeMissionCategory('orbs', { cumulativeProgress: 3 }),
          makeMissionCategory('hits', { cumulativeProgress: 7 }),
          makeMissionCategory('player_hunter', { cumulativeProgress: 1 })
        ]
      }}
    />
  );

  const slots = Array.from(screen.getByRole('group', { name: 'Mission tracker' }).querySelectorAll('[data-mission-slot]'));
  expect(slots).toHaveLength(4);
  expect(slots.map(slot => slot.dataset.missionSlot)).toEqual(['distance', 'orbs', 'hits', 'player_hunter']);
  expect(slots.every(slot => slot.querySelector('[role="progressbar"]'))).toBe(true);
  expect(slots[0]).toHaveTextContent('DISTANCE RUNNER I 201m/300m');
  expect(slots[1]).toHaveTextContent('ORB COLLECTOR I 3/15');
  expect(slots[2]).toHaveTextContent('ARENA FIGHTS I 7/20');
  expect(slots[2]).toHaveTextContent('UNAVAILABLE');
  expect(slots[3]).toHaveTextContent('PLAYER HUNTS I 1/1');
  expect(slots[3]).toHaveTextContent('UNAVAILABLE');
  expect(screen.queryByRole('progressbar', { name: 'Distance coin milestone' })).not.toBeInTheDocument();
});

test('HUD remains compact for large balances and long labels and carries reduced-motion styling', () => {
  const balance = '12345678901234567890';
  renderGame(
    <HUD
      coins={balance}
      scene="run"
      missions={{ distanceReward: { intervalMeters: 300, rewardCoins: 10 }, data: [
        { missionKey: 'future_mission_with_a_long_readable_label', title: 'Future mission with a long readable label', eventType: 'future_event', targetValue: 100, rewardCoins: 5, progressValue: 42, available: true }
      ] }}
    />
  );
  expect(screen.getByLabelText(`${balance} duckcoins`)).toBeInTheDocument();
  expect(screen.getByText('FUTURE_MISSION_WITH_A_LONG_READABLE_LABEL 42/100')).toBeInTheDocument();
  expect(document.head.textContent).toMatch(/calc\(100vw - 20px\)/);
  expect(document.head.textContent).toMatch(/prefers-reduced-motion/);
});

test('title controls expose values and room actions', () => {
  const onNameChange = jest.fn();
  const onRoomIdChange = jest.fn();
  const onSinglePlayer = jest.fn();
  const onCreateRoom = jest.fn();
  const onJoinRoom = jest.fn();
  const onJoinLobby = jest.fn();
  const { rerender } = renderGame(<TitleScreen name="Duck" roomId=" room " status="Connecting" onNameChange={onNameChange} onRoomIdChange={onRoomIdChange} onSinglePlayer={onSinglePlayer} onCreateRoom={onCreateRoom} onJoinRoom={onJoinRoom} onJoinLobby={onJoinLobby} />);
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'New' } });
  fireEvent.change(screen.getByLabelText('Room ID'), { target: { value: 'abc' } });
  fireEvent.click(screen.getByText('Single Player'));
  fireEvent.click(screen.getByText('Create Room'));
  fireEvent.click(screen.getByText('Join'));
  fireEvent.click(screen.getByRole('button', { name: 'Join Lobby 5, 0 of 8' }));
  expect(onNameChange).toHaveBeenCalledWith('New');
  expect(onRoomIdChange).toHaveBeenCalledWith('abc');
  expect(onSinglePlayer).toHaveBeenCalledWith('Duck');
  expect(onCreateRoom).toHaveBeenCalledWith('Duck');
  expect(onJoinRoom).toHaveBeenCalledWith('room', 'Duck');
  expect(onJoinLobby).toHaveBeenCalledWith(5);
  expect(screen.getByRole('button', { name: 'Join Lobby 6, 0 of 8' })).toBeInTheDocument();
  expect(screen.getByRole('status').textContent).toBe('Connecting');
  expect(screen.getByLabelText('Your name').maxLength).toBe(12);
  rerender(<GameScope><TitleScreen roomId="  " /></GameScope>);
  expect(screen.getByText('Join').disabled).toBe(true);
});

test('title can explicitly disable multiplayer controls while keeping single-player enabled', () => {
  renderGame(<TitleScreen multiplayerAvailable={false} onSinglePlayer={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Single Player' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Create Room' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Join' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Join Lobby 5, 0 of 8' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Join Lobby 6, 0 of 8' })).toBeDisabled();
});

test('updates spawn-protection and respawn countdowns using the server clock offset', () => {
  jest.useFakeTimers().setSystemTime(10000);
  const { rerender, unmount } = renderGame(<ArenaRespawnOverlay
    arenaState={{ alive: true, spawnProtectionUntil: 12000 }}
    serverTimeOffsetMs={500}
  />);

  try {
    expect(screen.getByRole('status')).toHaveTextContent('Spawn protection · 1.5s');
    act(() => jest.advanceTimersByTime(600));
    expect(screen.getByRole('status')).toHaveTextContent('Spawn protection · 0.9s');
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.queryByRole('status')).toBeNull();

    rerender(<GameScope><ArenaRespawnOverlay
      arenaState={{ alive: false, respawnAt: Date.now() + 2500 }}
      serverTimeOffsetMs={500}
    /></GameScope>);
    expect(screen.getByRole('status')).toHaveTextContent('Knocked out · respawning in 2.0s');
    act(() => jest.advanceTimersByTime(700));
    expect(screen.getByRole('status')).toHaveTextContent('Knocked out · respawning in 1.3s');
  } finally {
    unmount();
    jest.useRealTimers();
  }
});

test('exposes every owned weapon through the horizontally navigable hotbar', () => {
  const items = Array.from({ length: 21 }, (_, index) => ({ id: `weapon-${index + 1}`, name: `Weapon ${index + 1}`, icon: '🔫' }));
  const onSelect = jest.fn();
  renderGame(<Hotbar items={items} activeId="weapon-1" onSelect={onSelect} />);
  expect(screen.getAllByRole('button')).toHaveLength(21);
  expect(screen.getByRole('navigation', { name: 'Weapons' })).toHaveAttribute('aria-description', '21 owned weapons; scroll horizontally');
  fireEvent.click(screen.getByRole('button', { name: 'Weapon 21' }));
  expect(onSelect).toHaveBeenCalledWith('weapon-21');
});

test('allows players to hide and restore their weapon overlay from the header', () => {
  global.EventSource = jest.fn(() => ({ close: jest.fn() }));
  const onToggleWeaponVisibility = jest.fn();
  const { unmount } = renderGame(<GameHeader
    user={{ id: 1, username: 'Alice', role: 'user' }}
    onExpired={jest.fn()} onLogout={jest.fn()}
    isGameActive weaponVisible onToggleWeaponVisibility={onToggleWeaponVisibility}
  />);
  fireEvent.click(screen.getByRole('button', { name: 'Hide weapon' }));
  expect(onToggleWeaponVisibility).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Hide weapon' })).toHaveStyle({ width: '132px' });
  unmount();
});

test('shows connecting, retry, and ready actions for arena entry state', () => {
  const onCancel = jest.fn();
  const onRetry = jest.fn();
  const onDismiss = jest.fn();
  const { rerender } = renderGame(<ArenaConnectionOverlay
    connection={{ status: 'connecting', message: 'Connecting to the arena…' }}
    onCancel={onCancel} onRetry={onRetry} onDismiss={onDismiss}
  />);
  expect(screen.getByRole('status')).toHaveTextContent('CONNECTING TO ARENA');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onCancel).toHaveBeenCalledTimes(1);

  rerender(<GameScope><ArenaConnectionOverlay
    connection={{ status: 'error', message: 'Move to the arena station before entering.' }}
    onCancel={onCancel} onRetry={onRetry} onDismiss={onDismiss}
  /></GameScope>);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onRetry).toHaveBeenCalledTimes(1);
  expect(onDismiss).toHaveBeenCalledTimes(1);

  rerender(<GameScope><ArenaConnectionOverlay
    connection={{ status: 'ready', message: 'Connected to the arena.' }}
    onDismiss={onDismiss}
  /></GameScope>);
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByRole('status')).toHaveTextContent('ARENA READY');
  expect(onDismiss).toHaveBeenCalledTimes(2);
});

test('public lobby cards show safe presence, prevent full-room joins, and use server reset time', () => {
  const onJoinLobby = jest.fn();
  const now = Date.now();
  const publicRooms = [
    {
      id: 'lobby-1', visibility: 'public', playerCount: 1, maxPlayers: 8, isFull: false,
      players: [{ id: 8, username: '<img src=x onerror=alert(1)>', playerColor: '#123ABC', scene: 'run' }],
      sceneCounts: { lobby: 0, arena: 0, run: 1 }, worldStatus: 'active'
    },
    { id: 'lobby-2', visibility: 'public', playerCount: 8, maxPlayers: 8, isFull: true, players: [], sceneCounts: { lobby: 8, arena: 0, run: 0 } },
    { id: 'lobby-3', visibility: 'public', playerCount: 0, maxPlayers: 8, isFull: false, players: [], sceneCounts: { lobby: 0, arena: 0, run: 0 }, resetAt: new Date(now + 60000).toISOString(), worldStatus: 'reset_pending' }
  ];
  renderGame(<TitleScreen publicRooms={publicRooms} serverTime={new Date(now).toISOString()} onJoinLobby={onJoinLobby} />);

  const firstLobbyButton = screen.getByRole('button', { name: 'Join Lobby 1, 1 of 8' });
  const lobbyButtons = firstLobbyButton.parentElement.parentElement;
  expect(lobbyButtons).toHaveStyle({ display: 'grid', gridTemplateColumns: 'repeat(3, max-content)' });
  expect(firstLobbyButton.parentElement).toHaveStyle({ display: 'grid' });
  expect(screen.queryByRole('button', { name: /Lobby 1 player details/ })).not.toBeInTheDocument();
  expect(document.querySelector('[aria-label="Lobby 1 presence"]')).toHaveTextContent('LOBBY 0 · RUN 1 · PVP 0');
  fireEvent.click(firstLobbyButton);
  expect(onJoinLobby).toHaveBeenCalledWith(1);

  const fullRoomButton = screen.getByRole('button', { name: 'Join Lobby 2, 8 of 8, full' });
  expect(fullRoomButton).toBeDisabled();
  fireEvent.click(fullRoomButton);
  expect(onJoinLobby).toHaveBeenCalledTimes(1);
  expect(screen.getByText('⏳ World resets in 01:00')).toBeInTheDocument();
});

test('canvas sets dimensions, forwards its ref and removes its resize listener', () => {
  const rect = jest.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 640, height: 480 });
  const resize = jest.fn();
  const ref = createRef();
  const { unmount } = renderGame(<GameCanvas ref={ref} onResize={resize} />);
  const canvas = ref.current;
  expect(canvas.width).toBe(640);
  expect(canvas.height).toBe(480);
  expect(resize).toHaveBeenCalledWith({ width: 640, height: 480, canvas });
  fireEvent(window, new Event('resize'));
  expect(resize).toHaveBeenCalledTimes(2);
  unmount();
  fireEvent(window, new Event('resize'));
  expect(resize).toHaveBeenCalledTimes(2);
  expect(ref.current).toBeNull();
  rect.mockRestore();
});

test('HUD clamps health and exposes save and hotbar selection', () => {
  const onSave = jest.fn();
  const onSelect = jest.fn();
  const { rerender } = renderGame(<><HUD coins={12} health={150} maxHealth={100} scene="run" distanceMeters={42} toast="Saved" onSave={onSave} /><Hotbar items={[{ id: 'fist', name: 'Fists', icon: '👊' }, { id: 'sword', name: 'Sword', icon: '🗡️' }]} activeId="fist" onSelect={onSelect} /></>);
  expect(screen.getByRole('progressbar', { name: 'Health' }).getAttribute('aria-valuenow')).toBe('100');
  expect(screen.getByText('42m')).toBeInTheDocument();
  expect(screen.queryByText('ROOM 1')).not.toBeInTheDocument();
  expect(screen.queryByText('Duck Lobby')).not.toBeInTheDocument();
  expect(screen.getByRole('status').textContent).toBe('Saved');
  expect(screen.getByRole('button', { name: 'Fists' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'SAVE' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sword' }));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'Mute sound' })).toBeNull();
  expect(onSelect).toHaveBeenCalledWith('sword');
  rerender(<GameScope><HUD health={-5} maxHealth={0} showHints={false} /></GameScope>);
  expect(screen.getByRole('progressbar', { name: 'Health' }).getAttribute('aria-valuenow')).toBe('0');
  expect(screen.getByText('HP 0/0')).toBeTruthy();
  expect(screen.queryByText(/WASD/)).toBeNull();
});

test('header exposes the sound toggle and switches its accessible label when muted', () => {
  const originalEventSource = global.EventSource;
  global.EventSource = jest.fn(() => ({ close: jest.fn() }));
  const onToggleSound = jest.fn();
  const onAudioVolumeChange = jest.fn();
  const { rerender, unmount } = renderGame(<GameHeader user={{ id: 1, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} onToggleSound={onToggleSound} onAudioVolumeChange={onAudioVolumeChange} />);

  fireEvent.click(screen.getByRole('button', { name: 'Mute sound' }));
  expect(onToggleSound).toHaveBeenCalledTimes(1);
  const soundButton = screen.getByRole('button', { name: 'Mute sound' });
  expect(soundButton).toHaveStyle({ width: '116px' });
  fireEvent.mouseEnter(soundButton.parentElement);
  expect(screen.getByRole('group', { name: 'Audio volume controls' })).toBeInTheDocument();
  fireEvent.change(screen.getByRole('slider', { name: 'Sound effects volume' }), { target: { value: '35' } });
  fireEvent.change(screen.getByRole('slider', { name: 'Music volume' }), { target: { value: '60' } });
  expect(onAudioVolumeChange).toHaveBeenNthCalledWith(1, 'sound', 0.35);
  expect(onAudioVolumeChange).toHaveBeenNthCalledWith(2, 'music', 0.6);
  rerender(<GameScope><GameHeader user={{ id: 1, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} muted onToggleSound={onToggleSound} onAudioVolumeChange={onAudioVolumeChange} /></GameScope>);
  expect(screen.getByRole('button', { name: 'Turn sound on' })).toBeInTheDocument();
  expect(screen.queryByRole('group', { name: 'Audio volume controls' })).not.toBeInTheDocument();
  unmount();
  if (originalEventSource === undefined) delete global.EventSource;
  else global.EventSource = originalEventSource;
});

test('header uses scene-specific return actions and keeps room leaving separate', () => {
  const originalEventSource = global.EventSource;
  global.EventSource = jest.fn(() => ({ close: jest.fn() }));
  const onLeaveRoom = jest.fn();
  const onLeaveScene = jest.fn();
  const headerProps = {
    user: { id: 1, username: 'Alice', role: 'user' },
    onExpired: jest.fn(),
    onLogout: jest.fn(),
    roomId: 'a1b2c3d4',
    isGameActive: true,
    onLeaveRoom,
    onLeaveScene
  };
  const { rerender, unmount } = renderGame(<GameHeader {...headerProps} scene="arena" />);

  fireEvent.click(screen.getByRole('button', { name: 'Leave Arena' }));
  expect(onLeaveScene).toHaveBeenCalledTimes(1);
  expect(onLeaveRoom).not.toHaveBeenCalled();

  rerender(<GameScope><GameHeader {...headerProps} scene="run" /></GameScope>);
  fireEvent.click(screen.getByRole('button', { name: 'Leave Bubble Run' }));
  expect(onLeaveScene).toHaveBeenCalledTimes(2);

  rerender(<GameScope><GameHeader {...headerProps} scene="lobby" /></GameScope>);
  fireEvent.click(screen.getByRole('button', { name: 'Leave room' }));
  expect(onLeaveRoom).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Leave room' })).toHaveStyle({ height: '30px' });
  expect(screen.getByRole('button', { name: 'Log out' })).toHaveStyle({ height: '30px' });
  unmount();
  if (originalEventSource === undefined) delete global.EventSource;
  else global.EventSource = originalEventSource;
});

test('admin moderation shows a blinking report badge and reports restriction and release actions', async () => {
  let pending = true;
  let restricted = false;
  global.fetch = jest.fn(async (url, options = {}) => {
    if (url.startsWith('/api/admin/chat/reports/') && options.method === 'PUT') {
      pending = false;
      return { ok: true, json: async () => ({ ok: true }) };
    }
    if (url === '/api/admin/chat/reports') {
      return { ok: true, json: async () => ({ data: pending ? [{
        reportId: 7, senderId: '2', senderName: 'Oskar', reporterName: 'Gjest', reason: 'Harassment', body: 'Reported message'
      }] : [] }) };
    }
    if (url === '/api/admin/chat/restrictions' && !options.method) {
      return { ok: true, json: async () => ({ data: restricted ? [{ userId: '2', username: 'Oskar', reason: 'Harassment', expiresAt: new Date(Date.now() + 600000).toISOString() }] : [] }) };
    }
    if (url === '/api/admin/chat/restrictions/2' && options.method === 'POST') {
      restricted = true;
      return { ok: true, json: async () => ({ ok: true }) };
    }
    if (url === '/api/admin/chat/restrictions/2' && options.method === 'DELETE') {
      restricted = false;
      return { ok: true, json: async () => ({ ok: true }) };
    }
    return { ok: true, json: async () => ({ data: [] }) };
  });
  renderGame(<PlayerFeaturePanels isAdmin panels={{ moderation: <AdminChatModerationPanel active /> }} />);

  const moderationToggle = await screen.findByRole('button', { name: 'Chat moderation, 1 pending reports' });
  expect(moderationToggle).toHaveTextContent('⚠');
  fireEvent.click(moderationToggle);
  expect(await screen.findByRole('heading', { name: 'Pending reports' })).toBeInTheDocument();
  expect(await screen.findByText('Reported message')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Block from game for 10 minutes' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Oskar cannot play for 10 minutes. Chat remains available.');
  const restrictRequest = global.fetch.mock.calls.find(([url, options]) => url.endsWith('/restrictions/2') && options.method === 'POST');
  expect(JSON.parse(restrictRequest[1].body)).toEqual({ durationMinutes: 10, reason: 'Harassment' });

  fireEvent.click(screen.getByRole('button', { name: 'Mark reviewed' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Report reviewed.');
  expect(await screen.findByText('No pending reports.')).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Unblock player' }));
  expect(await screen.findByText('Oskar is unblocked and can play again.')).toBeInTheDocument();
});

test('game restriction notice counts down and announces an expired restriction', () => {
  jest.useFakeTimers().setSystemTime(10000);
  const onExpire = jest.fn();
  const restriction = { status: 'active', expiresAt: new Date(70000).toISOString() };
  const { rerender, unmount } = renderGame(<GameRestrictionNotice restriction={restriction} onExpire={onExpire} />);
  try {
    expect(screen.getByRole('alert')).toHaveTextContent('Time remaining: 1:00');
    act(() => jest.advanceTimersByTime(5000));
    expect(screen.getByRole('alert')).toHaveTextContent('Time remaining: 0:55');
    act(() => jest.advanceTimersByTime(55000));
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('restriction has ended');
    rerender(<GameScope><GameRestrictionNotice restriction={{ ...restriction, status: 'released' }} /></GameScope>);
    expect(screen.getByRole('status')).toHaveTextContent('restriction was lifted');
  } finally {
    unmount();
    jest.useRealTimers();
  }
});

test('chat focuses, sends trimmed messages, clears and closes; Escape does not send', () => {
  const onSend = jest.fn();
  const onChange = jest.fn();
  const onOpenChange = jest.fn();
  const { rerender } = renderGame(<GameChat open value="  hello  " messages={[{ id: 1, text: 'Duck: hi', color: '#0ff' }]} onSend={onSend} onChange={onChange} onOpenChange={onOpenChange} />);
  const input = screen.getByLabelText('Chat message');
  expect(document.activeElement).toBe(input);
  expect(input.maxLength).toBe(140);
  expect(screen.getByText('Duck: hi')).toBeTruthy();
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSend).toHaveBeenCalledWith('hello');
  expect(onChange).toHaveBeenCalledWith('');
  expect(onOpenChange).toHaveBeenCalledWith(false);
  rerender(<GameScope><GameChat open={false} /></GameScope>);
  rerender(<GameScope><GameChat open value="test" onSend={onSend} onOpenChange={onOpenChange} /></GameScope>);
  fireEvent.keyDown(screen.getByLabelText('Chat message'), { key: 'Escape' });
  expect(onSend).toHaveBeenCalledTimes(1);
});

test('player feature panels are exclusive, keyboard dismissible, and restore focus', () => {
  renderGame(<PlayerFeaturePanels />);
  const chatToggle = screen.getByRole('button', { name: 'Chat' });
  const statisticsToggle = screen.getByRole('button', { name: 'Statistics' });
  fireEvent.click(chatToggle);
  expect(screen.getByRole('dialog', { name: 'PLAYER CHAT' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  fireEvent.click(statisticsToggle);
  expect(screen.queryByRole('dialog', { name: 'PLAYER CHAT' })).not.toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'PLAYER STATISTICS' })).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(statisticsToggle).toHaveFocus();
});

test('player feature navigation adds a centered, focus-managed statistics leaderboard between statistics and transfers', async () => {
  const statistics = { totalRunDistanceM: 0, earnedDuckcoins: 0, collectedOrbs: 0, confirmedArenaHits: 0, frags: 0, deaths: 0, kdRatio: 0, runAttempts: 0, bestRunDistanceM: 0, longestRunSurvivalMs: 0, totalActiveSeconds: 0, longestActiveSessionSeconds: 0, coinsSpent: 0, coinsSent: 0, coinsReceived: 0 };
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ data: [
      { ...statistics, userId: '1', displayName: 'Voltg3', totalRunDistanceM: 100, earnedDuckcoins: 50, frags: 2, deaths: 4 },
      { ...statistics, userId: '2', displayName: 'Oskar', totalRunDistanceM: 400, earnedDuckcoins: 12, frags: 8, deaths: 2 },
      { ...statistics, userId: '3', displayName: 'Gjest', totalRunDistanceM: 0, earnedDuckcoins: 0 }
    ] })
  }));
  renderGame(<PlayerFeaturePanels panels={{ leaderboard: <PlayerLeaderboardPanel userId="1" /> }} />);
  const nav = screen.getByRole('navigation', { name: 'Player features' });
  expect(Array.from(nav.querySelectorAll('button')).map(button => button.getAttribute('aria-label'))).toEqual([
    'Chat', 'Statistics', 'Statistics ranking', 'Duckcoin Transfer'
  ]);
  fireEvent.click(screen.getByRole('button', { name: 'Statistics ranking' }));
  const dialog = await screen.findByRole('dialog', { name: 'PLAYER STATISTICS RANKING' });
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  const table = await screen.findByRole('table', { name: 'Player rankings' });
  expect(table.rows[1]).toHaveTextContent('1Oskar');
  expect(table.rows[2]).toHaveTextContent('2Voltg3');
  expect(table.rows[3]).toHaveTextContent('3Gjest');
  expect(table.querySelectorAll('col')[1]).toHaveStyle({ width: '40%' });
  expect(table.rows[2].querySelector('th[scope="row"]')).toHaveStyle({ color: '#ffd35a', fontWeight: 'bold' });
  fireEvent.change(screen.getByLabelText('Rank players by'), { target: { value: 'earnedDuckcoins' } });
  expect(table.rows[1]).toHaveTextContent('1Voltg3');
  expect(table.rows[2]).toHaveTextContent('2Oskar');
  expect(table.rows[3]).toHaveTextContent('3Gjest');
  fireEvent.change(screen.getByLabelText('Rank players by'), { target: { value: 'deaths' } });
  expect(table.rows[1]).toHaveTextContent('1Voltg3');
  expect(table.rows[2]).toHaveTextContent('2Oskar');
  expect(table.rows[3]).toHaveTextContent('3Gjest');
  fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
  expect(screen.getByRole('button', { name: 'Refresh ranking' })).toHaveFocus();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'PLAYER STATISTICS RANKING' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Statistics ranking' })).toHaveFocus();
});

test('persistent chat loads history and sends a plain-text message through the authenticated socket', async () => {
  const message = { id: '42', clientMessageId: 'message-42', senderId: '1', senderName: 'Player 1', senderColor: '#12ABEF', recipientId: null, channel: 'global', body: '<script>hello</script>', createdAt: new Date().toISOString() };
  const socket = {
    connected: true,
    on: jest.fn(),
    off: jest.fn(),
    emit: jest.fn((event, payload, callback) => callback({ ok: true, message, duplicate: false }))
  };
  global.fetch = jest.fn(async url => ({
    ok: true,
    json: async () => {
      if (url === '/api/chat/players') return { currentUserId: '1', data: [
        { userId: '1', displayName: 'Player 1', online: true },
        { userId: '2', displayName: 'Player 2', online: false },
        { userId: '3', displayName: 'Gjest', online: true }
      ] };
      if (url === '/api/chat/blocks' || url === '/api/chat/mutes') return { data: [] };
      if (url.startsWith('/api/chat/messages')) return { messages: [], hasMore: false, nextCursor: null };
      return { ok: true };
    }
  }));
  renderGame(<PlayerFeaturePanels panels={{ chat: <GameChat socket={socket} user={{ id: '1', username: 'Player 1' }} active /> }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
  expect(await screen.findByText('No messages yet.')).toBeInTheDocument();
  const input = screen.getByLabelText('Chat message');
  fireEvent.change(input, { target: { value: '  hello arena  ' } });
  fireEvent.submit(input.closest('form'));
  await waitFor(() => expect(socket.emit).toHaveBeenCalledWith('chat:send', expect.objectContaining({ channel: 'global', body: 'hello arena' }), expect.any(Function)));
  expect(await screen.findByText('<script>hello</script>')).toBeInTheDocument();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Private' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Private message recipient' }));
  const onlineRecipient = await screen.findByRole('option', { name: 'Gjest online' });
  const offlineRecipient = screen.getByRole('option', { name: 'Player 2 offline' });
  expect(onlineRecipient.querySelector('span:last-child')).toHaveStyle({ color: '#43e89b' });
  expect(onlineRecipient.compareDocumentPosition(offlineRecipient) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole('option', { name: 'Player 1 online' })).not.toBeInTheDocument();
  fireEvent.click(onlineRecipient);
  const presenceHandler = socket.on.mock.calls.find(([event]) => event === 'chat:presence')[1];
  act(() => presenceHandler({ userId: '2', online: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Private message recipient' }));
  const updatedOnlineRecipient = screen.getByRole('option', { name: 'Player 2 online' });
  const selectedRecipient = screen.getByRole('button', { name: 'Private message recipient' });
  expect(screen.getByRole('option', { name: 'Gjest online' }).compareDocumentPosition(updatedOnlineRecipient) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(selectedRecipient).toHaveTextContent('Gjest');
});

test('statistics show a finite K/D value when a player has no deaths', async () => {
  const statistics = {
    totalRunDistanceM: 0, earnedDuckcoins: 0, collectedOrbs: 0, confirmedArenaHits: 4,
    frags: 3, deaths: 0, kdRatio: 3, runAttempts: 0, bestRunDistanceM: 0,
    longestRunSurvivalMs: 0, totalActiveSeconds: 0, longestActiveSessionSeconds: 0,
    coinsSpent: 0, coinsSent: 0, coinsReceived: 0
  };
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ data: statistics }) }));
  renderGame(<PlayerStatisticsPanel />);
  expect(await screen.findByText('K/D ratio')).toBeInTheDocument();
  expect(screen.getByText('K/D ratio').nextSibling).toHaveTextContent('3');
  expect(screen.getByText('K/D ratio').nextSibling).toHaveStyle({ textAlign: 'left' });
});

test('chat applies live presence changes received before the player directory loads', async () => {
  let resolvePlayers;
  const playerDirectory = new Promise(resolve => { resolvePlayers = resolve; });
  const socket = { connected: true, on: jest.fn(), off: jest.fn(), emit: jest.fn() };
  global.fetch = jest.fn(async url => {
    if (url === '/api/chat/players') return playerDirectory;
    return { ok: true, json: async () => ({ data: [] }) };
  });
  renderGame(<PlayerFeaturePanels panels={{ chat: <GameChat socket={socket} user={{ id: '1', username: 'Player 1' }} active /> }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Private' }));
  await waitFor(() => expect(socket.on).toHaveBeenCalledWith('chat:presence', expect.any(Function)));
  const presenceHandler = socket.on.mock.calls.find(([event]) => event === 'chat:presence')[1];
  act(() => presenceHandler({ userId: '2', online: true }));
  resolvePlayers({ ok: true, json: async () => ({ currentUserId: '1', data: [
    { userId: '1', displayName: 'Player 1', online: true },
    { userId: '2', displayName: 'Alpha', online: false },
    { userId: '3', displayName: 'Gjest', online: false }
  ] }) });
  const recipientPicker = await screen.findByRole('button', { name: 'Private message recipient' });
  await waitFor(() => expect(recipientPicker).toBeEnabled());
  fireEvent.click(recipientPicker);
  expect(await screen.findByRole('option', { name: 'Alpha online' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Gjest offline' })).toBeInTheDocument();
});

test('personal statistics stay separate from the leaderboard', async () => {
  const statistics = {
    totalRunDistanceM: 1200, earnedDuckcoins: 50, collectedOrbs: 6, confirmedArenaHits: 4,
    frags: 3, deaths: 1, kdRatio: 3, runAttempts: 2, bestRunDistanceM: 800,
    longestRunSurvivalMs: 120000, totalActiveSeconds: 3600, longestActiveSessionSeconds: 900,
    coinsSpent: 20, coinsSent: 10, coinsReceived: 5
  };
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ data: statistics }) }));
  renderGame(<PlayerStatisticsPanel user={{ id: '1', username: 'Voltg3' }} />);
  expect(await screen.findByText('K/D ratio')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /K\/D ratio:/ })).toHaveAttribute('title', expect.stringContaining('player eliminations divided by deaths'));
  expect(screen.getAllByRole('button', { name: /:/ })).toHaveLength(14);
  expect(screen.queryByText('Compare your statistics')).not.toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('chat hides directory players and blocks sends when the authenticated session identity differs', async () => {
  const socket = { connected: true, on: jest.fn(), off: jest.fn(), emit: jest.fn() };
  global.fetch = jest.fn(async url => ({
    ok: true,
    json: async () => url === '/api/chat/players'
      ? { currentUserId: '2', data: [{ userId: '1', displayName: 'Voltg3', online: true }, { userId: '3', displayName: 'Gjest', online: true }] }
      : { data: [] }
  }));
  renderGame(<GameChat socket={socket} user={{ id: '1', username: 'Voltg3' }} active />);
  expect(await screen.findByRole('alert')).toHaveTextContent('signed-in account has changed');
  expect(screen.queryByLabelText('Private message recipient')).not.toBeInTheDocument();
  expect(screen.queryByText('Gjest')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Chat message'), { target: { value: 'hello' } });
  fireEvent.submit(screen.getByLabelText('Chat message').closest('form'));
  expect(socket.emit).not.toHaveBeenCalledWith('chat:send', expect.anything(), expect.anything());
});

test('transfer history and recipients are cleared when the API session does not match the displayed player', async () => {
  global.fetch = jest.fn(async url => ({
    ok: true,
    json: async () => url === '/api/chat/players'
      ? { currentUserId: '9', data: [{ userId: '2', displayName: 'Player 2', online: true }, { userId: '3', displayName: 'Gjest', online: false }] }
      : url === '/api/transfers'
        ? { data: [{ id: 'foreign-transfer', senderId: '1', senderName: 'Player 1', recipientId: '2', recipientName: 'Player 2', amount: 100, status: 'pending' }] }
        : url === '/api/game/progress' ? { coins: 999 } : { data: [] }
  }));
  renderGame(<DuckcoinTransferPanel user={{ id: '2', username: 'Player 2' }} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('signed-in account has changed');
  expect(screen.queryByText('From Player 1')).not.toBeInTheDocument();
  expect(screen.getByText('Available balance: 0 Duckcoins')).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /Gjest/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Send offer' })).toBeDisabled();
});

test('Duckcoin transfer panel marks incoming offers read and accepts them once', async () => {
  const transfer = {
    id: '01234567-89ab-4cde-8abc-0123456789ab', senderId: '1', senderName: 'Player 1',
    recipientId: '2', recipientName: 'Player 2', amount: 100, message: 'For the run',
    status: 'pending', createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60000).toISOString()
  };
  const onBalanceChanged = jest.fn();
  const socket = { on: jest.fn(), off: jest.fn() };
  global.fetch = jest.fn(async (url, options = {}) => ({
    ok: true,
    json: async () => {
      if (url === '/api/transfers') return { data: [transfer] };
      if (url === '/api/chat/players') return { currentUserId: '2', data: [
        { userId: '1', displayName: 'Player 1', online: true },
        { userId: '2', displayName: 'Player 2', online: true },
        { userId: '3', displayName: 'Gjest', online: false }
      ] };
      if (url === '/api/game/progress') return { coins: 50 };
      if (url === '/api/transfers/read') return { ok: true };
      if (url.endsWith('/accept')) return { transfer: { ...transfer, status: 'accepted' }, balances: [{ userId: '2', balance: 150 }] };
      throw new Error(`Unexpected request: ${options.method || 'GET'} ${url}`);
    }
  }));
  renderGame(<DuckcoinTransferPanel user={{ id: '2', username: 'Player 2' }} socket={socket} onBalanceChanged={onBalanceChanged} />);
  expect(await screen.findByText('From Player 1 · 100 Duckcoins')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Transfer recipient' }));
  expect(screen.getByRole('option', { name: 'Player 1 online' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Gjest offline' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Player 2 online' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('option', { name: 'Player 1 online' }));
  const presenceHandler = socket.on.mock.calls.find(([event]) => event === 'chat:presence')[1];
  act(() => presenceHandler({ userId: '3', online: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Transfer recipient' }));
  expect(screen.getByRole('option', { name: 'Gjest online' }).compareDocumentPosition(screen.getByRole('option', { name: 'Player 1 online' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Transfer recipient' })).toHaveTextContent('Player 1');
  expect(global.fetch).toHaveBeenCalledWith('/api/transfers/read', expect.objectContaining({ method: 'POST' }));
  fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
  expect(await screen.findByText('Transfer accepted.')).toBeInTheDocument();
  expect(onBalanceChanged).toHaveBeenCalledWith(150);
});

test('modal displays supplied content and invokes close', () => {
  const onClose = jest.fn();
  const { rerender } = renderGame(<GameModal open title="HAT SHOP" onClose={onClose}><ModalGrid><ModalCard>Hat</ModalCard></ModalGrid></GameModal>);
  expect(screen.getByRole('dialog', { name: 'HAT SHOP' })).toBeTruthy();
  expect(screen.getByText('Hat')).toBeTruthy();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(2);
  rerender(<GameScope><GameModal title="HAT SHOP" /></GameScope>);
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('modal moves focus inside, traps tab navigation, and restores focus on close', () => {
  const onClose = jest.fn();
  const { rerender } = renderGame(<><button>Open modal</button><GameModal title="HAT SHOP" /></>);
  const opener = screen.getByRole('button', { name: 'Open modal' });
  opener.focus();
  rerender(<GameScope><><button>Open modal</button><GameModal open title="HAT SHOP" onClose={onClose}><button>First action</button></GameModal></></GameScope>);

  const close = screen.getByRole('button', { name: 'Close' });
  const action = screen.getByRole('button', { name: 'First action' });
  expect(close).toHaveFocus();
  action.focus();
  fireEvent.keyDown(action, { key: 'Tab' });
  expect(close).toHaveFocus();
  fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
  expect(action).toHaveFocus();
  fireEvent.click(close);
  expect(onClose).toHaveBeenCalledTimes(1);
  rerender(<GameScope><><button>Open modal</button><GameModal title="HAT SHOP" onClose={onClose} /></></GameScope>);
  expect(opener).toHaveFocus();
});

test('station panels expose API-backed shop purchases, equipment selection, and mission availability', async () => {
  const onBuy = jest.fn();
  const onEquip = jest.fn();
  const { rerender } = renderGame(
    <StationPanel
      station={{ a: { target: 'wps' } }}
      coins={1000}
      inventory={['fist']}
      equipment={{ weapon: 'fist', hat: 'none' }}
      missions={{}}
      onBuy={onBuy}
      onEquip={onEquip}
    />
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Buy · 800' }));
  expect(onBuy).toHaveBeenCalledWith('weapon', expect.objectContaining({ id: 'sword', p: 800 }));
  expect(screen.getByText('20 DMG')).toHaveStyle({ color: '#ffd700' });
  expect(global.fetch).toHaveBeenCalledWith('/api/catalog/weapons', { signal: expect.any(AbortSignal) });

  rerender(
    <GameScope>
      <StationPanel
        station={{ a: { target: 'wps' } }}
        coins={200}
        inventory={['fist', 'sword']}
        equipment={{ weapon: 'fist', hat: 'none' }}
        onBuy={onBuy}
        onEquip={onEquip}
      />
    </GameScope>
  );
  fireEvent.click((await screen.findAllByRole('button', { name: 'Equip' }))[0]);
  expect(onEquip).toHaveBeenCalledWith('weapon', 'sword');

  rerender(
    <GameScope>
      <StationPanel
        station={{ a: { target: 'hats' } }}
        coins={100}
        inventory={[]}
        equipment={{ weapon: 'fist', hat: 'none' }}
        onBuy={onBuy}
        onEquip={onEquip}
      />
    </GameScope>
  );
  expect(await screen.findByLabelText('Red Cap preview')).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Buy · 40' }));
  expect(onBuy).toHaveBeenCalledWith('hat', expect.objectContaining({ id: 'cap', p: 40 }));
  rerender(
    <GameScope>
      <StationPanel
        station={{ a: { target: 'accessories' } }}
        coins={100}
        inventory={[]}
        equipment={{ accessory: 'none' }}
        onBuy={onBuy}
        onEquip={onEquip}
      />
    </GameScope>
  );
  const beakPreview = await screen.findByLabelText('Duck Beak preview');
  expect(beakPreview.querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);
  expect(beakPreview).not.toHaveTextContent('🟡');
  expect(global.fetch).toHaveBeenCalledWith('/api/catalog/accessories', { signal: expect.any(AbortSignal) });
  fireEvent.click((await screen.findAllByRole('button', { name: 'Equip' }))[0]);
  expect(onEquip).toHaveBeenCalledWith('accessory', 'duck_beak');

  rerender(
    <GameScope>
      <StationPanel
        station={{ a: { target: 'items' } }}
        coins={6}
        healingInventory={[{ itemKey: 'apple', quantity: 2 }]}
        onBuy={onBuy}
      />
    </GameScope>
  );
  expect(await screen.findByText('Apple')).toBeInTheDocument();
  expect(screen.getByText('+5 HP')).toBeInTheDocument();
  expect(screen.getByText('Owned: 2')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'BUY · 5' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'BUY · 10' })).toBeDisabled();
  expect(screen.queryByText('Purchases are server-validated; run rewards use bounded client events.')).not.toBeInTheDocument();
  const healingCards = Array.from(document.querySelectorAll('[data-healing-item]'));
  expect(healingCards).toHaveLength(3);
  expect(healingCards.every(card => getComputedStyle(card).minHeight === '202px')).toBe(true);
  const healingBuyButtons = healingCards.map(card => card.querySelector('button'));
  expect(healingBuyButtons.map(button => button.textContent)).toEqual(['BUY · 5', 'BUY · 10', 'BUY · 50']);
  expect(healingBuyButtons.every(button => getComputedStyle(button).width === '100%' && getComputedStyle(button).minHeight === '34px' && getComputedStyle(button).whiteSpace === 'nowrap')).toBe(true);
  expect(screen.getByRole('img', { name: 'Apple icon' })).toHaveStyle({ filter: 'none', opacity: '1' });
  expect(screen.getByRole('img', { name: 'Chicken Leg icon' })).toHaveStyle({ filter: 'none', opacity: '1' });
  expect(screen.getByRole('img', { name: 'Medkit icon' })).toHaveStyle({ filter: 'none', opacity: '1' });
  expect(screen.getByRole('button', { name: 'BUY · 5' })).toHaveStyle({ width: '100%', minHeight: '34px' });
  fireEvent.click(screen.getByRole('button', { name: 'BUY · 5' }));
  expect(onBuy).toHaveBeenCalledWith('healing', expect.objectContaining({ id: 'apple', healAmount: 5 }));
  expect(global.fetch).toHaveBeenCalledWith('/api/catalog/healing-items', { signal: expect.any(AbortSignal) });

  rerender(
    <GameScope>
      <StationPanel
        station={{ a: { target: 'ms' } }}
        missions={{
          loading: false,
          categories: [
            makeMissionCategory('distance', { cumulativeProgress: 120 }),
            makeMissionCategory('orbs', { cumulativeProgress: 4 }),
            makeMissionCategory('hits'),
            makeMissionCategory('player_hunter')
          ]
        }}
      />
    </GameScope>
  );
  expect(screen.getByText('120/300 m')).toBeInTheDocument();
  expect(screen.getByText('4/15')).toBeInTheDocument();
  expect(screen.getAllByText(/Unavailable · authoritative gameplay support is not implemented/)).toHaveLength(2);
  expect(screen.getByRole('progressbar', { name: 'Distance Runner tier I progress' })).toHaveAttribute('aria-valuenow', '120');
  expect(screen.getByText('Travel 300 m total in Bubble Run')).toBeInTheDocument();
});

test('mission categories navigate between active overview and ten milestone cards with real completion history', () => {
  const categories = [
    makeMissionCategory('distance', { cumulativeProgress: 300, completedCount: 1 }),
    makeMissionCategory('orbs'),
    makeMissionCategory('hits'),
    makeMissionCategory('player_hunter')
  ];
  const { rerender } = renderGame(
    <StationPanel station={{ a: { target: 'ms' } }} missions={{ categories, recentlyCompleted: [] }} />
  );
  expect(screen.getByText('ACTIVE MISSIONS')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Distance Runner 1\/10 complete/ })).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByText('300/600 m')).toBeInTheDocument();
  expect(screen.getAllByText(/Unavailable · authoritative gameplay support is not implemented/)).toHaveLength(2);

  fireEvent.click(screen.getByRole('button', { name: /Distance Runner 1\/10 complete/ }));
  expect(screen.getByRole('region', { name: 'Distance Runner mission tiers' })).toBeInTheDocument();
  expect(screen.getAllByRole('progressbar')).toHaveLength(10);
  expect(screen.getByText('COMPLETE')).toBeInTheDocument();
  expect(screen.getByText('Completed · +100 duckcoins')).toBeInTheDocument();
  expect(screen.getAllByText('Locked · complete tier II first')).toHaveLength(8);
  expect(screen.getByRole('progressbar', { name: 'Distance Runner tier II progress' })).toHaveAttribute('aria-valuenow', '300');

  const completedProgress = screen.getByRole('progressbar', { name: 'Distance Runner tier I progress' });
  const completedCard = completedProgress.parentElement.parentElement;
  const noPulseClassName = completedCard.className;
  expect(completedCard).toHaveStyle({ opacity: '0.88' });

  rerender(
    <GameScope>
      <StationPanel station={{ a: { target: 'ms' } }} missions={{ categories, recentlyCompleted: ['dist'] }} />
    </GameScope>
  );
  const pulsingCard = screen.getByRole('progressbar', { name: 'Distance Runner tier I progress' }).parentElement.parentElement;
  const styles = Array.from(document.querySelectorAll('style[data-styled]')).map(style => style.textContent).join('\n');
  expect(pulsingCard.className).not.toBe(noPulseClassName);
  expect(styles).toMatch(/animation:[^;]*700ms ease-out/);
  expect(styles).toMatch(/prefers-reduced-motion:\s*reduce/);

  fireEvent.click(screen.getByRole('button', { name: /Distance Runner 1\/10 complete/ }));
  expect(screen.getByText('ACTIVE MISSIONS')).toBeInTheDocument();
});

test('legacy completion without reward history remains completed without inventing a coin award', () => {
  const categories = [
    makeMissionCategory('distance', { cumulativeProgress: 360, completedCount: 1, legacyProgressCompletion: true }),
    makeMissionCategory('orbs'),
    makeMissionCategory('hits'),
    makeMissionCategory('player_hunter')
  ];
  renderGame(<StationPanel station={{ a: { target: 'ms' } }} missions={{ categories }} />);
  fireEvent.click(screen.getByRole('button', { name: /Distance Runner 1\/10 complete/ }));
  expect(screen.getByText('Prior reward unknown')).toBeInTheDocument();
  expect(screen.getByText('Completed from saved progress · prior award amount unknown')).toBeInTheDocument();
  expect(screen.queryByText('+0 duckcoins')).toBeNull();
  expect(screen.getByRole('progressbar', { name: 'Distance Runner tier I progress' })).toHaveAttribute('aria-valuenow', '300');
});

test('mission station shows loading, retryable API errors, and empty states', () => {
  const onRetryMissions = jest.fn();
  const { rerender } = renderGame(<StationPanel station={{ a: { target: 'ms' } }} missions={{ loading: true, categories: [] }} onRetryMissions={onRetryMissions} />);
  expect(screen.getByText('Loading missions…')).toBeInTheDocument();
  rerender(<GameScope><StationPanel station={{ a: { target: 'ms' } }} missions={{ loading: false, error: 'Offline', categories: [] }} onRetryMissions={onRetryMissions} /></GameScope>);
  expect(screen.getByRole('alert')).toHaveTextContent('Offline');
  fireEvent.click(screen.getByRole('button', { name: 'Retry missions' }));
  expect(onRetryMissions).toHaveBeenCalledTimes(1);
  rerender(<GameScope><StationPanel station={{ a: { target: 'ms' } }} missions={{ loading: false, categories: [] }} /></GameScope>);
  expect(screen.getByText('No missions are available.')).toBeInTheDocument();
});

test('shop catalogs show loading, retry errors, and empty results', async () => {
  global.fetch.mockReset()
    .mockRejectedValueOnce(new Error('Catalog unavailable.'))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) });
  renderGame(<StationPanel station={{ a: { target: 'wps' } }} />);

  expect(screen.getByText('Loading weapon catalog…')).toBeInTheDocument();
  expect(await screen.findByRole('alert')).toHaveTextContent('Catalog unavailable.');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('No weapons available.')).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(2);
});