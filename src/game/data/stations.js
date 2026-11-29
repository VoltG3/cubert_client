// Actions describe the modal to open or scene to enter; consumers dispatch them.
export const ST = [
  { x: 350, n: 'HAT SHOP', e: '🎩', a: { type: 'modal', target: 'hats' } },
  { x: 500, n: 'ACCESSORIES', e: '🪶', a: { type: 'modal', target: 'accessories' } },
  { x: 800, n: 'WEAPON SHOP', e: '⚔️', a: { type: 'modal', target: 'wps' } },
  { x: 1250, n: 'MISSIONS', e: '📋', a: { type: 'modal', target: 'ms' } },
  { x: 1750, n: 'ARENA (PVP)', e: '🥊', a: { type: 'scene', target: 'arena' } },
  { x: 2100, n: 'BUBBLE RUN', e: '🏃', a: { type: 'scene', target: 'run' } },
];