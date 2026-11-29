const SOUND = {
  jump: () => [[300, 0.15, 'square', 0.07, 700]],
  coin: () => [[880, 0.08, 'square', 0.06], [1320, 0.12, 'square', 0.06, null, 0.07]],
  hurt: () => [[180, 0.2, 'sawtooth', 0.1, 60]],
  click: () => [[600, 0.05, 'square', 0.04]],
  heal: () => [[660, 0.1, 'sine', 0.055, 820], [880, 0.12, 'triangle', 0.045, 1040, 0.08]],
  buy: () => [[523, 0.12, 'square', 0.06], [659, 0.12, 'square', 0.06, null, 0.07], [784, 0.12, 'square', 0.06, null, 0.14]],
  win: () => [[523, 0.18, 'triangle', 0.09], [659, 0.18, 'triangle', 0.09, null, 0.11], [784, 0.18, 'triangle', 0.09, null, 0.22], [1047, 0.18, 'triangle', 0.09, null, 0.33]],
  error: () => [[150, 0.2, 'square', 0.06]],
};

const SOUND_GAIN_BOOST = 4;
const MUSIC_GAIN_BOOST = 7.5;

function normalizedVolume(value) {
  const volume = Number(value);
  return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
}

function amplifiedVolume(volume, boost) {
  return Math.min(1, Math.max(0, volume * boost));
}

function setGain(gain, volume, at, duration) {
  gain.gain.setValueAtTime(volume, at);
  if (volume > 0) gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
}

export default class GameAudio {
  constructor(audioWindow = window) {
    this.audioWindow = audioWindow;
    this.context = null;
    this.audioOutput = null;
    this.muted = false;
    this.soundVolume = 0.4;
    this.musicVolume = 0.4;
    this.musicTimer = null;
    this.musicStep = 0;
    this.soundRecipes = new Map();
    this.musicSequence = null;
    this.musicSequences = new Map();
    this.scene = 'lobby';
  }

  setCatalog(catalog = {}) {
    this.soundRecipes.clear();
    (Array.isArray(catalog.sounds) ? catalog.sounds : []).forEach(sound => {
      if (!sound || typeof sound.soundKey !== 'string' || !sound.recipe || !Array.isArray(sound.recipe.events)) return;
      this.soundRecipes.set(sound.soundKey, sound);
      (Array.isArray(sound.aliases) ? sound.aliases : []).forEach(alias => this.soundRecipes.set(alias, sound));
    });
    this.musicSequences = new Map((Array.isArray(catalog.music) ? catalog.music : [])
      .filter(item => item && typeof item.sequenceKey === 'string' && item.sequence && Array.isArray(item.sequence.notes))
      .map(item => [item.sequenceKey, item]));
    this.musicSequence = null;
    this.setScene(this.scene);
  }

  setScene(scene, configuredSequence = null) {
    this.scene = scene;
    const sequence = configuredSequence || this.musicSequences.get(`background_${scene}`) || this.musicSequences.get('background') || null;
    if (sequence === this.musicSequence) return;
    this.stopMusic();
    this.musicSequence = sequence;
    this.musicStep = 0;
    this.startMusic();
  }

  unlock() {
    try {
      const AudioContext = this.audioWindow.AudioContext || this.audioWindow.webkitAudioContext;
      if (!AudioContext) return;
      if (!this.context) this.context = new AudioContext();
      if (this.context.state === 'suspended') {
        const resume = this.context.resume();
        if (resume && typeof resume.catch === 'function') resume.catch(() => {});
      }
      this.startMusic();
    } catch {
      this.context = null;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) this.stopMusic();
    else this.startMusic();
  }

  setVolume(channel, volume) {
    if (channel !== 'sound' && channel !== 'music') return;
    this[`${channel}Volume`] = normalizedVolume(volume);
  }

  getAudioOutput() {
    if (!this.context) return null;
    if (this.audioOutput) return this.audioOutput;
    if (typeof this.context.createDynamicsCompressor !== 'function') {
      this.audioOutput = this.context.destination;
      return this.audioOutput;
    }
    const compressor = this.context.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 8;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.18;
    compressor.connect(this.context.destination);
    this.audioOutput = compressor;
    return this.audioOutput;
  }

  startMusic() {
    if (!this.context || this.muted || this.musicTimer !== null || !this.musicSequence) return;
    this.playMusicNote();
    const timer = this.audioWindow.setInterval || setInterval;
    const interval = Number.isFinite(Number(this.musicSequence.intervalMs)) && Number(this.musicSequence.intervalMs) > 0
      ? Number(this.musicSequence.intervalMs)
      : 280;
    this.musicTimer = timer(() => this.playMusicNote(), interval);
  }

  stopMusic() {
    if (this.musicTimer === null) return;
    const clearTimer = this.audioWindow.clearInterval || clearInterval;
    clearTimer(this.musicTimer);
    this.musicTimer = null;
  }

  playMusicNote() {
    if (!this.context || this.muted || this.context.state === 'suspended' || this.context.state === 'closed') return;
    try {
      this.playCatalogMusicNote(this.musicSequence);
    } catch {
      // Background music is optional and must not interrupt game input.
    }
  }

  play(name) {
    if (this.muted || !this.context) return;
    const sound = this.soundRecipes.get(name === 'error' ? 'err' : name);
    if (!sound && !SOUND[name]) return;
    try {
      const start = this.context.currentTime;
      if (sound) {
        sound.recipe.events.forEach(event => {
          const at = start + (Number(event.delayMs) || 0) / 1000;
          if (event.kind === 'noise') {
            this.playNoise((Number(event.durationMs) || 0) / 1000, amplifiedVolume((Number(event.volume) || 0) * (Number(sound.volume) || 1) * this.soundVolume, SOUND_GAIN_BOOST), at);
            return;
          }
          if (event.kind !== 'oscillator' || !Number.isFinite(Number(event.frequency))) return;
          const oscillator = this.context.createOscillator();
          const gain = this.context.createGain();
          const duration = (Number(event.durationMs) || Number(sound.durationMs) || 0) / 1000;
          oscillator.type = event.type || 'sine';
          oscillator.frequency.setValueAtTime(Number(event.frequency), at);
          if (Number.isFinite(Number(event.endFrequency)) && event.endFrequency !== null) {
            oscillator.frequency.exponentialRampToValueAtTime(Number(event.endFrequency), at + duration);
          }
          setGain(gain, amplifiedVolume((Number(event.volume) || 0) * (Number(sound.volume) || 1) * this.soundVolume, SOUND_GAIN_BOOST), at, duration);
          oscillator.connect(gain);
          gain.connect(this.getAudioOutput());
          oscillator.start(at);
          oscillator.stop(at + duration);
        });
        return;
      }
      SOUND[name]().forEach(([frequency, duration, type, volume, endFrequency, offset = 0]) => {
        const oscillator = this.context.createOscillator();
        const gain = this.context.createGain();
        const at = start + offset;
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, at);
        if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, at + duration);
        setGain(gain, amplifiedVolume(volume * this.soundVolume, SOUND_GAIN_BOOST), at, duration);
        oscillator.connect(gain);
        gain.connect(this.getAudioOutput());
        oscillator.start(at);
        oscillator.stop(at + duration);
      });
      if (name === 'hurt') this.playNoise(0.1, amplifiedVolume(0.1 * this.soundVolume, SOUND_GAIN_BOOST), start);
    } catch {
      // Audio is an optional enhancement and must not interrupt game input.
    }
  }

  playCatalogMusicNote(sequence) {
    const settings = sequence.sequence || sequence;
    const notes = Array.isArray(settings.notes) ? settings.notes : [];
    if (!notes.length) return;
    const legacyArena = this.scene === 'arena' ? settings.arena || {} : {};
    const multiplierValue = settings.frequencyMultiplier === undefined ? legacyArena.frequencyMultiplier : settings.frequencyMultiplier;
    const multiplier = Number.isFinite(Number(multiplierValue)) && Number(multiplierValue) > 0 ? Number(multiplierValue) : 1;
    const at = this.context.currentTime;
    const duration = (Number(settings.noteDurationMs) || 350) / 1000;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = settings.type || 'triangle';
    oscillator.frequency.setValueAtTime(Number(notes[this.musicStep % notes.length]) * multiplier, at);
    setGain(gain, amplifiedVolume((Number(settings.volume) || 0.035) * this.musicVolume, MUSIC_GAIN_BOOST), at, duration);
    oscillator.connect(gain);
    gain.connect(this.getAudioOutput());
    oscillator.start(at);
    oscillator.stop(at + duration);

    const bass = settings.bass || (this.scene === 'arena' ? legacyArena : null);
    const bassEvery = Number(bass && (bass.every === undefined ? bass.bassEvery : bass.every));
    if (bassEvery > 0 && this.musicStep % bassEvery === 0) {
      const bass = this.context.createOscillator();
      const bassGain = this.context.createGain();
      const bassSettings = settings.bass || legacyArena;
      const bassDuration = (Number(bassSettings.durationMs === undefined ? bassSettings.bassDurationMs : bassSettings.durationMs) || 200) / 1000;
      bass.type = bassSettings.type || bassSettings.bassType || 'square';
      bass.frequency.setValueAtTime(Number(bassSettings.frequency === undefined ? bassSettings.bassFrequency : bassSettings.frequency) || 55, at);
      setGain(bassGain, amplifiedVolume((Number(bassSettings.volume === undefined ? bassSettings.bassVolume : bassSettings.volume) || 0.04) * this.musicVolume, MUSIC_GAIN_BOOST), at, bassDuration);
      bass.connect(bassGain);
      bassGain.connect(this.getAudioOutput());
      bass.start(at);
      bass.stop(at + bassDuration);
    }
    this.musicStep = (this.musicStep + 1) % notes.length;
  }

  playNoise(duration, volume, start) {
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) samples[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(this.getAudioOutput());
    source.start(start);
  }

  destroy() {
    this.stopMusic();
    if (!this.context) return;
    const context = this.context;
    this.context = null;
    if (context.state !== 'closed' && typeof context.close === 'function') {
      const close = context.close();
      if (close && typeof close.catch === 'function') close.catch(() => {});
    }
  }
}