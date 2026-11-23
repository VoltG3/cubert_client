import { HATS } from './hats';
import { WP } from './weapons';
import { MS } from './missions';
import { MAPD } from './maps';
import { ST } from './stations';
import { hats, weapons, missions, maps, stations } from './data.fixture';

test('hat catalog preserves all source data and order', () => {
  expect(HATS).toEqual(hats);
});

test('weapon catalog preserves all source data with prices scaled exactly once', () => {
  expect(WP).toEqual(weapons.map(weapon => ({ ...weapon, p: weapon.p * 8 })));
  expect(WP[0].p).toBe(0);
  expect(require('./weapons').WP).toBe(WP);
  expect(require('./weapons').WP).toEqual(weapons.map(weapon => ({ ...weapon, p: weapon.p * 8 })));
});

test('missions preserve every source field and their order', () => {
  expect(MS).toEqual(missions);
});

test('maps preserve generated steps and platform order', () => {
  expect(MAPD).toEqual(maps);
});

test('stations describe their original modal and scene actions without engine globals', () => {
  expect(ST).toEqual(stations);
  expect(() => JSON.stringify(ST)).not.toThrow();
});