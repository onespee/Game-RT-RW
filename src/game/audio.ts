import type { WeatherCondition } from './types';

export type FootstepSurface = 'asphalt' | 'paving' | 'grass' | 'water';

export interface AmbienceState {
  active: boolean;
  nightFactor: number; // 0 (day) -> 1 (deep night)
  minutes: number; // 0..1439
  weather: WeatherCondition;
  riverProximity: number; // 0 (far) -> 1 (right beside river)
  roadProximity: number; // 0 (far) -> 1 (on main road)
  baksoProximity: number; // 0 (far) -> 1 (near bakso cart)
}

class KampungAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private volume = 0.85;

  // Reusable noise buffers (allocated once on unlock for zero GC jitter)
  private whiteNoiseBuf: AudioBuffer | null = null;
  private pinkNoiseBuf: AudioBuffer | null = null;
  private brownNoiseBuf: AudioBuffer | null = null;

  // Continuous ambience nodes
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainLowGain: GainNode | null = null;
  private riverSource: AudioBufferSourceNode | null = null;
  private riverGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private trafficBedSource: AudioBufferSourceNode | null = null;
  private trafficBedGain: GainNode | null = null;

  // Timers (in seconds, driven by updateAmbience)
  private birdCooldown = 1.6;
  private cricketCooldown = 0.5;
  private frogCooldown = 4.0;
  private roosterCooldown = 18.0;
  private thunderCooldown = 9.0;
  private baksoCooldown = 5.5;
  private lastPassSoundAt = 0;
  private stepParity = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(this.muted ? 0.0001 : this.volume, this.ctx.currentTime);
      master.connect(this.ctx.destination);
      this.masterGain = master;
      this.initNoiseBuffers(this.ctx);
    }
    return this.ctx;
  }

  private get out(): AudioNode | null {
    return this.masterGain ?? this.ctx?.destination ?? null;
  }

  private initNoiseBuffers(ctx: AudioContext) {
    const len = ctx.sampleRate * 3;
    // White noise
    const wBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const wData = wBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuf = wBuf;

    // Pink noise (Paul Kellet approximation — warm & natural for rain/water/footsteps)
    const pBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const pData = pBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    this.pinkNoiseBuf = pBuf;

    // Brown noise (deep rumble for distant river, wind, thunder, car engines)
    const brBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const brData = brBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      brData[i] = lastOut * 2.8;
    }
    this.brownNoiseBuf = brBuf;
  }

  unlock() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(m ? 0.0001 : this.volume, this.ctx.currentTime, 0.08);
    }
    if (m) {
      this.fadeAllAmbience(0.12);
    }
  }

  setVolume(v: number) {
    const clamped = Math.max(0, Math.min(1, v));
    this.volume = clamped;
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(Math.max(0.0001, clamped), this.ctx.currentTime, 0.06);
    }
  }

  getVolume() {
    return this.volume;
  }

  isMuted() {
    return this.muted;
  }

  private ensureAmbienceLoops() {
    const ctx = this.ctx;
    const dest = this.out;
    if (!ctx || !dest || !this.pinkNoiseBuf || !this.brownNoiseBuf) return;
    const now = ctx.currentTime;

    // Rain (dual layer: crisp patter + heavy low roar)
    if (!this.rainSource || !this.rainGain || !this.rainLowGain) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuf;
      src.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(950, now);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(5200, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      src.connect(hp);
      hp.connect(lp);
      lp.connect(gain);
      gain.connect(dest);

      const lowFilter = ctx.createBiquadFilter();
      lowFilter.type = 'lowpass';
      lowFilter.frequency.setValueAtTime(520, now);
      const lowGain = ctx.createGain();
      lowGain.gain.setValueAtTime(0.0001, now);
      src.connect(lowFilter);
      lowFilter.connect(lowGain);
      lowGain.connect(dest);

      src.start(now);
      this.rainSource = src;
      this.rainGain = gain;
      this.rainLowGain = lowGain;
    }

    // River (flowing Brantas water with gentle dual LFO modulation)
    if (!this.riverSource || !this.riverGain) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuf;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(480, now);
      bp.Q.setValueAtTime(0.65, now);

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.27, now);
      lfoDepth.gain.setValueAtTime(160, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(bp.frequency);

      const subFilter = ctx.createBiquadFilter();
      subFilter.type = 'lowpass';
      subFilter.frequency.setValueAtTime(240, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      src.connect(bp);
      bp.connect(gain);
      src.connect(subFilter);
      subFilter.connect(gain);
      gain.connect(dest);

      lfo.start(now);
      src.start(now);
      this.riverSource = src;
      this.riverGain = gain;
    }

    // Wind / gentle breeze through Dinoyo trees
    if (!this.windSource || !this.windGain) {
      const src = ctx.createBufferSource();
      src.buffer = this.brownNoiseBuf;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(290, now);
      bp.Q.setValueAtTime(1.1, now);

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.14, now);
      lfoDepth.gain.setValueAtTime(110, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(bp.frequency);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(dest);

      lfo.start(now);
      src.start(now);
      this.windSource = src;
      this.windGain = gain;
    }

    // Distant main-road traffic hum
    if (!this.trafficBedSource || !this.trafficBedGain) {
      const src = ctx.createBufferSource();
      src.buffer = this.brownNoiseBuf;
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(165, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      src.connect(lp);
      lp.connect(gain);
      gain.connect(dest);

      src.start(now);
      this.trafficBedSource = src;
      this.trafficBedGain = gain;
    }
  }

  private fadeAllAmbience(tau = 0.25) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.rainGain?.gain.setTargetAtTime(0.0001, now, tau);
    this.rainLowGain?.gain.setTargetAtTime(0.0001, now, tau);
    this.riverGain?.gain.setTargetAtTime(0.0001, now, tau);
    this.windGain?.gain.setTargetAtTime(0.0001, now, tau);
    this.trafficBedGain?.gain.setTargetAtTime(0.0001, now, tau);
  }

  stopAmbience() {
    this.fadeAllAmbience(0.15);
  }

  /**
   * Called smoothly (~8-10x/sec) from KampungEngine tick to blend environmental ambience:
   * birds (day/morning), crickets & river frogs (night), rain & thunder, flowing river, wind, road hum, bakso bell.
   */
  updateAmbience(dt: number, state: AmbienceState) {
    if (!state.active || this.muted || !this.ctx || this.ctx.state !== 'running') {
      if (this.ctx) this.fadeAllAmbience(0.28);
      return;
    }

    this.ensureAmbienceLoops();
    const now = this.ctx.currentTime;
    const isLightRain = state.weather === 'hujan';
    const isHeavyRain = state.weather === 'deras';
    const isRain = isLightRain || isHeavyRain;
    const isCloudy = state.weather === 'mendung';

    // 1. Rain continuous layer
    const rainTopTarget = isHeavyRain ? 0.14 : isLightRain ? 0.068 : 0.0001;
    const rainLowTarget = isHeavyRain ? 0.19 : isLightRain ? 0.06 : 0.0001;
    this.rainGain?.gain.setTargetAtTime(rainTopTarget, now, 0.4);
    this.rainLowGain?.gain.setTargetAtTime(rainLowTarget, now, 0.45);

    // 2. River flowing water (proximity-based)
    const riverTarget =
      state.riverProximity > 0.02
        ? Math.max(0.0001, Math.pow(state.riverProximity, 1.25) * 0.24)
        : 0.0001;
    this.riverGain?.gain.setTargetAtTime(riverTarget, now, 0.25);

    // 3. Wind breeze (gentle base + stronger when cloudy/rainy)
    const windBase = isHeavyRain ? 0.095 : isLightRain ? 0.05 : isCloudy ? 0.036 : 0.022;
    this.windGain?.gain.setTargetAtTime(windBase, now, 0.6);

    // 4. Distant main-road hum (subtle sense of Dinoyo avenue)
    const hourTrafficScale = state.nightFactor > 0.7 ? 0.35 : 1.0;
    const roadTarget =
      state.roadProximity > 0.02
        ? Math.max(0.0001, state.roadProximity * 0.068 * hourTrafficScale)
        : 0.0001;
    this.trafficBedGain?.gain.setTargetAtTime(roadTarget, now, 0.35);

    // 5. Daytime birds (kicau burung pagi & siang)
    if (state.nightFactor < 0.48 && !isHeavyRain) {
      this.birdCooldown -= dt;
      if (this.birdCooldown <= 0) {
        const morningBoost = state.minutes >= 300 && state.minutes <= 570 ? 0.7 : 1.0;
        const weatherSlow = isLightRain ? 2.1 : isCloudy ? 1.25 : 1.0;
        this.playBirdChirp(isLightRain ? 0.55 : 1.0);
        this.birdCooldown = (1.9 + Math.random() * 4.2) * morningBoost * weatherSlow;
      }
    }

    // 6. Morning rooster (ayam jago saat subuh - pagi)
    if (state.minutes >= 270 && state.minutes <= 435 && !isHeavyRain) {
      this.roosterCooldown -= dt;
      if (this.roosterCooldown <= 0) {
        this.playRoosterCrow();
        this.roosterCooldown = 34 + Math.random() * 38;
      }
    }

    // 7. Night crickets (jangkrik)
    if (state.nightFactor > 0.35 && !isHeavyRain) {
      this.cricketCooldown -= dt;
      if (this.cricketCooldown <= 0) {
        this.playCricketChirp((state.nightFactor - 0.3) * (isLightRain ? 0.45 : 1.0));
        this.cricketCooldown = 0.75 + Math.random() * 1.4;
      }
    }

    // 8. Frogs near river at night or light rain (katak sawah/kali)
    if (state.riverProximity > 0.25 && (state.nightFactor > 0.4 || isLightRain)) {
      this.frogCooldown -= dt;
      if (this.frogCooldown <= 0) {
        this.playFrogCroak(state.riverProximity);
        this.frogCooldown = 3.2 + Math.random() * 4.8;
      }
    }

    // 9. Distant thunder during heavy rain (guntur)
    if (isHeavyRain) {
      this.thunderCooldown -= dt;
      if (this.thunderCooldown <= 0) {
        this.playThunder();
        this.thunderCooldown = 12 + Math.random() * 18;
      }
    }

    // 10. Iconic Bakso cart clink (ting-ting mangkuk) near Warung/Bakso in daytime
    if (state.baksoProximity > 0.25 && state.minutes >= 480 && state.minutes <= 1260 && !isHeavyRain) {
      this.baksoCooldown -= dt;
      if (this.baksoCooldown <= 0) {
        this.playBaksoBell(state.baksoProximity);
        this.baksoCooldown = 8 + Math.random() * 9;
      }
    }

    // Silence unused warning check
    void isRain;
  }

  /** Legacy shim kept for direct callers */
  setRainAmbient(active: boolean, heavy = false) {
    if (!this.ctx) return;
    if (!active || this.muted) {
      this.rainGain?.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      this.rainLowGain?.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      return;
    }
    this.ensureAmbienceLoops();
    const now = this.ctx.currentTime;
    this.rainGain?.gain.setTargetAtTime(heavy ? 0.14 : 0.068, now, 0.4);
    this.rainLowGain?.gain.setTargetAtTime(heavy ? 0.19 : 0.06, now, 0.45);
  }

  playBirdChirp(volumeScale = 1.0) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const pattern = Math.floor(Math.random() * 3);
    const vol = (0.018 + Math.random() * 0.022) * volumeScale;

    if (pattern === 0) {
      // Quick cheerful double chirp (burung gereja/prenjak)
      const count = 2 + Math.floor(Math.random() * 2);
      const baseFreq = 2600 + Math.random() * 1400;
      for (let i = 0; i < count; i++) {
        const t = now + i * (0.11 + Math.random() * 0.04);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq, t);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.28 + Math.random() * 0.2), t + 0.045);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, t + 0.085);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.1);
      }
    } else if (pattern === 1) {
      // Soft melodic downward warble (kutilang/cucak)
      const f0 = 1900 + Math.random() * 900;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.4, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.15, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.85, now + 0.24);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol * 1.1, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.28);
    } else {
      // Distant kampung dove coo (tekukur)
      const f = 520 + Math.random() * 90;
      [0, 0.28].forEach((offset, idx) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? f : f * 0.94, t);
        osc.frequency.exponentialRampToValueAtTime(idx === 0 ? f * 1.08 : f * 0.86, t + 0.22);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(vol * 0.85, t + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.28);
      });
    }
  }

  private playRoosterCrow() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.setValueAtTime(2.6, now);

    // Kukuruyuk contour
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);
    osc.frequency.setValueAtTime(720, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.36);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.95);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.022, now + 0.08);
    gain.gain.setValueAtTime(0.02, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 1.05);
  }

  private playCricketChirp(intensity = 0.7) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const baseFreq = 3900 + Math.random() * 550;
    const pulses = 3 + Math.floor(Math.random() * 3);
    const vol = Math.min(0.016, Math.max(0.004, intensity * 0.014));
    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.046);
    }
  }

  private playFrogCroak(proximity: number) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.032, proximity * 0.03);
    [0, 0.19].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165 + Math.random() * 25, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.12);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, t);
      filter.Q.setValueAtTime(3.2, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  private playThunder() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest || !this.brownNoiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.brownNoiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(135, now);
    lp.frequency.exponentialRampToValueAtTime(55, now + 2.8);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 1.0);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.9);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 3.0);
  }

  private playBaksoBell(proximity: number) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.032, proximity * 0.028);
    [0, 0.16, 0.31].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 2 ? 2480 : 2120, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  /**
   * Realistic Doppler pass-by sound for motorcycles & cars on Dinoyo streets.
   */
  playVehiclePass(kind: 'mobil' | 'motor', proximity: number, wet = false) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest || !this.pinkNoiseBuf) return;
    const now = ctx.currentTime;
    if (now - this.lastPassSoundAt < 0.65) return;
    this.lastPassSoundAt = now;

    const p = Math.max(0.08, Math.min(1, proximity));
    const dur = kind === 'motor' ? 0.68 : 0.92;

    if (kind === 'motor') {
      // Iconic Indonesian matic/bebek motor rev + Doppler pitch drop
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      sub.type = 'triangle';
      const baseHz = 128 + Math.random() * 44;
      osc.frequency.setValueAtTime(baseHz * 1.18, now);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 0.72, now + dur);
      sub.frequency.setValueAtTime(baseHz * 0.59, now);
      sub.frequency.exponentialRampToValueAtTime(baseHz * 0.36, now + dur);

      // Exhaust flutter
      lfo.type = 'square';
      lfo.frequency.setValueAtTime(22 + Math.random() * 6, now);
      lfoGain.gain.setValueAtTime(0.018 * p, now);
      lfo.connect(lfoGain);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.exponentialRampToValueAtTime(210, now + dur);
      filter.Q.setValueAtTime(1.8, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.075 * p, now + dur * 0.34);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      lfoGain.connect(gain.gain);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      sub.start(now);
      lfo.start(now);
      osc.stop(now + dur + 0.03);
      sub.stop(now + dur + 0.03);
      lfo.stop(now + dur + 0.03);
    } else {
      // Car low-end engine + tire whoosh
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(wet ? 680 : 320, now);
      bp.frequency.exponentialRampToValueAtTime(wet ? 280 : 120, now + dur);
      bp.Q.setValueAtTime(0.7, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime((wet ? 0.14 : 0.105) * p, now + dur * 0.38);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      src.start(now, Math.random() * 1.4, dur + 0.05);
    }
  }

  /**
   * Surface-aware footstep SFX synced directly to player walk cycle.
   */
  playFootstep(surface: FootstepSurface, sprinting = false, wet = false) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest || !this.pinkNoiseBuf) return;
    const now = ctx.currentTime;
    this.stepParity = !this.stepParity;
    const pitchVar = this.stepParity ? 1.0 : 0.92;
    const volScale = sprinting ? 1.25 : 0.85;

    // 1. Subtle sole thud
    const osc = ctx.createOscillator();
    const gThud = ctx.createGain();
    osc.type = 'sine';
    const baseThud = surface === 'grass' ? 88 : surface === 'water' ? 110 : 125;
    osc.frequency.setValueAtTime(baseThud * pitchVar, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.055);
    gThud.gain.setValueAtTime(0.0001, now);
    gThud.gain.linearRampToValueAtTime(0.036 * volScale, now + 0.006);
    gThud.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(gThud);
    gThud.connect(dest);
    osc.start(now);
    osc.stop(now + 0.07);

    // 2. Surface texture noise
    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const dur = surface === 'grass' ? 0.09 : surface === 'water' ? 0.11 : 0.065;
    if (surface === 'asphalt') {
      filter.frequency.setValueAtTime(1150 * pitchVar, now);
      filter.Q.setValueAtTime(1.1, now);
    } else if (surface === 'paving') {
      filter.frequency.setValueAtTime(1650 * pitchVar, now);
      filter.Q.setValueAtTime(1.5, now);
    } else if (surface === 'water') {
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(2800, now + dur);
      filter.Q.setValueAtTime(0.9, now);
    } else {
      // grass / dirt
      filter.frequency.setValueAtTime(760 * pitchVar, now);
      filter.Q.setValueAtTime(0.8, now);
    }
    const gTex = ctx.createGain();
    gTex.gain.setValueAtTime(0.0001, now);
    gTex.gain.linearRampToValueAtTime(
      (surface === 'water' ? 0.08 : surface === 'grass' ? 0.065 : 0.048) * volScale,
      now + 0.008
    );
    gTex.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gTex);
    gTex.connect(dest);
    src.start(now, Math.random() * 1.8, dur + 0.02);

    // Wet rain puddle splash overlay
    if (wet && surface !== 'water') {
      const wSrc = ctx.createBufferSource();
      wSrc.buffer = this.pinkNoiseBuf;
      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'highpass';
      wFilter.frequency.setValueAtTime(2400, now);
      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.0001, now);
      wGain.gain.linearRampToValueAtTime(0.03 * volScale, now + 0.01);
      wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      wSrc.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(dest);
      wSrc.start(now, Math.random() * 1.8, 0.1);
    }
  }

  playDoorOpen() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Ignore Web Audio errors on suspended/restricted mobile contexts
    }
  }

  playWaNotification() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.24);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.26);
    });
  }

  playKentongan() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.09);
    osc2.frequency.setValueAtTime(690, now);
    osc2.frequency.exponentialRampToValueAtTime(420, now + 0.06);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.19);
    osc2.stop(now + 0.19);
  }

  playSplash() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest || !this.whiteNoiseBuf) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(now, 0, 0.15);
  }

  playGasInstall() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest || !this.whiteNoiseBuf) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2800, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    noise.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    noise.start(now, 0, 0.16);

    const osc = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
    g2.gain.setValueAtTime(0.07, now + 0.08);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g2);
    g2.connect(dest);
    osc.start(now + 0.08);
    osc.stop(now + 0.15);
  }

  playCoin() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    [987.77, 1318.51].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.09, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.22);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.23);
    });
  }

  playTap() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.05);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playJulidSting(good: boolean) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const freqs = good ? [523.25, 659.25, 783.99] : [392, 349.23];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = good ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      gain.gain.setValueAtTime(good ? 0.09 : 0.05, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.2);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.22);
    });
  }

  playPunch() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.11);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playSlide() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest || !this.whiteNoiseBuf) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.whiteNoiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(now, 0, 0.23);
  }

  playHit(heavy = false) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 150 : 230, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (heavy ? 0.16 : 0.1));
    gain.gain.setValueAtTime(heavy ? 0.26 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.18 : 0.12));
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + (heavy ? 0.19 : 0.13));
  }

  playKarambolClick(intensity = 0.6) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    try {
      const now = ctx.currentTime;
      const vol = Math.min(0.18, Math.max(0.03, intensity * 0.15));
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.055);
    } catch {
      // Ignore Web Audio errors on suspended/restricted mobile contexts
    }
  }

  playPocket() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    try {
      const now = ctx.currentTime;
      [320, 480, 640].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + i * 0.045);
        gain.gain.setValueAtTime(0.11, now + i * 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.18);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now + i * 0.045);
        osc.stop(now + i * 0.045 + 0.2);
      });
    } catch {
      // Ignore Web Audio errors on suspended/restricted mobile contexts
    }
  }

  playChessMove(capture = false) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = capture ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(capture ? 540 : 380, now);
      osc.frequency.exponentialRampToValueAtTime(capture ? 180 : 160, now + 0.06);
      gain.gain.setValueAtTime(capture ? 0.15 : 0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch {
      // Ignore Web Audio errors on suspended/restricted mobile contexts
    }
  }

  playHorn(isCar = true) {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    const freqs = isCar ? [392, 493.88] : [640, 680];
    const bursts = isCar ? [0, 0.16] : [0, 0.11];
    bursts.forEach((offset) => {
      freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + offset);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(isCar ? 1400 : 2100, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.linearRampToValueAtTime(isCar ? 0.08 : 0.06, now + offset + 0.015);
        gain.gain.linearRampToValueAtTime(0.001, now + offset + 0.11);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(now + offset);
        osc.stop(now + offset + 0.12);
      });
    });
  }

  playRepair() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    [0, 0.09].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 520 : 690, now + offset);
      osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.06);
      gain.gain.setValueAtTime(0.14, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.075);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    });
  }

  playAdzanChime() {
    const ctx = this.ctx;
    const dest = this.out;
    if (this.muted || !ctx || !dest) return;
    const now = ctx.currentTime;
    // Soft bedug pulse
    const drum = ctx.createOscillator();
    const dGain = ctx.createGain();
    drum.type = 'sine';
    drum.frequency.setValueAtTime(105, now);
    drum.frequency.exponentialRampToValueAtTime(48, now + 0.35);
    dGain.gain.setValueAtTime(0.24, now);
    dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    drum.connect(dGain);
    dGain.connect(dest);
    drum.start(now);
    drum.stop(now + 0.45);

    // Gentle resonant Hijaz-inspired chime notes
    const notes = [293.66, 311.13, 369.99, 440, 369.99, 293.66];
    notes.forEach((freq, i) => {
      const t = now + 0.32 + i * 0.42;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }
}

export const audio = new KampungAudio();
