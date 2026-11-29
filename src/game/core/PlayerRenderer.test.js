import drawPlayer from './PlayerRenderer';

function makeContext() {
  return {
    globalAlpha: 1,
    beginPath: jest.fn(),
    arc: jest.fn(),
    stroke: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    fillRect: jest.fn(function recordAlpha() { this.alphas.push(this.globalAlpha); }),
    fillText: jest.fn(),
    save: jest.fn(),
    restore: jest.fn(),
    alphas: []
  };
}

test('protected player body pulses while a cyan protection ring is drawn', () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1200);
  const context = makeContext();
  drawPlayer(context, {
    x: 100, y: 200, scene: 'arena', color: '#123abc', name: '', hp: 100, maxHp: 100,
    spawnProtectionUntil: 2000, lifecycle: 'active', hatId: 'none', accessoryId: 'none', showWeapon: false
  });

  expect(context.alphas[0]).toBeLessThan(1);
  expect(context.alphas[0]).toBeGreaterThan(0.78);
  expect(context.arc).toHaveBeenCalled();
  expect(context.stroke).toHaveBeenCalled();
  clock.mockRestore();
});

test('spawn assembly fades the pixel body in and draws its ring at reduced motion without pulsing', () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1300);
  const matchMedia = window.matchMedia;
  window.matchMedia = jest.fn(() => ({ matches: true }));
  const context = makeContext();
  drawPlayer(context, {
    x: 100, y: 200, scene: 'arena', color: '#123abc', name: '', hp: 100, maxHp: 100,
    spawnProtectionUntil: 2000, lifecycle: 'spawning', spawnEffectStartedAt: 1000,
    hatId: 'none', accessoryId: 'none', showWeapon: false
  });

  expect(context.alphas[0]).toBeCloseTo(0.8);
  expect(context.arc).toHaveBeenCalled();
  window.matchMedia = matchMedia;
  clock.mockRestore();
});