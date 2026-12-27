// The eight moves of a square and the table they fill, and a clock with a prime
// number of hours.

import { site, stage, button, slider, controls, readout, el, exhibits, dragging, loop, reduced } from '../site.js';

const PRIMES = [5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];

// A move is a number from 0 to 7: a left-right flip if it is 4 or more, and
// then that many quarter turns. The first four are the rotations.
const NAMES = ['stay', 'turn ¼', 'turn ½', 'turn ¾', 'flip |', 'flip /', 'flip —', 'flip \\'];
const MIRROR = { 4: [1, 0], 5: [1, 1], 6: [0, 1], 7: [1, -1] };   // direction each flip reverses

/** First b, then a. */
export function after(a, b) {
  const flip = a >= 4;
  return ((((a % 4) + (flip ? -(b % 4) : b % 4) + 4) % 4) + (flip !== b >= 4 ? 4 : 0));
}

/** The 2 × 2 matrix of a move, done by the fraction k. */
function matrix(m, k = 1) {
  if (m < 4) { const q = (m === 3 ? -1 : m) * (Math.PI / 2) * k; return [Math.cos(q), -Math.sin(q), Math.sin(q), Math.cos(q)]; }
  const [x, y] = MIRROR[m]; const s = (2 * k) / (x * x + y * y);
  return [1 - s * x * x, -s * x * y, -s * x * y, 1 - s * y * y];
}
const times = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3]];

/** A letter F, which looks different after each of the eight moves. */
function mark(ctx, cx, cy, r, M, colour) {
  ctx.save();
  ctx.transform(M[0], M[2], M[1], M[3], cx, cy);
  ctx.fillStyle = colour;
  ctx.fillRect(-0.42 * r, -0.6 * r, 0.26 * r, 1.2 * r);
  ctx.fillRect(-0.42 * r, -0.6 * r, 0.92 * r, 0.26 * r);
  ctx.fillRect(-0.42 * r, -0.1 * r, 0.66 * r, 0.26 * r);
  ctx.restore();
}

function square(root) {
  let now = 0; let move = null; let twist = 0; let last = null;
  const filled = new Set();
  const pair = el('div', { class: 'pair' });
  root.append(pair);
  const left = el('div', {}, el('h3', {}, 'The square')); const right = el('div', {}, el('h3', {}, 'This move, after that one'));
  pair.append(left, right);

  const view = stage(left, {
    grab: true, label: 'A square with the letter F on it. Drag to turn it, click to flip it.',
    draw(ctx, w, h) {
      const r = Math.min(w, h) * 0.3; const cx = w / 2; const cy = h / 2;
      let M = matrix(now % 4); if (now >= 4) M = times(M, matrix(4));
      if (move) M = times(matrix(move.m, move.k), M);
      if (twist) M = times([Math.cos(twist), -Math.sin(twist), Math.sin(twist), Math.cos(twist)], M);
      if (move?.m >= 4) {
        const [x, y] = MIRROR[move.m]; const n = Math.hypot(x, y); const far = r * 1.6;
        ctx.strokeStyle = site.two; ctx.setLineDash([3, 5]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx - (y / n) * far, cy + (x / n) * far); ctx.lineTo(cx + (y / n) * far, cy - (x / n) * far); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.save();
      ctx.transform(M[0], M[2], M[1], M[3], cx, cy);
      ctx.strokeStyle = site.fg; ctx.lineWidth = 2;
      ctx.strokeRect(-r, -r, 2 * r, 2 * r);
      ctx.restore();
      mark(ctx, cx, cy, r, M, now >= 4 && !move ? site.two : site.fg);
    },
  });
  view.canvas.classList.add('mid');

  const table = stage(right, {
    label: 'An 8 by 8 table. Each cell shows the square after one move follows another. The first four rows and columns are the rotations.',
    draw(ctx, w, h) {
      const head = 20; const c = Math.min((w - head) / 8, (h - head) / 8);
      const full = filled.size === 64;
      for (let m = 0; m < 8; m++) for (let g = 0; g < 8; g++) {
        const x = head + g * c; const y = head + m * c; const key = m * 8 + g; const e = after(m, g);
        const inner = m < 4 && g < 4;
        ctx.globalAlpha = 1;
        if (filled.has(key)) {
          ctx.globalAlpha = full ? (inner ? 0.95 : 0.22) : 0.6;
          ctx.fillStyle = e < 4 ? site.one : site.two;
          ctx.fillRect(x + 1, y + 1, c - 2, c - 2);
          ctx.globalAlpha = full && !inner ? 0.35 : 1;
          let M = matrix(e % 4); if (e >= 4) M = times(M, matrix(4));
          mark(ctx, x + c / 2, y + c / 2, c * 0.34, M, site.fg);
        } else { ctx.strokeStyle = site.line; ctx.lineWidth = 1; ctx.strokeRect(x + 1.5, y + 1.5, c - 3, c - 3); }
        if (key === last) { ctx.globalAlpha = 1; ctx.strokeStyle = site.fg; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, c - 2, c - 2); }
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 8; i++) {
        let M = matrix(i % 4); if (i >= 4) M = times(M, matrix(4));
        mark(ctx, head + (i + 0.5) * c, head / 2, 6, M, site.dim); mark(ctx, head / 2, head + (i + 0.5) * c, 6, M, site.dim);
      }
      if (full) { ctx.strokeStyle = site.fg; ctx.lineWidth = 2.5; ctx.strokeRect(head, head, 4 * c, 4 * c); }
    },
  });
  table.canvas.classList.add('mid');
  table.canvas.addEventListener('click', (e) => {
    const c = Math.min((table.w - 20) / 8, (table.h - 20) / 8);
    const g = Math.floor((e.offsetX - 20) / c); const m = Math.floor((e.offsetY - 20) / c);
    if (g < 0 || m < 0 || g > 7 || m > 7) return;
    finish(); now = g; play(m);
  });

  const spin = loop((t) => {
    const k = Math.min(1, (t - move.start) / 380);
    move.k = k * k * (3 - 2 * k);
    if (k >= 1) finish(); else view.now();
    return k < 1;
  });
  function finish() {
    if (!move) return;
    now = after(move.m, now); move = null; view.now();
  }
  function play(m) {
    finish();
    last = m * 8 + now; filled.add(last);
    say(m, now);
    move = { m, k: 0, start: performance.now() };
    if (reduced.matches) finish(); else spin.start();
    table.redraw();
  }
  let grip = null; let moved = 0;
  const angle = (x, y) => Math.atan2(y - view.h / 2, x - view.w / 2);
  dragging(view, {
    start(x, y) { finish(); grip = angle(x, y); moved = 0; },
    move(x, y) { let d = angle(x, y) - grip; d = Math.atan2(Math.sin(d), Math.cos(d)); moved += Math.abs(d); twist += d; grip = angle(x, y); view.redraw(); },
    end() {
      const q = ((Math.round(twist / (Math.PI / 2)) % 4) + 4) % 4;
      const tap = moved < 0.05; twist = 0;
      if (tap) play(4); else if (q) { last = q * 8 + now; filled.add(last); say(q, now); now = after(q, now); view.redraw(); table.redraw(); } else view.redraw();
    },
  });

  const row = controls(root); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Moves');
  NAMES.forEach((name, m) => button(row, name, () => play(m)));
  const row2 = controls(root);
  let clockwork = 0;
  const filler = loop((t) => {
    if (t - clockwork < (reduced.matches ? 0 : 45)) return true;
    clockwork = t;
    for (let i = 0; i < 64; i++) if (!filled.has(i)) { filled.add(i); last = i; now = after(i >> 3, i & 7); say(i >> 3, i & 7); view.redraw(); table.redraw(); break; }
    return filled.size < 64;
  });
  button(row2, 'fill the rest', () => { finish(); filler.start(); });
  button(row2, 'start again', () => { filler.stop(); finish(); filled.clear(); now = 0; last = null; view.redraw(); table.redraw(); out.textContent = FIRST; });
  const FIRST = 'Turn it, flip it, or press a move. Each one fills the cell in the row of the move and the column of where the square was.';
  const out = readout(root, { 'aria-live': 'polite' });
  out.textContent = FIRST;
  function say(m, g) {
    out.textContent = filled.size === 64
      ? 'All 64. The bright corner is the four rotations. A turn after a turn never leaves it, so it is a smaller group sitting inside the group.'
      : `“${NAMES[m]}” after “${NAMES[g]}” is the same as “${NAMES[after(m, g)]}”. ${filled.size} of 64 filled.`;
  }
}

function clockFace(root) {
  let p = 13; let k = 2;
  const clock = stage(root, {
    grab: true,
    label: 'Clock face with a line from each hour to that hour times k.',
    draw(ctx, w, h) {
      const R = Math.min(w, h) / 2 - 24; const cx = w / 2; const cy = h / 2;
      const at = (i, r = R) => { const a = (i / p) * 2 * Math.PI - Math.PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
      ctx.strokeStyle = site.line;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
      ctx.strokeStyle = site.dim;
      ctx.globalAlpha = 0.55;
      for (let i = 1; i < p; i++) { ctx.beginPath(); ctx.moveTo(...at(i)); ctx.lineTo(...at((i * k) % p)); ctx.stroke(); }
      ctx.globalAlpha = 1;
      // Follow 1 → k → k² → … until it comes home.
      ctx.strokeStyle = site.two;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(...at(1));
      const orbit = cycle();
      for (const i of [...orbit.slice(1), 1]) ctx.lineTo(...at(i));
      ctx.stroke();
      ctx.font = `${p > 40 ? 10 : 13}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < p; i++) {
        const on = orbit.includes(i);
        ctx.fillStyle = on ? site.fg : site.dim;
        ctx.beginPath(); ctx.arc(...at(i), i === k ? 5 : on ? 3 : 2, 0, 2 * Math.PI); ctx.fill();
        if (p < 60 || i % 5 === 0) ctx.fillText(i, ...at(i, R + 14));
      }
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    },
  });
  const cycle = () => { const c = [1]; let x = k % p; while (x !== 1) { c.push(x); x = (x * k) % p; } return c; };
  const drag = (e) => {
    const a = Math.atan2(e.offsetY - clock.h / 2, e.offsetX - clock.w / 2) + Math.PI / 2;
    const i = (Math.round((a / (2 * Math.PI)) * p) + p) % p;
    if (i) { by.value = i; k = i; say(); }
  };
  clock.canvas.addEventListener('pointerdown', (e) => { clock.canvas.setPointerCapture(e.pointerId); drag(e); });
  clock.canvas.addEventListener('pointermove', (e) => { if (clock.canvas.hasPointerCapture(e.pointerId)) drag(e); });
  const row2 = controls(root);
  slider(row2, {
    label: 'hours', min: 0, max: PRIMES.length - 1, value: 3, format: (i) => PRIMES[i],
    oninput: (i) => { p = PRIMES[i]; k = Math.min(k, p - 1); by.input.max = p - 1; by.value = k; say(); },
  });
  const by = slider(row2, { label: 'times', min: 1, max: p - 1, value: k, oninput: (v) => { k = v; say(); } });
  const out2 = readout(root);
  function say() {
    const c = cycle(); let inverse = 1;
    while ((inverse * k) % p !== 1) inverse++;
    out2.textContent = (c.length === p - 1
      ? `Powers of ${k} visit all ${p - 1} nonzero hours. `
      : `Powers of ${k} visit ${c.length} of ${p - 1} hours, then repeat. `) + `Undo ×${k} with ×${inverse}.`;
    clock.redraw();
  }
  say();
}

export default function mount(root) {
  return exhibits(root, 'Exhibits', [['eight moves of a square', square], ['the prime clock', clockFace]]);
}
