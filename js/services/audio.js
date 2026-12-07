// Tiny synthesized sound effects (Web Audio). No audio files to ship or license.
// Browsers only allow sound after a user gesture, so the context is created lazily on first use.

export function createAudio({ enabled = true } = {}) {
  let ctx = null;
  let on = enabled;

  function ensure() {
    if (!on) return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }

  function tone({ freq, to = freq, dur = 0.12, type = 'sine', gain = 0.08, delay = 0 }) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    get enabled() {
      return on;
    },
    setEnabled(v) {
      on = !!v;
    },
    tap: () => tone({ freq: 520, to: 440, dur: 0.06, type: 'triangle', gain: 0.05 }),
    select: () => tone({ freq: 660, dur: 0.07, type: 'triangle', gain: 0.06 }),
    name: () => {
      tone({ freq: 392, dur: 0.1, type: 'triangle' });
      tone({ freq: 523, dur: 0.14, type: 'triangle', delay: 0.09 });
    },
    dissolve: () => tone({ freq: 900, to: 220, dur: 0.55, type: 'sine', gain: 0.05 }),
    disappear: () => tone({ freq: 300, to: 1200, dur: 0.09, type: 'square', gain: 0.035 }),
    wrong: () => tone({ freq: 160, to: 110, dur: 0.22, type: 'sawtooth', gain: 0.06 }),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.07, delay: i * 0.11 })),
    lose: () => [392, 330, 262].forEach((f, i) => tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.06, delay: i * 0.16 })),
  };
}
