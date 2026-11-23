import GameAudio from './GameAudio';

test('creates Web Audio only after a gesture, honors mute, and closes its context', () => {
  const oscillator = {
    frequency: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() },
    connect: jest.fn(),
    start: jest.fn(),
    stop: jest.fn()
  };
  const gain = {
    gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() },
    connect: jest.fn()
  };
  const context = {
    state: 'suspended',
    currentTime: 1,
    destination: {},
    resume: jest.fn(() => Promise.resolve()),
    close: jest.fn(() => Promise.resolve()),
    createOscillator: jest.fn(() => oscillator),
    createGain: jest.fn(() => gain)
  };
  const AudioContext = jest.fn(() => context);
  const audioWindow = { AudioContext, setInterval: jest.fn(() => 19), clearInterval: jest.fn() };
  const audio = new GameAudio(audioWindow);

  expect(AudioContext).not.toHaveBeenCalled();
  audio.unlock();
  expect(AudioContext).toHaveBeenCalledTimes(1);
  expect(context.resume).toHaveBeenCalled();
  expect(audioWindow.setInterval).toHaveBeenCalledWith(expect.any(Function), 280);
  audio.play('jump');
  expect(oscillator.start).toHaveBeenCalledWith(1);
  expect(oscillator.stop).toHaveBeenCalledWith(1.15);

  audio.setMuted(true);
  audio.play('jump');
  expect(context.createOscillator).toHaveBeenCalledTimes(1);
  expect(audioWindow.clearInterval).toHaveBeenCalledWith(19);
  audio.destroy();
  expect(context.close).toHaveBeenCalled();
});

test('loops background notes and stops scheduling while muted or destroyed', () => {
  const oscillators = [];
  const context = {
    state: 'running',
    currentTime: 2,
    destination: {},
    close: jest.fn(() => Promise.resolve()),
    createOscillator: jest.fn(() => {
      const oscillator = {
        frequency: { setValueAtTime: jest.fn() },
        connect: jest.fn(),
        start: jest.fn(),
        stop: jest.fn()
      };
      oscillators.push(oscillator);
      return oscillator;
    }),
    createGain: jest.fn(() => ({ gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() }, connect: jest.fn() }))
  };
  let onTick;
  const audioWindow = {
    AudioContext: jest.fn(() => context),
    setInterval: jest.fn(callback => { onTick = callback; return 23; }),
    clearInterval: jest.fn()
  };
  const audio = new GameAudio(audioWindow);

  audio.unlock();
  expect(context.createOscillator).toHaveBeenCalledTimes(1);
  onTick();
  expect(context.createOscillator).toHaveBeenCalledTimes(2);
  expect(oscillators[0].frequency.setValueAtTime.mock.calls[0][0]).not.toBe(oscillators[1].frequency.setValueAtTime.mock.calls[0][0]);

  audio.setMuted(true);
  expect(audioWindow.clearInterval).toHaveBeenCalledWith(23);
  audio.setMuted(false);
  expect(audioWindow.setInterval).toHaveBeenCalledTimes(2);
  audio.destroy();
  expect(audioWindow.clearInterval).toHaveBeenCalledTimes(2);
});

test('silently tolerates browsers without Web Audio support', () => {
  const audio = new GameAudio({});
  expect(() => {
    audio.unlock();
    audio.play('jump');
    audio.destroy();
  }).not.toThrow();
});

test('plays database recipes and maps the legacy error name to err', () => {
  const oscillator = {
    frequency: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() },
    connect: jest.fn(), start: jest.fn(), stop: jest.fn()
  };
  const gain = { gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() }, connect: jest.fn() };
  const context = {
    state: 'running', currentTime: 3, destination: {}, resume: jest.fn(), close: jest.fn(() => Promise.resolve()),
    createOscillator: jest.fn(() => oscillator), createGain: jest.fn(() => gain)
  };
  const audio = new GameAudio({ AudioContext: jest.fn(() => context), setInterval: jest.fn(() => 1), clearInterval: jest.fn() });
  audio.unlock();
  audio.setCatalog({ sounds: [{
    soundKey: 'err', aliases: ['error'], volume: 1, durationMs: 200,
    recipe: { events: [{ kind: 'oscillator', frequency: 150, durationMs: 200, type: 'square', volume: 0.06 }] }
  }] });
  audio.play('error');
  expect(oscillator.frequency.setValueAtTime).toHaveBeenCalledWith(150, 3);
  expect(oscillator.start).toHaveBeenCalledWith(3);
  expect(oscillator.stop).toHaveBeenCalledWith(3.2);
  audio.destroy();
});