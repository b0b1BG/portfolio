// A line through points, with every error drawn as a real square, and the same
// line handed some data about primes.

import { site, stage, button, choice, controls, slider, readout, exhibits, grips, loop, count, MONO, el } from '../site.js';

const N = 9;
const START = [[0.08, 0.2], [0.17, 0.34], [0.27, 0.25], [0.38, 0.45], [0.5, 0.42], [0.6, 0.6], [0.71, 0.55], [0.82, 0.74], [0.92, 0.7]];

/** Least squares with one weight per point: [slope, intercept]. */
export function fit(points, weights) {
  let s = 0; let sx = 0; let sy = 0;
  points.forEach(([x, y], i) => { const w = weights ? weights[i] : 1; s += w; sx += w * x; sy += w * y; });
  const mx = sx / s; const my = sy / s; let a = 0; let b = 0;
  points.forEach(([x, y], i) => { const w = weights ? weights[i] : 1; a += w * (x - mx) * (y - my); b += w * (x - mx) ** 2; });
  const m = b > 1e-12 ? a / b : 0;
  return [m, my - m * mx];
}

function dragging(root, { loss, isOpen }, isNow) {
  let points = START.map((p) => [...p]); let line = [0, 0.15]; let absolute = false;
  const off = (p) => p[1] - line[0] * p[0] - line[1];
  const total = () => points.reduce((s, p) => s + (absolute ? Math.abs(off(p)) : off(p) ** 2), 0);

  const view = stage(root, {
    label: 'Points, a line through them, and the error of each point.',
    draw(ctx, w, h) {
      const X = (x) => x * w; const Y = (y) => h - y * h;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
      for (const p of points) {
        const e = off(p) * h; const x = X(p[0]); const y = Y(p[1]);
        if (absolute) {
          ctx.strokeStyle = site.one; ctx.lineWidth = 3; ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + e); ctx.stroke();
        } else {
          // Grow the square away from the line's slope, so it rarely covers it.
          const side = Math.abs(e); const left = line[0] * e > 0 ? x - side : x;
          ctx.fillStyle = ctx.strokeStyle = site.one;
          ctx.globalAlpha = 0.24; ctx.fillRect(left, Math.min(y, y + e), side, side);
          ctx.globalAlpha = 0.9; ctx.lineWidth = 1; ctx.strokeRect(left, Math.min(y, y + e), side, side);
        }
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = site.two; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(0, Y(line[1])); ctx.lineTo(w, Y(line[0] + line[1])); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = site.fg;
      for (const p of points) { ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 5.5, 0, 7); ctx.fill(); }
      hold.place();
    },
  });
  const hold = grips(view, {
    count: N, label: (i) => `Point ${i + 1}`,
    at: (i) => [points[i][0] * view.w, (1 - points[i][1]) * view.h],
    move(i, x, y) { points[i] = [x / view.w, 1 - y / view.h]; wake(); },
  });

  // The line walks a fifth of the way to the best one each frame. For plain
  // distances, points far from the line are weighted down and it is solved again.
  let calm = 0;
  const train = loop(() => {
    const goal = fit(points, absolute ? points.map((p) => 1 / Math.max(Math.abs(off(p)), 1e-4)) : null);
    const d = Math.abs(goal[0] - line[0]) + Math.abs(goal[1] - line[1]);
    line = [line[0] + 0.2 * (goal[0] - line[0]), line[1] + 0.2 * (goal[1] - line[1])];
    loss.push(total());
    calm = d < 1e-4 ? calm + 1 : 0;
    view.now(); say();
    return calm < 3 && isOpen() && isNow();
  });
  const wake = () => { calm = 0; view.redraw(); train.start(); };

  const row = controls(root);
  choice(row, 'What to make small', ['squared error', 'absolute error'], (i) => { absolute = !!i; loss.clear(); wake(); });
  button(row, 'throw one far away', () => { points[N - 1] = [0.95, 0.04]; wake(); });
  button(row, 'put them back', () => { points = START.map((p) => [...p]); wake(); });
  const out = readout(root);
  function say() {
    out.textContent = (absolute ? `Total distance ${total().toFixed(3)}` : `Total area ${total().toFixed(4)}`) + `, in units of the picture’s height. Slope ${line[0].toFixed(2).replace('-', '−')}.`;
  }
  say();
  return { open: wake };
}

// ---- primes -----------------------------------------------------------------

const MOST = 1e6;
let pi = null;
/** How many primes there are up to x, for every x. */
function primeCount() {
  if (pi) return pi;
  const cut = new Uint8Array(MOST + 1); pi = new Uint32Array(MOST + 1);
  for (let p = 2; p * p <= MOST; p++) if (!cut[p]) for (let m = p * p; m <= MOST; m += p) cut[m] = 1;
  for (let i = 2; i <= MOST; i++) pi[i] = pi[i - 1] + (cut[i] ? 0 : 1);
  return pi;
}

function reveal(root, { loss, isOpen }, isNow) {
  const LOW = 1000; let high = 1e5; let points = []; let line = [0, 9]; let hover = null;
  function gather() {
    const pi = primeCount();
    points = Array.from({ length: 100 }, (_, i) => { const x = Math.round(LOW + ((high - LOW) * i) / 99); return [Math.log(x), x / pi[x], x]; });
  }
  const view = stage(root, {
    label: 'Across, the natural logarithm of x. Up, x divided by the number of primes up to x. The points lie almost on a straight line.',
    draw(ctx, w, h) {
      const x0 = Math.log(LOW) - 0.15; const x1 = Math.log(MOST) + 0.1; const y0 = 5.4; const y1 = 13.2;
      const X = (x) => 34 + ((x - x0) / (x1 - x0)) * (w - 40); const Y = (y) => h - 26 - ((y - y0) / (y1 - y0)) * (h - 34);
      ctx.font = `12px ${MONO}`; ctx.fillStyle = site.dim; ctx.strokeStyle = site.line; ctx.lineWidth = 1;
      ctx.textAlign = 'center';
      for (const [v, name] of [[1e3, '1,000'], [1e4, '10,000'], [1e5, '100,000'], [1e6, '1,000,000']]) {
        const x = X(Math.log(v)); ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, h - 22); ctx.stroke();
        ctx.textAlign = v === 1e6 ? 'right' : v === 1e3 ? 'left' : 'center'; ctx.fillText(name, v === 1e6 ? w : x, h - 7);
      }
      ctx.textAlign = 'right'; for (const v of [6, 8, 10, 12]) ctx.fillText(v, 26, Y(v) + 4);
      ctx.textAlign = 'left';
      ctx.fillStyle = site.fg;
      for (const p of points) { ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 3, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1; ctx.strokeStyle = site.two; ctx.lineWidth = 2;
      ctx.beginPath(); for (const x of [x0, x1]) ctx.lineTo(X(x), Y(line[0] * x + line[1])); ctx.stroke();
      if (hover) { ctx.strokeStyle = site.fg; ctx.beginPath(); ctx.arc(X(hover[0]), Y(hover[1]), 7, 0, 7); ctx.stroke(); }
    },
  });
  view.canvas.addEventListener('pointermove', (e) => {
    const x0 = Math.log(LOW) - 0.15; const x1 = Math.log(MOST) + 0.1; const x = x0 + ((e.offsetX - 34) / (view.w - 40)) * (x1 - x0);
    hover = points.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)); say(); view.redraw();
  });
  view.canvas.addEventListener('pointerleave', () => { hover = null; say(); view.redraw(); });
  const error = () => points.reduce((s, p) => s + (p[1] - line[0] * p[0] - line[1]) ** 2, 0) / points.length;
  const train = loop(() => {
    const goal = fit(points);
    line = line.map((v, i) => v + 0.12 * (goal[i] - v));
    if (Math.abs(goal[0] - line[0]) < 2e-5) line = goal;
    loss.push(error()); view.now(); say();
    return line !== goal && isOpen() && isNow();
  });
  const row = controls(root);
  slider(row, {
    label: 'x from 1,000 to', min: 4, max: 6, step: 0.05, value: 5, format: (v) => count(+(10 ** v).toPrecision(2)),
    oninput: (v) => { high = Math.round(+(10 ** v).toPrecision(2)); gather(); train.start(); },
  });
  const out = readout(root);
  root.append(el('p', { class: 'note' }, 'The prime number theorem says that x divided by its count of primes grows like ln x, so the slope heads to 1. It gets there slowly, and not in a straight line.'));
  function say() {
    out.textContent = hover ? `Up to ${count(hover[2])} there are ${count(pi[hover[2]])} primes. One number in ${hover[1].toFixed(2)} is prime, and ln x is ${hover[0].toFixed(2)}.`
      : `The line’s slope is ${line[0].toFixed(3)}.`;
  }
  gather(); say();
  return { open() { train.start(); } };
}

export default function mount(root, room) {
  return exhibits(root, 'Exhibits', [
    ['errors as squares', (box, isNow) => dragging(box, room, isNow)],
    ['now with primes', (box, isNow) => reveal(box, room, isNow)],
  ], () => room.loss.clear());
}
