import { ZEROS } from './zeta.js';

export function createSound(visited) {
  let ctx = null; let out = null; let on = false;
  const playing = new Set();

  function tone(i) {
    if (!on || playing.has(i)) return;
    playing.add(i);
    const gain = ctx.createGain();
    const now = ctx.currentTime;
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

  function pluck(hz, level) {
    if (!on || ctx.state !== 'running') return;
    const osc = ctx.createOscillator(); const g = ctx.createGain(); const now = ctx.currentTime;
    osc.type = 'triangle'; osc.frequency.value = hz;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.3 * level, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    osc.connect(g).connect(out);
    osc.start(); osc.stop(now + 1.7);
  }

  toggle();
  const gestures = ['pointerup', 'click', 'keydown'];
  const wake = () => { if (on) ctx.resume(); };
  gestures.forEach((type) => addEventListener(type, wake, true));
  ctx.addEventListener('statechange', () => {
    if (ctx.state === 'running') gestures.forEach((type) => removeEventListener(type, wake, true));
  });

  return { get on() { return on; }, add: tone, pluck, toggle };
}
