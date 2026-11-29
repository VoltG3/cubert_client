import BaseGameEngine from './GameEngine';

function makeCanvas(width = 800, height = 600) {
  const gradient = { addColorStop: jest.fn() };
  const ctx = {
    beginPath: jest.fn(),
    arc: jest.fn(),
    ellipse: jest.fn(),
    fillStyles: [],
    fillRectStyles: [],
    fillTextStyles: [],
    fill: jest.fn(function recordFillStyle() { this.fillStyles.push(this.fillStyle); }),
    fillRect: jest.fn(function recordFillRectStyle(...args) { this.fillRectStyles.push({ args, fillStyle: this.fillStyle }); }),
    fillText: jest.fn(function recordFillTextStyle(...args) { this.fillTextStyles.push({ args, fillStyle: this.fillStyle }); }),
    stroke: jest.fn(),
    strokeRect: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    rect: jest.fn(),
    clip: jest.fn(),
    setLineDash: jest.fn(),
    save: jest.fn(),
    restore: jest.fn(),
    createLinearGradient: jest.fn(() => gradient),
    measureText: jest.fn(text => ({ width: String(text).length * 32 })),
  };
  return { width, height, getContext: jest.fn(() => ctx), ctx };
}

const GAME_CATALOG = {
  source: 'api',
  definitions: [
    { objectKey: 'platform_thin', categoryKey: 'platform', name: 'Thin platform', renderType: 'rectangle', width: 120, height: 12, color: '#2a3a6a', isSolid: true, isCollectible: false, isHazard: false, isActive: true, properties: { oneWay: true } },
    { objectKey: 'stairs_up', categoryKey: 'platform', name: 'Steps', renderType: 'rectangle', width: 48, height: 24, color: '#2a3a6a', isSolid: true, isCollectible: false, isHazard: false, isActive: true, properties: {} },
    { objectKey: 'hazard_spike_small_red', categoryKey: 'hazard', name: 'Small spike', renderType: 'triangle', width: 24, height: 18, color: '#f05', isSolid: false, isCollectible: false, isHazard: true, isActive: true, properties: { damage: 25 } },
    { objectKey: 'hazard_spike_tall_orange', categoryKey: 'hazard', name: 'Tall spike', renderType: 'triangle', width: 24, height: 44, color: '#f90', isSolid: false, isCollectible: false, isHazard: true, isActive: true, properties: { damage: 30 } },
    { objectKey: 'orb_cyan', categoryKey: 'collectible', name: 'Cyan orb', renderType: 'orb', width: 16, height: 16, color: '#0ff', isSolid: false, isCollectible: true, isHazard: false, isActive: true, properties: { coinReward: 1 } },
    { objectKey: 'healing_pickup_apple', categoryKey: 'collectible', name: 'Apple pickup', renderType: 'orb', iconKey: 'apple', width: 22, height: 22, color: '#65e889', isSolid: false, isCollectible: true, isHazard: false, isActive: true, properties: { healingItemKey: 'apple' } },
    ...[
      ['station_hat_shop', 'Hat shop', 'hat-shop', { interaction: 'hats' }],
      ['station_accessory_shop', 'Accessories', 'accessory-shop', { interaction: 'accessories' }],
      ['station_items_shop', 'Items Shop', 'items-shop', { interaction: 'items' }],
      ['station_weapon_shop', 'Weapon shop', 'weapon-shop', { interaction: 'wps' }],
      ['station_missions', 'Missions', 'missions', { interaction: 'ms' }],
      ['station_arena', 'Arena', 'arena', { scene: 'arena' }],
      ['station_bubble_run', 'Bubble Run', 'bubble-run', { scene: 'run' }]
    ].map(([objectKey, name, iconKey, properties]) => ({ objectKey, categoryKey: 'station', name, renderType: 'station', iconKey, width: 90, height: 90, color: '#0ff', isSolid: false, isCollectible: false, isHazard: false, isActive: true, properties }))
  ],
  levels: [
    {
      levelKey: 'lobby', name: 'Lobby', generationType: 'static', worldWidth: 2300, version: 2,
      settings: { groundOffset: 60, interactionDistance: 60 },
      musicSequence: { sequenceId: '1', sequenceKey: 'background_lobby', intervalMs: 300, sequence: { notes: [110, 165] } },
      spawns: { start: { x: 1044, y: 72 }, return_from_arena: { x: 1680, y: 0 }, return_from_run: { x: 2030, y: 0 } },
      placements: [
        { id: 'hat', categoryKey: 'station', objectKey: 'station_hat_shop', name: 'Hat shop', iconKey: 'hat-shop', color: '#0ff', x: 305, y: 0, width: 90, height: 90, properties: { interaction: 'hats' } },
        { id: 'accessories', categoryKey: 'station', objectKey: 'station_accessory_shop', name: 'Accessories', iconKey: 'accessory-shop', color: '#0ff', x: 455, y: 0, width: 90, height: 90, properties: { interaction: 'accessories' } },
        { id: 'items', categoryKey: 'station', objectKey: 'station_items_shop', name: 'Items Shop', iconKey: 'items-shop', color: '#0ff', x: 605, y: 0, width: 90, height: 90, properties: { interaction: 'items' } },
        { id: 'weapon', categoryKey: 'station', objectKey: 'station_weapon_shop', name: 'Weapon shop', iconKey: 'weapon-shop', color: '#0ff', x: 755, y: 0, width: 90, height: 90, properties: { interaction: 'wps' } },
        { id: 'missions', categoryKey: 'station', objectKey: 'station_missions', name: 'Missions', iconKey: 'missions', color: '#0ff', x: 1205, y: 0, width: 90, height: 90, properties: { interaction: 'ms' } },
        { id: 'arena', categoryKey: 'station', objectKey: 'station_arena', name: 'Arena', iconKey: 'arena', color: '#0ff', x: 1705, y: 0, width: 90, height: 90, properties: { scene: 'arena' } },
        { id: 'run', categoryKey: 'station', objectKey: 'station_bubble_run', name: 'Bubble Run', iconKey: 'bubble-run', color: '#0ff', x: 2055, y: 0, width: 90, height: 90, properties: { scene: 'run' } },
        { id: 'platform-lobby', categoryKey: 'platform', objectKey: 'platform_thin', x: 420, y: 118, width: 120, height: 12, isSolid: true, properties: { oneWay: true } }
      ]
    },
    { levelKey: 'arena', name: 'Arena', generationType: 'static', worldWidth: 1700, version: 2, settings: { groundOffset: 60 }, musicSequence: { sequenceId: '2', sequenceKey: 'background_arena', intervalMs: 300, sequence: { notes: [110, 165] } }, spawns: { start: { x: 100, y: 0 }, ...Object.fromEntries(Array.from({ length: 8 }, (_, index) => [`arena_${String(index + 1).padStart(2, '0')}`, { x: 160 + index * 190, y: 0 }])) }, placements: [] },
    { levelKey: 'run', name: 'Bubble Run', generationType: 'procedural', worldWidth: null, version: 2, settings: { groundOffset: 60, safeWidth: 300 }, musicSequence: { sequenceId: '3', sequenceKey: 'background_run', intervalMs: 300, sequence: { notes: [110, 165] } }, spawns: { start: { x: 100, y: 0 } }, placements: [] }
  ],
  patterns: [
    { id: '101', levelKey: 'run', patternKey: 'default-generation', name: 'Default', weight: 50, isActive: true, width: 300, patternType: 'procedural', version: 1, pattern: { hazardKeys: ['hazard_spike_small_red', 'hazard_spike_tall_orange'], hazardWeights: [50, 50], xMin: 80, xMax: 120, y: 0, orbChance: 0.55, orbX: 230, orbCenterYMin: 60, orbCenterYMax: 169 }, placements: [] },
    ...[
      ['stair-challenge', 15, 400], ['floating-platforms', 12, 600], ['orb-bonus', 5, 300], ['empty-road', 10, 200], ['custom-challenge', 8, 500]
    ].map(([patternKey, weight, width]) => ({ id: patternKey, levelKey: 'run', patternKey, name: patternKey, weight, isActive: true, width, patternType: 'fixed', version: 1, pattern: {}, placements: [] }))
  ],
  healingItems: [{ itemKey: 'apple', name: 'Apple', price: 5, healAmount: 5, sortOrder: 1, iconKey: 'apple', isActive: true, generationEnabled: true, generationWeight: 70 }]
};

function GameEngine(canvas, options) {
  const engine = new BaseGameEngine(canvas, options);
  engine.setCatalog(GAME_CATALOG);
  return engine;
}

function makeSharedWorld(roomId = 'lobby-1', chunks = [], soloWorld = false) {
  return {
    roomId,
    connected: true,
    soloWorld,
    world: {
      worldId: 'world-1',
      generatorVersion: 'cubert-patterns-v2',
      snapshotId: 'snapshot-1',
      config: { ...GAME_CATALOG, generatorVersion: 'cubert-patterns-v2', snapshotId: 'snapshot-1', chunkWidth: 1024, safeWidth: 300 }
    },
    chunks
  };
}

function makeWorldChunk(chunkIndex, objects = []) {
  return {
    worldId: 'world-1',
    generatorVersion: 'cubert-patterns-v2',
    snapshotId: 'snapshot-1',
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
  const engine = new BaseGameEngine(makeCanvas(), { onStationInteract });
  const catalog = JSON.parse(JSON.stringify(GAME_CATALOG));
  catalog.levels.find(level => level.levelKey === 'lobby').settings.interactionDistance = 100;
  engine.setCatalog(catalog);
  engine.start('lobby');

  engine.player.x = 440;
  engine.interact();
  expect(onStationInteract).toHaveBeenCalledWith(expect.objectContaining({ n: 'ACCESSORIES', a: { type: 'modal', target: 'accessories' } }));

  engine.player.x = 350;
  engine.interact();
  expect(onStationInteract).toHaveBeenCalledWith(expect.objectContaining({ n: 'HAT SHOP', a: { type: 'modal', target: 'hats' } }));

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
  expect(onStationInteract).toHaveBeenCalledTimes(3);
  engine.destroy();
});

test('draws live arena and Bubble Run occupancy above their lobby stations', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.start('lobby', 'Player');

  engine.setRoomSceneCounts({ lobby: 5, arena: 1, run: 2 });

  expect(canvas.ctx.fillText).toHaveBeenCalledWith('1/8', 1750, expect.any(Number));
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('2/8', 2100, expect.any(Number));
  engine.destroy();
});

test('publishes the final Bubble Run distance before leaving and resetting the scene', () => {
  const onChange = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onChange });
  engine.changeScene('run');
  engine.runDistance = 301;
  onChange.mockClear();

  engine.changeScene('lobby');

  expect(onChange.mock.calls[0][0]).toMatchObject({ scene: 'run', distance: 301 });
  expect(onChange.mock.calls.at(-1)[0]).toMatchObject({ scene: 'lobby', distance: 0 });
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
  engine.localPatternX = 5000;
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
  expect(engine.getNetworkState()).toEqual({ x: 1044, y: 82, face: 1, scene: 'lobby', transitionReason: 'login/new_game' });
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

test('renders the equipped hat and weapon on the local duck', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.start('lobby', 'Alice');

  canvas.ctx.fillText.mockClear();
  engine.setEquipment({ weapon: 'sword', hat: 'cap' });
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('🧢', expect.any(Number), expect.any(Number));
  expect(canvas.ctx.fillText).not.toHaveBeenCalledWith('👊', expect.any(Number), expect.any(Number));
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('🗡️', expect.any(Number), expect.any(Number));
  engine.destroy();
});

test('renders square local and remote ducks with the existing long beak and equipped weapon', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.player.x = 150;
  engine.player.y = 100;
  canvas.ctx.fillRect.mockClear();
  canvas.ctx.fillRectStyles.length = 0;
  engine.drawPlayer(canvas.ctx);

  expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(1, 140, 90, 20, 20);
  expect(canvas.ctx.fillRect).toHaveBeenCalledWith(152, 96, 4, 4);
  expect(canvas.ctx.fillRectStyles.some(sample => sample.fillStyle === 'rgba(0,0,0,.24)')).toBe(true);
  expect(canvas.ctx.lineTo).toHaveBeenCalledWith(165, 103);
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('👊', expect.any(Number), expect.any(Number));

  engine.setEquipment({ weapon: 'fist', hat: 'none', accessory: 'none' });
  canvas.ctx.lineTo.mockClear();
  engine.drawPlayer(canvas.ctx);
  expect(canvas.ctx.lineTo).not.toHaveBeenCalled();
  engine.setWeaponOverlayVisible(false);
  canvas.ctx.fillText.mockClear();
  engine.drawPlayer(canvas.ctx);
  expect(canvas.ctx.fillText).not.toHaveBeenCalledWith('👊', expect.any(Number), expect.any(Number));

  engine.setRemotePlayers([{ id: 2, username: 'Bob', x: 220, y: 100, face: -1, scene: 'lobby' }]);
  canvas.ctx.fillRect.mockClear();
  canvas.ctx.fillRectStyles.length = 0;
  engine.drawRemotePlayers(canvas.ctx);
  expect(canvas.ctx.fillRect).toHaveBeenNthCalledWith(1, 210, 430, 20, 20);
  expect(canvas.ctx.fillRect).toHaveBeenCalledWith(214, 436, 4, 4);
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

test('renders persisted hats and weapons for local and remote ducks', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.setEquipment({ weapon: 'sword', hat: 'cap' });
  engine.drawPlayer(canvas.ctx);
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('🧢', expect.any(Number), expect.any(Number));
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('🗡️', expect.any(Number), expect.any(Number));

  engine.setRemotePlayers([{
    id: 2, username: 'Bob', x: 220, y: 100, face: -1, scene: 'lobby',
    equippedHatId: 'party', equippedWeaponId: 'ray'
  }]);
  engine.drawRemotePlayers(canvas.ctx);
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('🎉', expect.any(Number), expect.any(Number));
  expect(canvas.ctx.fillText).toHaveBeenCalledWith('🔫', expect.any(Number), expect.any(Number));
  engine.destroy();
});

test('waits for acknowledged multiplayer arena entry and ignores a cancelled response', () => {
  const onArenaEnter = jest.fn();
  const onArenaEntryCancel = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onArenaEnter, onArenaEntryCancel });
  engine.setSharedWorld(makeSharedWorld());
  engine.start('lobby', 'Alice');

  expect(engine.requestArenaEntry()).toBe(true);
  expect(engine.scene).toBe('lobby');
  expect(engine.arenaEntry.status).toBe('connecting');
  expect(engine.requestArenaEntry()).toBe(false);
  const requestId = engine.arenaEntry.requestId;
  expect(onArenaEnter).toHaveBeenCalledWith(requestId);
  expect(engine.cancelArenaEntry()).toBe(true);
  expect(onArenaEntryCancel).toHaveBeenCalledWith(requestId);
  expect(engine.completeArenaEntry(requestId, {})).toBe(false);
  expect(engine.scene).toBe('lobby');
  expect(engine.arenaEntry.status).toBe('cancelled');
  engine.destroy();
});

test('hides defeated avatars and resets local and remote interpolation on a new life', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  engine.setArenaPlayerState({ id: 1, scene: 'arena', x: 100, y: 10, hp: 100, maxHp: 100, arenaAlive: true, arenaLifeId: 'life-1' }, 1000);
  engine.player.trail.push({ x: 1, y: 2, a: 0.5 });
  engine.setArenaPlayerState({ id: 1, scene: 'arena', x: 700, y: 10, hp: 100, maxHp: 100, arenaAlive: true, arenaLifeId: 'life-2' }, 2000);
  expect(engine.player.x).toBe(700);
  expect(engine.player.trail).toHaveLength(0);
  engine.setArenaPlayerState({ id: 1, scene: 'arena', x: 200, y: 10, hp: 100, maxHp: 100, arenaAlive: true, arenaLifeId: 'life-1' }, 1500);
  expect(engine.player.x).toBe(700);

  engine.setRemotePlayers([{ id: 2, username: 'Remote', scene: 'arena', x: 100, y: 10, arenaAlive: true, arenaLifeId: 'remote-1' }], 1000);
  engine.remotePositions.get('2').x = 900;
  engine.setRemotePlayers([{ id: 2, username: 'Remote', scene: 'arena', x: 400, y: 10, arenaAlive: true, arenaLifeId: 'remote-1' }], 2000);
  expect(engine.remotePositions.get('2').x).toBe(725);
  engine.setRemotePlayers([{ id: 2, username: 'Remote', scene: 'arena', x: 600, y: 10, arenaAlive: true, arenaLifeId: 'remote-2' }], 3000);
  expect(engine.remotePositions.get('2')).toEqual(expect.objectContaining({ x: 600, targetX: 600, lifeId: 'remote-2' }));

  engine.remotePlayers[0].arenaAlive = false;
  canvas.ctx.fillRect.mockClear();
  engine.drawRemotePlayers(canvas.ctx);
  expect(canvas.ctx.fillRect).not.toHaveBeenCalled();
  engine.arenaState.alive = false;
  engine.player.trail.push({ x: 1, y: 2, a: 0.5 });
  canvas.ctx.fillRect.mockClear();
  engine.drawPlayer(canvas.ctx);
  expect(canvas.ctx.fillRect).not.toHaveBeenCalled();
  engine.destroy();
});

test('routes arena click and J attacks through the callback and 1-9 keys select available weapons', () => {
  const canvas = makeCanvas();
  const onArenaAttack = jest.fn();
  const onWeaponSelect = jest.fn();
  const engine = GameEngine(canvas, { onArenaAttack, onWeaponSelect });
  engine.setSharedWorld(makeSharedWorld());
  engine.start('arena', 'Alice');
  engine.setArenaPlayerState({
    id: 1, scene: 'arena', x: 100, y: 10, hp: 100, maxHp: 100,
    arenaAlive: true, arenaLifeId: 'life-1', spawnProtectionUntil: 0
  });
  expect(engine.soloArena).toBeNull();
  engine.setAvailableWeapons(['fist', 'sword']);

  engine.handleKeyDown({ code: 'KeyJ', preventDefault: jest.fn(), target: { tagName: 'BODY' } });
  engine.handlePointerDown({ button: 0 });
  engine.handlePointerDown({ button: 2 });
  engine.handleKeyDown({ code: 'Digit2', preventDefault: jest.fn(), target: { tagName: 'BODY' } });

  expect(onArenaAttack).toHaveBeenCalledTimes(2);
  expect(onWeaponSelect).toHaveBeenCalledWith('sword');
  engine.destroy();
});

test('creates a local fist bot for solo arena practice and clears it on exit', () => {
  const onArenaAttack = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onArenaAttack });
  let clock;
  try {
    engine.start('lobby', 'Alice');
    expect(engine.requestArenaEntry()).toBe(true);
    expect(engine.scene).toBe('arena');
    expect(engine.soloArena.getBotState()).toEqual(expect.objectContaining({ weaponId: 'fist', alive: true }));
    expect(engine.arenaState).toEqual(expect.objectContaining({ hp: 100, maxHp: 100, alive: true }));

    const attackTime = Date.now() + 2000;
    clock = jest.spyOn(Date, 'now').mockReturnValue(attackTime);
    const bot = engine.soloArena.getBotState();
    engine.soloArena.bots[0].spawnProtectionUntil = attackTime - 1;
    engine.player.x = bot.x;
    engine.player.y = bot.y;
    expect(engine.requestArenaAttack()).toBe(true);
    expect(engine.soloArena.getBotState().hp).toBe(92);
    expect(onArenaAttack).not.toHaveBeenCalled();

    engine.setSharedWorld(makeSharedWorld());
    expect(engine.soloArena).toBeNull();
    expect(engine.changeScene('lobby', true, 'leave_arena')).toBe(true);
    expect(engine.soloArena).toBeNull();
  } finally {
    engine.destroy();
    if (clock) clock.mockRestore();
  }
});

test('solo arena attacks the bot with the selected owned weapon', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  const playSound = jest.spyOn(engine.audio, 'play');
  let clock;
  try {
    engine.start('lobby', 'Alice');
    expect(engine.requestArenaEntry()).toBe(true);
    engine.setAvailableWeapons(['fist', 'sword']);
    engine.setEquipment({ weapon: 'sword', hat: 'none', accessory: 'none' });
    clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 2000);
    const bot = engine.soloArena.getBotState();
    engine.soloArena.bots[0].spawnProtectionUntil = Date.now() - 1;
    engine.player.x = bot.x;
    engine.player.y = bot.y;

    expect(engine.requestArenaAttack()).toBe(true);
    expect(engine.soloArena.getBotState().hp).toBe(80);
    expect(playSound).toHaveBeenCalledWith('weapon_sword_slash');
    expect(engine.soloArenaEffects).toEqual(expect.arrayContaining([
      expect.objectContaining({ weaponKey: 'sword', effectKey: 'sword' })
    ]));
    engine.drawSoloArenaEffects(engine.ctx, engine.groundY());
    expect(canvas.ctx.stroke).toHaveBeenCalled();
  } finally {
    if (clock) clock.mockRestore();
    engine.destroy();
  }
});

test('includes the authoritative arena life identifier in movement updates', () => {
  const engine = new GameEngine(makeCanvas());
  engine.start('arena', 'Alice');
  engine.setArenaPlayerState({
    id: 1, scene: 'arena', x: 100, y: 10, hp: 100, maxHp: 100,
    arenaAlive: true, arenaLifeId: 'life-1', spawnProtectionUntil: 0
  });

  expect(engine.getNetworkState()).toEqual(expect.objectContaining({ scene: 'arena', arenaLifeId: 'life-1' }));

  engine.setArenaPlayerState({
    id: 1, scene: 'arena', x: 500, y: 10, hp: 100, maxHp: 100,
    arenaAlive: true, arenaLifeId: 'life-2', spawnProtectionUntil: 0
  });
  expect(engine.getNetworkState()).toEqual(expect.objectContaining({ x: 500, scene: 'arena', arenaLifeId: 'life-2' }));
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
  engine.obstacles = [
    { x: 288, centerX: 300, y: 0, width: 24, height: 18, color: '#f05' },
    { x: 388, centerX: 400, y: 0, width: 24, height: 44, color: '#f90' }
  ];
  canvas.ctx.fillStyles.length = 0;
  engine.drawRunObjects(canvas.ctx, engine.groundY());
  expect(canvas.ctx.fillStyles).toEqual(['#f05', '#f90']);

  engine.scene = 'run';
  engine.localPatternX = 5000;
  [[18, 25], [44, 30]].forEach(([height, damage]) => {
    engine.player.x = 100;
    engine.player.y = engine.groundY() - 10;
    engine.player.health = 100;
    engine.player.baseHealth = 100;
    engine.player.reserveHealth = 0;
    engine.player.invulnerable = 0;
    engine.obstacles = [{ x: 108, centerX: 120, y: 0, width: 24, height, damage }];
    engine.updateRun();
    expect(engine.player.health).toBe(100 - damage);
  });
  engine.destroy();
});

test('generates catalog-driven run patterns deterministically without ambient randomness', () => {
  const first = new GameEngine(makeCanvas());
  const second = new GameEngine(makeCanvas());
  [first, second].forEach(engine => {
    engine.scene = 'run';
    engine.catalog = { ...GAME_CATALOG, patterns: [GAME_CATALOG.patterns[0]] };
    engine.localRunSeed = 'stable-seed';
    engine.localPatternX = 300;
    engine.generateLocalRunUntil(1500);
  });

  expect(second.obstacles).toEqual(first.obstacles);
  expect(second.orbs).toEqual(first.orbs);
  expect(first.obstacles.length).toBeGreaterThan(0);
  first.obstacles.forEach(obstacle => {
    expect(obstacle.x).toBeGreaterThanOrEqual(380);
    expect(obstacle.damage).toBe(obstacle.objectKey === 'hazard_spike_small_red' ? 25 : 30);
    expect(obstacle.color).toBe(obstacle.objectKey === 'hazard_spike_small_red' ? '#f05' : '#f90');
  });
  first.destroy();
  second.destroy();
});

test('renders server orb positions relative to the local ground and requests collection without local rewards', () => {
  [600, 800].forEach(height => {
    const canvas = makeCanvas(800, height);
    const onOrbCollected = jest.fn();
    const onSharedOrbCollected = jest.fn(() => Promise.resolve());
    const engine = new GameEngine(canvas, { onOrbCollected, onSharedOrbCollected });
    const pickupSound = jest.spyOn(engine, 'playSound');
    engine.scene = 'run';
    engine.setSharedWorld(makeSharedWorld('lobby-1', [makeWorldChunk(0, [
      { id: 'spike-1', type: 'spike', x: 238, centerX: 250, y: 0, width: 24, height: 18, damage: 25 },
      { id: 'orb-1', type: 'orb', x: 292, centerX: 300, y: 92, width: 16, height: 16, heightAboveGround: 100 }
    ])]));
    engine.player.x = 300;
    engine.lastRunX = 300;
    engine.runDistancePixels = 3000;
    engine.player.y = engine.groundY() - 100;
    engine.updateRun();

    expect(engine.player.health).toBe(100);
    expect(engine.orbs).toEqual([expect.objectContaining({ id: 'orb-1', x: 300, y: engine.groundY() - 100 })]);
    expect(engine.coins).toBe(0);
    expect(engine.lastMilestone).toBe(1);
    expect(onOrbCollected).not.toHaveBeenCalled();
    expect(onSharedOrbCollected).toHaveBeenCalledWith(expect.objectContaining({
      worldId: 'world-1', pickupId: 'orb-1', position: { x: 300, y: 100 }
    }));
    expect(pickupSound).toHaveBeenCalledWith('coin');
    engine.updateRun();
    expect(pickupSound.mock.calls.filter(([name]) => name === 'coin')).toHaveLength(1);
    expect(canvas.ctx.arc).toHaveBeenCalledWith(300, engine.groundY() - 100, 8, 0, Math.PI * 2);
    expect(engine.coins).toBe(0);
    canvas.ctx.lineTo.mockClear();
    engine.player.x = 250;
    engine.updateRun();
    engine.drawRunObjects(canvas.ctx, engine.groundY());
    expect(canvas.ctx.lineTo).toHaveBeenCalledWith(250, engine.groundY() - 18);
    engine.destroy();
    pickupSound.mockRestore();
  });
});

test('plays local orb pickup sound immediately and only once', () => {
  const onOrbCollected = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onOrbCollected });
  const pickupSound = jest.spyOn(engine, 'playSound');
  const pickupId = 'local:1-1:pattern:1:placement:1:cycle:0';
  engine.scene = 'run';
  engine.player.x = 200;
  engine.player.y = engine.groundY() - 60;
  engine.lastRunX = 200;
  engine.orbs = [{ id: pickupId, x: 200, y: engine.player.y }];

  engine.updateRun();
  engine.updateRun();

  expect(onOrbCollected).toHaveBeenCalledWith({ pickupId, distanceMeters: 0 });
  expect(pickupSound.mock.calls.filter(([name]) => name === 'coin')).toHaveLength(1);
  engine.destroy();
  pickupSound.mockRestore();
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
  expect(engine.localPatternOrdinal).toBe(0);
  expect(engine.obstacles).toEqual([]);
  expect(onWorldChunksNeeded).toHaveBeenCalledWith(1018, 800);

  engine.setSharedWorld(makeSharedWorld('lobby-1', [makeWorldChunk(0), makeWorldChunk(1)]));
  engine.player.vx = 8;
  engine.update();
  expect(engine.player.x).toBeGreaterThan(1018);
  expect(engine.localPatternOrdinal).toBe(0);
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
  engine.localPatternX = 300;
  engine.updateRun();
  expect(engine.localPatternX).toBeGreaterThan(300);
  engine.destroy();
});

test('labels the lobby map with the public lobby number, single mode, or private room ID', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  const titleTexts = () => canvas.ctx.fillTextStyles.map(item => item.args[0]);

  engine.setSharedWorld(makeSharedWorld('lobby-6'));
  expect(titleTexts()).toEqual(expect.arrayContaining(['LOBBY ', '6']));
  expect(canvas.ctx.fillTextStyles.find(item => item.args[0] === '6').fillStyle).toBe('#ffd700');

  canvas.ctx.fillTextStyles.length = 0;
  engine.setSharedWorld(null);
  expect(titleTexts()).toEqual(expect.arrayContaining(['LOBBY ', 'SINGLE']));
  expect(canvas.ctx.fillTextStyles.find(item => item.args[0] === 'SINGLE').fillStyle).toBe('#ffd700');

  canvas.ctx.fillTextStyles.length = 0;
  engine.setSharedWorld(makeSharedWorld('private-room-123'));
  expect(titleTexts()).toEqual(expect.arrayContaining(['LOBBY ', 'ROOM ID private-room-123']));
  expect(canvas.ctx.fillTextStyles.find(item => item.args[0] === 'ROOM ID private-room-123').fillStyle).toBe('#ffd700');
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

test('forwards independent audio volume changes and publishes the updated levels', () => {
  const audio = {
    unlock: jest.fn(), play: jest.fn(), setMuted: jest.fn(), destroy: jest.fn(), muted: false, soundVolume: 0.6, musicVolume: 0.4,
    setVolume: jest.fn(function setVolume(channel, volume) { this[`${channel}Volume`] = volume; })
  };
  const onChange = jest.fn();
  const engine = new GameEngine(makeCanvas(), { audio, onChange });

  engine.setAudioVolume('music', 0.2);

  expect(audio.setVolume).toHaveBeenCalledWith('music', 0.2);
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ soundVolume: 0.6, musicVolume: 0.2 }));
  engine.destroy();
});

test('reports W jumps as meaningful activity', () => {
  const onMeaningfulInput = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onMeaningfulInput });
  engine.start();
  engine.handleKeyDown({ code: 'KeyW', preventDefault: jest.fn(), target: { tagName: 'BODY' } });
  expect(onMeaningfulInput).toHaveBeenCalledWith('KeyW');
  engine.destroy();
});

test('does not process game shortcuts while a player feature panel control is focused', () => {
  const engine = new GameEngine(makeCanvas());
  engine.start();
  const target = { tagName: 'BUTTON', closest: jest.fn(() => ({})) };
  engine.handleKeyDown({ code: 'Space', target, preventDefault: jest.fn() });
  expect(engine.player.vy).toBe(0);
  expect(engine.keys.size).toBe(0);
  expect(target.closest).toHaveBeenCalledWith('[data-game-ui-control]');
  engine.destroy();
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

test('single-player Arena refuses an incomplete set of configured spawn markers', () => {
  const canvas = makeCanvas();
  const catalog = {
    ...GAME_CATALOG,
    levels: GAME_CATALOG.levels.map(level => level.levelKey === 'arena'
      ? { ...level, spawns: { start: level.spawns.start, ...Object.fromEntries(Object.entries(level.spawns).filter(([key]) => key !== 'arena_08')) } }
      : level)
  };
  const engine = new BaseGameEngine(canvas);
  engine.setCatalog(catalog);
  engine.start('lobby', 'Player');

  expect(engine.changeScene('arena')).toBe(false);
  expect(engine.scene).toBe('lobby');
  expect(engine.soloArena).toBeNull();
  expect(engine.catalogError).toMatch(/eight valid arena spawn markers/);
  engine.destroy();
});

test('multiplayer scoreboard uses only the server session and ranks confirmed results', () => {
  const engine = new GameEngine(makeCanvas());
  engine.start('lobby', 'Alice');
  engine.setSharedWorld(makeSharedWorld());
  engine.setPlayerIdentity('1', 'Alice');
  engine.setArenaPlayerState({
    id: '1', scene: 'arena', x: 100, y: 10, hp: 100, maxHp: 100, arenaAlive: true,
    arenaLifeId: 'local-life-1', arenaSessionId: 'session-one', arenaFrags: 2, arenaDeaths: 1,
    arenaSessionScores: [
      { userId: '1', name: 'Alice', color: '#00ffff', frags: 2, deaths: 1, kdRatio: 2 },
      { userId: '2', name: 'Bob', color: '#ff00ff', frags: 4, deaths: 1, kdRatio: 4 }
    ],
    arenaLifecycleEvent: { eventId: 'local-spawn-1', type: 'spawn', entityId: '1', lifeId: 'local-life-1', x: 100, y: 470, color: '#00ffff' }
  }, Date.now());
  engine.setRemotePlayers([
    { id: '2', username: 'Bob', displayName: 'Bob', playerColor: '#ff00ff', x: 200, y: 10, face: 1, scene: 'arena', arenaAlive: true, arenaSessionId: 'session-one', arenaFrags: 4, arenaDeaths: 1, arenaKdRatio: 4 },
    { id: '3', username: 'Other', displayName: 'Other', playerColor: '#ffffff', x: 300, y: 10, face: 1, scene: 'arena', arenaAlive: true, arenaSessionId: 'session-two', arenaFrags: 99, arenaDeaths: 0, arenaKdRatio: null }
  ], Date.now());

  expect(engine.arenaScoreboard.rows.map(row => row.id)).toEqual(['2', '1']);
  expect(engine.arenaScoreboard.rows[1]).toEqual(expect.objectContaining({ name: 'Alice', isLocal: true, frags: 2, deaths: 1 }));
  expect(engine.arenaScoreboard.rows.some(row => row.id === '3')).toBe(false);

  const tab = { code: 'Tab', target: { tagName: 'BODY' }, preventDefault: jest.fn(), repeat: false };
  engine.handleKeyDown(tab);
  expect(tab.preventDefault).toHaveBeenCalled();
  expect(engine.expandedArenaScoreboard).toBe(true);
  engine.handleKeyDown({ code: 'Tab', target: { tagName: 'INPUT' }, preventDefault: jest.fn(), repeat: false });
  expect(engine.expandedArenaScoreboard).toBe(true);
  engine.destroy();
});

test('lifecycle events are deduplicated and old effects are replaced at respawn', () => {
  const canvas = makeCanvas();
  const engine = new GameEngine(canvas);
  const firstLife = { type: 'spawn', entityId: 'bot-1', lifeId: 'bot-1-life-1', x: 200, y: 300, color: '#ff00ff', at: Date.now() };
  engine.scene = 'arena';

  expect(engine.addArenaLifecycleEffect(firstLife)).toBe(true);
  expect(engine.addArenaLifecycleEffect(firstLife)).toBe(false);
  expect(engine.arenaLifecycleEffects.size).toBe(1);
  canvas.ctx.fillRect.mockClear();
  engine.drawArenaLifecycleEffects(canvas.ctx);
  expect(canvas.ctx.fillRect).toHaveBeenCalled();
  engine.addArenaLifecycleEffect({ ...firstLife, type: 'defeat', at: Date.now() });
  expect(engine.arenaLifecycleEffects.size).toBe(2);
  canvas.ctx.fillRect.mockClear();
  engine.drawArenaLifecycleEffects(canvas.ctx);
  expect(canvas.ctx.fillRect).toHaveBeenCalled();
  engine.addArenaLifecycleEffect({ ...firstLife, lifeId: 'bot-1-life-2', at: Date.now() });
  expect(engine.arenaLifecycleEffects.size).toBe(1);
  canvas.ctx.fillRect.mockClear();
  engine.drawArenaLifecycleEffects(canvas.ctx);
  expect(canvas.ctx.fillRect).toHaveBeenCalled();
  engine.arenaScoreboard = { mode: 'multiplayer', rows: [] };
  engine.expandedArenaScoreboard = true;
  engine.clearArenaEffects();
  expect(engine.arenaLifecycleEffects.size).toBe(0);
  expect(engine.arenaScoreboard).toBeNull();
  expect(engine.expandedArenaScoreboard).toBe(false);
  engine.destroy();
});

test('expanded scoreboard controls do not trigger Arena attacks', () => {
  const onArenaAttack = jest.fn();
  const audio = { unlock: jest.fn(), play: jest.fn(), setMuted: jest.fn(), destroy: jest.fn(), muted: false };
  const engine = new GameEngine(makeCanvas(), { onArenaAttack, audio });
  engine.start('lobby', 'Player');
  engine.scene = 'arena';
  engine.sharedRoomId = 'lobby-1';
  const unlocksBeforeUiPointer = audio.unlock.mock.calls.length;
  const target = { closest: jest.fn(() => ({})) };

  engine.handlePointerDown({ button: 0, target });

  expect(target.closest).toHaveBeenCalledWith('[data-game-ui-control]');
  expect(onArenaAttack).not.toHaveBeenCalled();
  expect(audio.unlock).toHaveBeenCalledTimes(unlocksBeforeUiPointer);
  engine.destroy();
});

test('Items Shop is read from the world configuration as a lobby interaction station', () => {
  const engine = new GameEngine(makeCanvas());
  const station = engine.stations().find(item => item.a && item.a.target === 'items');

  expect(station).toEqual(expect.objectContaining({ n: 'ITEMS SHOP', e: '🎒', a: { type: 'modal', target: 'items' } }));
  engine.destroy();
});

test('server-generated healing pickups render in a personal run world and use the persisted claim callback', async () => {
  const canvas = makeCanvas();
  const pickup = {
    id: 'world-1:0:default-generation:1:healing-apple', type: 'healing_item', itemKey: 'apple', iconKey: 'apple',
    x: 90, centerX: 100, y: 0, width: 22, height: 22, heightAboveGround: 10
  };
  const chunk = makeWorldChunk(0, [pickup]);
  const onSharedHealingItemCollected = jest.fn().mockResolvedValue({
    worldId: 'world-1', pickupId: pickup.id, itemKey: 'apple', inventory: [{ itemKey: 'apple', quantity: 1 }]
  });
  const onHealingItemCollected = jest.fn();
  const engine = new BaseGameEngine(canvas, { onSharedHealingItemCollected, onHealingItemCollected });
  engine.setCatalog(GAME_CATALOG);
  engine.start('lobby', 'Player');
  engine.setSharedWorld(makeSharedWorld('solo-run:4', [chunk], true));
  expect(engine.sharedRoomId).toBe('');
  expect(engine.sharedWorldSolo).toBe(true);
  expect(engine.changeScene('run')).toBe(true);
  engine.player.x = 100;
  engine.player.y = engine.groundY() - 10;
  engine.player.vy = 0;
  engine.refreshSharedRunObjects();
  canvas.ctx.fillTextStyles = [];
  engine.drawRunObjects(canvas.ctx, engine.groundY());
  expect(canvas.ctx.fillTextStyles.some(entry => entry.args[0] === '🍎')).toBe(true);

  engine.updateRun();
  await Promise.resolve();

  expect(onSharedHealingItemCollected).toHaveBeenCalledWith({ worldId: 'world-1', pickupId: pickup.id });
  expect(onHealingItemCollected).toHaveBeenCalledWith(expect.objectContaining({ itemKey: 'apple', inventory: [{ itemKey: 'apple', quantity: 1 }] }));
  engine.destroy();
});

test('local healing uses the item catalog amount and a duplicate event cannot apply stale HP', () => {
  const engine = new GameEngine(makeCanvas());
  engine.start('run', 'Player');
  engine.player.health = 40;
  engine.player.maxHealth = 100;
  const healed = engine.applyLocalHealing({ healAmount: 20, itemKey: 'apple', eventId: 'local-heal-0001' });
  expect(healed.hp).toBe(60);
  expect(engine.player.health).toBe(60);
  expect(engine.healingEvent).toEqual(expect.objectContaining({ eventId: 'local-heal-0001', scene: 'run' }));

  engine.player.health = 30;
  const duplicate = engine.applyLocalHealing({ healAmount: 20, itemKey: 'apple', eventId: 'local-heal-0001' });
  expect(duplicate.duplicate).toBe(true);
  expect(engine.player.health).toBe(30);
  expect(engine.applyLocalHealing({ healAmount: 75, itemKey: 'apple', eventId: 'local-heal-0002' })).toEqual({ error: 'Not enough missing health for this item.' });
  engine.destroy();
});

test.each([['apple', 5], ['chicken_leg', 15], ['medkit', 50]])('healing item %s restores its confirmed amount without exceeding maximum HP', (itemKey, healAmount) => {
  const engine = new GameEngine(makeCanvas());
  engine.start('run', 'Player');
  engine.player.health = 100 - healAmount;
  engine.player.maxHealth = 100;

  const result = engine.applyLocalHealing({ healAmount, itemKey, eventId: `confirmed-${itemKey}-heal` });

  expect(result).toEqual(expect.objectContaining({ itemKey, healedAmount: healAmount, hp: 100 }));
  expect(engine.player.health).toBe(100);
  engine.destroy();
});

test('active item reserve raises effective HP, absorbs damage, and cannot be restored by reactivation', () => {
  const onHealingReserveUsed = jest.fn();
  const engine = new GameEngine(makeCanvas(), { onHealingReserveUsed });
  engine.start('run', 'Player');

  expect(engine.setHealingReserve('apple', 4, 5)).toBe(true);
  expect(engine.player).toEqual(expect.objectContaining({ health: 120, baseHealth: 100, reserveHealth: 20, maxHealth: 100 }));
  expect(engine.setHealingReserve('apple', 4, 5)).toBe(false);
  expect(engine.applyPlayerDamage(3)).toBe(117);
  expect(engine.player).toEqual(expect.objectContaining({ health: 117, baseHealth: 100, reserveHealth: 17 }));
  expect(onHealingReserveUsed).toHaveBeenCalledWith({ itemKey: 'apple', quantity: 1 });

  engine.setHealingReserve(null);
  expect(engine.player).toEqual(expect.objectContaining({ health: 100, baseHealth: 100, reserveHealth: 0 }));
  engine.setHealingReserve('apple', 3, 5);
  expect(engine.player).toEqual(expect.objectContaining({ health: 115, baseHealth: 100, reserveHealth: 15, maxHealth: 100 }));
  engine.destroy();
});

test.each([['chicken_leg', 1, 15, 115], ['medkit', 1, 50, 150]])('reserve for %s immediately updates effective HP', (itemKey, quantity, healAmount, expectedHp) => {
  const engine = new GameEngine(makeCanvas());
  engine.start('run', 'Player');

  expect(engine.setHealingReserve(itemKey, quantity, healAmount)).toBe(true);
  expect(engine.player.health).toBe(expectedHp);
  expect(engine.player.baseHealth).toBe(100);
  engine.destroy();
});

test('confirmed healing events are retained for overlapping HUD animations and sound once per unique event', () => {
  const audio = { unlock: jest.fn(), play: jest.fn(), setMuted: jest.fn(), destroy: jest.fn(), muted: false };
  const engine = new GameEngine(makeCanvas(), { audio });
  engine.start('run', 'Player');

  engine.confirmHealing({ eventId: 'heal-overlap-1', hp: 80, maxHp: 100 }, 'run');
  engine.confirmHealing({ eventId: 'heal-overlap-1', hp: 80, maxHp: 100 }, 'run');
  engine.confirmHealing({ eventId: 'heal-overlap-2', hp: 85, maxHp: 100 }, 'run');

  expect(engine.healingEventHistory.map(event => event.eventId)).toEqual(['heal-overlap-1', 'heal-overlap-2']);
  expect(audio.play.mock.calls).toEqual([['heal'], ['heal']]);
  engine.destroy();
});

test('solo Arena damage clears the prior healing animation with the updated HP snapshot', () => {
  const engine = new BaseGameEngine(makeCanvas());
  engine.soloArena = { getScoreboard: () => ({}), getBotsState: () => [] };
  engine.arenaState = { alive: true, cosmeticEffects: [] };
  engine.player.health = 90;
  engine.player.maxHealth = 100;
  engine.confirmHealing({ eventId: 'solo-heal-1', hp: 90, maxHp: 100 }, 'arena');

  engine.syncSoloArena({ player: { alive: true, hp: 80, maxHp: 100, healingEvent: null, cosmeticEffects: [] } });

  expect(engine.player.health).toBe(80);
  expect(engine.healingEvent).toBeNull();
  expect(engine.player.healingEffectUntil).toBeNull();
  engine.destroy();
});