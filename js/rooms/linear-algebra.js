// Eigenvalue gaps of random matrices against gaps between zeros.

import { site, stage, button, choice, controls, readout, count, el, gauss } from '../site.js';

const SIZE = 40;
const BIN = 0.2;
const BINS = 16;

/** Eigenvalues of a real symmetric matrix: Householder, then implicit QL. */
export function eigenvalues(A) {
  const n = A.length;
  const a = A.map((r) => Float64Array.from(r));
  const d = new Float64Array(n); const e = new Float64Array(n);
  for (let k = 0; k < n - 2; k++) {
    let norm = 0;
    for (let i = k + 1; i < n; i++) norm += a[i][k] ** 2;
    norm = Math.sqrt(norm);
    if (!norm) continue;
    const v = new Float64Array(n);
    for (let i = k + 1; i < n; i++) v[i] = a[i][k];
    v[k + 1] += v[k + 1] >= 0 ? norm : -norm;
    let vv = 0;
    for (let i = k + 1; i < n; i++) vv += v[i] ** 2;
    const p = new Float64Array(n);
    let K = 0;
    for (let i = k; i < n; i++) {
      for (let j = k + 1; j < n; j++) p[i] += a[i][j] * v[j];
      p[i] *= 2 / vv;
      K += p[i] * v[i];
    }
    K /= vv;
    for (let i = k; i < n; i++) p[i] -= K * v[i];
    for (let i = k; i < n; i++) for (let j = k; j < n; j++) a[i][j] -= v[i] * p[j] + p[i] * v[j];
  }
  for (let i = 0; i < n; i++) { d[i] = a[i][i]; if (i < n - 1) e[i] = a[i + 1][i]; }
  for (let l = 0; l < n; l++) {
    for (let iter = 0; iter < 60; iter++) {
      let m = l;
      while (m < n - 1 && Math.abs(e[m]) > 1e-14 * (Math.abs(d[m]) + Math.abs(d[m + 1]))) m++;
      if (m === l) break;
      let g = (d[l + 1] - d[l]) / (2 * e[l]);
      let r = Math.hypot(g, 1);
      g = d[m] - d[l] + e[l] / (g + (g >= 0 ? r : -r));
      let s = 1; let c = 1; let p = 0; let i;
      for (i = m - 1; i >= l; i--) {
        const f = s * e[i]; const b = c * e[i];
        r = Math.hypot(f, g);
        e[i + 1] = r;
        if (r === 0) { d[i + 1] -= p; e[m] = 0; break; }
        s = f / r; c = g / r;
        g = d[i + 1] - p;
        r = (d[i] - g) * s + 2 * c * b;
        p = s * r;
        d[i + 1] = g + p;
        g = c * r - b;
      }
      if (r === 0 && i >= l) continue;
      d[l] -= p; e[l] = g; e[m] = 0;
    }
  }
  return d.sort();
}

/** Gaps between the zeros up to `top`, each divided by the local average. */
export function zeroGaps(top) {
  const theta = (t) => (t / 2) * Math.log(t / (2 * Math.PI)) - t / 2 - Math.PI / 8 + 1 / (48 * t);
  // Riemann–Siegel: a real function with the same zeros, cheap at any height.
  const Z = (t) => {
    const a = Math.sqrt(t / (2 * Math.PI)); const m = Math.floor(a); const p = a - m;
    let s = 0;
    for (let k = 1; k <= m; k++) s += Math.cos(theta(t) - t * Math.log(k)) / Math.sqrt(k);
    const edge = Math.cos(2 * Math.PI * (p * p - p - 1 / 16)) / Math.cos(2 * Math.PI * p);
    return 2 * s + (m % 2 ? 1 : -1) * edge / Math.sqrt(a);
  };
  const gaps = [];
  let before = null; let z0 = Z(10);
  for (let t = 10.03; t < top; t += 0.03) {
    const z1 = Z(t);
    if (z0 * z1 < 0) {
      const at = theta(t - 0.03 * (z1 / (z1 - z0))) / Math.PI;
      if (before != null) gaps.push(at - before);
      before = at;
    }
    z0 = z1;
  }
  return gaps;
}

function histogram(gaps) {
  const bins = new Float64Array(BINS);
  for (const g of gaps) if (g < BIN * BINS) bins[Math.floor(g / BIN)] += 1 / (BIN * gaps.length);
  return bins;
}

export default function mount(root) {
  let hermitian = false;
  let gaps = []; let matrix = null; let rolls = 0; let zeros = null; let hover = -1;
  root.append(el('h3', {}, 'Gaps, in units of the average gap'));

  const chart = stage(root, {
    label: 'Histogram of eigenvalue gaps with the gaps between zeta zeros drawn over it.',
    draw(ctx, w, h) {
      zeros ??= zeroGaps(1500);
      const foot = 22; const H = h - foot - 8; const W = w;
      const top = 1.15;
      const X = (g) => (g / (BIN * BINS)) * W; const Y = (v) => 8 + H - (Math.min(v, top) / top) * H;
      const bars = histogram(gaps); const line = histogram(zeros);
      ctx.fillStyle = site.one;
      bars.forEach((v, i) => {
        ctx.globalAlpha = hover < 0 || hover === i ? 1 : 0.55;
        ctx.fillRect(X(i * BIN) + 1, Y(v), W / BINS - 2, Y(0) - Y(v));
      });
      ctx.globalAlpha = 1;
      // Independent points would follow e^{-x} and pile up at zero.
      ctx.strokeStyle = site.dim;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      for (let g = 0; g <= BIN * BINS; g += 0.05) ctx.lineTo(X(g), Y(Math.exp(-g)));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = site.two;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      line.forEach((v, i) => ctx.lineTo(X((i + 0.5) * BIN), Y(v)));
      ctx.stroke();
      ctx.strokeStyle = site.line;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, Y(0) + 0.5); ctx.lineTo(W, Y(0) + 0.5); ctx.stroke();
      ctx.fillStyle = site.dim;
      ctx.font = '12px "JetBrains Mono", monospace';
      for (const g of [0, 1, 2, 3]) { ctx.textAlign = g ? 'center' : 'left'; ctx.fillText(g, X(g), h - 5); }
      ctx.textAlign = 'left';
      if (matrix) {
        const s = Math.min(96, w * 0.28); const c = s / SIZE;
        for (let i = 0; i < SIZE; i++) for (let j = 0; j < SIZE; j++) {
          ctx.globalAlpha = Math.min(1, Math.abs(matrix[i][j]) / 2.2);
          ctx.fillStyle = site.fg;
          ctx.fillRect(w - s + j * c, 8 + i * c, c, c);
        }
        ctx.globalAlpha = 1;
      }
    },
  });
  chart.canvas.addEventListener('pointermove', (e) => {
    const i = Math.floor((e.offsetX / chart.w) * BINS);
    if (i !== hover) { hover = i; tell(); chart.redraw(); }
  });
  chart.canvas.addEventListener('pointerleave', () => { hover = -1; tell(); chart.redraw(); });

  function roll(times) {
    for (let k = 0; k < times; k++) {
      const n = SIZE;
      const A = Array.from({ length: n }, () => new Float64Array(n));
      const scale = hermitian ? Math.SQRT1_2 : 1;
      for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) A[i][j] = A[j][i] = i === j ? gauss() * (hermitian ? 1 : Math.SQRT2) : gauss() * scale;
      let ev;
      if (hermitian) {
        // A + iB has the eigenvalues of the real matrix (A −B; B A), twice each.
        const M = Array.from({ length: 2 * n }, () => new Float64Array(2 * n));
        for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
          const b = i === j ? 0 : gauss() * scale;
          M[i][j] = M[j][i] = M[n + i][n + j] = M[n + j][n + i] = A[i][j];
          M[n + i][j] = M[j][n + i] = b; M[n + j][i] = M[i][n + j] = -b;
        }
        ev = eigenvalues(M).filter((_, i) => i % 2 === 0);
      } else ev = eigenvalues(A);
      // Wigner's semicircle gives the average spacing at each place.
      for (let i = n >> 2; i < (3 * n) >> 2; i++) {
        const mid = (ev[i] + ev[i + 1]) / 2;
        gaps.push((ev[i + 1] - ev[i]) * Math.sqrt(Math.max(0, 4 * n - mid * mid)) / (2 * Math.PI));
      }
      matrix = A; rolls++;
    }
    tell(); chart.redraw();
  }
  const legend = el('p', { class: 'readout' });
  const key = (cls, colour, text) => { const s = el('span', { class: cls, style: `--c:${colour};margin-right:1.2em;display:inline-block` }, text); legend.append(s); };
  key('key', 'var(--one)', 'eigenvalues'); key('key', 'var(--two)', 'zeros'); key('key dash', 'var(--dim)', 'no repulsion');
  root.append(legend);
  const row = controls(root);
  choice(row, 'Kind of matrix', ['symmetric', 'Hermitian'], (i) => { hermitian = !!i; gaps = []; rolls = 0; roll(20); });
  button(row, 'roll one', () => roll(1));
  button(row, 'roll 100', () => roll(100));
  const out = readout(root);
  function tell() {
    if (hover >= 0 && hover < BINS) {
      const f = (x) => `${(100 * BIN * x[hover]).toFixed(1)}%`;
      out.textContent = `Gaps of ${(hover * BIN).toFixed(1)} to ${((hover + 1) * BIN).toFixed(1)}: eigenvalues ${f(histogram(gaps))}, zeros ${f(histogram(zeros))}`;
    } else out.textContent = `${count(rolls)} ${rolls === 1 ? 'matrix' : 'matrices'} of ${SIZE} × ${SIZE}, ${count(gaps.length)} gaps`;
  }
  roll(20);
}
