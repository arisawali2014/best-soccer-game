// Procedural WebAudio sound effects: kick thump, pass tap, referee whistle, post clang, tackle, and crowd cheer.

export function createAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let noiseBuffer = null;
  let muted = false;

  function ensureContext() {
    if (muted || !AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!noiseBuffer && ctx) {
      const len = Math.floor(ctx.sampleRate * 1.6);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function playKick(power = 0.7) {
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    const p = Math.max(0.25, Math.min(1, power));
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + p * 45, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.13);
    gain.gain.setValueAtTime(0.28 * p + 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  function playPass() {
    playKick(0.38);
  }

  function playPostHit() {
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(310, t + 0.24);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  function playTackle() {
    const c = ensureContext();
    if (!c || !noiseBuffer) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, t);
    filter.Q.setValueAtTime(1.4, t);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(t);
    src.stop(t + 0.13);
  }

  function playWhistle(kind = 'kickoff') {
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    const notes = kind === 'fulltime'
      ? [[0, 0.14], [0.2, 0.14], [0.42, 0.36]]
      : kind === 'goal'
        ? [[0, 0.16], [0.22, 0.24]]
        : [[0, 0.22]];

    for (const [offset, dur] of notes) {
      const osc = c.createOscillator();
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2860, t + offset);
      lfo.frequency.setValueAtTime(42, t + offset);
      lfoGain.gain.setValueAtTime(85, t + offset);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.001, t + offset);
      gain.gain.linearRampToValueAtTime(0.11, t + offset + 0.02);
      gain.gain.setValueAtTime(0.11, t + offset + dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t + offset);
      lfo.start(t + offset);
      osc.stop(t + offset + dur + 0.02);
      lfo.stop(t + offset + dur + 0.02);
    }
  }

  function playCrowdCheer(intensity = 0.85) {
    const c = ensureContext();
    if (!c || !noiseBuffer) return;
    const t = c.currentTime;
    const dur = 1.45;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(580, t);
    filter.frequency.linearRampToValueAtTime(1150, t + 0.35);
    filter.frequency.linearRampToValueAtTime(720, t + dur);
    filter.Q.setValueAtTime(0.85, t);
    const gain = c.createGain();
    const peak = 0.24 * Math.max(0.2, Math.min(1, intensity));
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.16);
    gain.gain.setValueAtTime(peak * 0.8, t + 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  return {
    unlock,
    toggleMute,
    isMuted,
    playKick,
    playPass,
    playPostHit,
    playTackle,
    playWhistle,
    playCrowdCheer,
  };
}
