// A square that commutes when the visitor makes it, the site as a category, and
// a functor that sends each route to its length.

import { site, stage, button, controls, readout, el, exhibits, dragging, loop, arrow, mix, clamp, reduced, MONO } from '../site.js';

const pick = (n) => Math.floor(Math.random() * n);
const shuffled = () => [0, 1, 2].sort(() => Math.random() - 0.5);

// ---- a square of four sets --------------------------------------------------

function commuting(root) {
  let f; let g; let h; let k;      // A→B, A→C, B→D, and C→D, which is the visitor's
  let drop = null; let hold = null; let tried = false;

  function fresh() {
    // f pairs the dots off, so whatever k could be, some h makes it work.
    const goal = [pick(3), pick(3), pick(3)];
    f = shuffled(); g = [pick(3), pick(3), pick(3)]; h = [0, 0, 0];
    f.forEach((b, a) => { h[b] = goal[g[a]]; });
    do k = [pick(3), pick(3), pick(3)]; while (solved());
    drop = null; tried = false;
  }
  const agrees = (a) => h[f[a]] === k[g[a]];
  const solved = () => [0, 1, 2].every(agrees);

  // Each set is a ring at a corner with three dots in it.
  const layout = (w, hh) => {
    const r = Math.min(w * 0.12, hh * 0.17, 62); const X = [r + 26, w - r - 26]; const Y = [r + 6, hh - r - 22];
    return { r, A: [X[0], Y[0]], B: [X[1], Y[0]], C: [X[0], Y[1]], D: [X[1], Y[1]] };
  };
  const dot = (L, set, i) => { const q = (i / 3) * 2 * Math.PI - Math.PI / 2; return [L[set][0] + L.r * 0.52 * Math.cos(q), L[set][1] + L.r * 0.52 * Math.sin(q)]; };

  const view = stage(root, {
    grab: true, label: 'Four sets of three dots at the corners of a square, joined by arrows.',
    draw(ctx, w, hh) {
      const L = layout(w, hh); const lit = solved();
      if (lit) {
        ctx.fillStyle = site.fg; ctx.globalAlpha = 0.09;
        ctx.fillRect(L.A[0], L.A[1], L.D[0] - L.A[0], L.D[1] - L.A[1]);
        ctx.globalAlpha = 1;
      }
      const side = (map, from, to, colour, width) => map.forEach((j, i) => {
        const [x, y] = dot(L, from, i); const [u, v] = dot(L, to, j); const d = Math.hypot(u - x, v - y);
        ctx.strokeStyle = colour; ctx.lineWidth = width;
        arrow(ctx, x + ((u - x) / d) * 9, y + ((v - y) / d) * 9, u - ((u - x) / d) * 9, v - ((v - y) / d) * 9, 7);
      });
      side(f, 'A', 'B', site.dim, 1); side(g, 'A', 'C', site.dim, 1); side(h, 'B', 'D', site.dim, 1);
      side(k, 'C', 'D', lit ? site.fg : site.two, 2);
      if (hold?.to) { ctx.setLineDash([3, 5]); ctx.strokeStyle = site.two; ctx.beginPath(); ctx.moveTo(...dot(L, 'C', hold.i)); ctx.lineTo(...hold.to); ctx.stroke(); ctx.setLineDash([]); }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const s of 'ABCD') {
        ctx.strokeStyle = lit ? site.fg : site.line; ctx.lineWidth = lit ? 2 : 1;
        ctx.beginPath(); ctx.arc(...L[s], L.r, 0, 7); ctx.stroke();
        ctx.font = `14px ${MONO}`; ctx.fillStyle = site.dim;
        ctx.fillText(s, L[s][0] + (s === 'A' || s === 'C' ? -1 : 1) * (L.r + 13), L[s][1]);
        for (let i = 0; i < 3; i++) { ctx.fillStyle = site.fg; ctx.beginPath(); ctx.arc(...dot(L, s, i), 5, 0, 7); ctx.fill(); }
      }
      ctx.font = `italic 19px "Old Standard", serif`; ctx.fillStyle = lit ? site.fg : site.two;
      ctx.fillText('your side', (L.C[0] + L.D[0]) / 2, hh - 10);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      // Two halves of one drop, sent both ways.
      if (drop) {
        const s = Math.min(1, drop.k) * 2;
        for (const [mid, one, two, colour] of [['B', f, h, site.one], ['C', g, k, site.two]]) for (let a = 0; a < 3; a++) {
          const p = dot(L, 'A', a); const q = dot(L, mid, one[a]); const r = dot(L, 'D', two[one[a]]);
          const [m, n, u] = s < 1 ? [p, q, s] : [q, r, s - 1]; const e = u * u * (3 - 2 * u);
          ctx.fillStyle = colour; ctx.globalAlpha = 0.9;
          ctx.beginPath(); ctx.arc(mix(m[0], n[0], e), mix(m[1], n[1], e), 8, 0, 7); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    },
  });

  const flow = loop((now) => {
    drop.k = (now - drop.start) / 1500;
    const go = drop.k < 1;
    if (!go) { drop.k = 1; tried = true; say(); }
    view.now();
    return go;
  });
  function send() {
    drop = { k: 0, start: performance.now() }; tried = false;
    if (reduced.matches) { drop.k = 1; tried = true; say(); view.redraw(); } else { say(); flow.start(); }
  }
  function set(i, to) { k[i] = to; flow.stop(); drop = null; tried = false; say(); view.redraw(); }

  const near = (set, x, y) => { const L = layout(view.w, view.h); let best = -1; let d = 34; for (let i = 0; i < 3; i++) { const p = dot(L, set, i); const e = Math.hypot(p[0] - x, p[1] - y); if (e < d) { d = e; best = i; } } return best; };
  dragging(view, {
    start(x, y) { const i = near('C', x, y); hold = i < 0 ? null : { i, x, y }; },
    move(x, y) { if (hold && Math.hypot(x - hold.x, y - hold.y) > 6) { hold.to = [x, y]; view.redraw(); } },
    end() {
      if (!hold) return;
      const { i, to } = hold; hold = null;
      if (!to) set(i, (k[i] + 1) % 3); else { const j = near('D', ...to); if (j >= 0) set(i, j); else view.redraw(); }
    },
  });

  const row = controls(root);
  const sides = [0, 1, 2].map((i) => button(row, '', () => set(i, (k[i] + 1) % 3)));
  const row2 = controls(root);
  button(row2, 'send a drop both ways', send);
  button(row2, 'another square', () => { flow.stop(); fresh(); say(); view.redraw(); });
  const out = readout(root, { 'aria-live': 'polite' });
  const PLACE = ['top', 'right', 'left'];
  function say() {
    sides.forEach((b, i) => { b.textContent = `${PLACE[i]} dot → ${PLACE[k[i]]}`; b.setAttribute('aria-label', `In C, the ${PLACE[i]} dot goes to the ${PLACE[k[i]]} dot of D. Press to change.`); });
    const good = [0, 1, 2].filter(agrees).length;
    out.textContent = solved() ? 'The square commutes. Over the top or down the side, every dot of A lands on the same dot of D.'
      : tried ? `${good} of the 3 drops met again. Change where the dots of C go.`
        : 'Pick where each dot of C goes in D. Click a dot to change it, or drag it across.';
  }
  fresh(); say();
}

// ---- the site as a category -------------------------------------------------

const rooms = () => [...document.querySelectorAll('.room h2')].map((h) => h.textContent);

/** Routes walk from door to door along the line, so a route has a length. */
function routes(root, functor) {
  const names = rooms(); const n = names.length;
  let at = functor ? [2, 6, 13] : [3, 11, 5];
  let next = 0; let back = reduced.matches ? 1 : 0; let from = 0;

  const view = stage(root, {
    grab: true, label: functor ? 'Two routes through the rooms, and next to them one object with whole numbers as arrows.' : 'The fifteen rooms as objects, with two routes joined into one.',
    draw(ctx, w, h) {
      const side = functor && w > 520; const W = side ? w * 0.54 : w; const H = functor && !side ? h * 0.56 : h;
      const R = Math.min(W, H) / 2 - 50; const cx = W / 2; const cy = H / 2 + 4;
      const turn = (i) => (-0.5 + 0.06 + (0.88 * i) / (n - 1)) * 2 * Math.PI - Math.PI / 2 + Math.PI;
      const e = back * back * (3 - 2 * back);
      const spot = (i, r = R) => [mix(14, cx + r * Math.cos(turn(i)), e), mix(12 + ((H - 24) * i) / (n - 1), cy + r * Math.sin(turn(i)), e)];
      ctx.strokeStyle = site.line; ctx.lineWidth = 1;
      ctx.beginPath(); for (let i = 0; i <= 140; i++) ctx.lineTo(...spot((i / 140) * (n - 1))); ctx.stroke();

      const walk = (a, b, r, colour, width) => {
        ctx.strokeStyle = ctx.fillStyle = colour; ctx.lineWidth = width;
        if (a === b) {
          // Staying put is an arrow too: a small loop.
          const [x, y] = spot(a, r + 3); ctx.beginPath(); ctx.arc(x, y, 7, turn(a) + 2.6, turn(a) + 8.2); ctx.stroke(); return;
        }
        const steps = 40; ctx.beginPath();
        for (let i = 0; i < steps; i++) ctx.lineTo(...spot(mix(a, b, i / steps), r));
        ctx.stroke();
        const s = Math.sign(b - a) * 0.12;
        arrow(ctx, ...spot(b - s, r), ...spot(b, r), 8);
      };
      const gap = clamp(R * 0.085, 8, 13);
      ctx.globalAlpha = e;
      walk(at[0], at[1], R + gap, site.one, 2); walk(at[1], at[2], R + 2 * gap, site.two, 2);
      if (!functor) walkBoth(ctx, spot, R + 3.1 * gap);
      ctx.globalAlpha = 1;
      ctx.font = `12px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        const on = at.includes(i);
        ctx.fillStyle = on ? site.fg : site.dim;
        ctx.beginPath(); ctx.arc(...spot(i), on ? 5 : 3, 0, 7); ctx.fill();
        ctx.fillText(i + 1, ...spot(i, R - 16));
      }
      if (functor) numbers(ctx, side ? W : 0, side ? 0 : H, side ? w - W : w, side ? h : h - H);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    },
  });
  // The joined route is one arrow that goes through the room in the middle.
  function walkBoth(ctx, spot, r) {
    ctx.strokeStyle = site.fg; ctx.lineWidth = 1.5;
    const legs = [[at[0], at[1]], [at[1], at[2]]]; const pts = [];
    legs.forEach(([a, b], l) => { for (let i = 0; i <= 40; i++) pts.push(spot(mix(a, b, i / 40), r + (l ? 5 : 0))); });
    ctx.beginPath(); pts.forEach((p) => ctx.lineTo(...p)); ctx.stroke();
    if (at[1] !== at[2]) arrow(ctx, ...spot(at[2] - Math.sign(at[2] - at[1]) * 0.12, r + 5), ...spot(at[2], r + 5), 8);
  }
  // One object. Its arrows are 0, 1, 2, … and joining two of them is adding.
  function numbers(ctx, x, y, w, h) {
    const [p, q] = lengths(); const cx = x + w / 2; const cy = y + h * 0.6;
    const most = Math.max(p + q, 1); const R = Math.min(w * 0.23, h * 0.24);
    for (const [v, colour, tilt] of [[p + q, site.fg, 0], [p, site.one, -1.75], [q, site.two, 1.75]]) {
      const r = 9 + (R - 9) * (v / most); const a = -Math.PI / 2 + tilt;
      const mx = cx + r * Math.cos(a); const my = cy + r * Math.sin(a);
      ctx.strokeStyle = colour; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mx, my, r, a + Math.PI + 0.12, a + 3 * Math.PI - 0.12); ctx.stroke();
      ctx.fillStyle = colour; ctx.font = `15px ${MONO}`;
      ctx.fillText(v, cx + (2 * r + 13) * Math.cos(a), cy + (2 * r + 13) * Math.sin(a));
    }
    ctx.fillStyle = site.fg;
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
    ctx.font = `12px ${MONO}`; ctx.fillStyle = site.dim; ctx.fillText('one object, many arrows', cx, y + h - 10);
  }
  const lengths = () => [Math.abs(at[1] - at[0]), Math.abs(at[2] - at[1])];

  view.canvas.addEventListener('click', (e) => {
    const side = functor && view.w > 520; const W = side ? view.w * 0.54 : view.w; const H = functor && !side ? view.h * 0.56 : view.h;
    const a = Math.atan2(e.offsetY - H / 2 - 4, e.offsetX - W / 2);
    if (e.offsetX > W || e.offsetY > H) return;
    const f = ((((a + Math.PI / 2) / (2 * Math.PI) - 0.06) % 1) + 1) % 1;
    const i = Math.round(clamp(f / 0.88) * (n - 1));
    if (next === 0) at = [i, i, i]; else if (next === 1) at = [at[0], i, i]; else at = [at[0], at[1], i];
    next = (next + 1) % 3;
    say();
  });
  const row = controls(root);
  const selects = ['from', 'through', 'to'].map((label, j) => {
    const s = el('select', {}, ...names.map((name, i) => el('option', { value: i }, `${i + 1} ${name}`)));
    s.addEventListener('change', () => { at[j] = +s.value; next = 0; say(); });
    row.append(el('label', {}, label, s));
    return s;
  });
  const row2 = controls(root);
  if (functor) button(row2, 'any two routes', () => { at = [pick(n), pick(n), pick(n)]; say(); });
  button(row2, 'stay put, then go', () => { at = [at[0], at[0], at[2] === at[0] ? (at[0] + 4) % n : at[2]]; say(); });
  const out = readout(root, { 'aria-live': 'polite' });

  function say() {
    selects.forEach((s, j) => { s.value = at[j]; });
    const [p, q] = lengths(); const name = (i) => names[at[i]];
    const s = (v) => `${v} ${v === 1 ? 'step' : 'steps'}`;
    if (functor) {
      out.textContent = `Join the routes, then measure: ${p + q}. Measure them, then add: ${p} + ${q} = ${p + q}. ${p === 0 || q === 0 ? 'Staying put has length 0, and adding 0 changes nothing.' : 'The two always agree, and that is what makes it a functor.'}`;
    } else if (next === 1) out.textContent = `From ${name(0)}. Now pick the room to go through.`;
    else if (next === 2) out.textContent = `${name(0)} to ${name(1)}, ${s(p)}. Now pick where to end.`;
    else if (p === 0) out.textContent = `Staying in ${name(0)} is an arrow too. Joined to the route to ${name(2)}, it changes nothing.`;
    else out.textContent = `${name(0)} to ${name(1)}, then ${name(1)} to ${name(2)}. Joined, they are one arrow from ${name(0)} to ${name(2)}, ${s(p + q)} long.`;
    view.redraw();
  }
  const pull = loop((now) => { back = Math.min(1, (now - from) / 1100); view.now(); return back < 1; });
  say();
  return { open() { if (back < 1 && !pull.on) { from = performance.now(); pull.start(); } } };
}

export default function mount(root) {
  return exhibits(root, 'Exhibits', [
    ['make the square commute', commuting],
    ['this site is a category', (box) => routes(box, false)],
    ['a functor', (box) => routes(box, true)],
  ]);
}
