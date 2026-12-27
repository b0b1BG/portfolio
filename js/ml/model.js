// The language model: 60 characters, 32 numbers each, one attention head, one
// hidden layer of 64. 13,212 parameters in one flat array, so a checkpoint is
// that array written to a file.
//
//   x = letter + position
//   x = x + attention(norm x)
//   x = x + hidden(norm x)
//   guess = softmax(norm x · out + bias)

import { mul, mulTA, mulBT, norm, normBack, softmax } from './tensor.js';

export const CHARS = " .,'?!:-abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const VOCAB = CHARS.length;   // 60
export const REACH = 32;             // characters it can read
export const DIM = 32;
export const HIDDEN = 64;

const SHAPES = {
  letter: [VOCAB, DIM], place: [REACH, DIM],
  query: [DIM, DIM], key: [DIM, DIM], value: [DIM, DIM], join: [DIM, DIM],
  up: [DIM, HIDDEN], upBias: [1, HIDDEN], down: [HIDDEN, DIM], downBias: [1, DIM],
  out: [DIM, VOCAB], outBias: [1, VOCAB],
};
export const SIZE = Object.values(SHAPES).reduce((s, [a, b]) => s + a * b, 0);

/** Named windows onto one flat array. */
export function views(flat) {
  const p = {}; let at = 0;
  for (const [name, [a, b]] of Object.entries(SHAPES)) { p[name] = flat.subarray(at, at + a * b); at += a * b; }
  return p;
}

export const encode = (text) => [...text].map((c) => CHARS.indexOf(c)).filter((i) => i >= 0);

export function createModel(flat = new Float32Array(SIZE)) {
  const A = flat.constructor;
  const p = views(flat);
  const T = REACH; const D = DIM; const H = HIDDEN; const V = VOCAB;
  const make = (n) => new A(n);
  // Every value on the way up, kept for the way back.
  const x0 = make(T * D); const x1 = make(T * D); const x2 = make(T * D);
  const n0 = make(T * D); const n1 = make(T * D); const n2 = make(T * D);
  const r0 = make(T); const r1 = make(T); const r2 = make(T);
  const q = make(T * D); const k = make(T * D); const v = make(T * D); const mixed = make(T * D);
  const score = make(T * T); const weight = make(T * T);
  const u = make(T * H); const logit = make(T * V); const prob = make(T * V);
  const scale = 1 / Math.sqrt(D);
  let ids = []; let n = 0;

  /** Read up to 32 characters. `ahead` lifts the rule against looking ahead. */
  function forward(input, ahead = false) {
    ids = input; n = ids.length;
    for (let i = 0; i < n; i++) for (let d = 0; d < D; d++) x0[i * D + d] = p.letter[ids[i] * D + d] + p.place[i * D + d];
    norm(n0, r0, x0, n, D);
    for (const a of [q, k, v, mixed, score, u, logit]) a.fill(0);
    mul(q, n0, p.query, n, D, D); mul(k, n0, p.key, n, D, D); mul(v, n0, p.value, n, D, D);
    mulBT(score, q, k, n, D, n);
    for (let i = 0; i < n * n; i++) score[i] *= scale;
    softmax(weight, score, n, n, ahead ? undefined : (i) => i + 1);
    mul(mixed, weight, v, n, n, D);
    x1.set(x0); mul(x1, mixed, p.join, n, D, D);
    norm(n1, r1, x1, n, D);
    mul(u, n1, p.up, n, D, H);
    for (let i = 0; i < n; i++) for (let h = 0; h < H; h++) { const j = i * H + h; u[j] = Math.max(0, u[j] + p.upBias[h]); }
    x2.set(x1); mul(x2, u, p.down, n, H, D);
    for (let i = 0; i < n; i++) for (let d = 0; d < D; d++) x2[i * D + d] += p.downBias[d];
    norm(n2, r2, x2, n, D);
    mul(logit, n2, p.out, n, D, V);
    for (let i = 0; i < n; i++) for (let c = 0; c < V; c++) logit[i * V + c] += p.outBias[c];
    return { logit, weight, n };
  }

  const dl = make(T * V); const dn = make(T * D); const dx = make(T * D); const du = make(T * H);
  const dm = make(T * D); const dw = make(T * T); const ds = make(T * T);
  const dq = make(T * D); const dk = make(T * D); const dv = make(T * D);

  /** Loss against the true next characters. Adds the gradient, divided by `share`, to g. */
  function backward(targets, g, share = 1) {
    softmax(prob, logit, n, V);
    let loss = 0;
    const s = 1 / (n * share);
    for (let i = 0; i < n; i++) {
      loss -= Math.log(Math.max(prob[i * V + targets[i]], 1e-30));
      for (let c = 0; c < V; c++) { const j = i * V + c; dl[j] = (prob[j] - (c === targets[i] ? 1 : 0)) * s; g.outBias[c] += dl[j]; }
    }
    for (const a of [dn, dx, du, dm, dw, dq, dk, dv]) a.fill(0);
    mulTA(g.out, n2, dl, n, D, V); mulBT(dn, dl, p.out, n, V, D);
    normBack(dx, dn, n2, r2, n, D);
    // Through the hidden layer. dx also flows straight past it.
    for (let i = 0; i < n; i++) for (let d = 0; d < D; d++) g.downBias[d] += dx[i * D + d];
    mulTA(g.down, u, dx, n, H, D); mulBT(du, dx, p.down, n, D, H);
    for (let i = 0; i < n; i++) for (let h = 0; h < H; h++) { const j = i * H + h; if (u[j] <= 0) du[j] = 0; else g.upBias[h] += du[j]; }
    mulTA(g.up, n1, du, n, D, H);
    dn.fill(0); mulBT(dn, du, p.up, n, H, D);
    normBack(dx, dn, n1, r1, n, D);
    // Through attention.
    mulTA(g.join, mixed, dx, n, D, D); mulBT(dm, dx, p.join, n, D, D);
    mulTA(dv, weight, dm, n, n, D); mulBT(dw, dm, v, n, D, n);
    for (let i = 0; i < n; i++) {
      let t = 0;
      for (let j = 0; j <= i; j++) t += dw[i * n + j] * weight[i * n + j];
      for (let j = 0; j < n; j++) ds[i * n + j] = j <= i ? weight[i * n + j] * (dw[i * n + j] - t) * scale : 0;
    }
    mul(dq, ds, k, n, n, D); mulTA(dk, ds, q, n, n, D);
    mulTA(g.query, n0, dq, n, D, D); mulTA(g.key, n0, dk, n, D, D); mulTA(g.value, n0, dv, n, D, D);
    dn.fill(0);
    mulBT(dn, dq, p.query, n, D, D); mulBT(dn, dk, p.key, n, D, D); mulBT(dn, dv, p.value, n, D, D);
    normBack(dx, dn, n0, r0, n, D);
    for (let i = 0; i < n; i++) for (let d = 0; d < D; d++) {
      g.letter[ids[i] * D + d] += dx[i * D + d]; g.place[i * D + d] += dx[i * D + d];
    }
    return loss / n;
  }

  return { flat, p, forward, backward };
}

/** Chances for the next character, from the last row of a forward pass. */
export function chances({ logit, n }, temperature = 1) {
  const out = new Float64Array(VOCAB); const row = (n - 1) * VOCAB;
  const x = Float64Array.from({ length: VOCAB }, (_, c) => logit[row + c] / Math.max(temperature, 0.01));
  softmax(out, x, 1, VOCAB);
  return out;
}

export function sample(p, random = Math.random) {
  let r = random();
  for (let c = 0; c < p.length; c++) { r -= p[c]; if (r <= 0) return c; }
  return p.indexOf(Math.max(...p));
}
