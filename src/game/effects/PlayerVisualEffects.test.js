import { drawPlayerVisualEffects, validPlayerVisualEffect } from './PlayerVisualEffects';

function makeContext() {
  return {
    globalAlpha: 1,
    fillStyles: [],
    beginPath: jest.fn(),
    arc: jest.fn(),
    stroke: jest.fn(),
    strokeRect: jest.fn(),
    fillRect: jest.fn(function recordFillStyle() { this.fillStyles.push(this.fillStyle); }),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    save: jest.fn(),
    restore: jest.fn()
  };
}

test('confirmed abstract hit-effect keys draw through the shared Arena player renderer', () => {
  const context = makeContext();
  const effectKeys = ['energy_mark', 'frost_overlay', 'electric_overlay', 'cosmic_overlay', 'impact_flash', 'pixel_marks'];
  const cosmeticEffects = effectKeys.map((effectKey, index) => ({
    effectKey,
    eventId: `confirmed-hit-${index}`,
    startedAt: 100,
    expiresAt: 1100
  }));

  drawPlayerVisualEffects(context, { scene: 'arena', cosmeticEffects }, 120, 240, 600);

  expect(effectKeys.every(validPlayerVisualEffect)).toBe(true);
  expect(context.strokeRect).toHaveBeenCalled();
  expect(context.arc).toHaveBeenCalled();
  expect(context.moveTo).toHaveBeenCalled();
  expect(context.fillRect).toHaveBeenCalled();
});

test('hit effects are not drawn outside Arena or after expiry', () => {
  const context = makeContext();
  const effect = { effectKey: 'electric_overlay', startedAt: 10, expiresAt: 20 };

  drawPlayerVisualEffects(context, { scene: 'lobby', cosmeticEffects: [effect] }, 10, 20, 15);
  drawPlayerVisualEffects(context, { scene: 'arena', cosmeticEffects: [effect] }, 10, 20, 20);

  expect(context.stroke).not.toHaveBeenCalled();
  expect(context.fillRect).not.toHaveBeenCalled();
});

test('confirmed healing draws brief green pixel effects around the player in every gameplay scene', () => {
  const context = makeContext();
  drawPlayerVisualEffects(context, { scene: 'run', healingEffectUntil: 900 }, 120, 240, 500);

  expect(context.fillRect).toHaveBeenCalledTimes(4);
  expect(context.fillStyles).toContain('#9dff9f');
  expect(context.fillStyles).toContain('#effff0');
  expect(context.stroke).not.toHaveBeenCalled();
  context.fillRect.mockClear();
  drawPlayerVisualEffects(context, { scene: 'run', healingEffectUntil: 900 }, 120, 240, 900);
  expect(context.fillRect).not.toHaveBeenCalled();
});