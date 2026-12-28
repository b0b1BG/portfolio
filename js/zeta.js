const TERMS = 100;
const weight = new Float64Array(TERMS);
const log = new Float64Array(TERMS);
{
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

export function zeta(t) {
  let re = 0;
  let im = 0;
  for (let k = 0; k < TERMS; k++) {
    const a = t * log[k];
    re += weight[k] * Math.cos(a);
    im -= weight[k] * Math.sin(a);
  }
  const b = t * Math.LN2;
  const dr = Math.SQRT2 * Math.cos(b) - 1;
  const di = -Math.SQRT2 * Math.sin(b);
  const m = dr * dr + di * di;
  return [(re * dr + im * di) / m, (im * dr - re * di) / m];
}

export function velocity(t) {
  const e = 1e-4;
  const a = zeta(t - e); const b = zeta(t + e);
  return [(b[0] - a[0]) / (2 * e), (b[1] - a[1]) / (2 * e)];
}

const BERNOULLI = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600, 1 / 47900160, -691 / 1307674368000];
export function zetaAt(sigma, t) {
  const N = Math.ceil(t) + 12;
  let re = 0; let im = 0;
  for (let n = 1; n < N; n++) {
    const r = n ** -sigma; const a = t * Math.log(n);
    re += r * Math.cos(a); im -= r * Math.sin(a);
  }
  const r = N ** -sigma; const a = t * Math.log(N);
  const pr = r * Math.cos(a); const pi = -r * Math.sin(a);
  const m = (sigma - 1) ** 2 + t * t;
  re += (N * (pr * (sigma - 1) + pi * t)) / m + pr / 2;
  im += (N * (pi * (sigma - 1) - pr * t)) / m + pi / 2;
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

export const ZEROS = [
  14.134725141734693, 21.022039638771555, 25.010857580145688,
  30.424876125859513, 32.935061587739190, 37.586178158825671,
  40.918719012147495, 43.327073280914999, 48.005150881167160,
  49.773832477672302, 52.970321477714461, 56.446247697063395,
  59.347044002602353, 60.831778524609810, 65.112544048081607,
  67.079810529494174, 69.546401711173980,
];

export const END = 72.067157674481900;

export const T_MAX = END + 1.25;
