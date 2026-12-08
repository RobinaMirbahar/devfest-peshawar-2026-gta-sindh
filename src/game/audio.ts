import type { RadioStation, VehicleKind, WeaponId } from '../types/game';

export class SindhAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private station: RadioStation = 'off';

  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private radioTimer: number | null = null;
  private radioStep = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopContinuous();
      this.stopRadioTimer();
    } else if (this.station !== 'off') {
      this.startRadioLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setRadioStation(station: RadioStation): void {
    this.station = station;
    this.stopRadioTimer();
    if (!this.muted && station !== 'off') {
      this.ensureContext();
      this.startRadioLoop();
    }
  }

  public updateContinuous(
    inVehicle: boolean,
    speedKmh: number,
    vehicleKind: VehicleKind | null,
    policePursuit: boolean,
    timeSec: number,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    // Engine hum
    if (inVehicle) {
      if (!this.engineOsc || !this.engineGain) {
        this.engineOsc = this.ctx.createOscillator();
        this.engineGain = this.ctx.createGain();
        this.engineOsc.type = vehicleKind === 'rickshaw' ? 'sawtooth' : 'triangle';
        this.engineGain.gain.value = 0.04;
        this.engineOsc.connect(this.engineGain);
        this.engineGain.connect(this.ctx.destination);
        this.engineOsc.start();
      }
      const baseFreq =
        vehicleKind === 'jingle_truck'
          ? 42
          : vehicleKind === 'rickshaw'
            ? 88
            : vehicleKind === 'indus_gt'
              ? 64
              : 54;
      const targetFreq = baseFreq + Math.min(180, speedKmh * 1.45);
      this.engineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.06);
      this.engineGain.gain.setTargetAtTime(
        0.028 + Math.min(0.045, speedKmh * 0.0004),
        this.ctx.currentTime,
        0.08,
      );
    } else if (this.engineGain) {
      this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
    }

    // Sindh Police dual-tone siren wail
    if (policePursuit) {
      if (!this.sirenOsc || !this.sirenGain) {
        this.sirenOsc = this.ctx.createOscillator();
        this.sirenGain = this.ctx.createGain();
        this.sirenOsc.type = 'sine';
        this.sirenGain.gain.value = 0.025;
        this.sirenOsc.connect(this.sirenGain);
        this.sirenGain.connect(this.ctx.destination);
        this.sirenOsc.start();
      }
      const wail = 640 + Math.sin(timeSec * 5.2) * 210;
      this.sirenOsc.frequency.setTargetAtTime(wail, this.ctx.currentTime, 0.04);
      this.sirenGain.gain.setTargetAtTime(0.022, this.ctx.currentTime, 0.1);
    } else if (this.sirenGain) {
      this.sirenGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.1);
    }
  }

  public playGunshot(weapon: WeaponId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const bufferSize = Math.floor(ctx.sampleRate * (weapon === 'shotgun' ? 0.24 : 0.11));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = weapon === 'shotgun' ? 950 : weapon === 'smg' ? 2100 : 1600;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(weapon === 'shotgun' ? 0.24 : 0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (weapon === 'shotgun' ? 0.24 : 0.11));

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  // Iconic Desi Pakistani Truck Melody Horn & Rickshaw Horn!
  public playHorn(vehicleKind: VehicleKind | null): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (vehicleKind === 'jingle_truck') {
      // Celebratory 6-note Pakistani truck air-horn riff
      const notes = [392, 440, 494, 587, 494, 587];
      const times = [0, 0.11, 0.22, 0.34, 0.48, 0.59];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + times[idx]);
        gain.gain.setValueAtTime(0.001, now + times[idx]);
        gain.gain.linearRampToValueAtTime(0.09, now + times[idx] + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + times[idx] + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + times[idx]);
        osc.stop(now + times[idx] + 0.13);
      });
      return;
    }

    // Double-beep Chingchi / Karachi car horn
    const freq = vehicleKind === 'rickshaw' ? 680 : 410;
    for (const offset of [0, 0.16]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.06, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.12);
    }
  }

  public playCrash(intensity = 0.5): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    gain.gain.setValueAtTime(Math.min(0.22, 0.06 + intensity * 0.15), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playExplosion(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.65);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public playPickup(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      gain.gain.setValueAtTime(0.08, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.15);
    });
  }

  public playMissionPassed(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 494, 587, 784].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.11);
      gain.gain.setValueAtTime(0.11, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.38);
    });
  }

  private startRadioLoop(): void {
    this.stopRadioTimer();
    // 16th-note groove scheduler
    const stepMs = this.station === 'sindh_beats' ? 165 : 195;
    this.radioTimer = window.setInterval(() => {
      if (this.muted || this.station === 'off' || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.radioStep++ % 16;

      if (this.station === 'sindh_beats') {
        // FM 101 Sindh Beats: Dholak percussion pattern + Sindhi Kafi folk pentatonic lead
        if (step % 4 === 0 || step === 10) {
          const kick = this.ctx.createOscillator();
          const kg = this.ctx.createGain();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(145, now);
          kick.frequency.exponentialRampToValueAtTime(52, now + 0.1);
          kg.gain.setValueAtTime(0.09, now);
          kg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          kick.connect(kg);
          kg.connect(this.ctx.destination);
          kick.start(now);
          kick.stop(now + 0.12);
        }
        // Folk melody notes (D4, F4, G4, A4, C5, D5)
        const melody = [293.66, 0, 349.23, 392, 440, 0, 392, 349.23, 293.66, 392, 440, 523.25, 440, 0, 392, 349.23];
        const note = melody[step];
        if (note > 0) {
          const lead = this.ctx.createOscillator();
          const lg = this.ctx.createGain();
          lead.type = 'triangle';
          lead.frequency.setValueAtTime(note, now);
          lg.gain.setValueAtTime(0.045, now);
          lg.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          lead.connect(lg);
          lg.connect(this.ctx.destination);
          lead.start(now);
          lead.stop(now + 0.16);
        }
      } else if (this.station === 'karachi_nights') {
        // Karachi Nights FM: Coastal sunset synthwave bassline
        const bass = [110, 110, 146.83, 110, 130.81, 130.81, 164.81, 130.81, 98, 98, 130.81, 98, 123.47, 123.47, 146.83, 123.47];
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bass[step], now);
        filter.type = 'lowpass';
        filter.frequency.value = 480;
        g.gain.setValueAtTime(0.04, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      }
    }, stepMs);
  }

  private stopRadioTimer(): void {
    if (this.radioTimer !== null) {
      window.clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
  }

  private stopContinuous(): void {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
      } catch {
        // ignore
      }
      this.engineOsc.disconnect();
      this.engineOsc = null;
      this.engineGain = null;
    }
    if (this.sirenOsc) {
      try {
        this.sirenOsc.stop();
      } catch {
        // ignore
      }
      this.sirenOsc.disconnect();
      this.sirenOsc = null;
      this.sirenGain = null;
    }
  }

  public dispose(): void {
    this.stopRadioTimer();
    this.stopContinuous();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
