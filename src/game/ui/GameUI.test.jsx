import React, { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { GameCanvas, GameChat, GameModal, GameScope, Hotbar, HUD, ModalCard, ModalGrid, TitleScreen } from './index';
import GameHeader from './GameHeader';
import StationPanel from './StationPanel';
import ArenaRespawnOverlay from './ArenaRespawnOverlay';

const originalFetch = global.fetch;

beforeEach(() => {
  global.fetch = jest.fn(async url => ({
    ok: true,
    json: async () => ({
      data: url.endsWith('/weapons') ? [
        { weaponKey: 'fist', name: 'Fists', icon: '👊', price: 0, weaponType: 'melee', damage: 8 },
        { weaponKey: 'sword', name: 'Sword', icon: '🗡️', price: 800, weaponType: 'melee', damage: 20 },
        { weaponKey: 'katana', name: 'Katana', icon: '⚔️', price: 2000, weaponType: 'melee', damage: 15 }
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
  expect(lobbyButtons).toHaveStyle({ display: 'flex', flexWrap: 'nowrap', overflowX: 'auto' });
  expect(firstLobbyButton.parentElement).toHaveStyle({ flex: '0 0 auto' });
  expect(screen.getByRole('button', { name: 'Show Lobby 1 player details' })).toBeInTheDocument();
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
  const { rerender, unmount } = renderGame(<GameHeader user={{ id: 1, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} onToggleSound={onToggleSound} />);

  fireEvent.click(screen.getByRole('button', { name: 'Mute sound' }));
  expect(onToggleSound).toHaveBeenCalledTimes(1);
  rerender(<GameScope><GameHeader user={{ id: 1, username: 'Alice', role: 'user' }} onExpired={jest.fn()} onLogout={jest.fn()} muted onToggleSound={onToggleSound} /></GameScope>);
  expect(screen.getByRole('button', { name: 'Turn sound on' })).toBeInTheDocument();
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
  unmount();
  if (originalEventSource === undefined) delete global.EventSource;
  else global.EventSource = originalEventSource;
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