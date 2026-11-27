import GameAudio from './GameAudio';
import { WEAPON_REGISTRY } from '../weapons/WeaponRegistry';

function makeOscillator() {
  return {
    frequency: { setValueAtTime: jest.fn() },
    connect: jest.fn(),
    start: jest.fn(),
    stop: jest.fn()
  };
}

function makeContext() {
  const oscillators = [];
  const gains = [];
  return {
    oscillators,
    gains,
    currentTime: 1,
    destination: {},
    createOscillator: jest.fn(() => {
      const oscillator = makeOscillator();
      oscillators.push(oscillator);
      return oscillator;
    }),
    createGain: jest.fn(() => {
      const gain = { gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() }, connect: jest.fn() };
      gains.push(gain);
      return gain;
    })
  };
}

test('selects and plays the level-configured music, including the arena bass layer', () => {
  const audioWindow = { setInterval: jest.fn(() => 7), clearInterval: jest.fn() };
  const audio = new GameAudio(audioWindow);
  const context = makeContext();
  audio.context = context;
  const lobby = { sequenceKey: 'background_lobby', intervalMs: 300, sequence: { notes: [110], noteDurationMs: 350, type: 'triangle', volume: 0.035 } };
  const arena = { sequenceKey: 'background_arena', intervalMs: 250, sequence: { notes: [110], frequencyMultiplier: 1.2, noteDurationMs: 350, type: 'triangle', volume: 0.035, bass: { every: 1, frequency: 55, durationMs: 200, type: 'square', volume: 0.04 } } };
  audio.setCatalog({ sounds: [], music: [lobby, arena] });
  expect(audio.musicSequence).toBe(lobby);
  audio.setScene('arena', arena);

  expect(audio.musicSequence).toBe(arena);
  expect(audioWindow.clearInterval).toHaveBeenCalledWith(7);
  expect(audioWindow.setInterval).toHaveBeenLastCalledWith(expect.any(Function), 250);
  expect(context.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(132, 1);
  expect(context.oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(55, 1);
  audio.destroy();
});

test('does not synthesize a fallback background sequence when the catalog is empty', () => {
  const audioWindow = { setInterval: jest.fn(() => 1), clearInterval: jest.fn() };
  const audio = new GameAudio(audioWindow);
  audio.context = makeContext();
  audio.setCatalog({ sounds: [], music: [] });

  expect(audio.musicSequence).toBeNull();
  expect(audioWindow.setInterval).not.toHaveBeenCalled();
  audio.destroy();
});

test('plays each of the 21 unique catalog weapon sound recipes', () => {
  const audio = new GameAudio({ setInterval: jest.fn(), clearInterval: jest.fn() });
  const context = makeContext();
  audio.context = context;
  const sounds = WEAPON_REGISTRY.map((weapon, index) => ({
    soundKey: weapon.soundKey,
    volume: 1,
    recipe: { events: [{ kind: 'oscillator', frequency: 180 + index * 35, durationMs: 120, volume: 0.1, type: 'triangle' }] }
  }));
  audio.setCatalog({ sounds: sounds, music: [] });
  sounds.forEach(sound => audio.play(sound.soundKey));

  expect(new Set(sounds.map(sound => sound.soundKey)).size).toBe(21);
  expect(context.oscillators).toHaveLength(21);
  expect(new Set(context.oscillators.map(oscillator => oscillator.frequency.setValueAtTime.mock.calls[0][0])).size).toBe(21);
  audio.destroy();
});