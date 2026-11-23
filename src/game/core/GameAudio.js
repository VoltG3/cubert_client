const SOUND = {
  jump: () => [[300, 0.15, 'square', 0.07, 700]],
  coin: () => [[880, 0.08, 'square', 0.06], [1320, 0.12, 'square', 0.06, null, 0.07]],
  hurt: () => [[180, 0.2, 'sawtooth', 0.1, 60]],
  click: () => [[600, 0.05, 'square', 0.04]],
  buy: () => [[523, 0.12, 'square', 0.06], [659, 0.12, 'square', 0.06, null, 0.07], [784, 0.12, 'square', 0.06, null, 0.14]],
  win: () => [[523, 0.18, 'triangle', 0.09], [659, 0.18, 'triangle', 0.09, null, 0.11], [784, 0.18, 'triangle', 0.09, null, 0.22], [1047, 0.18, 'triangle', 0.09, null, 0.33]],
  error: () => [[150, 0.2, 'square', 0.06]],
};

const MUSIC_NOTES = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 698.46];

export default class GameAudio {
  constructor(audioWindow = window) {
    this.audioWindow = audioWindow;
    this.context = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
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

  startMusic() {
    if (!this.context || this.muted || this.musicTimer !== null) return;
    this.playMusicNote();
    const timer = this.audioWindow.setInterval || setInterval;
    this.musicTimer = timer(() => this.playMusicNote(), 280);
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
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      const at = this.context.currentTime;
      const duration = 0.24;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(MUSIC_NOTES[this.musicStep], at);
      gain.gain.setValueAtTime(0.025, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
      oscillator.connect(gain);
      gain.connect(this.context.destination);
      oscillator.start(at);
      oscillator.stop(at + duration);
      this.musicStep = (this.musicStep + 1) % MUSIC_NOTES.length;
    } catch {
      // Background music is optional and must not interrupt game input.
    }
  }

  play(name) {
    if (this.muted || !this.context || !SOUND[name]) return;
    try {
      const start = this.context.currentTime;
      SOUND[name]().forEach(([frequency, duration, type, volume, endFrequency, offset = 0]) => {
        const oscillator = this.context.createOscillator();
        const gain = this.context.createGain();
        const at = start + offset;
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, at);
        if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, at + duration);
        gain.gain.setValueAtTime(volume, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
        oscillator.connect(gain);
        gain.connect(this.context.destination);
        oscillator.start(at);
        oscillator.stop(at + duration);
      });
      if (name === 'hurt') this.playNoise(0.1, 0.1, start);
    } catch {
      // Audio is an optional enhancement and must not interrupt game input.
    }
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
    gain.connect(this.context.destination);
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