// Partial sums of Σ n^{-s} and Σ (−1)^{n+1} n^{-s} at the height of this room.

import { site, stage, button, choice, slider, controls, readout, count } from '../site.js';

const MAX = 100000;

export default function mount(root, { gamma }) {
  let alternating = false;
  let n = 40;
  let eps = 0.2;
  let sums = null;

  /** Both sequences of running totals, computed once. */
  function partial() {
    if (sums) return sums[+alternating];
    sums = [0, 1].map((alt) => {
      const x = new Float64Array(MAX + 1); const y = new Float64Array(MAX + 1);
      for (let k = 1; k <= MAX; k++) {
        const r = (alt && k % 2 === 0 ? -1 : 1) / Math.sqrt(k); const a = -gamma * Math.log(k);
        x[k] = x[k - 1] + r * Math.cos(a); y[k] = y[k - 1] + r * Math.sin(a);
      }
      return { x, y };
    });
    return sums[+alternating];
  }

  /** First term after which no running total leaves the disc of radius ε. */
  function threshold() {
    const { x, y } = partial();
    let k = MAX;
    while (k > 0 && Math.hypot(x[k], y[k]) < eps) k--;
    return k + 1;
  }

  const plot = stage(root, {
    label: 'Running totals of the series, plotted in the complex plane around zero.',
    draw(ctx, w, h) {
      const { x, y } = partial();
      let reach = 1.2;
      if (alternating) reach = Math.min(1.5, eps * 3.2);
      else for (let k = 1; k <= n; k += Math.max(1, n >> 9)) reach = Math.max(reach, 1.12 * Math.hypot(x[k], y[k]));
      if (!alternating) reach = Math.max(reach, 1.12 * Math.hypot(x[n], y[n]));
      const k0 = Math.min(w, h) / 2 / reach;
      const X = (v) => w / 2 + v * k0; const Y = (v) => h / 2 - v * k0;

      if (alternating) {
        ctx.strokeStyle = site.two;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(X(0), Y(0), eps * k0, 0, 2 * Math.PI);
        ctx.stroke();
      }
      const from = Math.max(1, n - 3000);
      if (n <= 600 || !alternating) {
        ctx.strokeStyle = site.fg;
        ctx.globalAlpha = n > 200 ? 0.45 : 0.6;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X(x[1]), Y(y[1]));
        const step = Math.max(1, Math.floor(n / 6000));
        for (let k = 1 + step; k <= n; k += step) ctx.lineTo(X(x[k]), Y(y[k]));
        ctx.lineTo(X(x[n]), Y(y[n]));
        ctx.stroke();
      }
      ctx.fillStyle = site.fg;
      const r = n < 80 ? 2.6 : n < 800 ? 1.8 : 1;
      ctx.globalAlpha = 0.85;
      for (let k = from; k <= n; k++) ctx.fillRect(X(x[k]) - r, Y(y[k]) - r, 2 * r, 2 * r);
      ctx.globalAlpha = 1;

      // The latest total.
      ctx.beginPath();
      ctx.arc(X(x[n]), Y(y[n]), 5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = site.dim;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 7, h / 2); ctx.lineTo(w / 2 + 7, h / 2);
      ctx.moveTo(w / 2, h / 2 - 7); ctx.lineTo(w / 2, h / 2 + 7);
      ctx.stroke();
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.fillStyle = site.dim;
      ctx.fillText('0', w / 2 + 9, h / 2 + 17);
      if (alternating) { ctx.textAlign = 'center'; ctx.fillText(`ε = ${eps}`, w / 2, h / 2 - eps * k0 - 8); ctx.textAlign = 'left'; }
    },
  });

  const row = controls(root);
  choice(row, 'Series', ['all plus signs', 'alternating signs'], (i) => {
    alternating = !!i;
    epsRow.hidden = !alternating;
    epsRow.style.display = alternating ? '' : 'none';
    update();
  });
  const more = (k) => { n = Math.min(MAX, n + k); terms.value = Math.log(n) / Math.log(MAX); update(); };
  button(row, '+1', () => more(1));
  button(row, '+10', () => more(10));
  button(row, '+100', () => more(100));
  const row2 = controls(root);
  const terms = slider(row2, {
    label: 'terms', min: 0, max: 1, step: 0.001, value: Math.log(n) / Math.log(MAX),
    format: () => count(n),
    oninput: (v) => { n = Math.max(1, Math.round(MAX ** v)); terms.input.nextSibling.textContent = count(n); update(); },
  });
  const epsRow = controls(root);
  epsRow.style.display = 'none';
  const EPS = [1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.0025];
  slider(epsRow, { label: 'ε', min: 0, max: EPS.length - 1, value: 2, format: (i) => EPS[i], oninput: (i) => { eps = EPS[i]; update(); } });
  button(epsRow, 'add that many terms', () => { n = Math.min(MAX, threshold() + 40); more(0); });
  const out = readout(root);

  function update() {
    const { x, y } = partial();
    const now = Math.hypot(x[n], y[n]);
    if (!alternating) {
      out.textContent = `After ${count(n)} terms the total is ${now.toFixed(2)} away from zero. `
        + (n < 40 ? 'It wanders.' : `It circles outward, about √n ÷ ${gamma.toFixed(1)}, and never comes back.`);
    } else {
      const N = threshold();
      out.textContent = `From term ${count(N)} on, every total is within ${eps} of the limit. `
        + (n >= N ? 'You are past it.' : `You are at term ${count(n)}.`);
    }
    plot.redraw();
  }
  update();
}
