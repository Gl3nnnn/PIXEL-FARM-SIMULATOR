import { loadSettings, saveSettings } from './save';
import type { Settings } from '../types';

export type SfxName =
  | 'click'
  | 'plant'
  | 'water'
  | 'till'
  | 'harvest'
  | 'coin'
  | 'error'
  | 'level'
  | 'sleep'
  | 'craft'
  | 'animal'
  | 'fishcast'
  | 'fishbite'
  | 'fishcatch'
  | 'attack'
  | 'hit'
  | 'boss';

/** Which ambience loop is audible right now. */
export type AmbienceKind = 'none' | 'rain' | 'wind' | 'night';

interface MusicMood {
  /** Semitone melody played one note per step, relative to middle C. */
  melody: number[];
  /** Milliseconds between notes. */
  tempo: number;
  /** Oscillator tone colour for the lead. */
  wave: OscillatorType;
  /** Volume of the lead voice. */
  gain: number;
  /** True when a low bass note is added every four steps. */
  bass: boolean;
}

/**
 * A small mood per season and time of day, so the farm sounds different in a
 * spring morning than in a winter night. Everything is generated live, so the
 * game still ships with no audio files.
 */
const MOODS: Record<string, MusicMood> = {
  'spring-day': { melody: [0, 4, 7, 12, 7, 4, 9, 5, 0, 7, 12, 9, 4, 7, 5, 2], tempo: 460, wave: 'triangle', gain: 0.09, bass: true },
  'spring-night': { melody: [0, 3, 7, 10, 7, 3, 12, 7, 0, 5, 10, 7, 3, 7, 2, 0], tempo: 640, wave: 'sine', gain: 0.07, bass: true },
  'summer-day': { melody: [0, 5, 9, 12, 9, 5, 7, 12, 0, 9, 12, 16, 7, 9, 5, 4], tempo: 420, wave: 'triangle', gain: 0.1, bass: true },
  'summer-night': { melody: [2, 5, 9, 12, 9, 5, 0, 5, 2, 7, 12, 9, 5, 9, 4, 2], tempo: 610, wave: 'sine', gain: 0.07, bass: true },
  'autumn-day': { melody: [0, 3, 7, 5, 3, 7, 10, 7, 0, 5, 8, 5, 3, 7, 2, 0], tempo: 500, wave: 'triangle', gain: 0.085, bass: true },
  'autumn-night': { melody: [-2, 3, 5, 10, 5, 3, 7, 3, -2, 5, 8, 5, 3, 5, 0, -2], tempo: 700, wave: 'sine', gain: 0.065, bass: true },
  'winter-day': { melody: [0, 7, 12, 7, 5, 12, 10, 5, 0, 7, 15, 12, 5, 10, 7, 5], tempo: 560, wave: 'sine', gain: 0.075, bass: true },
  'winter-night': { melody: [0, 5, 7, 12, 7, 5, 3, 0, 0, 5, 12, 10, 7, 3, 5, 0], tempo: 780, wave: 'sine', gain: 0.06, bass: false },
  rain: { melody: [0, 7, 5, 12, 7, 5, 0, 7, 5, 12, 10, 7, 5, 7, 3, 0], tempo: 720, wave: 'triangle', gain: 0.055, bass: false },
  menu: { melody: [0, 4, 7, 12, 7, 4, 9, 5, 0, 7, 12, 9, 4, 7, 5, 2], tempo: 460, wave: 'triangle', gain: 0.09, bass: true }
};

const NIGHT_START = 19 * 60;
const NIGHT_END = 6 * 60;

/** Builds the mood name from the season, the clock and the weather. */
export function moodFor(season: string, minute: number, weather: string): string {
  if (weather === 'rain' || weather === 'storm') return 'rain';
  const night = minute >= NIGHT_START || minute < NIGHT_END;
  const key = `${season}-${night ? 'night' : 'day'}`;
  return MOODS[key] ? key : 'spring-day';
}

export class AudioManager {
  settings: Settings = loadSettings();
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private cricketTimer: number | null = null;
  private noise: AudioBufferSourceNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private step = 0;
  private mood = 'menu';
  private ambience: AmbienceKind = 'none';

  init(): void {
    if (this.ctx) return;
    try {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.settings.volume;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.16;
      this.musicGain.connect(this.master);
      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0;
      this.ambienceGain.connect(this.master);
      if (this.settings.music) this.startMusic();
    } catch {
      /* audio unsupported */
    }
  }

  resume(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    slideTo?: number,
    dest?: AudioNode
  ): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(dest ?? this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noteFreq(semitone: number): number {
    return 261.63 * Math.pow(2, semitone / 12);
  }

  play(name: SfxName): void {
    if (!this.settings.sfx) return;
    this.init();
    this.resume();
    if (!this.ctx) return;
    switch (name) {
      case 'click':
        this.tone(660, 0.06, 'square', 0.06);
        break;
      case 'plant':
        this.tone(420, 0.09, 'triangle', 0.14, 620);
        this.tone(620, 0.12, 'sine', 0.08, 880);
        break;
      case 'water':
        this.tone(900, 0.14, 'sine', 0.09, 500);
        this.tone(1200, 0.1, 'sine', 0.05, 700);
        break;
      case 'till':
        this.tone(160, 0.16, 'square', 0.1, 90);
        this.tone(90, 0.1, 'triangle', 0.12, 60);
        break;
      case 'harvest':
        this.tone(540, 0.1, 'triangle', 0.13, 720);
        this.tone(760, 0.12, 'sine', 0.1, 980);
        this.tone(980, 0.16, 'sine', 0.07, 1200);
        break;
      case 'coin':
        this.tone(1040, 0.08, 'square', 0.09);
        this.tone(1560, 0.14, 'square', 0.07);
        break;
      case 'error':
        this.tone(220, 0.16, 'sawtooth', 0.07, 150);
        break;
      case 'level':
        [0, 4, 7, 12].forEach((semi, i) => {
          window.setTimeout(() => this.tone(this.noteFreq(semi + 12), 0.22, 'triangle', 0.12), i * 90);
        });
        break;
      case 'sleep':
        this.tone(400, 0.5, 'sine', 0.07, 180);
        break;
      case 'craft':
        this.tone(300, 0.09, 'square', 0.09, 380);
        this.tone(520, 0.14, 'triangle', 0.1, 700);
        break;
      case 'animal':
        this.tone(700, 0.08, 'sine', 0.09, 900);
        this.tone(900, 0.1, 'triangle', 0.06, 700);
        break;
      case 'fishcast':
        this.tone(700, 0.18, 'sine', 0.08, 240);
        this.tone(1250, 0.1, 'sine', 0.04, 600);
        break;
      case 'fishbite':
        this.tone(880, 0.07, 'square', 0.08);
        this.tone(1180, 0.08, 'square', 0.06);
        break;
      case 'fishcatch':
        [0, 7, 12, 16].forEach((semi, i) => {
          window.setTimeout(() => this.tone(this.noteFreq(semi + 12), 0.16, 'triangle', 0.1), i * 70);
        });
        break;
      case 'attack':
        this.tone(520, 0.08, 'square', 0.08, 300);
        this.tone(260, 0.1, 'triangle', 0.06, 180);
        break;
      case 'hit':
        this.tone(180, 0.12, 'square', 0.09, 70);
        this.tone(120, 0.16, 'sawtooth', 0.05, 60);
        break;
      case 'boss':
        [0, 1, 0, 3].forEach((semi, i) => {
          window.setTimeout(() => this.tone(this.noteFreq(semi), 0.34, 'sawtooth', 0.11, this.noteFreq(semi + 6)), i * 150);
        });
        break;
    }
  }

  /** Points the music at a new season, time of day or weather. */
  setMood(mood: string): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.step = 0;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
      this.startMusic();
    }
  }

  /** Fades an ambience loop in, or stops it with 'none'. */
  setAmbience(kind: AmbienceKind): void {
    if (this.ambience === kind) return;
    this.ambience = kind;
    this.init();
    this.resume();
    if (!this.ctx || !this.ambienceGain) return;

    // Crickets are short chirps rather than a continuous hiss.
    if (this.cricketTimer !== null) {
      window.clearInterval(this.cricketTimer);
      this.cricketTimer = null;
    }

    if (this.noise) {
      try {
        this.noise.stop();
      } catch {
        /* already stopped */
      }
      this.noise.disconnect();
      this.noise = null;
    }
    if (this.noiseFilter) {
      this.noiseFilter.disconnect();
      this.noiseFilter = null;
    }

    if (kind === 'none' || !this.settings.music) {
      this.ambienceGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
      return;
    }

    if (kind === 'night') {
      this.ambienceGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.3);
      this.cricketTimer = window.setInterval(() => {
        if (!this.ctx || document.hidden || !this.settings.music) return;
        if (this.ctx.state === 'suspended') return;
        const base = 3400 + Math.random() * 900;
        this.tone(base, 0.05, 'sine', 0.02, base * 0.92, this.ambienceGain ?? undefined);
        window.setTimeout(() => this.tone(base * 1.05, 0.04, 'sine', 0.018, base, this.ambienceGain ?? undefined), 70);
      }, 900 + Math.random() * 600);
      return;
    }

    // Rain and wind are filtered noise, which sounds fuller than plain tones.
    const seconds = 2;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * seconds, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = kind === 'rain' ? 'highpass' : 'lowpass';
    filter.frequency.value = kind === 'rain' ? 1100 : 420;
    filter.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.value = kind === 'rain' ? 0.07 : 0.09;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceGain);
    source.start();
    this.noise = source;
    this.noiseFilter = filter;
    this.ambienceGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.6);
  }

  startMusic(): void {
    if (!this.ctx || this.musicTimer !== null) return;
    this.settings.music = true;
    const mood = MOODS[this.mood] ?? MOODS.menu;
    this.musicTimer = window.setInterval(() => this.musicStep(), mood.tempo);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.settings.music = false;
    this.setAmbience('none');
  }

  private musicStep(): void {
    if (!this.ctx || !this.musicGain || document.hidden) return;
    if (this.ctx.state === 'suspended') return;
    const mood = MOODS[this.mood] ?? MOODS.menu;
    const semitone = mood.melody[this.step % mood.melody.length];
    const freq = this.noteFreq(semitone + 12);
    this.tone(freq, mood.tempo / 1000 + 0.1, mood.wave, mood.gain, undefined, this.musicGain);
    if (mood.bass && this.step % 4 === 0) {
      this.tone(this.noteFreq(semitone - 12), 0.7, 'sine', 0.1, undefined, this.musicGain);
    }
    this.step += 1;
  }

  setVolume(volume: number): void {
    this.settings.volume = Math.max(0, Math.min(1, volume));
    if (this.master) this.master.gain.value = this.settings.volume;
    saveSettings(this.settings);
  }

  setSfx(enabled: boolean): void {
    this.settings.sfx = enabled;
    saveSettings(this.settings);
  }

  setMusic(enabled: boolean): void {
    if (enabled) {
      this.init();
      this.startMusic();
    } else {
      this.stopMusic();
    }
    saveSettings(this.settings);
  }
}

export const audio = new AudioManager();
