import GameEngine from './GameEngine';

function makeCanvas(width = 800, height = 600) {
  const gradient = { addColorStop: jest.fn() };
  const ctx = {
    beginPath: jest.fn(),
    arc: jest.fn(),
    ellipse: jest.fn(),
    fillStyles: [],
    fillRectStyles: [],
    fill: jest.fn(function recordFillStyle() { this.fillStyles.push(this.fillStyle); }),
    fillRect: jest.fn(function recordFillRectStyle(...args) { this.fillRectStyles.push({ args, fillStyle: this.fillStyle }); }),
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

function makeSharedWorld(roomId = 'lobby-1', chunks = []) {
  return {
    roomId,
    connected: true,
    world: {
      worldId: 'world-1',
      generatorVersion: 'cubert-chunks-v1',
      config: { chunkWidth: 1024 }
    },
    chunks
  };
}

function makeWorldChunk(chunkIndex, objects = []) {
  return {
    worldId: 'world-1',
    generatorVersion: 'cubert-chunks-v1',
    chunkIndex,
    startX: chunkIndex * 1024,
    width: 1024,
    objects
  };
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
  const onOrbCollected = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onChange, onOrbCollected });
  engine.start('lobby');
  engine.setInputBlocked(true);
  engine.handleKeyDown({ code: 'Space', preventDefault: jest.fn(), target: { tagName: 'BODY' } });
  expect(engine.player.jumps).toBe(2);
  engine.setInputBlocked(false);
  engine.changeScene('run');
  engine.player.x = 200;
  engine.player.y = engine.groundY() - 10;
  engine.generationX = 5000;
  engine.orbs = [{ x: 200, y: engine.player.y }];
  engine.updateRun();
  expect(engine.orbsCollected).toBe(1);
  expect(onOrbCollected).toHaveBeenCalledWith({ pickupId: 'orb-1', distanceMeters: 10 });
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ orbsCollected: 1 }));
  engine.destroy();
});

test('counts only monotonic forward Bubble Run distance without locally crediting milestones', () => {
  const engine = new GameEngine(makeCanvas());
  engine.changeScene('run');
  engine.player.x = 200;
  engine.updateRun();
  expect(engine.runDistance).toBe(10);

  engine.player.x = 150;
  engine.updateRun();
  expect(engine.runDistance).toBe(10);
  engine.player.x = 200;
  engine.updateRun();
  expect(engine.runDistance).toBe(15);

  engine.runDistancePixels = 2990;
  engine.runDistance = 299;
  engine.lastRunX = engine.player.x;
  engine.player.x += 20;
  engine.updateRun();
  expect(engine.runDistance).toBe(301);
  expect(engine.coins).toBe(0);
  expect(engine.toastMessage).toBe('');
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

test('renders the equipped hat without drawing the equipped weapon on the local duck', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.start('lobby', 'Alice');

  engine.setEquipment({ weapon: 'sword', hat: 'cap' });
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('🧢', expect.any(Number), expect.any(Number));
  expect(canvas.ctx.fillText).not.toHaveBeenCalledWith('👊', expect.any(Number), expect.any(Number));
  expect(canvas.ctx.fillText).not.toHaveBeenCalledWith('🗡️', expect.any(Number), expect.any(Number));
  engine.destroy();
});

test('renders square local and remote ducks with the existing long beak and no attached weapon', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.player.x = 150;
  engine.player.y = 100;
  canvas.ctx.fillRect.mockClear();
  canvas.ctx.fillRectStyles.length = 0;
  engine.drawPlayer(canvas.ctx);

  expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(1, 140, 90, 20, 20);
  expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(2, 152, 96, 4, 4);
  expect(canvas.ctx.lineTo).toHaveBeenCalledWith(165, 103);
  expect(canvas.ctx.fillText).not.toHaveBeenCalledWith('👊', expect.any(Number), expect.any(Number));

  engine.setRemotePlayers([{ id: 2, username: 'Bob', x: 220, y: 100, face: -1, scene: 'lobby' }]);
  canvas.ctx.fillRect.mockClear();
  canvas.ctx.fillRectStyles.length = 0;
  engine.drawRemotePlayers(canvas.ctx);
  expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(1, 210, 430, 20, 20);
  expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(2, 214, 436, 4, 4);
  expect(canvas.ctx.lineTo).toHaveBeenCalledWith(205, 443);
  engine.destroy();
});

test('uses validated persisted player colors for local and remote duck bodies', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  expect(engine.setPlayerColor('#a1b2c3')).toBe(true);
  expect(engine.setPlayerColor('red')).toBe(false);
  engine.drawPlayer(canvas.ctx);
  expect(canvas.ctx.fillRectStyles.find(entry => entry.args[2] === 20 && entry.args[3] === 20).fillStyle).toBe('#a1b2c3');

  engine.setRemotePlayers([{ id: 2, username: 'Bob', x: 220, y: 100, face: -1, scene: 'lobby', playerColor: '#123ABC' }]);
  canvas.ctx.fillRectStyles.length = 0;
  engine.drawRemotePlayers(canvas.ctx);
  expect(canvas.ctx.fillRectStyles.find(entry => entry.args[2] === 20 && entry.args[3] === 20).fillStyle).toBe('#123ABC');
  engine.destroy();
});

test('keeps a fading movement trail bounded, draws cyan square afterimages, and removes expired samples', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.player.x = 100;
  engine.player.y = 100;
  engine.player.trail = [{ x: 999, y: 100, a: 0.05 }, { x: 40, y: 70, a: 0.5 }];
  engine.update();

  expect(engine.player.trail).toHaveLength(2);
  expect(engine.player.trail.some(sample => sample.x === 999)).toBe(false);
  expect(engine.player.trail.find(sample => sample.x === 40).a).toBeCloseTo(0.45);
  engine.player.trail = [{ x: 50, y: 60, a: 0.25 }];
  engine.camera = 10;
  canvas.ctx.fillRect.mockClear();
  canvas.ctx.fillRectStyles.length = 0;
  engine.drawPlayer(canvas.ctx);
  expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(1, 30, 50, 20, 20);
  expect(canvas.ctx.fillRectStyles[0].fillStyle).toBe('rgba(0,255,255,0.25)');

  engine.player.vx = 2;
  for (let index = 0; index < 15; index += 1) engine.update();
  expect(engine.player.trail.length).toBeLessThanOrEqual(10);
  engine.destroy();
});

test('blinks the local duck during invulnerability instead of fading its body', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.player.x = 150;
  engine.player.y = 100;
  engine.player.invulnerable = 2;
  engine.drawPlayer(canvas.ctx);
  expect(canvas.ctx.fillRect).not.toHaveBeenCalledWith(140, 90, 20, 20);

  engine.player.invulnerable = 1;
  engine.drawPlayer(canvas.ctx);
  expect(canvas.ctx.fillRect).toHaveBeenCalledWith(140, 90, 20, 20);
  engine.destroy();
});

test('renders low red and tall orange run spikes with their distinct damage values', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.obstacles = [{ x: 300, height: 18, color: '#f05' }, { x: 400, height: 44, color: '#f90' }];
  canvas.ctx.fillStyles.length = 0;
  engine.drawRunObjects(canvas.ctx, engine.groundY());
  expect(canvas.ctx.fillStyles).toEqual(['#f05', '#f90']);

  engine.scene = 'run';
  engine.generationX = 2000;
  [[18, 25], [44, 30]].forEach(([height, damage]) => {
    engine.player.x = 100;
    engine.player.y = engine.groundY() - 10;
    engine.player.health = 100;
    engine.player.invulnerable = 0;
    engine.obstacles = [{ x: 120, height, damage }];
    engine.updateRun();
    expect(engine.player.health).toBe(100 - damage);
  });
  engine.destroy();
});

test('generates low red spikes at 25 damage and tall orange spikes at 30 damage', () => {
  const engine = new GameEngine(makeCanvas());
  engine.scene = 'run';
  [[0.1, 18, '#f05', 25], [0.9, 44, '#f90', 30]].forEach(([randomValue, height, color, damage]) => {
    engine.obstacles = [];
    engine.orbs = [];
    engine.generationX = 500;
    engine.player.x = 100;
    const random = jest.spyOn(Math, 'random').mockReturnValue(randomValue);
    try {
      engine.updateRun();
      expect(engine.obstacles.length).toBeGreaterThan(0);
      expect(engine.obstacles.every(obstacle => (
        obstacle.height === height && obstacle.color === color && obstacle.damage === damage
      ))).toBe(true);
    } finally {
      random.mockRestore();
    }
  });
  engine.destroy();
});

test('renders server orb positions relative to the local ground and requests collection without local rewards', () => {
  [600, 800].forEach(height => {
    const canvas = makeCanvas(800, height);
    const onOrbCollected = jest.fn();
    const onSharedOrbCollected = jest.fn(() => Promise.resolve());
    const engine = new GameEngine(canvas, { onOrbCollected, onSharedOrbCollected });
    engine.scene = 'run';
    engine.setSharedWorld(makeSharedWorld('lobby-1', [makeWorldChunk(0, [
      { id: 'spike-1', type: 'spike', x: 250, height: 18, damage: 25 },
      { id: 'orb-1', type: 'orb', x: 300, heightAboveGround: 100 }
    ])]));
    engine.player.x = 300;
    engine.lastRunX = 300;
    engine.runDistancePixels = 3000;
    engine.player.y = engine.groundY() - 100;
    engine.updateRun();

    expect(engine.player.health).toBe(100);
    expect(engine.orbs).toEqual([{ id: 'orb-1', x: 300, y: engine.groundY() - 100 }]);
    expect(engine.coins).toBe(0);
    expect(engine.lastMilestone).toBe(1);
    expect(onOrbCollected).not.toHaveBeenCalled();
    expect(onSharedOrbCollected).toHaveBeenCalledWith(expect.objectContaining({ worldId: 'world-1', pickupId: 'orb-1' }));
    expect(canvas.ctx.arc).toHaveBeenCalledWith(300, engine.groundY() - 100, 8, 0, Math.PI * 2);
    expect(engine.coins).toBe(0);
    canvas.ctx.lineTo.mockClear();
    engine.player.x = 250;
    engine.updateRun();
    engine.drawRunObjects(canvas.ctx, engine.groundY());
    expect(canvas.ctx.lineTo).toHaveBeenCalledWith(250, engine.groundY() - 18);
    engine.destroy();
  });
});

test('halts multiplayer movement at missing chunks without generating local geometry', () => {
  const onWorldChunksNeeded = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onWorldChunksNeeded });
  engine.changeScene('run');
  engine.setSharedWorld(makeSharedWorld('lobby-1', [makeWorldChunk(0)]));
  engine.player.x = 1018;
  engine.player.y = engine.groundY() - 10;
  engine.player.vx = 8;
  engine.update();

  expect(engine.player.x).toBe(1018);
  expect(engine.player.vx).toBe(0);
  expect(engine.generationX).toBe(500);
  expect(engine.obstacles).toEqual([]);
  expect(onWorldChunksNeeded).toHaveBeenCalledWith(1018, 800);

  engine.setSharedWorld(makeSharedWorld('lobby-1', [makeWorldChunk(0), makeWorldChunk(1)]));
  engine.player.vx = 8;
  engine.update();
  expect(engine.player.x).toBeGreaterThan(1018);
  expect(engine.generationX).toBe(500);
  engine.destroy();
});

test('keeps multiplayer movement paused while disconnected and clears shared state on room leave', () => {
  const engine = new GameEngine(makeCanvas());
  engine.changeScene('run');
  engine.setSharedWorld({ ...makeSharedWorld('lobby-1', [makeWorldChunk(0)]), connected: false });
  engine.player.x = 100;
  engine.player.vx = 8;
  engine.update();
  expect(engine.player.x).toBe(100);

  engine.setSharedWorld(null);
  expect(engine.sharedWorldActive).toBe(false);
  engine.generationX = 500;
  engine.updateRun();
  expect(engine.generationX).toBeGreaterThan(500);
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