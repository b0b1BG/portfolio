// On from the start. Each visited room adds one tone, pitched by its zero, so
// fifteen rooms make a chord.

import { ZEROS } from './zeta.js';

export function createSound(visited) {
  let ctx = null; let out = null; let on = false;
  const playing = new Set();

  function tone(i) {
    if (!on || playing.has(i)) return;
    playing.add(i);
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    // The zero's height times ten, in hertz: 141 Hz up to 651 Hz.
    [[1, 1], [2, 0.18]].forEach(([k, level]) => {
      const osc = ctx.createOscillator(); const g = ctx.createGain();
      osc.frequency.value = ZEROS[i] * 10 * k;
      g.gain.value = level;
      osc.connect(g).connect(gain);
      osc.start();
    });
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.5);
    gain.gain.setTargetAtTime(0.04, now + 0.5, 1.4);
    gain.connect(out);
  }

  function toggle() {
    on = !on;
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0;
      const limit = ctx.createDynamicsCompressor();
      out.connect(limit).connect(ctx.destination);
      document.addEventListener('visibilitychange', () => (document.hidden || !on ? ctx.suspend() : ctx.resume()));
    }
    if (on) { if (!document.hidden) ctx.resume(); visited.forEach(tone); }
    out.gain.setTargetAtTime(on ? 0.7 : 0, ctx.currentTime, 0.15);
    if (!on) setTimeout(() => { if (!on) ctx.suspend(); }, 900);
    return on;
  }

  toggle();
  // Most browsers keep a page silent until the first click, tap or key press.
  const gestures = ['pointerup', 'click', 'keydown'];
  const wake = () => { if (on) ctx.resume(); };
  gestures.forEach((type) => addEventListener(type, wake, true));
  ctx.addEventListener('statechange', () => {
    if (ctx.state === 'running') gestures.forEach((type) => removeEventListener(type, wake, true));
  });

  return { get on() { return on; }, add: tone, toggle };
}
