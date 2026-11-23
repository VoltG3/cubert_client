import GameEngine from './GameEngine';

function makeCanvas(width = 800, height = 600) {
  const gradient = { addColorStop: jest.fn() };
  const ctx = {
    beginPath: jest.fn(),
    arc: jest.fn(),
    ellipse: jest.fn(),
    fill: jest.fn(),
    fillRect: jest.fn(),
    stroke: jest.fn(),
    strokeRect: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    fillText: jest.fn(),
    save: jest.fn(),
    restore: jest.fn(),
    createLinearGradient: jest.fn(() => gradient),
  };
  return { width, height, getContext: jest.fn(() => ctx), ctx };
}

test('moves and double-jumps with the original fixed-frame physics', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.start('lobby', 'Player');
  const startX = engine.player.x;
  engine.handleKeyDown({ code: 'ArrowRight', preventDefault: jest.fn(), target: { tagName: 'BODY' } });
  engine.update();
  expect(engine.player.x).toBeGreaterThan(startX);
  engine.handleKeyUp({ code: 'ArrowRight' });

  engine.handleKeyDown({ code: 'Space', preventDefault: jest.fn(), target: { tagName: 'BODY' } });
  expect(engine.player.vy).toBe(-12);
  expect(engine.player.jumps).toBe(1);
  engine.handleKeyUp({ code: 'Space' });
  engine.handleKeyDown({ code: 'Space', preventDefault: jest.fn(), target: { tagName: 'BODY' } });
  expect(engine.player.vy).toBe(-12);
  expect(engine.player.jumps).toBe(0);
  engine.destroy();
});

test('lands on a platform and restores both jumps', () => {
  const engine = new GameEngine(makeCanvas());
  engine.start('lobby');
  engine.player.x = 480;
  engine.player.y = engine.groundY() - 140;
  engine.player.vy = 10;
  engine.player.jumps = 0;
  engine.update();
  expect(engine.player.y).toBe(engine.groundY() - 130 - 10);
  expect(engine.player.vy).toBe(0);
  expect(engine.player.jumps).toBe(2);
  engine.destroy();
});

test('activates shop stations and enters the arena and Bubble Run scenes', () => {
  const onStationInteract = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onStationInteract });
  engine.start('lobby');

  engine.player.x = 800;
  engine.interact();
  expect(onStationInteract).toHaveBeenCalledWith(expect.objectContaining({ n: 'WEAPON SHOP', a: { type: 'modal', target: 'wps' } }));
  expect(engine.scene).toBe('lobby');

  engine.player.x = 1750;
  engine.interact();
  expect(engine.scene).toBe('arena');
  engine.changeScene('lobby');
  engine.player.x = 2100;
  engine.interact();
  expect(engine.scene).toBe('run');
  expect(onStationInteract).toHaveBeenCalledTimes(1);
  engine.destroy();
});

test('blocks game controls while a station panel is open and tracks collected orbs', () => {
  const onChange = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onChange });
  engine.start('lobby');
  engine.setInputBlocked(true);
  engine.handleKeyDown({ code: 'Space', preventDefault: jest.fn(), target: { tagName: 'BODY' } });
  expect(engine.player.jumps).toBe(2);
  engine.setInputBlocked(false);
  engine.changeScene('run');
  engine.player.x = 200;
  engine.player.y = engine.groundY() - 10;
  engine.orbs = [{ x: 200, y: engine.player.y }];
  engine.updateRun();
  expect(engine.orbsCollected).toBe(1);
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ orbsCollected: 1 }));
  engine.destroy();
});

test('restores persisted coins and draws authenticated remote room players', () => {
  const canvas = makeCanvas();
  const onChange = jest.fn();
  const engine = new GameEngine(canvas, { onChange });
  engine.start('lobby', 'Alice');
  engine.setCoins(75);
  engine.setRemotePlayers([{ id: 2, username: 'Bob', x: 220, y: 10, face: -1, scene: 'lobby' }]);
  expect(engine.coins).toBe(75);
  expect(engine.getNetworkState()).toEqual({ x: 150, y: 10, face: 1, scene: 'lobby' });
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ coins: 75 }));
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('Bob', 220, 510);
  engine.destroy();
});

test('draws the same ground-relative remote position on canvases with different heights', () => {
  const shortCanvas = makeCanvas(800, 600);
  const tallCanvas = makeCanvas(1200, 900);
  const shortEngine = new GameEngine(shortCanvas);
  const tallEngine = new GameEngine(tallCanvas);
  const player = { id: 2, username: 'Bob', x: 220, y: 100, face: 1, scene: 'lobby' };

  shortEngine.setRemotePlayers([player]);
  tallEngine.setRemotePlayers([player]);

  const shortLabel = shortCanvas.ctx.fillText.mock.calls.find(([text]) => text === 'Bob');
  const tallLabel = tallCanvas.ctx.fillText.mock.calls.find(([text]) => text === 'Bob');
  expect(shortLabel[1]).toBe(220);
  expect(tallLabel[1]).toBe(220);
  expect(shortEngine.groundY() - (shortLabel[2] + 20)).toBe(100);
  expect(tallEngine.groundY() - (tallLabel[2] + 20)).toBe(100);
  shortEngine.destroy();
  tallEngine.destroy();
});

test('preserves local ground-relative position when the canvas is resized', () => {
  const engine = new GameEngine(makeCanvas());
  engine.start('lobby');
  engine.player.y = engine.groundY() - 100;
  engine.resize(1200, 900);

  expect(engine.player.y).toBe(engine.groundY() - 100);
  expect(engine.getNetworkState().y).toBe(100);
  engine.destroy();
});

test('twinkles stars slowly and draws the original bubble loop', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  expect(engine.backgroundStars).toHaveLength(70);
  expect(new Set(engine.backgroundStars.map(star => star.x)).size).toBeGreaterThan(60);
  expect(new Set(engine.backgroundStars.map(star => star.y)).size).toBeGreaterThan(60);
  expect(engine.backgroundBubbles).toHaveLength(18);

  let globalAlpha = 1;
  const alphaValues = [];
  Object.defineProperty(canvas.ctx, 'globalAlpha', {
    configurable: true,
    get: () => globalAlpha,
    set: value => {
      globalAlpha = value;
      alphaValues.push(value);
    }
  });

  engine.drawBackground(canvas.ctx, 800, 600);
  const starAlpha = alphaValues[0];
  expect(starAlpha).toBeCloseTo(0.3 + 0.2 * Math.sin(engine.backgroundStars[0].phase));
  expect(Math.min(...alphaValues.slice(0, 70))).toBeGreaterThanOrEqual(0.1);
  expect(Math.max(...alphaValues.slice(0, 70))).toBeLessThanOrEqual(0.5);
  expect(canvas.ctx.arc.mock.calls[70]).toEqual([-50, 600, 6, 0, Math.PI * 2]);
  expect(canvas.ctx.stroke).toHaveBeenCalledTimes(18);
  expect(canvas.ctx.fill).toHaveBeenCalledTimes(70);

  alphaValues.length = 0;
  canvas.ctx.arc.mockClear();
  engine.frameCount = 20;
  engine.drawBackground(canvas.ctx, 800, 600);
  expect(alphaValues[0]).toBeCloseTo(0.3 + 0.2 * Math.sin(20 / 40 + engine.backgroundStars[0].phase));
  expect(Math.abs(alphaValues[0] - starAlpha)).toBeLessThan(0.11);
  expect(canvas.ctx.arc.mock.calls[70]).toEqual([-50, 580, 6, 0, Math.PI * 2]);

  canvas.ctx.arc.mockClear();
  engine.frameCount = 21;
  engine.camera = 50;
  engine.drawBackground(canvas.ctx, 800, 600);
  expect(canvas.ctx.arc.mock.calls[70]).toEqual([830, 579, 6, 0, Math.PI * 2]);

  canvas.ctx.arc.mockClear();
  engine.frameCount = 601;
  engine.drawBackground(canvas.ctx, 800, 600);
  expect(canvas.ctx.arc.mock.calls[70]).toEqual([830, 599, 6, 0, Math.PI * 2]);
  engine.destroy();
});

test('renders the default Fists weapon and the equipped hat on the local duck', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.start('lobby', 'Alice');
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('👊', expect.any(Number), expect.any(Number));

  engine.setEquipment({ weapon: 'sword', hat: 'cap' });
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('🧢', expect.any(Number), expect.any(Number));
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('🗡️', expect.any(Number), expect.any(Number));
  engine.destroy();
});

test('smoothly interpolates remote updates and snaps players when their scene changes', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.setRemotePlayers([{ id: 2, username: 'Bob', x: 100, y: 10, face: 1, scene: 'lobby' }]);
  engine.setRemotePlayers([{ id: 2, username: 'Bob', x: 200, y: 30, face: -1, scene: 'lobby' }]);
  engine.render();
  let label = canvas.ctx.fillText.mock.calls.filter(([text]) => text === 'Bob').at(-1);
  expect(label[1]).toBeGreaterThan(100);
  expect(label[1]).toBeLessThan(200);
  expect(label[2]).toBeGreaterThan(480);
  expect(label[2]).toBeLessThan(500);

  engine.changeScene('arena');
  engine.setRemotePlayers([{ id: 2, username: 'Bob', x: 400, y: 50, face: 1, scene: 'arena' }]);
  engine.render();
  label = canvas.ctx.fillText.mock.calls.filter(([text]) => text === 'Bob').at(-1);
  expect(label).toEqual(['Bob', 400, 470]);
  engine.destroy();
});

test('unlocks audio for user input, plays jump sounds, and toggles mute with M', () => {
  const audio = { unlock: jest.fn(), play: jest.fn(), setMuted: jest.fn(), destroy: jest.fn(), muted: false };
  const engine = new GameEngine(makeCanvas(), { audio });
  engine.start();
  engine.handleKeyDown({ code: 'Space', preventDefault: jest.fn(), target: { tagName: 'BODY' } });
  expect(audio.unlock).toHaveBeenCalled();
  expect(audio.play).toHaveBeenCalledWith('jump');

  engine.handleKeyUp({ code: 'Space' });
  engine.handleKeyDown({ code: 'KeyM', preventDefault: jest.fn(), target: { tagName: 'BODY' } });
  expect(audio.setMuted).toHaveBeenCalledWith(true);
  expect(engine.muted).toBe(true);
  engine.destroy();
  expect(audio.destroy).toHaveBeenCalled();
});

test('stop cancels the animation frame and removes keyboard listeners', () => {
  const request = jest.spyOn(window, 'requestAnimationFrame').mockReturnValue(19);
  const cancel = jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  const add = jest.spyOn(window, 'addEventListener');
  const remove = jest.spyOn(window, 'removeEventListener');
  const engine = new GameEngine(makeCanvas());
  engine.start();
  expect(add).toHaveBeenCalledWith('keydown', engine.handleKeyDown);
  expect(add).toHaveBeenCalledWith('keyup', engine.handleKeyUp);
  engine.destroy();
  expect(cancel).toHaveBeenCalledWith(19);
  expect(remove).toHaveBeenCalledWith('keydown', engine.handleKeyDown);
  expect(remove).toHaveBeenCalledWith('keyup', engine.handleKeyUp);
  request.mockRestore();
  cancel.mockRestore();
  add.mockRestore();
  remove.mockRestore();
});