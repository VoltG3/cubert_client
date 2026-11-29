import GameAudio from './GameAudio';
import { WEAPON_REGISTRY } from '../weapons/WeaponRegistry';

function makeOscillator() {
  return {
    frequency: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() },
    connect: jest.fn(),
    start: jest.fn(),
    stop: jest.fn()
  };
}

function makeContext() {
  const oscillators = [];
  const gains = [];
  const compressors = [];
  const bufferSources = [];
  return {
    oscillators,
    gains,
    compressors,
    bufferSources,
    currentTime: 1,
    sampleRate: 1000,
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
    }),
    createBuffer: jest.fn((channels, length) => ({ getChannelData: () => new Float32Array(length) })),
    createBufferSource: jest.fn(() => {
      const source = { connect: jest.fn(), start: jest.fn() };
      bufferSources.push(source);
      return source;
    }),
    createDynamicsCompressor: jest.fn(() => {
      const compressor = {
        threshold: { value: 0 },
        knee: { value: 0 },
        ratio: { value: 0 },
        attack: { value: 0 },
        release: { value: 0 },
        connect: jest.fn()
      };
      compressors.push(compressor);
      return compressor;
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

test('plays the soft two-note healing confirmation through the configured effects mixer', () => {
  const audio = new GameAudio({ setInterval: jest.fn(), clearInterval: jest.fn() });
  const context = makeContext();
  audio.context = context;
  audio.setVolume('sound', 0.4);

  audio.play('heal');
  expect(context.oscillators).toHaveLength(2);
  expect(context.oscillators.map(oscillator => oscillator.frequency.setValueAtTime.mock.calls[0][0])).toEqual([660, 880]);
  expect(context.gains).toHaveLength(2);
  expect(context.gains[0].connect).toHaveBeenCalled();
  expect(context.gains[1].connect).toHaveBeenCalled();
  audio.destroy();
});

test('does not play the healing confirmation while muted', () => {
  const audio = new GameAudio({ setInterval: jest.fn(), clearInterval: jest.fn() });
  const context = makeContext();
  audio.context = context;
  audio.setMuted(true);

  audio.play('heal');

  expect(context.oscillators).toHaveLength(0);
  audio.destroy();
});

test('controls sound effects and background music volumes independently and clamps silent gain safely', () => {
  const audioWindow = { setInterval: jest.fn(() => 4), clearInterval: jest.fn() };
  const audio = new GameAudio(audioWindow);
  const context = makeContext();
  audio.context = context;
  audio.setVolume('sound', 0.25);
  audio.setVolume('music', 0.5);
  audio.setCatalog({
    sounds: [{ soundKey: 'test_sound', volume: 0.5, recipe: { events: [{ kind: 'oscillator', frequency: 440, durationMs: 100, volume: 0.8 }] } }],
    music: [{ sequenceKey: 'background_lobby', intervalMs: 300, sequence: { notes: [220], volume: 0.04 } }]
  });

  expect(context.gains[0].gain.setValueAtTime).toHaveBeenCalledWith(0.15, 1);
  audio.play('test_sound');
  expect(context.gains[1].gain.setValueAtTime).toHaveBeenCalledWith(0.4, 1);

  audio.setVolume('sound', 0);
  audio.play('click');
  expect(context.gains[2].gain.setValueAtTime).toHaveBeenCalledWith(0, 1);
  expect(context.gains[2].gain.exponentialRampToValueAtTime).not.toHaveBeenCalled();
  audio.setVolume('music', 2);
  expect(audio.musicVolume).toBe(1);
  audio.setVolume('effects', 0.3);
  expect(audio.soundVolume).toBe(0);
  audio.destroy();
});

test('starts sound effects and music at 40 percent volume', () => {
  const audio = new GameAudio({ setInterval: jest.fn(), clearInterval: jest.fn() });

  expect(audio.soundVolume).toBe(0.4);
  expect(audio.musicVolume).toBe(0.4);
  audio.destroy();
});

test('boosts full-volume effects and music through a shared dynamics compressor', () => {
  const audioWindow = { setInterval: jest.fn(() => 8), clearInterval: jest.fn() };
  const audio = new GameAudio(audioWindow);
  const context = makeContext();
  audio.context = context;
  audio.setVolume('sound', 1);
  audio.setVolume('music', 1);
  audio.setCatalog({
    sounds: [{
      soundKey: 'boosted_sound',
      volume: 1,
      recipe: { events: [
        { kind: 'oscillator', frequency: 440, durationMs: 100, volume: 0.1 },
        { kind: 'noise', durationMs: 100, volume: 0.1 }
      ] }
    }],
    music: [{
      sequenceKey: 'background_lobby',
      intervalMs: 300,
      sequence: { notes: [220], volume: 0.035, bass: { every: 1, frequency: 55, durationMs: 200, volume: 0.04 } }
    }]
  });
  audio.play('boosted_sound');

  expect(context.gains[0].gain.setValueAtTime).toHaveBeenCalledWith(0.2625, 1);
  expect(context.gains[1].gain.setValueAtTime).toHaveBeenCalledWith(0.3, 1);
  expect(context.gains[2].gain.setValueAtTime).toHaveBeenCalledWith(0.4, 1);
  expect(context.gains[3].gain.value).toBe(0.4);
  expect(context.createDynamicsCompressor).toHaveBeenCalledTimes(1);
  expect(context.compressors[0].connect).toHaveBeenCalledWith(context.destination);
  context.gains.forEach(gain => expect(gain.connect).toHaveBeenCalledWith(context.compressors[0]));
  expect(context.compressors[0].threshold.value).toBe(-12);
  expect(context.compressors[0].ratio.value).toBe(8);
  audio.destroy();
});

test('plays sounds directly to the destination when dynamics compression is unavailable', () => {
  const audio = new GameAudio({});
  const context = makeContext();
  context.createDynamicsCompressor = undefined;
  audio.context = context;
  audio.play('click');

  expect(context.gains[0].connect).toHaveBeenCalledWith(context.destination);
  audio.destroy();
});