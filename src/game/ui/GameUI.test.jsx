import React, { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameCanvas, GameChat, GameModal, GameScope, Hotbar, HUD, ModalCard, ModalGrid, TitleScreen } from './index';
import GameHeader from './GameHeader';
import StationPanel from './StationPanel';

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
  fireEvent.click(screen.getByText('Lobby 5'));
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
  expect(screen.getByRole('button', { name: 'Lobby 5' })).toBeDisabled();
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
  const { rerender } = renderGame(<><HUD coins={12} health={150} maxHealth={100} progress="Distance 42" room="ROOM 1" toast="Saved" onSave={onSave} /><Hotbar items={[{ id: 'fist', name: 'Fists', icon: '👊' }, { id: 'sword', name: 'Sword', icon: '🗡️' }]} activeId="fist" onSelect={onSelect} /></>);
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
  expect(screen.getByText('Distance 42')).toBeTruthy();
  expect(screen.getByText('ROOM 1')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toBe('Saved');
  expect(screen.getByRole('button', { name: 'Fists' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByText('💾 Save'));
  fireEvent.click(screen.getByRole('button', { name: 'Sword' }));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'Mute sound' })).toBeNull();
  expect(onSelect).toHaveBeenCalledWith('sword');
  rerender(<GameScope><HUD health={-5} maxHealth={0} showHints={false} /></GameScope>);
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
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
          data: [
            { missionKey: 'dist', title: 'Distance Runner', description: 'Run 300 m in Bubble Run', eventType: 'run_distance_m', targetValue: 300, rewardCoins: 100, progressValue: 120, available: true },
            { missionKey: 'orbs', title: 'Orb Collector', description: 'Collect 15 orbs', eventType: 'orb_collected', targetValue: 15, rewardCoins: 80, progressValue: 4, available: true },
            { missionKey: 'hits', title: 'Arena Fighter', description: 'Land 20 hits', eventType: 'arena_hit_confirmed', targetValue: 20, rewardCoins: 150, progressValue: 0, available: false },
            { missionKey: 'pk', title: 'Player Hunter', description: 'Defeat one player', eventType: 'arena_player_defeated', targetValue: 1, rewardCoins: 250, progressValue: 0, available: false }
          ]
        }}
      />
    </GameScope>
  );
  expect(screen.getByText('120/300 m')).toBeInTheDocument();
  expect(screen.getByText('4/15')).toBeInTheDocument();
  expect(screen.getAllByText('Arena combat unavailable')).toHaveLength(2);
  expect(screen.getByRole('progressbar', { name: 'Distance Runner progress' })).toHaveAttribute('aria-valuenow', '120');
  expect(screen.getByText('Run 300 m in Bubble Run')).toBeInTheDocument();
});

test('mission completion pulse applies only while a mission is recently completed', () => {
  const mission = {
    missionKey: 'dist',
    title: 'Distance Runner',
    description: 'Run 300 m in Bubble Run',
    eventType: 'run_distance_m',
    targetValue: 300,
    rewardCoins: 100,
    progressValue: 300,
    available: true
  };
  const { rerender } = renderGame(
    <StationPanel station={{ a: { target: 'ms' } }} missions={{ data: [mission], recentlyCompleted: [] }} />
  );
  const progress = screen.getByRole('progressbar', { name: 'Distance Runner progress' });
  const card = progress.parentElement;
  const incompleteClassName = card.className;

  rerender(
    <GameScope>
      <StationPanel station={{ a: { target: 'ms' } }} missions={{ data: [mission], recentlyCompleted: ['dist'] }} />
    </GameScope>
  );
  const completedCard = screen.getByRole('progressbar', { name: 'Distance Runner progress' }).parentElement;
  const styles = Array.from(document.querySelectorAll('style[data-styled]')).map(style => style.textContent).join('\n');
  expect(completedCard.className).not.toBe(incompleteClassName);
  expect(styles).toMatch(/animation:[^;]*700ms ease-out/);
  expect(styles).toMatch(/prefers-reduced-motion:\s*reduce/);

  rerender(
    <GameScope>
      <StationPanel station={{ a: { target: 'ms' } }} missions={{ data: [mission], recentlyCompleted: [] }} />
    </GameScope>
  );
  expect(screen.getByRole('progressbar', { name: 'Distance Runner progress' }).parentElement.className).toBe(incompleteClassName);
});

test('mission station shows loading, retryable API errors, and empty states', () => {
  const onRetryMissions = jest.fn();
  const { rerender } = renderGame(<StationPanel station={{ a: { target: 'ms' } }} missions={{ loading: true, data: [] }} onRetryMissions={onRetryMissions} />);
  expect(screen.getByText('Loading missions…')).toBeInTheDocument();
  rerender(<GameScope><StationPanel station={{ a: { target: 'ms' } }} missions={{ loading: false, error: 'Offline', data: [] }} onRetryMissions={onRetryMissions} /></GameScope>);
  expect(screen.getByRole('alert')).toHaveTextContent('Offline');
  fireEvent.click(screen.getByRole('button', { name: 'Retry missions' }));
  expect(onRetryMissions).toHaveBeenCalledTimes(1);
  rerender(<GameScope><StationPanel station={{ a: { target: 'ms' } }} missions={{ loading: false, data: [] }} /></GameScope>);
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