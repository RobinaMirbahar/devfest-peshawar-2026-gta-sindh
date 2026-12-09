import type { RadioStation, VehicleKind, WeaponId } from '../types/game';

type TtsVoiceName = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

const CANONICAL_CLIPS: Record<
  'gunfire' | 'vehicle' | 'horn',
  { text: string; voice: TtsVoiceName; style: string }
> = {
  gunfire: {
    text: 'Arey firing ho rahi hai! Bhaago!',
    voice: 'Puck',
    style: 'Panicked, urgent South Asian street bystander shouting loudly',
  },
  vehicle: {
    text: 'Oye bhai! Aaram se gaari chalao!',
    voice: 'Fenrir',
    style: 'Loud, startled Karachi pedestrian yelling at a speeding driver',
  },
  horn: {
    text: 'Haan bhai, side de raha hoon!',
    voice: 'Charon',
    style: 'Expressive Pakistani male street voice reacting to a loud truck horn in Urdu',
  },
};

export class SindhAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private muted = false;
  private station: RadioStation = 'sindh_beats';
  private musicActive = false;

  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  private radioTimer: number | null = null;
  private radioStep = 0;
  private gestureUnlocked = false;
  private lastVoiceMs = 0;
  private ttsQuotaExhausted = false;

  private readonly voiceBufferCache = new Map<string, AudioBuffer>();
  private readonly voiceFetchInFlight = new Map<string, Promise<AudioBuffer | null>>();
  private readonly categoryCache = new Map<'gunfire' | 'vehicle' | 'horn', AudioBuffer[]>();

  private cachedVoices: SpeechSynthesisVoice[] = [];
  private readonly activeUtterances = new Set<SpeechSynthesisUtterance>();
  private pendingSpeechTimer: number | null = null;

  private readonly onFirstGesture = () => {
    this.unlock();
  };

  private readonly onVoicesChanged = () => {
    this.refreshVoices();
  };

  private readonly onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this.onFirstGesture, { capture: true, passive: true });
      window.addEventListener('touchstart', this.onFirstGesture, { capture: true, passive: true });
      window.addEventListener('keydown', this.onFirstGesture, { capture: true, passive: true });
      window.addEventListener('click', this.onFirstGesture, { capture: true, passive: true });
      document.addEventListener('visibilitychange', this.onVisibilityChange);

      if ('speechSynthesis' in window) {
        this.refreshVoices();
        try {
          window.speechSynthesis.addEventListener?.('voiceschanged', this.onVoicesChanged);
        } catch {
          // ignore
        }
      }
    }
  }

  private refreshVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) {
        this.cachedVoices = list;
      }
    } catch {
      // ignore
    }
  }

  private pickWebSpeechVoice(): SpeechSynthesisVoice | null {
    if (this.cachedVoices.length === 0) this.refreshVoices();
    if (this.cachedVoices.length === 0) return null;

    const isFemaleName = (name: string) =>
      /female|samantha|victoria|veena|heera|zira|aria|jenny|karen|moira|tessa|fiona|susan|hazel|siri/i.test(
        name,
      );
    const isMaleName = (name: string) =>
      /male|rishi|prabhat|madhur|asad|salman|daniel|alex|david|mark|george|james|ryan|aaron|fred/i.test(
        name,
      );

    // 1) Prefer South Asian / Urdu / Indian male voice if installed
    const regionalMale = this.cachedVoices.find(
      (v) => /ur|hi|en-pk|en-in/i.test(v.lang || '') && !isFemaleName(v.name),
    );
    if (regionalMale) return regionalMale;

    // 2) Prefer explicit English male voice
    const enMale = this.cachedVoices.find(
      (v) => (v.lang || '').toLowerCase().startsWith('en') && isMaleName(v.name),
    );
    if (enMale) return enMale;

    // 3) Any non-female English voice
    const enNonFemale = this.cachedVoices.find(
      (v) => (v.lang || '').toLowerCase().startsWith('en') && !isFemaleName(v.name),
    );
    if (enNonFemale) return enNonFemale;

    return this.cachedVoices.find((v) => !isFemaleName(v.name)) || this.cachedVoices[0] || null;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.94;
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.62;
      this.musicGain.connect(this.masterGain);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 1.65;
      this.voiceGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (this.ctx?.state === 'running') {
          this.onContextRunning();
        }
      });
    } else if (this.ctx.state === 'running') {
      this.onContextRunning();
    }
    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  private getMusicNode(ctx: AudioContext): AudioNode {
    return this.musicGain ?? this.masterGain ?? ctx.destination;
  }

  private getVoiceNode(ctx: AudioContext): AudioNode {
    return this.voiceGain ?? this.masterGain ?? ctx.destination;
  }

  private onContextRunning(): void {
    this.gestureUnlocked = true;
    if (this.musicActive && !this.muted && this.station !== 'off' && this.radioTimer === null) {
      this.startRadioLoop();
    }
  }

  private withRunningContext(playFn: (ctx: AudioContext, now: number) => void): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'running') {
      playFn(ctx, ctx.currentTime);
      return;
    }
    void ctx.resume().then(() => {
      if (!this.muted && this.ctx && this.ctx.state === 'running') {
        this.onContextRunning();
        playFn(this.ctx, this.ctx.currentTime);
      }
    });
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          if (this.ctx?.state === 'running') {
            this.onContextRunning();
          }
        });
      }
      // iOS Safari & iframe silent buffer unlock inside user gesture
      try {
        const silentBuf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        // ignore
      }
    }

    if (this.gestureUnlocked && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.onFirstGesture, { capture: true });
      window.removeEventListener('touchstart', this.onFirstGesture, { capture: true });
      window.removeEventListener('keydown', this.onFirstGesture, { capture: true });
      window.removeEventListener('click', this.onFirstGesture, { capture: true });
    }
  }

  public startMusic(): void {
    this.musicActive = true;
    this.unlock();
    if (!this.muted && this.station !== 'off') {
      this.startRadioLoop();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopContinuous();
      this.stopRadioTimer();
      this.stopActiveVoice();
      this.cancelWebSpeech();
    } else {
      this.unlock();
      if (this.musicActive && this.station !== 'off') {
        this.startRadioLoop();
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getRadioStation(): RadioStation {
    return this.station;
  }

  public setRadioStation(station: RadioStation): void {
    this.station = station;
    this.musicActive = station !== 'off';
    this.stopRadioTimer();
    if (!this.muted && station !== 'off') {
      this.unlock();
      this.startRadioLoop();
      if (station === 'sindh_beats') {
        this.speakAnnouncement('Assalam-o-Alaikum Karachi! FM 101 Sindh Beats live hai!', 'radio');
      } else if (station === 'karachi_nights') {
        this.speakAnnouncement('Karachi Night FM, Shahrah-e-Faisal se live!', 'radio');
      }
    }
  }

  private stopActiveVoice(): void {
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // ignore
      }
      this.activeVoiceSource.disconnect();
      this.activeVoiceSource = null;
    }
  }

  private cancelWebSpeech(): void {
    if (this.pendingSpeechTimer !== null) {
      window.clearTimeout(this.pendingSpeechTimer);
      this.pendingSpeechTimer = null;
    }
    this.activeUtterances.clear();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  private async fetchTtsBuffer(
    text: string,
    voice: TtsVoiceName,
    style: string,
  ): Promise<AudioBuffer | null> {
    const key = `${voice}|${text}`;
    const existing = this.voiceBufferCache.get(key);
    if (existing) return existing;

    if (this.ttsQuotaExhausted) return null;

    const inflight = this.voiceFetchInFlight.get(key);
    if (inflight) return inflight;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voice, style }),
        });
        if (res.status === 429 || res.status === 503) {
          this.ttsQuotaExhausted = true;
          return null;
        }
        if (!res.ok) return null;
        const arrayBuf = await res.arrayBuffer();
        const ctx = this.ensureContext();
        if (!ctx) return null;
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        this.voiceBufferCache.set(key, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.voiceFetchInFlight.delete(key);
      }
    })();

    this.voiceFetchInFlight.set(key, promise);
    return promise;
  }

  private playVoiceBuffer(buffer: AudioBuffer, playbackRate = 1.0): void {
    if (this.muted) return;
    this.withRunningContext((ctx, now) => {
      this.stopActiveVoice();

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = Math.max(0.88, Math.min(1.16, playbackRate));
      src.connect(this.getVoiceNode(ctx));
      src.onended = () => {
        if (this.activeVoiceSource === src) {
          this.activeVoiceSource = null;
        }
      };
      this.activeVoiceSource = src;

      // Duck music cleanly while real human voice speaks so every word is crystal clear
      if (this.musicGain) {
        const dur = buffer.duration / src.playbackRate.value;
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setTargetAtTime(0.22, now, 0.03);
        this.musicGain.gain.setTargetAtTime(0.62, now + Math.max(0.4, dur), 0.18);
      }

      src.start(now);
    });
  }

  private fallbackWebSpeech(
    text: string,
    opts: { rate: number; pitch: number },
  ): void {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.pickWebSpeechVoice();
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      }
      utter.rate = opts.rate;
      // Keep pitch in a natural male vocal register
      utter.pitch = Math.max(0.74, Math.min(0.98, opts.pitch));
      utter.volume = 1.0;
      this.activeUtterances.add(utter);
      const cleanup = () => this.activeUtterances.delete(utter);
      utter.onend = cleanup;
      utter.onerror = cleanup;
      synth.speak(utter);
    } catch {
      // ignore
    }
  }

  private playSynthesizedVocalCue(category: 'gunfire' | 'vehicle' | 'horn', pitch: number): void {
    this.withRunningContext((ctx, now) => {
      const out = this.getOutputNode(ctx);
      if (this.musicGain) {
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setTargetAtTime(0.28, now, 0.03);
        this.musicGain.gain.setTargetAtTime(0.62, now + 0.45, 0.14);
      }
      const syllables =
        category === 'gunfire'
          ? [
              { t: 0.0, dur: 0.15, f0Start: 250 * pitch, f0End: 365 * pitch, f1: 760, f2: 1450 },
              { t: 0.17, dur: 0.22, f0Start: 345 * pitch, f0End: 240 * pitch, f1: 680, f2: 1220 },
            ]
          : category === 'vehicle'
            ? [
                { t: 0.0, dur: 0.14, f0Start: 215 * pitch, f0End: 300 * pitch, f1: 580, f2: 1120 },
                { t: 0.16, dur: 0.18, f0Start: 280 * pitch, f0End: 205 * pitch, f1: 720, f2: 1580 },
              ]
            : [{ t: 0.0, dur: 0.16, f0Start: 195 * pitch, f0End: 245 * pitch, f1: 640, f2: 1250 }];

      for (const syl of syllables) {
        const start = now + syl.t;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(syl.f0Start, start);
        osc.frequency.exponentialRampToValueAtTime(syl.f0End, start + syl.dur);

        const f1 = ctx.createBiquadFilter();
        f1.type = 'bandpass';
        f1.frequency.setValueAtTime(syl.f1, start);
        f1.Q.value = 4.2;

        const f2 = ctx.createBiquadFilter();
        f2.type = 'bandpass';
        f2.frequency.setValueAtTime(syl.f2, start);
        f2.Q.value = 5.0;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, start);
        env.gain.linearRampToValueAtTime(0.28, start + 0.025);
        env.gain.exponentialRampToValueAtTime(0.001, start + syl.dur);

        osc.connect(f1);
        osc.connect(f2);
        f1.connect(env);
        f2.connect(env);
        env.connect(out);
        osc.start(start);
        osc.stop(start + syl.dur + 0.02);
      }
    });
  }

  public speakAnnouncement(text: string, tone: 'radio' | 'dispatch' = 'radio'): void {
    if (this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastVoiceMs < 950) return;
    this.lastVoiceMs = nowMs;

    const voice: TtsVoiceName = tone === 'radio' ? 'Puck' : 'Fenrir';
    const style =
      tone === 'radio'
        ? 'Warm, energetic Pakistani male FM radio host speaking natural Urdu'
        : 'Deep, urgent Pakistani male police dispatcher speaking Urdu';

    const cached = this.voiceBufferCache.get(`${voice}|${text}`);
    if (cached) {
      this.playVoiceBuffer(cached, 1.0);
      return;
    }

    if (this.ttsQuotaExhausted) {
      this.fallbackWebSpeech(text, {
        rate: tone === 'dispatch' ? 1.08 : 1.0,
        pitch: tone === 'radio' ? 0.9 : 0.84,
      });
      return;
    }

    void this.fetchTtsBuffer(text, voice, style).then((buf) => {
      if (buf && !this.muted) {
        this.playVoiceBuffer(buf, 1.0);
      } else if (!this.muted) {
        this.fallbackWebSpeech(text, {
          rate: tone === 'dispatch' ? 1.08 : 1.0,
          pitch: tone === 'radio' ? 0.9 : 0.84,
        });
      }
    });
  }

  // Real human male Urdu voice lines for startled pedestrians via cached canonical Gemini TTS clips + zero-error local fallback
  public playPedVoiceLine(
    category: 'gunfire' | 'vehicle' | 'horn',
    text: string,
    pitch = 1.0,
  ): void {
    if (this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastVoiceMs < 1300) return;
    this.lastVoiceMs = nowMs;

    const canonical = CANONICAL_CLIPS[category];
    const malePitch = Math.max(0.84, Math.min(0.98, 0.9 + (pitch - 1) * 0.25));
    const playbackRate = Math.max(0.92, Math.min(1.06, 0.98 + (pitch - 1) * 0.25));

    // 1) Reuse cached canonical WAV clip (at most 1 server TTS call per category!)
    const pool = this.categoryCache.get(category);
    if (pool && pool.length > 0) {
      this.playVoiceBuffer(pool[0], playbackRate);
      return;
    }

    // 2) If daily free-tier TTS quota is exhausted, immediately use local male Web Speech + vocal cue
    if (this.ttsQuotaExhausted) {
      this.playSynthesizedVocalCue(category, malePitch);
      this.fallbackWebSpeech(text, {
        rate: category === 'gunfire' ? 1.15 : 1.06,
        pitch: malePitch,
      });
      return;
    }

    // 3) Lazily generate & cache the single canonical clip for this category
    void this.fetchTtsBuffer(canonical.text, canonical.voice, canonical.style).then((buf) => {
      if (buf && !this.muted) {
        this.categoryCache.set(category, [buf]);
        this.playVoiceBuffer(buf, playbackRate);
      } else if (!this.muted) {
        this.playSynthesizedVocalCue(category, malePitch);
        this.fallbackWebSpeech(text, {
          rate: category === 'gunfire' ? 1.15 : 1.06,
          pitch: malePitch,
        });
      }
    });
  }

  public updateContinuous(
    inVehicle: boolean,
    speedKmh: number,
    vehicleKind: VehicleKind | null,
    policePursuit: boolean,
    timeSec: number,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const out = this.getOutputNode(this.ctx);

    if (inVehicle) {
      if (!this.engineOsc || !this.engineGain) {
        this.engineOsc = this.ctx.createOscillator();
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0.032;
        this.engineOsc.connect(this.engineGain);
        this.engineGain.connect(out);
        this.engineOsc.start();
      }
      this.engineOsc.type =
        vehicleKind === 'rickshaw' || vehicleKind === 'cd70' ? 'sawtooth' : 'triangle';

      const baseFreq =
        vehicleKind === 'jingle_truck' || vehicleKind === 'w11_bus'
          ? 42
          : vehicleKind === 'peoples_bus' || vehicleKind === 'green_line'
            ? 50
            : vehicleKind === 'cd70'
              ? 112
              : vehicleKind === 'rickshaw'
                ? 88
                : vehicleKind === 'indus_gt'
                  ? 64
                  : 54;
      const rpmSlope = vehicleKind === 'cd70' ? 2.15 : 1.45;
      const targetFreq = baseFreq + Math.min(220, speedKmh * rpmSlope);
      this.engineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.06);
      this.engineGain.gain.setTargetAtTime(
        0.02 + Math.min(0.036, speedKmh * 0.00032),
        this.ctx.currentTime,
        0.08,
      );
    } else if (this.engineGain) {
      this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
    }

    if (policePursuit) {
      if (!this.sirenOsc || !this.sirenGain) {
        this.sirenOsc = this.ctx.createOscillator();
        this.sirenGain = this.ctx.createGain();
        this.sirenOsc.type = 'sine';
        this.sirenGain.gain.value = 0.042;
        this.sirenOsc.connect(this.sirenGain);
        this.sirenGain.connect(out);
        this.sirenOsc.start();
      }
      const wail = 640 + Math.sin(timeSec * 5.2) * 210;
      this.sirenOsc.frequency.setTargetAtTime(wail, this.ctx.currentTime, 0.04);
      this.sirenGain.gain.setTargetAtTime(0.045, this.ctx.currentTime, 0.1);
    } else if (this.sirenGain) {
      this.sirenGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.1);
    }
  }

  public playGunshot(weapon: WeaponId): void {
    this.withRunningContext((ctx, now) => {
      const out = this.getOutputNode(ctx);
      const duration = weapon === 'shotgun' ? 0.28 : weapon === 'smg' ? 0.11 : 0.15;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.24));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = weapon === 'shotgun' ? 780 : weapon === 'smg' ? 1950 : 1450;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      const peak = weapon === 'shotgun' ? 0.45 : weapon === 'smg' ? 0.28 : 0.34;
      gain.gain.setValueAtTime(peak, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start(now);

      const punch = ctx.createOscillator();
      const punchGain = ctx.createGain();
      punch.type = 'triangle';
      const startFreq = weapon === 'shotgun' ? 145 : weapon === 'smg' ? 230 : 185;
      punch.frequency.setValueAtTime(startFreq, now);
      punch.frequency.exponentialRampToValueAtTime(38, now + 0.085);
      punchGain.gain.setValueAtTime(weapon === 'shotgun' ? 0.36 : 0.24, now);
      punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      punch.connect(punchGain);
      punchGain.connect(out);
      punch.start(now);
      punch.stop(now + 0.095);
    });
  }

  public playHorn(vehicleKind: VehicleKind | null, volumeScale = 1): void {
    this.withRunningContext((ctx, now) => {
      const out = this.getOutputNode(ctx);
      const vol = Math.max(0.18, Math.min(1, volumeScale));

      const playAirHornNote = (
        freq: number,
        startOffset: number,
        dur: number,
        peakGain: number,
        detuneRatio = 1.008,
      ) => {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2200, now + startOffset);
        filter.Q.value = 1.8;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.linearRampToValueAtTime(peakGain * vol, now + startOffset + 0.018);
        gain.gain.setValueAtTime(
          peakGain * 0.88 * vol,
          now + startOffset + Math.max(0.025, dur - 0.035),
        );
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);

        const oscA = ctx.createOscillator();
        oscA.type = 'sawtooth';
        oscA.frequency.setValueAtTime(freq, now + startOffset);

        const oscB = ctx.createOscillator();
        oscB.type = 'square';
        oscB.frequency.setValueAtTime(freq * detuneRatio, now + startOffset);

        const subGain = ctx.createGain();
        subGain.gain.value = 0.45;

        oscA.connect(filter);
        oscB.connect(subGain);
        subGain.connect(filter);
        filter.connect(gain);
        gain.connect(out);

        oscA.start(now + startOffset);
        oscB.start(now + startOffset);
        oscA.stop(now + startOffset + dur + 0.02);
        oscB.stop(now + startOffset + dur + 0.02);
      };

      if (vehicleKind === 'cd70') {
        const pattern = [
          { f: 820, t: 0, d: 0.09 },
          { f: 860, t: 0.12, d: 0.09 },
          { f: 920, t: 0.24, d: 0.16 },
        ];
        for (const n of pattern) {
          playAirHornNote(n.f, n.t, n.d, 0.25, 1.005);
        }
        return;
      }

      if (vehicleKind === 'peoples_bus' || vehicleKind === 'green_line') {
        const notes = [
          { f: 261.63, t: 0.0, d: 0.13 },
          { f: 329.63, t: 0.12, d: 0.13 },
          { f: 392.0, t: 0.24, d: 0.14 },
          { f: 523.25, t: 0.37, d: 0.26 },
        ];
        for (const n of notes) {
          playAirHornNote(n.f, n.t, n.d, 0.28, 1.01);
          playAirHornNote(n.f * 1.25, n.t, n.d, 0.14, 0.994);
        }
        return;
      }

      const melody =
        vehicleKind === 'w11_bus' || vehicleKind === 'rickshaw'
          ? [
              { f: 440.0, t: 0.0, d: 0.1 },
              { f: 523.25, t: 0.1, d: 0.1 },
              { f: 659.25, t: 0.2, d: 0.11 },
              { f: 587.33, t: 0.31, d: 0.1 },
              { f: 659.25, t: 0.42, d: 0.11 },
              { f: 783.99, t: 0.53, d: 0.24 },
            ]
          : [
              { f: 392.0, t: 0.0, d: 0.1 },
              { f: 440.0, t: 0.1, d: 0.1 },
              { f: 493.88, t: 0.2, d: 0.1 },
              { f: 587.33, t: 0.31, d: 0.13 },
              { f: 493.88, t: 0.44, d: 0.1 },
              { f: 587.33, t: 0.55, d: 0.25 },
            ];

      for (const n of melody) {
        playAirHornNote(n.f, n.t, n.d, 0.3, 1.012);
      }
    });
  }

  public playConductorWhistle(): void {
    this.withRunningContext((ctx, now) => {
      const out = this.getOutputNode(ctx);
      for (const offset of [0, 0.18]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2450, now + offset);
        osc.frequency.exponentialRampToValueAtTime(2950, now + offset + 0.11);
        gain.gain.setValueAtTime(0.08, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now + offset);
        osc.stop(now + offset + 0.15);
      }
    });
  }

  public playSnatcherAlert(): void {
    this.withRunningContext((ctx, now) => {
      const out = this.getOutputNode(ctx);
      const freqs = [880, 660, 880, 660];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.1);
        gain.gain.setValueAtTime(0.11, now + idx * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.09);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now + idx * 0.1);
        osc.stop(now + idx * 0.1 + 0.1);
      });
    });
  }

  public playCrash(intensity = 0.5): void {
    this.withRunningContext((ctx, now) => {
      const out = this.getOutputNode(ctx);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
      gain.gain.setValueAtTime(Math.min(0.28, 0.08 + intensity * 0.18), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.19);
    });
  }

  public playExplosion(): void {
    this.withRunningContext((ctx, now) => {
      const out = this.getOutputNode(ctx);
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
      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
    });
  }

  public playPickup(): void {
    this.withRunningContext((ctx, now) => {
      const out = this.getOutputNode(ctx);
      [523.25, 659.25, 783.99].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.055);
        gain.gain.setValueAtTime(0.11, now + i * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.14);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.15);
      });
    });
  }

  public playMissionPassed(): void {
    this.withRunningContext((ctx, now) => {
      const out = this.getOutputNode(ctx);
      [392, 494, 587, 784].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.11);
        gain.gain.setValueAtTime(0.15, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.35);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.38);
      });
    });
  }

  private playNoisePerc(
    ctx: AudioContext,
    out: AudioNode,
    now: number,
    dur: number,
    hpFreq: number,
    peak: number,
  ): void {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = hpFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(now);
  }

  private startRadioLoop(): void {
    this.stopRadioTimer();
    const stepMs = this.station === 'sindh_beats' ? 155 : 175;
    this.radioTimer = window.setInterval(() => {
      if (this.muted || this.station === 'off' || !this.musicActive) return;
      if (!this.ctx) {
        this.ensureContext();
      }
      if (!this.ctx || this.ctx.state !== 'running') return;

      const ctx = this.ctx;
      const musicOut = this.getMusicNode(ctx);
      const now = ctx.currentTime;
      const step = this.radioStep++ % 32;
      const barStep = step % 16;

      if (this.station === 'sindh_beats') {
        if (barStep === 0 || barStep === 6 || barStep === 8 || barStep === 14) {
          const kick = ctx.createOscillator();
          const kg = ctx.createGain();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(barStep === 14 ? 195 : 145, now);
          kick.frequency.exponentialRampToValueAtTime(48, now + 0.11);
          kg.gain.setValueAtTime(0.22, now);
          kg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
          kick.connect(kg);
          kg.connect(musicOut);
          kick.start(now);
          kick.stop(now + 0.14);
        }

        if (barStep === 4 || barStep === 10 || barStep === 12) {
          const tabla = ctx.createOscillator();
          const tg = ctx.createGain();
          tabla.type = 'triangle';
          tabla.frequency.setValueAtTime(340, now);
          tabla.frequency.exponentialRampToValueAtTime(215, now + 0.08);
          tg.gain.setValueAtTime(0.14, now);
          tg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
          tabla.connect(tg);
          tg.connect(musicOut);
          tabla.start(now);
          tabla.stop(now + 0.1);
        }
        if (barStep % 2 === 1) {
          this.playNoisePerc(ctx, musicOut, now, 0.04, 5200, 0.055);
        }

        const bassLine = [
          146.83, 0, 146.83, 0, 110.0, 0, 130.81, 0, 146.83, 0, 174.61, 0, 164.81, 0, 130.81, 0,
        ];
        const bNote = bassLine[barStep];
        if (bNote > 0) {
          const bass = ctx.createOscillator();
          const bf = ctx.createBiquadFilter();
          const bg = ctx.createGain();
          bass.type = 'sawtooth';
          bass.frequency.setValueAtTime(bNote, now);
          bf.type = 'lowpass';
          bf.frequency.value = 460;
          bg.gain.setValueAtTime(0.11, now);
          bg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          bass.connect(bf);
          bf.connect(bg);
          bg.connect(musicOut);
          bass.start(now);
          bass.stop(now + 0.21);
        }

        const melody = [
          293.66, 0, 349.23, 392.0, 440.0, 523.25, 440.0, 392.0,
          349.23, 392.0, 440.0, 587.33, 523.25, 440.0, 392.0, 349.23,
          440.0, 0, 523.25, 587.33, 659.25, 587.33, 523.25, 440.0,
          392.0, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63, 293.66,
        ];
        const note = melody[step];
        if (note > 0) {
          const leadA = ctx.createOscillator();
          const leadB = ctx.createOscillator();
          const lf = ctx.createBiquadFilter();
          const lg = ctx.createGain();
          leadA.type = 'triangle';
          leadB.type = 'sawtooth';
          leadA.frequency.setValueAtTime(note, now);
          leadB.frequency.setValueAtTime(note * 1.005, now);
          lf.type = 'lowpass';
          lf.frequency.setValueAtTime(1950, now);
          lf.frequency.exponentialRampToValueAtTime(920, now + 0.14);
          lg.gain.setValueAtTime(0.125, now);
          lg.gain.exponentialRampToValueAtTime(0.001, now + 0.155);

          const subG = ctx.createGain();
          subG.gain.value = 0.35;
          leadA.connect(lf);
          leadB.connect(subG);
          subG.connect(lf);
          lf.connect(lg);
          lg.connect(musicOut);
          leadA.start(now);
          leadB.start(now);
          leadA.stop(now + 0.165);
          leadB.stop(now + 0.165);
        }
      } else if (this.station === 'karachi_nights') {
        if (barStep % 4 === 0) {
          const kick = ctx.createOscillator();
          const kg = ctx.createGain();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(135, now);
          kick.frequency.exponentialRampToValueAtTime(42, now + 0.12);
          kg.gain.setValueAtTime(0.22, now);
          kg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          kick.connect(kg);
          kg.connect(musicOut);
          kick.start(now);
          kick.stop(now + 0.15);
        }
        if (barStep === 4 || barStep === 12) {
          this.playNoisePerc(ctx, musicOut, now, 0.11, 1400, 0.13);
        } else if (barStep % 2 === 1) {
          this.playNoisePerc(ctx, musicOut, now, 0.035, 6500, 0.045);
        }

        const bass = [
          110.0, 110.0, 146.83, 110.0, 130.81, 130.81, 164.81, 130.81,
          98.0, 98.0, 130.81, 98.0, 123.47, 123.47, 146.83, 123.47,
        ];
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bass[barStep], now);
        filter.type = 'lowpass';
        filter.frequency.value = 620;
        g.gain.setValueAtTime(0.12, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(filter);
        filter.connect(g);
        g.connect(musicOut);
        osc.start(now);
        osc.stop(now + 0.17);

        const arp = [
          440, 523.25, 659.25, 523.25, 440, 523.25, 659.25, 783.99,
          392, 493.88, 587.33, 493.88, 392, 440, 523.25, 659.25,
        ];
        if (barStep % 2 === 0 || step >= 16) {
          const lead = ctx.createOscillator();
          const lg = ctx.createGain();
          lead.type = 'triangle';
          lead.frequency.setValueAtTime(arp[barStep], now);
          lg.gain.setValueAtTime(0.085, now);
          lg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          lead.connect(lg);
          lg.connect(musicOut);
          lead.start(now);
          lead.stop(now + 0.15);
        }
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
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.onFirstGesture, { capture: true });
      window.removeEventListener('touchstart', this.onFirstGesture, { capture: true });
      window.removeEventListener('keydown', this.onFirstGesture, { capture: true });
      window.removeEventListener('click', this.onFirstGesture, { capture: true });
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.removeEventListener?.('voiceschanged', this.onVoicesChanged);
        } catch {
          // ignore
        }
      }
    }
    this.stopActiveVoice();
    this.cancelWebSpeech();
    this.stopRadioTimer();
    this.stopContinuous();
    this.voiceBufferCache.clear();
    this.categoryCache.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.voiceGain = null;
    }
  }
}
