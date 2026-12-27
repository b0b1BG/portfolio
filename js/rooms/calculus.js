// Draw a curve and its area builds up underneath. The slope of the area is the
// height of the curve. The same tangent can ride the zeta curve.

import { zeta, velocity } from '../zeta.js';
import { site, stage, button, controls, slider, readout, exhibits, crosshair, dragging, loop, arrow, clamp, mix, count, reduced, hueColour, MONO } from '../site.js';

const N = 600;           // the drawn curve is N straight pieces
const PRESETS = {
  hill: (x) => 0.14 + 0.76 * Math.exp(-(((x - 0.42) / 0.19) ** 2)) - 0.34 * x,
  wave: (x) => 0.75 * Math.sin(x * 4 * Math.PI) * (1 - 0.4 * x),
  steps: (x) => [0.3, 0.85, -0.4, 0.55][Math.min(3, Math.floor(x * 4))],
};
const minus = (s) => s.replace('-', '−');

function drawing(root) {
  const f = new Float64Array(N + 1); const area = new Float64Array(N + 1);
  let x = 0.62; let bars = 12;

  const height = (u) => { const p = clamp(u) * N; const i = Math.min(N - 1, p | 0); return mix(f[i], f[i + 1], p - i); };
  const under = (u) => { const p = clamp(u) * N; const i = Math.min(N - 1, p | 0); const k = p - i; return area[i] + (k * (f[i] + mix(f[i], f[i + 1], k))) / 2 / N; };
  function settle() { for (let i = 1; i <= N; i++) area[i] = area[i - 1] + (f[i - 1] + f[i]) / 2 / N; update(); }
  function preset(name) { for (let i = 0; i <= N; i++) f[i] = PRESETS[name](i / N); settle(); }

  const top = stage(root, {
    grab: true, label: 'The curve you draw, with rectangles filling the area under it.',
    draw(ctx, w, h) {
      const Y = (v) => h / 2 - v * (h / 2 - 8);
      ctx.fillStyle = site.one;
      const n = bars;
      for (let i = 0; i < n && i / n < x; i++) {
        const u = i / n; const v = f[Math.round(u * N)];
        const right = Math.min(x, (i + 1) / n);
        ctx.globalAlpha = 0.62;
        ctx.fillRect(u * w, Math.min(Y(0), Y(v)), Math.max(0.5, (right - u) * w - (n < 90 ? 1 : 0)), Math.abs(Y(v) - Y(0)));
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = site.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();
      ctx.strokeStyle = site.fg; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      ctx.beginPath(); f.forEach((v, i) => ctx.lineTo((i / N) * w, Y(v))); ctx.stroke();
      // The height at x, as a line the tangent below has to match.
      ctx.strokeStyle = site.two;
      ctx.beginPath(); ctx.moveTo(x * w, Y(0)); ctx.lineTo(x * w, Y(height(x))); ctx.stroke();
      ctx.fillStyle = site.two;
      ctx.beginPath(); ctx.arc(x * w, Y(height(x)), 4, 0, 7); ctx.fill();
      ctx.font = `13px ${MONO}`; ctx.fillStyle = site.dim;
      ctx.fillText('draw here', 2, 13);
    },
  });
  top.canvas.classList.add('short');

  const bottom = stage(root, {
    grab: true, label: 'The area so far, with a tangent line at the place you have reached.',
    draw(ctx, w, h) {
      let reach = 0.12;
      for (const a of area) reach = Math.max(reach, Math.abs(a));
      let low = 0; for (const a of area) low = Math.min(low, a);
      const lift = low < -0.02 ? h / 2 : h - 14; const k = (low < -0.02 ? h / 2 - 12 : h - 34) / reach;
      const Y = (v) => lift - v * k;
      ctx.strokeStyle = site.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();
      const line = (to, alpha) => {
        ctx.globalAlpha = alpha; ctx.strokeStyle = site.fg; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= to * N; i++) ctx.lineTo((i / N) * w, Y(area[i]));
        ctx.stroke(); ctx.globalAlpha = 1;
      };
      line(1, 0.22); line(x, 1);
      const s = slope(); const px = x * w; const py = Y(under(x));
      const run = Math.min(w * 0.17, 0.5 * h / Math.max(0.001, Math.abs(s * k / w)));
      ctx.strokeStyle = site.two; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px - run, py + (run / w) * s * k); ctx.lineTo(px + run, py - (run / w) * s * k); ctx.stroke();
      ctx.fillStyle = site.two;
      ctx.beginPath(); ctx.arc(px, py, 4.5, 0, 7); ctx.fill();
      ctx.font = `13px ${MONO}`; ctx.fillStyle = site.dim;
      ctx.fillText('area so far', 2, 13);
    },
  });
  bottom.canvas.classList.add('short');

  /** Measured on the area curve itself, by looking a little to each side. */
  const slope = () => { const e = 1e-4; const a = clamp(x - e); const b = clamp(x + e); return (under(b) - under(a)) / (b - a); };

  // Drawing. A fast stroke skips pixels, so the gap is filled with a line.
  let pen = null;
  const put = (px, py) => {
    const i = Math.round(clamp(px / top.w) * N); const v = clamp((top.h / 2 - py) / (top.h / 2 - 8), -1, 1);
    const [j, u] = pen ?? [i, v];
    for (let k = Math.min(i, j); k <= Math.max(i, j); k++) f[k] = i === j ? v : mix(u, v, (k - j) / (i - j));
    pen = [i, v]; x = i / N; sweep.value = x;
    settle();
  };
  dragging(top, { start: (a, b) => { pen = null; put(a, b); }, move: put, end: () => { pen = null; } });
  crosshair(top, {
    step: 0.025, y: 0.5, what: 'Left and right move along it, up and down pull it up or down.',
    onmove(a, b) {
      const at = Math.round(a * N); const v = 1 - 2 * b;
      if (Math.abs(a - x) < 1e-6) for (let i = 0; i <= N; i++) f[i] = mix(f[i], v, Math.exp(-(((i - at) / N / 0.06) ** 2)));
      x = a; sweep.value = x; settle();
    },
  });
  const slide = (px) => { x = clamp(px / bottom.w); sweep.value = x; update(); };
  dragging(bottom, { start: slide, move: slide });
  top.canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) { x = clamp(e.offsetX / top.w); sweep.value = x; update(); } });

  const row = controls(root);
  const sweep = slider(row, { label: 'sweep to', min: 0, max: 1, step: 0.002, value: x, format: (v) => v.toFixed(2), oninput: (v) => { x = v; update(); } });
  slider(row, {
    label: 'rectangles', min: 0, max: 1, step: 0.01, value: Math.log(bars / 4) / Math.log(100), format: (v) => count(4 * 100 ** v),
    oninput: (v) => { bars = Math.round(4 * 100 ** v); update(); },
  });
  const row2 = controls(root);
  let from = 0;
  const run = loop((now) => { x = Math.min(1, (now - from) / 2600); sweep.value = x; update(); return x < 1; });
  button(row2, 'sweep across', () => { if (reduced.matches) { x = 1; sweep.value = 1; update(); } else { from = performance.now(); run.start(); } });
  for (const name of Object.keys(PRESETS)) button(row2, name, () => preset(name));
  const out = readout(root);

  function update() {
    const s = slope();
    let sum = 0;
    for (let i = 0; i < bars; i++) sum += f[Math.round((i / bars) * N)] / bars;
    out.textContent = minus(`Slope of the area: ${s.toFixed(3)}. `) + minus(`Height of your curve: ${height(x).toFixed(3)}. `)
      + `With ${bars} rectangles the whole area is off by ${Math.abs(sum - area[N]).toFixed(5)}.`;
    top.redraw(); bottom.redraw();
  }
  preset('hill');
}

function riding(root, { curve, invalidate }) {
  const TOP = 30; let t = 6;
  const path = Array.from({ length: TOP * 50 + 1 }, (_, i) => zeta(i / 50));
  const view = stage(root, {
    grab: true, label: 'The zeta curve up to t = 30 with an arrow showing its speed and direction.',
    draw(ctx, w, h) {
      const k = Math.min(w / 5.2, h / 4.4); const X = (re) => w / 2 + (re - 0.85) * k; const Y = (im) => h / 2 - im * k;
      ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
      for (let i = 0; i < path.length - 1; i += 4) {
        ctx.globalAlpha = i / 50 <= t ? 0.85 : 0.2;
        ctx.strokeStyle = hueColour(...path[i]);
        ctx.beginPath();
        for (let j = i; j <= Math.min(i + 4, path.length - 1); j++) ctx.lineTo(X(path[j][0]), Y(path[j][1]));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = site.dim; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X(0) - 6, Y(0)); ctx.lineTo(X(0) + 6, Y(0)); ctx.moveTo(X(0), Y(0) - 6); ctx.lineTo(X(0), Y(0) + 6); ctx.stroke();
      const [re, im] = zeta(t); const [vx, vy] = velocity(t);
      ctx.strokeStyle = ctx.fillStyle = site.fg; ctx.lineWidth = 2;
      arrow(ctx, X(re), Y(im), X(re + vx * 0.5), Y(im + vy * 0.5), 10);
      ctx.beginPath(); ctx.arc(X(re), Y(im), 4.5, 0, 7); ctx.fill();
    },
  });
  const row = controls(root);
  slider(row, { label: 't', min: 0, max: TOP, step: 0.01, value: t, format: (v) => v.toFixed(2), oninput: (v) => { t = v; update(); } });
  const out = readout(root);
  function update() {
    const [vx, vy] = velocity(t);
    const turn = (Math.atan2(vy, vx) * 180) / Math.PI;
    out.textContent = `Speed ${Math.hypot(vx, vy).toFixed(3)}, heading ${minus(turn.toFixed(0))}°. The same arrow now rides the large curve behind the rooms. Scroll on and it comes along.`;
    view.redraw();
  }
  update();
  return { open() { curve.tangent = true; invalidate(); } };
}

export default function mount(root, room) {
  return exhibits(root, 'Where to put the tangent', [
    ['tangent on your curve', (box) => { drawing(box); return { open() { room.curve.tangent = false; room.invalidate(); } }; }],
    ['tangent on the zeta curve', (box) => riding(box, room)],
  ]);
}
