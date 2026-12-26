// Studio-quality Web Audio API synthesizer recreating Chess.com's tactile board sounds
// and Game Review notification cues (Brilliant, Best, Great, Blunder, etc.)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.buffers = {}; // Preloaded Lichess open-source standard MP3 buffers
    this.htmlAudio = {
      move: new Audio('./assets/sounds/Move.mp3'),
      capture: new Audio('./assets/sounds/Capture.mp3'),
      notify: new Audio('./assets/sounds/GenericNotify.mp3')
    };
    Object.values(this.htmlAudio).forEach(a => { a.preload = 'auto'; });
    this.buffersLoaded = false;
    this.loadingPromise = null;
    this.enabled = true;
    this.moveSounds = true;
    this.reviewSounds = true;
    this.volume = 0.78;
    this._preloadLichessSounds();
  }

  _preloadLichessSounds() {
    if (this.buffersLoaded || this.loadingPromise) return this.loadingPromise;
    const files = {
      move: './assets/sounds/Move.mp3',
      capture: './assets/sounds/Capture.mp3',
      notify: './assets/sounds/GenericNotify.mp3'
    };
    this.loadingPromise = (async () => {
      try {
        const ctx = this.ensureContext();
        if (!ctx) return;
        await Promise.all(Object.entries(files).map(async ([key, url]) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return;
            const arr = await res.arrayBuffer();
            this.buffers[key] = await ctx.decodeAudioData(arr);
          } catch {}
        }));
        if (this.buffers.move && this.buffers.capture) {
          this.buffersLoaded = true;
        }
      } catch {} finally {
        this.loadingPromise = null;
      }
    })();
    return this.loadingPromise;
  }

  _playBuffer(key, delay = 0, gainLevel = 1.0) {
    const buf = this.buffers[key];
    if (buf && this.ctx) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this._outGain(gainLevel);
      src.connect(g);
      src.start(this.ctx.currentTime + delay);
      return true;
    }
    // Instant HTMLAudio fallback using the EXACT same Lichess MP3 file (never synth!)
    const base = this.htmlAudio[key];
    if (!base) return false;
    const playNow = () => {
      try {
        const clone = base.cloneNode();
        clone.volume = Math.max(0, Math.min(1, this.volume * gainLevel));
        clone.currentTime = 0;
        clone.play().catch(() => {});
      } catch {}
    };
    if (delay > 0) setTimeout(playNow, Math.round(delay * 1000));
    else playNow();
    return true;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this._createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 1.2;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _outGain(level = 1) {
    const g = this.ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1, this.volume * level));
    g.connect(this.ctx.destination);
    return g;
  }

  // ---- Standard Wooden Chess.com Board Sounds ----

  _woodTap(startOffset = 0, pitch = 195, gainLevel = 0.65, snapLevel = 0.5) {
    const ctx = this.ctx;
    const t = ctx.currentTime + startOffset;
    const master = this._outGain(gainLevel);

    // Warm woody resonant body
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch * 1.35, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.52, t + 0.055);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, t);
    og.gain.linearRampToValueAtTime(0.9, t + 0.003);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(og);
    og.connect(master);
    osc.start(t);
    osc.stop(t + 0.085);

    // Crisp transient click
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, t);
    bp.Q.setValueAtTime(2.4, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(snapLevel, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(master);
    noise.start(t);
    noise.stop(t + 0.035);
  }

  playBoardMove({ capture = false, castle = false, check = false, promote = false, checkmate = false } = {}) {
    if (!this.enabled || !this.moveSounds) return;
    if (!this.ensureContext()) return;

    // If buffers weren't decoded yet (autoplay policy before first click), trigger preload
    if (!this.buffersLoaded) this._preloadLichessSounds();

    if (castle) {
      if (!this._playBuffer('move', 0, 0.92)) this._woodTap(0, 190, 0.55, 0.45);
      if (!this._playBuffer('move', 0.11, 0.95)) this._woodTap(0.11, 225, 0.62, 0.5);
    } else if (capture) {
      if (!this._playBuffer('capture', 0, 1.0)) {
        this._woodTap(0, 148, 0.8, 0.85);
        this._woodTap(0.018, 280, 0.32, 0.55);
      }
    } else {
      if (!this._playBuffer('move', 0, 0.95)) this._woodTap(0, 205, 0.58, 0.48);
    }

    if (promote) {
      this._tone(587.33, 0.05, 0.16, 'sine', 0.22);
      this._tone(880, 0.12, 0.24, 'triangle', 0.24);
    }

    if (checkmate) {
      if (!this._playBuffer('notify', 0.04, 0.95)) this.playGameEnd();
    } else if (check) {
      this._tone(987.77, 0.025, 0.11, 'triangle', 0.16);
      this._tone(1318.5, 0.04, 0.14, 'sine', 0.12);
    }
  }

  _tone(freq, delay, duration, type = 'sine', level = 0.25, freqEnd = null, detune = 0) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, t + duration);
    }
    if (detune) osc.detune.value = detune;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + Math.min(0.015, duration * 0.18));
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(g);
    g.connect(this._outGain(1));
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  // ---- Iconic Game Review Classification Sounds ----

  playClassification(type) {
    if (!this.enabled || !this.reviewSounds) return;
    if (!this.ensureContext()) return;

    switch (type) {
      case 'brilliant':
        this.playBrilliant();
        break;
      case 'great':
        this.playGreat();
        break;
      case 'best':
        this.playBest();
        break;
      case 'excellent':
        this.playExcellent();
        break;
      case 'good':
        this.playGood();
        break;
      case 'book':
        this.playBook();
        break;
      case 'inaccuracy':
        this.playInaccuracy();
        break;
      case 'mistake':
        this.playMistake();
        break;
      case 'miss':
        this.playMiss();
        break;
      case 'blunder':
        this.playBlunder();
        break;
    }
  }

  // Signature Brilliant (!!): Celebratory shimmering cyan bell arpeggio + warm harmonic glow
  playBrilliant() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const master = this._outGain(0.88);

    // Subtle heroic low-end bloom
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(130.81, t); // C3
    sub.frequency.exponentialRampToValueAtTime(261.63, t + 0.18);
    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0.001, t);
    subG.gain.linearRampToValueAtTime(0.22, t + 0.03);
    subG.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
    sub.connect(subG);
    subG.connect(master);
    sub.start(t);
    sub.stop(t + 0.76);

    // Sparkling ascending major-9th glockenspiel/harp shimmer
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98]; // C5 E5 G5 B5 D6 G6
    notes.forEach((freq, i) => {
      const start = t + i * 0.052;
      const dur = 0.75 + (i === notes.length - 1 ? 0.45 : 0);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, start);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, start); // bright bell overtone

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.0001, start);
      g1.gain.linearRampToValueAtTime(0.21 - i * 0.012, start + 0.012);
      g1.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, start);
      g2.gain.linearRampToValueAtTime(0.075, start + 0.008);
      g2.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.48);

      osc1.connect(g1);
      osc2.connect(g2);
      g1.connect(master);
      g2.connect(master);

      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + dur + 0.04);
      osc2.stop(start + dur * 0.55 + 0.04);
    });

    // High crystalline sparkle dust
    const spark = ctx.createBufferSource();
    spark.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, t + 0.14);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t + 0.14);
    sg.gain.linearRampToValueAtTime(0.045, t + 0.24);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    spark.connect(hp);
    hp.connect(sg);
    sg.connect(master);
    spark.start(t + 0.14);
    spark.stop(t + 0.9);
  }

  // Great (!): Crisp confident ascending fifth bell
  playGreat() {
    this._tone(587.33, 0.0, 0.28, 'triangle', 0.22); // D5
    this._tone(880.0, 0.075, 0.42, 'sine', 0.25);    // A5
    this._tone(1760.0, 0.075, 0.2, 'sine', 0.06);    // sparkle overtone
  }

  // Signature Best (★): Bright rewarding emerald chime (warm major bell ping)
  playBest() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const master = this._outGain(0.8);

    const chord = [
      { f: 659.25, d: 0.0, dur: 0.42, v: 0.22 },  // E5
      { f: 987.77, d: 0.042, dur: 0.52, v: 0.2 }, // B5
      { f: 1318.51, d: 0.085, dur: 0.55, v: 0.12 } // E6
    ];
    for (const n of chord) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(n.f, t + n.d);

      const h = ctx.createOscillator();
      h.type = 'triangle';
      h.frequency.setValueAtTime(n.f * 2, t + n.d);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + n.d);
      g.gain.linearRampToValueAtTime(n.v, t + n.d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.d + n.dur);

      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.0001, t + n.d);
      hg.gain.linearRampToValueAtTime(n.v * 0.26, t + n.d + 0.008);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + n.d + n.dur * 0.4);

      o.connect(g);
      h.connect(hg);
      g.connect(master);
      hg.connect(master);
      o.start(t + n.d);
      h.start(t + n.d);
      o.stop(t + n.d + n.dur + 0.03);
      h.stop(t + n.d + n.dur * 0.45 + 0.03);
    }
  }

  playExcellent() {
    this._tone(523.25, 0.0, 0.2, 'sine', 0.16);
    this._tone(659.25, 0.045, 0.22, 'sine', 0.12);
  }

  playGood() {
    this._tone(493.88, 0.0, 0.16, 'sine', 0.11);
  }

  // Book: Soft warm paper-page flip rustle + low muted marimba tap
  playBook() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const master = this._outGain(0.5);

    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, t);
    bp.frequency.exponentialRampToValueAtTime(2400, t + 0.11);
    bp.Q.setValueAtTime(1.1, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.18, t + 0.03);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(master);
    n.start(t);
    n.stop(t + 0.14);

    this._tone(329.63, 0.01, 0.12, 'triangle', 0.08);
  }

  playInaccuracy() {
    this._tone(349.23, 0.0, 0.18, 'triangle', 0.16, 329.63); // subtle slip F4 -> E4
  }

  playMistake() {
    this._tone(311.13, 0.0, 0.22, 'triangle', 0.2, 261.63);
    this._tone(233.08, 0.09, 0.28, 'sine', 0.16, 220.0);
  }

  playMiss() {
    this._tone(293.66, 0.0, 0.16, 'triangle', 0.18, 277.18);
    this._tone(220.0, 0.11, 0.28, 'triangle', 0.18, 196.0);
  }

  // Signature Blunder (??): Dramatic somber descending dissonant drop + deep thud
  playBlunder() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const master = this._outGain(0.92);

    // Low impact punch
    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(125, t);
    thud.frequency.exponentialRampToValueAtTime(42, t + 0.28);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.001, t);
    tg.gain.linearRampToValueAtTime(0.45, t + 0.008);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    thud.connect(tg);
    tg.connect(master);
    thud.start(t);
    thud.stop(t + 0.38);

    // Filtered somber brassy descending minor-second groan
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(780, t);
    lp.frequency.exponentialRampToValueAtTime(240, t + 0.52);
    lp.Q.setValueAtTime(1.4, t);
    lp.connect(master);

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(174.61, t);       // F3
    oscA.frequency.exponentialRampToValueAtTime(110.0, t + 0.46); // -> A2

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(185.0, t + 0.02); // dissonant F#3
    oscB.frequency.exponentialRampToValueAtTime(103.83, t + 0.48); // -> G#2

    const gA = ctx.createGain();
    gA.gain.setValueAtTime(0.001, t);
    gA.gain.linearRampToValueAtTime(0.22, t + 0.025);
    gA.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

    const gB = ctx.createGain();
    gB.gain.setValueAtTime(0.001, t + 0.02);
    gB.gain.linearRampToValueAtTime(0.2, t + 0.045);
    gB.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);

    oscA.connect(gA);
    oscB.connect(gB);
    gA.connect(lp);
    gB.connect(lp);

    oscA.start(t);
    oscB.start(t + 0.02);
    oscA.stop(t + 0.6);
    oscB.stop(t + 0.62);

    // Subtle dark crunch transient
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const nlp = ctx.createBiquadFilter();
    nlp.type = 'lowpass';
    nlp.frequency.setValueAtTime(420, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    n.connect(nlp);
    nlp.connect(ng);
    ng.connect(master);
    n.start(t);
    n.stop(t + 0.16);
  }

  playGameEnd() {
    if (!this.enabled) return;
    if (!this.ensureContext()) return;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((f, i) => this._tone(f, i * 0.06, 0.72, 'triangle', 0.14));
  }

  playClick() {
    if (!this.enabled) return;
    if (!this.ensureContext()) return;
    this._tone(680, 0, 0.045, 'sine', 0.06, 520);
  }
}

export const soundEngine = new SoundEngine();
