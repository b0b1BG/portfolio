// A sieve and trial division race for the primes up to N. Both get the same
// number of operations per frame, so the distance between them is real.

import { site, stage, button, slider, controls, readout, count, el, reduced } from '../site.js';

const SIZES = [400, 1000, 2500, 5000, 10000];

/** One crossing-out per step. */
function* sieve(N, cell) {
  for (let p = 2; p * p <= N; p++) {
    if (cell[p] === 2) continue;
    for (let m = p * p; m <= N; m += p) { cell[m] = 2; yield; }
  }
  for (let k = 2; k <= N; k++) if (cell[k] !== 2) cell[k] = 1;
}

/** One division per step. */
function* trial(N, cell) {
  for (let k = 2; k <= N; k++) {
    let prime = true;
    for (let d = 2; d * d <= k; d++) {
      yield;
      if (k % d === 0) { prime = false; break; }
    }
    cell[k] = prime ? 1 : 2;
  }
}

function operations(make, N) {
  const it = make(N, new Uint8Array(N + 1));
  let n = 0;
  while (!it.next().done) n++;
  return n;
}

export default function mount(root) {
  let N = 2500;
  let running = 0;
  const pair = el('div', { class: 'pair' });
  root.append(pair);

  const lanes = [['Sieve of Eratosthenes', sieve], ['Trial division', trial]].map(([name, make]) => {
    const box = el('div', {}, el('h3', {}, name));
    pair.append(box);
    const lane = { make, cell: new Uint8Array(N + 1), ops: 0, done: false, it: null };
    lane.view = stage(box, {
      label: `${name}: a grid of the numbers up to N. Primes stay bright.`,
      draw(ctx, w, h) {
        const cols = Math.ceil(Math.sqrt((N * w) / h));
        const size = Math.min(w / cols, h / Math.ceil(N / cols));
        const gap = size > 5 ? 1.5 : 0.6;
        for (const [state, colour, alpha] of [[0, site.dim, 0.45], [2, site.line, 0.45], [1, site.fg, 1]]) {
          ctx.fillStyle = colour;
          ctx.globalAlpha = alpha;
          for (let k = 2; k <= N; k++) {
            if (lane.cell[k] === state) ctx.fillRect(((k - 1) % cols) * size, Math.floor((k - 1) / cols) * size, size - gap, size - gap);
          }
        }
        ctx.globalAlpha = 1;
      },
    });
    lane.out = readout(box);
    return lane;
  });

  const row = controls(root);
  const go = button(row, 'race', start);
  slider(row, { label: 'N', min: 0, max: SIZES.length - 1, value: 2, format: (i) => count(SIZES[i]), oninput: (i) => { N = SIZES[i]; reset(); } });
  const verdict = readout(root, { 'aria-live': 'polite' });

  function reset() {
    cancelAnimationFrame(running);
    running = 0;
    for (const l of lanes) { l.cell = new Uint8Array(N + 1); l.it = l.make(N, l.cell); l.ops = 0; l.done = false; }
    verdict.textContent = 'Each side does one operation at a time: a crossing-out, or a division.';
    paint();
  }

  function paint() {
    for (const l of lanes) {
      l.view.now();
      l.out.replaceChildren(el('b', {}, count(l.ops)), l.done ? ' operations, done' : ' operations');
    }
  }

  function start() {
    reset();
    const total = operations(trial, N);
    const per = reduced.matches ? Infinity : Math.max(1, Math.ceil(total / 420));
    verdict.textContent = '';
    const tick = () => {
      for (const l of lanes) {
        for (let i = 0; i < per && !l.done; i++) if (l.it.next().done) l.done = true; else l.ops++;
      }
      paint();
      if (lanes.some((l) => !l.done)) { running = requestAnimationFrame(tick); return; }
      const primes = lanes[0].cell.reduce((s, c) => s + (c === 1), 0);
      verdict.textContent = `Both found ${count(primes)} primes. Trial division worked ${(lanes[1].ops / lanes[0].ops).toFixed(1)} times as hard.`;
    };
    running = requestAnimationFrame(tick);
    go.textContent = 'race again';
  }
  reset();
}
