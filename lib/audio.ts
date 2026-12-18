'use client';

class GameAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    endFreq?: number,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 20), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  click() {
    this.playTone(540, 0.055, 'triangle', 0.05, 380);
  }

  keyBeep(digit: number) {
    const base = 420 + (digit % 10) * 35;
    this.playTone(base, 0.07, 'sine', 0.06);
  }

  cableSnap() {
    this.playTone(460, 0.08, 'triangle', 0.07, 740);
  }

  laserShot() {
    this.playTone(900, 0.12, 'sawtooth', 0.045, 220);
  }

  asteroidPop() {
    this.playTone(180, 0.16, 'square', 0.055, 55);
  }

  error() {
    this.playTone(210, 0.14, 'sawtooth', 0.06, 165);
    this.playTone(165, 0.18, 'sawtooth', 0.06, 120, 0.12);
  }

  taskComplete() {
    this.playTone(523.25, 0.14, 'triangle', 0.08, undefined, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.08, undefined, 0.09);
    this.playTone(783.99, 0.28, 'triangle', 0.09, undefined, 0.18);
  }

  sabotageAlarm() {
    this.playTone(440, 0.22, 'sawtooth', 0.06, 300, 0);
    this.playTone(440, 0.22, 'sawtooth', 0.06, 300, 0.28);
  }

  doorLock() {
    this.playTone(140, 0.25, 'square', 0.07, 65, 0);
    this.playTone(95, 0.18, 'triangle', 0.08, 45, 0.12);
  }

  lightsOff() {
    this.playTone(320, 0.35, 'sawtooth', 0.05, 58);
  }

  eliminate() {
    this.playTone(160, 0.18, 'sawtooth', 0.09, 45);
    this.playTone(95, 0.32, 'triangle', 0.1, 35, 0.06);
  }

  emergency() {
    this.playTone(520, 0.18, 'sawtooth', 0.075, 780, 0);
    this.playTone(780, 0.24, 'sawtooth', 0.075, 480, 0.19);
    this.playTone(520, 0.18, 'sawtooth', 0.075, 780, 0.42);
  }

  chatMessage() {
    this.playTone(720, 0.06, 'sine', 0.04, 880);
  }

  voteLock() {
    this.playTone(610, 0.09, 'triangle', 0.06, 610);
  }

  victory() {
    this.playTone(523.25, 0.16, 'triangle', 0.09, undefined, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.09, undefined, 0.14);
    this.playTone(783.99, 0.16, 'triangle', 0.09, undefined, 0.28);
    this.playTone(1046.5, 0.45, 'triangle', 0.1, undefined, 0.42);
  }

  defeat() {
    this.playTone(330, 0.22, 'sawtooth', 0.06, 290, 0);
    this.playTone(277, 0.22, 'sawtooth', 0.06, 240, 0.2);
    this.playTone(207, 0.45, 'sawtooth', 0.07, 140, 0.42);
  }
}

export const gameAudio = new GameAudio();
