const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];

// Tiny silent PCM WAV data URI to switch iOS Safari into Media Playback session
// so Web Audio synth sounds play even when the hardware silent/manner switch is ON.
const SILENT_WAV_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export function createSynthAudio(initialMuted = false) {
  let ctx = null;
  let masterGain = null;
  let silentAudioEl = null;
  let muted = Boolean(initialMuted);
  let lastGemAt = 0;
  let lastBossHitAt = 0;
  let lastResonanceAt = 0;
  let lastBumperAt = 0;
  let activeVoices = 0;
  let kickedOnce = false;
  const MAX_ACTIVE_VOICES = 12;

  function primeMobilePlaybackChannel() {
    if (typeof navigator !== 'undefined' && navigator.audioSession) {
      try {
        navigator.audioSession.type = 'playback';
      } catch {
        // Ignore if unsupported by browser
      }
    }
    if (typeof document !== 'undefined' && !silentAudioEl) {
      try {
        const el = document.createElement('audio');
        el.src = SILENT_WAV_URI;
        el.loop = true;
        el.playsInline = true;
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
        el.volume = 0.01;
        silentAudioEl = el;
      } catch {
        silentAudioEl = null;
      }
    }
    if (silentAudioEl && !muted && silentAudioEl.paused) {
      silentAudioEl.play().catch(() => {});
    }
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.ratio.setValueAtTime(6, ctx.currentTime);
        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(1.5, ctx.currentTime);
        masterGain.connect(compressor);
        compressor.connect(ctx.destination);
      }
    }
    if (ctx && ctx.state !== 'running') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function kickWebAudioGraph(audio) {
    if (!audio) return;
    try {
      const buffer = audio.createBuffer(1, 1, 22050);
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      source.start(0);
    } catch {
      // Ignore if context is not yet ready
    }
  }

  function playTone(freq, duration, type = 'sine', volume = 0.12, delay = 0, freqEnd = null) {
    if (activeVoices >= MAX_ACTIVE_VOICES) return;
    const audio = ensureContext();
    if (!audio || !masterGain || audio.state !== 'running') return;
    activeVoices += 1;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.onended = () => {
      activeVoices = Math.max(0, activeVoices - 1);
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    unlock() {
      if (muted) return;
      primeMobilePlaybackChannel();
      const audio = ensureContext();
      if (audio && audio.state !== 'running') {
        audio.resume().then(() => {
          kickedOnce = true;
          kickWebAudioGraph(audio);
        }).catch(() => {});
      } else if (audio && !kickedOnce) {
        kickedOnce = true;
        kickWebAudioGraph(audio);
      }
    },
    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      if (silentAudioEl) {
        if (muted) silentAudioEl.pause();
        else silentAudioEl.play().catch(() => {});
      }
      if (!muted) {
        this.unlock();
      }
    },
    isMuted() {
      return muted;
    },
    playPulse() {
      playTone(320, 0.12, 'sine', 0.12, 0, 620);
      playTone(480, 0.1, 'triangle', 0.08, 0.02, 240);
    },
    playBumper() {
      const now = performance.now();
      if (now - lastBumperAt < 70) return;
      lastBumperAt = now;
      playTone(620, 0.09, 'sine', 0.12, 0, 960);
    },
    playSlingshot(power01 = 0.7) {
      const p = Math.max(0.1, Math.min(1, power01));
      playTone(260 + p * 120, 0.14, 'triangle', 0.15, 0, 680 + p * 260);
      playTone(784 + p * 260, 0.14, 'sine', 0.12, 0.025);
    },
    playGem(combo = 1, isGolden = false) {
      const now = performance.now();
      if (now - lastGemAt < 55) return;
      lastGemAt = now;
      const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, (combo - 1) % PENTATONIC_HZ.length));
      const base = PENTATONIC_HZ[idx];
      playTone(base, isGolden ? 0.22 : 0.12, 'triangle', isGolden ? 0.16 : 0.1);
      if (isGolden) {
        playTone(base * 1.5, 0.24, 'sine', 0.12, 0.04);
      }
    },
    playResonance(chain = 1, isPerfect = false) {
      const now = performance.now();
      if (!isPerfect && now - lastResonanceAt < 90) return;
      lastResonanceAt = now;
      const boost = Math.min(6, chain - 1);
      const root = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, 2 + boost)];
      if (isPerfect) {
        playTone(130, 0.16, 'sine', 0.18, 0, 65);
      }
      playTone(190 + boost * 18, 0.08, 'square', isPerfect ? 0.11 : 0.09, 0, 95);
      playTone(root, 0.24, 'triangle', isPerfect ? 0.18 : 0.16, 0.01);
      playTone(root * 1.25, 0.28, 'sine', 0.14, 0.04);
      playTone(root * 1.5, 0.32, 'sine', 0.12, 0.08);
      if (isPerfect) {
        playTone(root * 2, 0.3, 'sine', 0.12, 0.11);
      }
    },
    playBossHit(progress01 = 0) {
      const now = performance.now();
      if (now - lastBossHitAt < 45) return;
      lastBossHitAt = now;
      const freq = 340 + Math.max(0, Math.min(1, progress01)) * 420;
      playTone(freq, 0.11, 'triangle', 0.15, 0, freq * 1.25);
      playTone(160, 0.08, 'sine', 0.12, 0, 90);
    },
    playBossBreak() {
      playTone(120, 0.24, 'sine', 0.22, 0, 55);
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
      notes.forEach((n, idx) => {
        playTone(n, 0.38, 'triangle', 0.16, idx * 0.05);
      });
    },
    playAchievement() {
      const notes = [783.99, 1046.5, 1318.51];
      notes.forEach((n, idx) => {
        playTone(n, 0.26, 'sine', 0.14, idx * 0.06);
      });
    },
    playFeverStart() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((n, idx) => {
        playTone(n, 0.32, 'triangle', 0.15, idx * 0.055);
      });
    },
    playPurchase() {
      playTone(587.33, 0.12, 'triangle', 0.13, 0);
      playTone(880.0, 0.18, 'sine', 0.13, 0.055);
    },
    playMolt() {
      const notes = [392.0, 523.25, 659.25, 783.99, 1046.5, 1567.98];
      notes.forEach((n, idx) => {
        playTone(n, 0.42, 'sine', 0.15, idx * 0.065);
      });
    },
  };
}
