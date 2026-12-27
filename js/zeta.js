// ζ(½ + it) by Borwein's accelerated alternating series, plus the zeros.
//
//   ζ(s) = −1 / (d_n (1 − 2^{1−s})) · Σ_{k<n} (−1)^k (d_k − d_n) / (k+1)^s
//
// The truncation error grows like e^{πt/2}. With 60 terms it is 10⁻⁷ at t = 70.
// With 100 terms it stays below 10⁻¹² all the way to t = 100.

const TERMS = 100;
const weight = new Float64Array(TERMS);
const log = new Float64Array(TERMS);
{
  // d_k = n Σ_{i≤k} (n+i−1)! 4^i / ((n−i)! (2i)!), built term by term.
  const n = TERMS;
  const d = new Float64Array(n + 1);
  let term = 1 / n;
  let sum = term;
  d[0] = n * sum;
  for (let i = 1; i <= n; i++) {
    term *= (4 * (n + i - 1) * (n - i + 1)) / ((2 * i) * (2 * i - 1));
    sum += term;
    d[i] = n * sum;
  }
  for (let k = 0; k < n; k++) {
    const c = (d[k] - d[n]) / d[n];
    weight[k] = (k & 1 ? -c : c) / Math.sqrt(k + 1);
    log[k] = Math.log(k + 1);
  }
}

/** ζ(½ + it) as [re, im]. */
export function zeta(t) {
  let re = 0;
  let im = 0;
  for (let k = 0; k < TERMS; k++) {
    const a = t * log[k];
    re += weight[k] * Math.cos(a);
    im -= weight[k] * Math.sin(a);
  }
  // Divide by −(1 − 2^{1−s}) with 2^{1−s} = √2 · e^{−it ln 2}.
  const b = t * Math.LN2;
  const dr = Math.SQRT2 * Math.cos(b) - 1;
  const di = -Math.SQRT2 * Math.sin(b);
  const m = dr * dr + di * di;
  return [(re * dr + im * di) / m, (im * dr - re * di) / m];
}

/** How fast and which way ζ(½ + it) moves as t grows, as [re, im]. */
export function velocity(t) {
  const e = 1e-4;
  const a = zeta(t - e); const b = zeta(t + e);
  return [(b[0] - a[0]) / (2 * e), (b[1] - a[1]) / (2 * e)];
}

/**
 * ζ(σ + it) anywhere with t > 0, by Euler–Maclaurin summation. The series above
 * divides by zero at some points of σ = 1, and the lasso has to walk there.
 */
const BERNOULLI = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600, 1 / 47900160, -691 / 1307674368000];
export function zetaAt(sigma, t) {
  const N = Math.ceil(t) + 12;
  let re = 0; let im = 0;
  for (let n = 1; n < N; n++) {
    const r = n ** -sigma; const a = t * Math.log(n);
    re += r * Math.cos(a); im -= r * Math.sin(a);
  }
  // p = N^{−s}
  const r = N ** -sigma; const a = t * Math.log(N);
  const pr = r * Math.cos(a); const pi = -r * Math.sin(a);
  // N^{1−s} / (s − 1) + N^{−s} / 2
  const m = (sigma - 1) ** 2 + t * t;
  re += (N * (pr * (sigma - 1) + pi * t)) / m + pr / 2;
  im += (N * (pi * (sigma - 1) - pr * t)) / m + pi / 2;
  // Σ B_{2k}/(2k)! · s(s+1)…(s+2k−2) · N^{−s−2k+1}
  let cr = (pr * sigma - pi * t) / N; let ci = (pr * t + pi * sigma) / N;
  BERNOULLI.forEach((b, k) => {
    re += b * cr; im += b * ci;
    for (const j of [2 * k + 1, 2 * k + 2]) {
      const x = sigma + j;
      [cr, ci] = [(cr * x - ci * t) / N, (cr * t + ci * x) / N];
    }
  });
  return [re, im];
}

/** The fifteen zeros that hold a room. */
export const ZEROS = [
  14.134725141734693, 21.022039638771555, 25.010857580145688,
  30.424876125859513, 32.935061587739190, 37.586178158825671,
  40.918719012147495, 43.327073280914999, 48.005150881167160,
  49.773832477672302, 52.970321477714461, 56.446247697063395,
  59.347044002602353, 60.831778524609810, 65.112544048081607,
];

/** The sixteenth zero. The ending collapses exactly here. */
export const END = 67.079810529494174;

/** The curve is drawn up to here. */
export const T_MAX = 100;

// Riemann and Siegel: turn ζ(½ + it) by a known angle and it becomes a real
// function, so a zero is a change of sign.
function turned(t) {
  const theta = (t / 2) * Math.log(t / (2 * Math.PI)) - t / 2 - Math.PI / 8 + 1 / (48 * t) + 7 / (5760 * t ** 3);
  const [re, im] = zeta(t);
  return re * Math.cos(theta) - im * Math.sin(theta);
}

const beyond = [];
let looked = END + 0.2;
/** The zeros past the ending, found as somebody gets near them. */
export function zerosBeyond(limit) {
  const STEP = 0.05;
  while (looked + STEP <= Math.min(limit, T_MAX)) {
    let a = looked; let b = looked + STEP;
    const sign = turned(a) > 0;
    if (sign !== turned(b) > 0) {
      for (let i = 0; i < 45; i++) { const m = (a + b) / 2; if (turned(m) > 0 === sign) a = m; else b = m; }
      beyond.push((a + b) / 2);
    }
    looked += STEP;
  }
  return beyond;
}
