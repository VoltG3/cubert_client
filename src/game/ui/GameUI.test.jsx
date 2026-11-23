import React, { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameCanvas, GameChat, GameModal, GameScope, Hotbar, HUD, ModalCard, ModalGrid, TitleScreen } from './index';
import GameHeader from './GameHeader';
import StationPanel from './StationPanel';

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

test('station panels expose shop purchases, equipment selection, and mission availability', () => {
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
  fireEvent.click(screen.getByRole('button', { name: 'Buy · 800' }));
  expect(onBuy).toHaveBeenCalledWith('weapon', expect.objectContaining({ id: 'sword', p: 800 }));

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
  fireEvent.click(screen.getAllByRole('button', { name: 'Equip' })[0]);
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
  expect(screen.getByLabelText('Red Cap preview')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Buy · 40' }));
  expect(onBuy).toHaveBeenCalledWith('hat', expect.objectContaining({ id: 'cap', p: 40 }));

  rerender(
    <GameScope>
      <StationPanel
        station={{ a: { target: 'ms' } }}
        missions={{ progress: { dist: 120, orbs: 4 }, completed: [] }}
      />
    </GameScope>
  );
  expect(screen.getByText('Distance: 120/300')).toBeInTheDocument();
  expect(screen.getByText('Orbs: 4/15')).toBeInTheDocument();
  expect(screen.getAllByText('Unavailable: multiplayer combat is not implemented.')).toHaveLength(2);
});