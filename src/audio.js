// ============================================================
//  audio.js — fully procedural WebAudio: engine, wind, weather, ambient score
// ============================================================
import { clamp, lerp } from './utils.js';

const CHORDS = [
  [73.42, 110.0, 185.0, 277.18, 329.63],   // Dmaj9
  [61.74, 92.5, 146.83, 220.0, 277.18],    // Bm7
  [49.0, 73.42, 123.47, 185.0, 220.0],     // Gmaj
  [55.0, 82.41, 138.59, 207.65, 246.94],   // A
];
const PENTA = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 440.0, 369.99, 493.88];

export class GameAudio {
  constructor() {
    this.ready = false;
    this.ctx = null;
    this.muted = false;
    this.volume = 0.8;
    this.musicOn = true;
    this.engineOn = false;
    this._lastUpdate = 0;
  }

  init() {
    if (this.ready) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.master.connect(comp); comp.connect(ctx.destination);

    this.noiseBuf = this._makeNoise(3.0, 'white');
    this.brownBuf = this._makeNoise(4.0, 'brown');

    // music bus with feedback delay
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = 0.55;
    this.musicDelay = ctx.createDelay(1.2); this.musicDelay.delayTime.value = 0.46;
    this.delayFb = ctx.createGain(); this.delayFb.gain.value = 0.36;
    this.delayFilter = ctx.createBiquadFilter(); this.delayFilter.type = 'lowpass'; this.delayFilter.frequency.value = 2200;
    this.musicGain.connect(this.master);
    this.musicGain.connect(this.musicDelay);
    this.musicDelay.connect(this.delayFilter); this.delayFilter.connect(this.delayFb); this.delayFb.connect(this.musicDelay);
    this.delayFilter.connect(this.master);

    this.sfxGain = ctx.createGain(); this.sfxGain.gain.value = 0.9; this.sfxGain.connect(this.master);

    this._buildEngine();
    this._buildWind();
    this.ready = true;
    if (this.musicOn) this.startMusic();
  }

  _makeNoise(seconds, kind) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else d[i] = w;
    }
    return buf;
  }
  _noiseSource(buf) {
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s;
  }

  _buildEngine() {
    const ctx = this.ctx;
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
    this.engFilter = ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 420; this.engFilter.Q.value = 1.4;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 511.5) - 1; curve[i] = Math.tanh(x * 2.2) * 0.85; }
    shaper.curve = curve;
    this.engFilter.connect(shaper); shaper.connect(this.engGain); this.engGain.connect(this.master);

    this.osc1 = ctx.createOscillator(); this.osc1.type = 'sawtooth'; this.osc1.frequency.value = 46;
    this.osc1Gain = ctx.createGain(); this.osc1Gain.gain.value = 0.42;
    this.osc1.connect(this.osc1Gain); this.osc1Gain.connect(this.engFilter); this.osc1.start();

    this.osc2 = ctx.createOscillator(); this.osc2.type = 'square'; this.osc2.frequency.value = 23;
    this.osc2Gain = ctx.createGain(); this.osc2Gain.gain.value = 0.32;
    this.osc2.connect(this.osc2Gain); this.osc2Gain.connect(this.engFilter); this.osc2.start();

    this.osc3 = ctx.createOscillator(); this.osc3.type = 'triangle'; this.osc3.frequency.value = 92;
    this.osc3Gain = ctx.createGain(); this.osc3Gain.gain.value = 0.16;
    this.osc3.connect(this.osc3Gain); this.osc3Gain.connect(this.engFilter); this.osc3.start();

    // turbo whine
    this.whine = ctx.createOscillator(); this.whine.type = 'sine'; this.whine.frequency.value = 600;
    this.whineGain = ctx.createGain(); this.whineGain.gain.value = 0;
    this.whine.connect(this.whineGain); this.whineGain.connect(this.master); this.whine.start();

    // intake / road rumble
    this.rumbleSrc = this._noiseSource(this.brownBuf);
    this.rumbleFilter = ctx.createBiquadFilter(); this.rumbleFilter.type = 'lowpass'; this.rumbleFilter.frequency.value = 260; this.rumbleFilter.Q.value = 0.7;
    this.rumbleGain = ctx.createGain(); this.rumbleGain.gain.value = 0;
    this.rumbleSrc.connect(this.rumbleFilter); this.rumbleFilter.connect(this.rumbleGain); this.rumbleGain.connect(this.master);

    // gravel / tyre noise
    this.tyreSrc = this._noiseSource(this.noiseBuf);
    this.tyreFilter = ctx.createBiquadFilter(); this.tyreFilter.type = 'bandpass'; this.tyreFilter.frequency.value = 820; this.tyreFilter.Q.value = 0.55;
    this.tyreGain = ctx.createGain(); this.tyreGain.gain.value = 0;
    this.tyreSrc.connect(this.tyreFilter); this.tyreFilter.connect(this.tyreGain); this.tyreGain.connect(this.master);
  }

  _buildWind() {
    const ctx = this.ctx;
    this.windSrc = this._noiseSource(this.noiseBuf);
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 420; this.windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.master);

    this.windLow = this._noiseSource(this.brownBuf);
    this.windLowFilter = ctx.createBiquadFilter(); this.windLowFilter.type = 'lowpass'; this.windLowFilter.frequency.value = 180;
    this.windLowGain = ctx.createGain(); this.windLowGain.gain.value = 0;
    this.windLow.connect(this.windLowFilter); this.windLowFilter.connect(this.windLowGain); this.windLowGain.connect(this.master);

    // rain hiss
    this.rainSrc = this._noiseSource(this.noiseBuf);
    this.rainFilter = ctx.createBiquadFilter(); this.rainFilter.type = 'highpass'; this.rainFilter.frequency.value = 1600;
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
    this.rainSrc.connect(this.rainFilter); this.rainFilter.connect(this.rainGain); this.rainGain.connect(this.master);

    // sandstorm grit
    this.dustSrc = this._noiseSource(this.noiseBuf);
    this.dustFilter = ctx.createBiquadFilter(); this.dustFilter.type = 'bandpass'; this.dustFilter.frequency.value = 340; this.dustFilter.Q.value = 0.5;
    this.dustGain = ctx.createGain(); this.dustGain.gain.value = 0;
    this.dustSrc.connect(this.dustFilter); this.dustFilter.connect(this.dustGain); this.dustGain.connect(this.master);
  }

  // ---------------- engine / environment update ----------------
  update(dt, s) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (now - this._lastUpdate < 0.04) return;
    this._lastUpdate = now;
    const t = 0.08;
    const on = this.engineOn && s.active;
    const rpm = clamp(s.rpm || 0.16, 0.1, 1.1);
    const thr = clamp(s.throttle || 0, 0, 1);
    const speed = s.speed || 0;
    const base = 34 + rpm * 138 + (s.boosting ? 16 : 0);
    this.osc1.frequency.setTargetAtTime(base, now, t);
    this.osc2.frequency.setTargetAtTime(base * 0.5, now, t);
    this.osc3.frequency.setTargetAtTime(base * 2.01, now, t);
    this.engFilter.frequency.setTargetAtTime(240 + rpm * 1500 + thr * 900 + (s.boosting ? 500 : 0), now, t);
    const eg = on ? (0.05 + rpm * 0.085 + thr * 0.10) * (s.boosted ? 1.15 : 1) : 0;
    this.engGain.gain.setTargetAtTime(eg, now, 0.1);
    this.osc1Gain.gain.setTargetAtTime(0.36 + thr * 0.14, now, 0.12);
    this.osc3Gain.gain.setTargetAtTime(0.08 + rpm * 0.12, now, 0.12);

    this.whine.frequency.setTargetAtTime(480 + rpm * 1900, now, 0.06);
    this.whineGain.gain.setTargetAtTime(on && s.boosting ? 0.035 : (on ? 0.006 + rpm * 0.008 : 0), now, 0.1);

    this.rumbleGain.gain.setTargetAtTime(on ? 0.10 + thr * 0.12 : 0, now, 0.12);
    this.rumbleFilter.frequency.setTargetAtTime(160 + rpm * 380, now, 0.12);

    const tyre = on ? clamp(speed / 45, 0, 1) * (s.grounded ? 1 : 0) : 0;
    this.tyreGain.gain.setTargetAtTime(tyre * 0.085, now, 0.12);
    this.tyreFilter.frequency.setTargetAtTime(520 + speed * 22 + (s.surfaceRough || 0) * 500, now, 0.15);

    // environment wind + weather
    const w = s.weather || { wind: 0.25, rain: 0, snow: 0, dust: 0 };
    const windAmt = 0.05 + w.wind * 0.11 + clamp(speed / 50, 0, 1) * 0.10;
    this.windGain.gain.setTargetAtTime(s.active ? windAmt : windAmt * 0.45, now, 0.35);
    this.windFilter.frequency.setTargetAtTime(330 + w.wind * 300 + speed * 6 + Math.sin(now * 0.7) * 45, now, 0.3);
    this.windLowGain.gain.setTargetAtTime(s.active ? 0.10 + w.wind * 0.14 + clamp(speed / 50, 0, 1) * 0.1 : 0.05, now, 0.4);
    this.rainGain.gain.setTargetAtTime(w.rain * 0.12, now, 0.4);
    this.dustGain.gain.setTargetAtTime(w.dust * 0.22, now, 0.4);

    // generative plucks
    if (this.musicOn && s.active) {
      this._pluckIn -= dt;
      if (this._pluckIn <= 0) { this._pluckIn = 2.2 + Math.random() * 3.8; this._pluck(); }
    }
  }

  // ---------------- generative ambient score ----------------
  startMusic() {
    if (!this.ready || this._musicTimer) return;
    this.musicOn = true;
    this._pluckIn = 1.5;
    this.chordIdx = 0;
    this.chordLayer = [];
    this._playChord();
    this._musicTimer = setInterval(() => this._nextChord(), 15000);
  }
  stopMusic() {
    this.musicOn = false;
    if (this._musicTimer) { clearInterval(this._musicTimer); this._musicTimer = null; }
    this._fadeChord(2.0);
  }
  _playChord() {
    const ctx = this.ctx, now = ctx.currentTime;
    const notes = CHORDS[this.chordIdx % CHORDS.length];
    this.chordLayer = [];
    notes.forEach((f, i) => {
      for (const [type, det, g] of [['sine', 1, 0.5], ['triangle', 1.003, 0.22]]) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * det;
        const gn = ctx.createGain(); gn.gain.value = 0;
        const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 780 + i * 130;
        o.connect(fl); fl.connect(gn); gn.connect(this.musicGain);
        const level = (0.085 - i * 0.008) * g;
        gn.gain.linearRampToValueAtTime(level, now + 5.5);
        o.start(now);
        this.chordLayer.push({ o, gn, level });
      }
    });
  }
  _fadeChord(rel = 5.0) {
    const now = this.ctx.currentTime;
    for (const n of this.chordLayer) {
      n.gn.gain.cancelScheduledValues(now);
      n.gn.gain.setValueAtTime(n.gn.gain.value, now);
      n.gn.gain.linearRampToValueAtTime(0, now + rel);
      try { n.o.stop(now + rel + 0.2); } catch (e) {}
    }
    this.chordLayer = [];
  }
  _nextChord() {
    if (!this.musicOn) return;
    this._fadeChord(5.5);
    this.chordIdx++;
    setTimeout(() => { if (this.musicOn) this._playChord(); }, 2300);
  }
  _pluck() {
    const ctx = this.ctx, now = ctx.currentTime;
    const f = PENTA[Math.floor(Math.random() * PENTA.length)];
    const o = ctx.createOscillator(); o.type = Math.random() < 0.6 ? 'sine' : 'triangle'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.value = 0;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 2600;
    o.connect(fl); fl.connect(g); g.connect(this.musicGain);
    g.gain.linearRampToValueAtTime(0.085, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 2.6);
    o.start(now); o.stop(now + 2.8);
  }

  // ---------------- one-shot SFX ----------------
  _blip(freq, dur, gain = 0.1, type = 'sine', when = 0) {
    if (!this.ready) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(this.sfxGain); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  click() { this._blip(520, 0.1, 0.06, 'triangle'); }
  pickup() { this._blip(660, 0.16, 0.08, 'triangle'); this._blip(990, 0.22, 0.07, 'sine', 0.08); }
  scanTick() { this._blip(1200, 0.06, 0.035, 'sine'); }
  chime() {
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    seq.forEach((f, i) => { this._blip(f, 1.6, 0.075, 'sine', i * 0.11); this._blip(f * 2, 0.8, 0.022, 'triangle', i * 0.11); });
  }
  warn() { this._blip(320, 0.25, 0.07, 'square'); this._blip(240, 0.3, 0.06, 'square', 0.22); }
  hit(strength = 1) {
    if (!this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300 + strength * 90;
    const g = ctx.createGain(); g.gain.setValueAtTime(clamp(0.14 + strength * 0.03, 0, 0.4), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(f); f.connect(g); g.connect(this.sfxGain); src.start(now); src.stop(now + 0.35);
    this._blip(70, 0.25, 0.16, 'sine');
  }
  thunder() {
    if (!this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.brownBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(420, now); f.frequency.exponentialRampToValueAtTime(90, now + 2.6);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.55, now + 0.08); g.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(now); src.stop(now + 3.1);
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.08);
  }
}
