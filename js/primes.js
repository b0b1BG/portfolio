import { ZEROS } from './zeta.js';
import { site, fitLayer, clamp, mix, smooth } from './site.js';
import { collapse } from './ink.js';

export const PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23];
const POWERS = { 4: '2²', 8: '2³', 9: '3²' };
const X0 = 1.6;
const X1 = 40;
const STEPS = 1200;

const grid = Float64Array.from({ length: STEPS + 1 }, (_, i) => X0 * (X1 / X0) ** (i / STEPS));
const waves = ZEROS.map((g) => Float64Array.from(grid, (x) => -Math.cos(g * Math.log(x))));

export const primeWave = (x, amps) => -ZEROS.reduce((s, g, i) => s + amps[i] * Math.cos(g * Math.log(x)), 0);

const ALL = ZEROS.map(() => 1);
export const summits = [...PRIMES, ...Object.keys(POWERS).map(Number)].sort((a, b) => a - b).map((p) => {
  let best = p;
  for (let x = p - 0.4; x <= p + 0.4; x += 0.01) if (primeWave(x, ALL) > primeWave(best, ALL)) best = x;
  return { p, x: best };
});

export function createPrimes(canvas) {
  let ctx; let w = 0; let h = 0; let rail = 0; let strip = 0;

  const across = (x) => (w < 700 ? Math.log(x / X0) / Math.log(X1 / X0) : (x - X0) / (X1 - X0));

  function trace(amps, x, y, warp) {
    ctx.beginPath();
    for (let i = 0; i <= STEPS; i++) {
      let s = 0;
      for (let k = 0; k < waves.length; k++) if (amps[k]) s += amps[k] * waves[k][i];
      let px = x(grid[i]); let py = y(s);
      if (warp) [px, py] = warp(px, py);
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.stroke();
  }

  return {
    resize(W, H, railW, stripH) {
      [w, h, rail, strip] = [W, H, railW, stripH];
      ctx = fitLayer(canvas, w, h);
    },

    strip(amps, alpha, tau, ox, oy) {
      ctx.clearRect(0, 0, w, h);
      if (alpha <= 0) return;
      const x = (v) => mix(rail + 4, w - 20, across(v));
      const y = (s) => h - strip * 0.4 - s * strip * 0.064;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = site.fg;
      ctx.lineWidth = 1.4;
      ctx.lineJoin = 'round';
      trace(amps, x, y, tau > 0 && ((a, b) => collapse(a, b, tau, ox, oy, Math.min(w, h))));
      ctx.globalAlpha = 1;
    },

    finale({ amps, point, widen, grow, alpha, ox, oy, floor }) {
      ctx.clearRect(0, 0, w, h);
      if (alpha <= 0) return;
      const left = rail + 8; const right = w - Math.min(48, w * 0.05);
      const room = h - floor;
      const unit = clamp((room - 100) / 13.2, 8, 52);
      const base = mix(oy, room - unit * 5.7, smooth(0, 1, widen));
      const x = (v) => mix(ox, mix(left, right, across(v)), widen);
      const y = (s) => base - s * unit * grow;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = site.fg;
      ctx.fillStyle = site.fg;

      if (amps.some((a) => a < 1)) {
        ctx.globalAlpha = alpha * 0.32 * grow;
        ctx.lineWidth = 1.2;
        trace(ALL, x, y);
      }
      if (widen > 0) {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.8;
        trace(amps, x, y);
      }
      if (point > 0) {
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(ox, base, point, 0, 2 * Math.PI);
        ctx.fill();
      }

      const labels = smooth(0.75, 1, grow);
      if (labels > 0) {
        const size = clamp(w / 58, 13, 22);
        ctx.textAlign = 'center';
        ctx.globalAlpha = alpha * labels;
        let last = [-99, 0];
        for (const { p, x: at } of summits) {
          const power = POWERS[p];
          ctx.fillStyle = power ? site.dim : site.fg;
          ctx.font = `${power ? size * 0.72 : size}px "JetBrains Mono", monospace`;
          const px = x(at); let py = y(primeWave(at, ALL)) - 12;
          if (px - last[0] < size * 1.25 && Math.abs(py - last[1]) < size) py = last[1] - size;
          ctx.fillText(power ?? p, px, py);
          last = [px, py];
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
