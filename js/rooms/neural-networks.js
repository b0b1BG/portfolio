// A 1 → 32 → 32 → 2 network with tanh, trained here by Adam to predict ζ(½ + it)
// from t. No library: forward and backward passes are written out below.

import { zeta } from '../zeta.js';
import { site, stage, button, slider, controls, readout, exhibits, count, el, gauss, loop, clamp, mix, reduced, MONO } from '../site.js';

const T0 = 49; const T1 = 62;
const LIMIT = 3000;
const minus = (s) => s.replace('-', '−');

/**
 * `width` neurons in each hidden layer, reading t between `from` and `to`.
 * `spread` is how sharp the first layer starts out.
 */
export function createNet({ width: H = 32, from = T0, to = T1, spread = 9 } = {}) {
  const sizes = [H, H, H * H, H, 2 * H, 2];   // W1 b1 W2 b2 W3 b3
  const P = sizes.map((n) => new Float64Array(n));
  const G = sizes.map((n) => new Float64Array(n));
  const m1 = sizes.map((n) => new Float64Array(n)); const m2 = sizes.map((n) => new Float64Array(n));
  const rnd = () => 2 * Math.random() - 1;
  // Wide first-layer weights, so the units start out covering the interval.
  P[0].forEach((_, i) => { P[0][i] = spread * rnd(); P[1][i] = spread * rnd(); });
  P[2].forEach((_, i) => { P[2][i] = rnd() * Math.sqrt(3 / H); });
  P[4].forEach((_, i) => { P[4][i] = 0.3 * rnd() * Math.sqrt(3 / H); });
  const h1 = new Float64Array(H); const h2 = new Float64Array(H); const y = new Float64Array(2);
  const d1 = new Float64Array(H); const d2 = new Float64Array(H); const e = new Float64Array(2);
  const on = new Uint8Array(H).fill(1);       // neurons of the last hidden layer that are switched on
  let steps = 0;

  function forward(t) {
    const x = (t - (from + to) / 2) / ((to - from) / 2);
    for (let i = 0; i < H; i++) h1[i] = Math.tanh(P[0][i] * x + P[1][i]);
    for (let i = 0; i < H; i++) {
      let s = P[3][i];
      for (let j = 0; j < H; j++) s += P[2][i * H + j] * h1[j];
      h2[i] = on[i] ? Math.tanh(s) : 0;
    }
    for (let o = 0; o < 2; o++) {
      let s = P[5][o];
      for (let i = 0; i < H; i++) s += P[4][o * H + i] * h2[i];
      y[o] = s;
    }
    return x;
  }

  /** Send one example's error back, adding to the gradient. Returns its loss. */
  function backward(x, a, b) {
    e[0] = y[0] - a; e[1] = y[1] - b;
    for (let i = 0; i < H; i++) {
      let s = 0;
      for (let o = 0; o < 2; o++) { s += e[o] * P[4][o * H + i]; G[4][o * H + i] += e[o] * h2[i]; }
      d2[i] = on[i] ? s * (1 - h2[i] * h2[i]) : 0;
      G[3][i] += d2[i];
    }
    G[5][0] += e[0]; G[5][1] += e[1];
    for (let j = 0; j < H; j++) {
      let s = 0;
      for (let i = 0; i < H; i++) { s += d2[i] * P[2][i * H + j]; G[2][i * H + j] += d2[i] * h1[j]; }
      d1[j] = s * (1 - h1[j] * h1[j]);
      G[1][j] += d1[j]; G[0][j] += d1[j] * x;
    }
    return e[0] ** 2 + e[1] ** 2;
  }

  /** Move every number a little. `decay` pulls the weights, not the biases, towards zero. */
  function update(n, decay) {
    steps++;
    const rate = 0.006 / (1 + steps / 2500);
    const c1 = 1 - 0.9 ** steps; const c2 = 1 - 0.999 ** steps;
    for (let k = 0; k < P.length; k++) for (let i = 0; i < P[k].length; i++) {
      const g = 2 * (G[k][i] / n + (k % 2 ? 0 : decay * P[k][i]));
      m1[k][i] = 0.9 * m1[k][i] + 0.1 * g;
      m2[k][i] = 0.999 * m2[k][i] + 0.001 * g * g;
      P[k][i] -= (rate * m1[k][i] / c1) / (Math.sqrt(m2[k][i] / c2) + 1e-8);
    }
  }

  return {
    H, P, G, h1, h2, d1, d2, e, y, on,
    get steps() { return steps; },
    size: sizes.reduce((a, b) => a + b),
    predict(t) { forward(t); return [y[0], y[1]]; },
    loss(data) { let s = 0; for (const [t, a, b] of data) { forward(t); s += (y[0] - a) ** 2 + (y[1] - b) ** 2; } return s / data.length; },
    /** Look at one example without learning from it yet. */
    probe(t, a, b) { G.forEach((g) => g.fill(0)); return backward(forward(t), a, b); },
    update,
    /** One full-batch step. Returns the mean squared error before it. */
    train(data, decay = 0) {
      G.forEach((g) => g.fill(0));
      let loss = 0;
      for (const [t, a, b] of data) loss += backward(forward(t), a, b);
      update(data.length, decay);
      return loss / data.length;
    },
  };
}

export const samples = (from, to) => {
  const out = [];
  for (let t = from; t <= to; t += 0.06) out.push([t, ...zeta(t)]);
  return out;
};

const legend = (...items) => el('p', { class: 'readout' }, ...items.map(([colour, text]) => el('span', { class: 'key', style: `--c:var(--${colour});margin-right:1.4em` }, text)));

// ---- the curve, and what is inside ------------------------------------------

function predicting(root, { gamma, isOpen, loss }, isNow) {
  let net = createNet(); let seen = gamma; let hover = null; let error = null;
  let data = samples(T0, seen); let unseen = samples(seen, T1);
  const truth = samples(T0, T1);

  const chart = stage(root, {
    label: 'The real and imaginary parts of the curve, with the network’s prediction drawn over them.',
    draw(ctx, w, h) {
      const X = (t) => ((t - T0) / (T1 - T0)) * w;
      const half = (h - 24) / 2;
      ctx.font = `13px ${MONO}`;
      ctx.lineJoin = 'round';
      const guess = []; for (let px = 0; px <= w; px += 2) { const t = T0 + (px / w) * (T1 - T0); guess.push([px, ...net.predict(t)]); }
      for (const [k, name] of [[1, 'real part'], [2, 'imaginary part']]) {
        const top = (k - 1) * (half + 6); const mid = top + half * 0.6;
        const Y = (v) => mid - clamp(v, -3, 4.2) * (half / 7.2);
        ctx.strokeStyle = site.line;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();
        ctx.strokeStyle = site.fg;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); truth.forEach((p) => ctx.lineTo(X(p[0]), Y(p[k]))); ctx.stroke();
        ctx.strokeStyle = site.two;
        ctx.lineWidth = 2;
        ctx.beginPath(); guess.forEach((p) => ctx.lineTo(p[0], Y(p[k]))); ctx.stroke();
        ctx.fillStyle = site.dim;
        ctx.fillText(name, 2, top + 12);
        if (hover) {
          for (const [v, c] of [[zeta(hover)[k - 1], site.fg], [net.predict(hover)[k - 1], site.two]]) {
            ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X(hover), Y(v), 4, 0, 7); ctx.fill();
          }
        }
      }
      ctx.strokeStyle = site.dim;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(X(seen), 0); ctx.lineTo(X(seen), h - 18); ctx.stroke();
      ctx.setLineDash([]);
      if (hover) { ctx.beginPath(); ctx.moveTo(X(hover), 0); ctx.lineTo(X(hover), h - 18); ctx.stroke(); }
      ctx.fillStyle = site.dim;
      ctx.textAlign = 'right'; ctx.fillText('seen', X(seen) - 8, h - 3);
      ctx.textAlign = 'left'; ctx.fillText('never seen', X(seen) + 8, h - 3);
    },
  });
  chart.canvas.classList.add('mid');
  chart.canvas.addEventListener('pointermove', (e) => { hover = T0 + (e.offsetX / chart.w) * (T1 - T0); tell(); chart.redraw(); });
  chart.canvas.addEventListener('pointerleave', () => { hover = null; tell(); chart.redraw(); });

  root.append(legend(['fg', 'the curve'], ['two', 'the network']));
  const row = controls(root);
  const run = button(row, 'train', () => (ticking.on ? stop() : start()));
  button(row, 'forget everything', () => { stop(); net = createNet(); loss.clear(); inside.forEach((b) => b.setAttribute('aria-pressed', 'true')); measure(); peek(); });
  slider(row, {
    label: 'show it up to t =', min: 52, max: 61, step: 0.1, value: +seen.toFixed(1), format: (x) => x.toFixed(1),
    oninput: (x) => { seen = x; data = samples(T0, seen); unseen = samples(seen, T1); measure(); },
  });
  const out = readout(root);

  // The last hidden layer. The prediction is a weighted sum of these shapes.
  root.append(el('h3', { style: 'margin-top:.9rem' }, 'Inside: 32 neurons and the shape each has learned. Press one to switch it off.'));
  const grid = el('div', { class: 'neurons' }); root.append(grid);
  const inside = Array.from({ length: net.H }, (_, i) => {
    const b = el('button', { type: 'button', 'aria-pressed': 'true', 'aria-label': `Neuron ${i + 1}` }, el('canvas', { width: 116, height: 68 }));
    b.addEventListener('click', () => { net.on[i] ^= 1; b.setAttribute('aria-pressed', String(!!net.on[i])); measure(); peek(); });
    grid.append(b);
    return b;
  });
  function peek() {
    const shapes = Array.from({ length: net.H }, () => []); const off = net.on.slice();
    net.on.fill(1);
    for (let k = 0; k <= 56; k++) { net.predict(T0 + (k / 56) * (T1 - T0)); net.h2.forEach((v, i) => shapes[i].push(v)); }
    net.on.set(off);
    inside.forEach((b, i) => {
      const c = b.firstChild.getContext('2d'); c.clearRect(0, 0, 116, 68);
      // Brighter means it counts for more in the answer.
      const say = Math.hypot(net.P[4][i], net.P[4][net.H + i]);
      c.globalAlpha = clamp(0.35 + say, 0.35, 1); c.strokeStyle = site.fg; c.lineWidth = 2.4; c.lineJoin = 'round';
      c.beginPath(); shapes[i].forEach((v, k) => c.lineTo(2 + k * 2, 34 - v * 29)); c.stroke();
    });
  }

  function measure() { error = [net.loss(data), net.loss(unseen)].map(Math.sqrt); tell(); chart.redraw(); }
  function tell() {
    if (hover) {
      const f = ([a, b]) => minus(`${a.toFixed(2)}`) + ` ${b < 0 ? '−' : '+'} ${Math.abs(b).toFixed(2)}i`;
      out.textContent = `t = ${hover.toFixed(2)}: curve ${f(zeta(hover))}, network ${f(net.predict(hover))}`;
    } else out.textContent = `Step ${count(net.steps)}. Typical miss where it has seen: ${error[0].toFixed(3)}. Where it has not: ${error[1].toFixed(2)}.`;
  }
  let goal = 0; let frames = 0;
  function start() { goal = net.steps + LIMIT; run.textContent = 'pause'; ticking.start(); }
  function stop() { ticking.stop(); run.textContent = net.steps ? 'train more' : 'train'; peek(); }
  const ticking = loop(() => {
    const until = performance.now() + (reduced.matches ? 40 : 9);
    let now = 0;
    while (performance.now() < until && net.steps < goal) now = net.train(data);
    loss.push(now);
    measure();
    if (frames++ % 8 === 0) peek();
    if (net.steps >= goal || !isOpen() || !isNow()) { stop(); return false; }
    return true;
  });
  measure(); peek();
}

// ---- overfitting on purpose -------------------------------------------------

export const FEW = { from: 50, to: 54, points: 11, noise: 0.35 };

function overfitting(root, { isOpen, loss }, isNow) {
  const { from, to } = FEW; let net; let data; let decay = 0;
  const truth = Array.from({ length: 121 }, (_, i) => { const t = from + ((to - from) * i) / 120; return [t, zeta(t)[0]]; });
  const gather = () => { data = Array.from({ length: FEW.points }, (_, i) => { const t = from + ((to - from) * (i + 0.5 + 0.5 * (Math.random() - 0.5))) / FEW.points; return [t, zeta(t)[0] + FEW.noise * gauss(), 0]; }); };
  const fresh = () => { net = createNet({ from, to, spread: 16 }); loss.clear(); };
  const view = stage(root, {
    label: 'A few noisy points, the curve they came from, and the network’s guess running through them.',
    draw(ctx, w, h) {
      const X = (t) => ((t - from) / (to - from)) * w; const Y = (v) => h * 0.6 - v * (h / 7);
      ctx.lineJoin = 'round'; ctx.strokeStyle = site.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();
      ctx.strokeStyle = site.dim; ctx.lineWidth = 1.4; ctx.setLineDash([4, 5]);
      ctx.beginPath(); truth.forEach(([t, v]) => ctx.lineTo(X(t), Y(v))); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = site.two; ctx.lineWidth = 2.2;
      ctx.beginPath(); for (let px = 0; px <= w; px += 2) ctx.lineTo(px, clamp(Y(net.predict(from + (px / w) * (to - from))[0]), -20, h + 20)); ctx.stroke();
      ctx.fillStyle = site.fg; for (const [t, v] of data) { ctx.beginPath(); ctx.arc(X(t), Y(v), 5, 0, 7); ctx.fill(); }
    },
  });
  root.append(legend(['dim', 'where the points came from'], ['two', 'the network']));
  const row = controls(root);
  slider(row, {
    label: 'weight decay', min: 0, max: 1, step: 0.02, value: 0, format: (v) => (v ? (0.00003 * 1000 ** v).toFixed(5) : 'none'),
    oninput: (v) => { decay = v ? 0.00003 * 1000 ** v : 0; begin(); },
  });
  button(row, 'new points', () => { gather(); fresh(); begin(); });
  const out = readout(root);
  root.append(el('p', { class: 'note' }, 'There are 1,186 numbers to adjust and only 11 points to answer to. Weight decay charges the network for every large weight, so it stops bending unless the points insist.'));
  let goal = 0;
  const begin = () => { goal = net.steps + 2500; ticking.start(); };
  const ticking = loop(() => {
    const until = performance.now() + 8; let now = 0;
    while (performance.now() < until && net.steps < goal) now = net.train(data, decay);
    loss.push(now); view.now(); say();
    return net.steps < goal && isOpen() && isNow();
  });
  function say() {
    const miss = Math.sqrt(truth.reduce((s, [t, v]) => s + (net.predict(t)[0] - v) ** 2, 0) / truth.length);
    out.textContent = `Step ${count(net.steps)}. Typical miss at the points: ${Math.sqrt(net.loss(data)).toFixed(3)}. Along the true curve: ${miss.toFixed(2)}.`;
  }
  gather(); fresh(); say();
  return { open() { if (net.steps < 2500 || net.steps < goal) begin(); } };
}

// ---- backpropagation in slow motion -----------------------------------------

function slowly(root, { isOpen, loss }, isNow) {
  const W = 5; let net; let phase = 0; let example; let cost = 0; let began = 0; let k = 1; let rounds = 0;
  const data = Array.from({ length: 40 }, (_, i) => { const t = 50 + i / 10; return [t, ...zeta(t)]; });
  const PHASES = ['Forwards. One height t goes in at the left, and each neuron passes on a signal.',
    'The guess comes out at the right and is compared with the curve. The rings show the error.',
    'The error flows back to the second layer. A thicker stream carries more of the blame.',
    'And back again to the first layer. Each neuron’s blame is the sum of its streams.',
    'Every weight moves a little against its blame. Then the next example goes in.'];
  function next() { example = data[Math.floor(Math.random() * data.length)]; cost = net.probe(...example); }
  const view = stage(root, {
    label: 'A small network with five neurons in each of two layers. Streams of ink run through its connections.',
    draw(ctx, w, h) {
      const xs = [26, w * 0.34, w * 0.66, w - 34]; const Y = (i, n) => h / 2 + (i - (n - 1) / 2) * Math.min((h - 40) / n, 66);
      const nodes = [[[xs[0], h / 2]], Array.from({ length: W }, (_, i) => [xs[1], Y(i, W)]), Array.from({ length: W }, (_, i) => [xs[2], Y(i, W)]), [[xs[3], Y(0, 2)], [xs[3], Y(1, 2)]]];
      const edges = [[], [], []];
      for (let i = 0; i < W; i++) edges[0].push([0, i, net.P[0][i] / 6, net.d1[i]]);
      for (let i = 0; i < W; i++) for (let j = 0; j < W; j++) edges[1].push([j, i, net.P[2][i * W + j] * net.h1[j], net.d2[i] * net.P[2][i * W + j]]);
      for (let o = 0; o < 2; o++) for (let i = 0; i < W; i++) edges[2].push([i, o, net.P[4][o * W + i] * net.h2[i], net.e[o] * net.P[4][o * W + i]]);
      const line = (l, a, b, width, colour, alpha) => { ctx.strokeStyle = colour; ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(...nodes[l][a]); ctx.lineTo(...nodes[l + 1][b]); ctx.stroke(); ctx.globalAlpha = 1; };
      edges.forEach((list, l) => list.forEach(([a, b]) => line(l, a, b, 1, site.line, 1)));
      const all = (l) => Math.max(...edges[l].map((e) => Math.abs(e[3])), 1e-9);
      const most = Math.max(all(1), all(2));
      const stream = (l, forward, part) => edges[l].forEach(([a, b, signal, blame]) => {
        const size = forward ? clamp(Math.abs(signal) * 2.4, 0.4, 5) : clamp((Math.abs(blame) / most) * 13, 0.3, 13);
        const colour = forward ? site.one : site.two; const [p, q] = forward ? [nodes[l][a], nodes[l + 1][b]] : [nodes[l + 1][b], nodes[l][a]];
        const e = part * part * (3 - 2 * part);
        ctx.strokeStyle = ctx.fillStyle = colour; ctx.lineWidth = size; ctx.lineCap = 'round'; ctx.globalAlpha = 0.7;
        ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(mix(p[0], q[0], e), mix(p[1], q[1], e)); ctx.stroke(); ctx.globalAlpha = 1;
      });
      if (phase === 0) for (let l = 0; l < 3; l++) { const part = clamp(k * 3 - l); if (part > 0) stream(l, true, part); }
      if (phase === 2) stream(2, false, k);
      if (phase === 3) { stream(2, false, 1); stream(1, false, k); }
      if (phase === 4) { ctx.globalAlpha = 1; for (let l = 1; l < 3; l++) stream(l, false, 1 - k); }
      ctx.font = `12px ${MONO}`; ctx.textAlign = 'center';
      nodes.forEach((layer, l) => layer.forEach(([x, y], i) => {
        const v = l === 0 ? 0 : l === 1 ? net.h1[i] : l === 2 ? net.h2[i] : 0;
        ctx.fillStyle = site.bg; ctx.strokeStyle = site.fg; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.fill(); ctx.stroke();
        if (l === 1 || l === 2) { ctx.fillStyle = site.one; ctx.beginPath(); ctx.arc(x, y, 10 * Math.sqrt(Math.abs(v)), 0, 7); ctx.fill(); }
        const blame = l === 3 ? Math.abs(net.e[i]) * 7 : l === 2 ? (Math.abs(net.d2[i]) / most) * 9 : l === 1 ? (Math.abs(net.d1[i]) / most) * 9 : 0;
        if ((l === 3 && phase >= 1) || (l === 2 && phase >= 2) || (l === 1 && phase >= 3)) { ctx.strokeStyle = site.two; ctx.lineWidth = clamp(blame, 0.5, 10); ctx.beginPath(); ctx.arc(x, y, 14 + ctx.lineWidth / 2, 0, 7); ctx.stroke(); }
      }));
      ctx.fillStyle = site.dim; ctx.fillText('t', xs[0], h / 2 + 30);
      ctx.fillText('real', xs[3] - 2, nodes[3][0][1] - 28); ctx.fillText('imag', xs[3] - 2, nodes[3][1][1] + 38);
      ctx.textAlign = 'left';
    },
  });
  view.canvas.classList.add('mid');
  const flow = loop((now) => { k = reduced.matches ? 1 : Math.min(1, (now - began) / (phase === 0 ? 1300 : 900)); view.now(); return k < 1 && isOpen() && isNow(); });
  function go() {
    if (phase === 4) { net.update(1, 0); rounds++; loss.push(net.loss(data)); next(); phase = 0; } else phase++;
    k = 0; began = performance.now(); flow.start(); say();
  }
  const row = controls(root);
  button(row, 'next step', go);
  button(row, 'do 500 rounds', () => {
    for (let r = 0; r < 500; r++) { next(); net.update(1, 0); rounds++; if (r % 25 === 24) loss.push(net.loss(data)); }
    next(); phase = 1; k = 1; say(); view.redraw();
  });
  button(row, 'start again', () => { fresh(); say(); view.redraw(); });
  const text = el('p', { style: 'margin-top:.9rem;min-height:3em', 'aria-live': 'polite' }); root.append(text);
  const out = readout(root);
  function say() {
    text.textContent = PHASES[phase];
    out.textContent = `Round ${count(rounds + 1)}, t = ${example[0].toFixed(1)}. Error on this example: ${Math.sqrt(cost).toFixed(2)}. On all of them: ${Math.sqrt(net.loss(data)).toFixed(2)}.`;
    net.probe(...example);   // measuring every example moved the neurons, so put this one back
  }
  function fresh() { net = createNet({ width: W, from: 50, to: 54, spread: 3 }); phase = 0; k = 1; rounds = 0; loss.clear(); next(); }
  fresh(); say();
}

export default function mount(root, room) {
  return exhibits(root, 'Exhibits', [
    ['learn the curve', (box, isNow) => predicting(box, room, isNow)],
    ['overfit on purpose', (box, isNow) => overfitting(box, room, isNow)],
    ['backpropagation, slowly', (box, isNow) => slowly(box, room, isNow)],
  ], () => room.loss.clear());
}
