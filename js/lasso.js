// Counts the zeros inside a box without looking for them. Walk once around the
// edge and watch ζ. Every zero inside makes it wind once around zero.

import { zetaAt } from './zeta.js';
import { site, el, stage, button, clamp, loop, reduced, hueColour, MONO } from './site.js';

const LOW = 1.05;      // ζ has a pole at s = 1, so boxes start above it
const HIGH = 100;

/** Move an edge outwards until it no longer lies on a zero. */
export function nudge(t, by) {
  let at = t;
  while (Math.hypot(...zetaAt(0.5, at)) < 0.03 && at > LOW && at < HIGH + 1) at += by;
  return at;
}

/**
 * Walk anticlockwise around 0 ≤ σ ≤ 1, t0 ≤ t ≤ t1. Returns the number of
 * times ζ goes around zero, and the walk as [σ, t, re, im, turns so far].
 */
export function wind(from, to) {
  const t0 = nudge(clamp(Math.min(from, to), LOW, HIGH), -0.02);
  const t1 = nudge(clamp(Math.max(from, to), LOW, HIGH), 0.02);
  const corners = [[0, t0], [1, t0], [1, t1], [0, t1], [0, t0]];
  let f = zetaAt(...corners[0]); let turns = 0;
  const walk = [[0, t0, ...f, 0]];
  for (let e = 0; e < 4; e++) {
    const [a, b] = [corners[e], corners[e + 1]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let done = 0; let step = 0.05;
    while (done < length - 1e-12) {
      const next = Math.min(length, done + step);
      const s = [a[0] + (b[0] - a[0]) * (next / length), a[1] + (b[1] - a[1]) * (next / length)];
      const g = zetaAt(...s);
      const angle = Math.atan2(f[0] * g[1] - f[1] * g[0], f[0] * g[0] + f[1] * g[1]);
      // Small turns only, so that no half turn is ever mistaken for its opposite.
      if (Math.abs(angle) > 0.4 && step > 1e-5) { step /= 2; continue; }
      turns += angle / (2 * Math.PI);
      f = g; done = next;
      walk.push([...s, ...g, turns]);
      if (Math.abs(angle) < 0.15) step = Math.min(step * 1.6, 0.25);
    }
  }
  return { count: Math.round(turns), turns, t0, t1, walk };
}

export function createLasso({ rail }) {
  const open = el('button', { type: 'button', id: 'lasso-open', class: 'chrome', 'aria-expanded': 'false', onclick: () => (panel.hidden ? show() : close()) }, 'lasso');
  const cover = el('div', { id: 'lasso-cover', hidden: true });
  const box = el('div', { id: 'lasso-box', hidden: true }, el('span', {}));
  const panel = el('section', { id: 'lasso', hidden: true, 'aria-label': 'Lasso' });
  document.body.append(open, cover, box, panel);

  let result = null; let at = 0; let range = [10, 66]; let began = 0;

  panel.append(el('h2', {}, 'The lasso'),
    el('p', {}, 'Draw a box around a stretch of the line. The page walks around its edge and counts how many times ζ goes around zero. That is how many zeros are inside. It never looks for them.'));
  const dial = stage(panel, {
    label: 'The value of ζ as the walk goes round the box. Direction is its angle, distance from the centre its size.',
    draw(ctx, w, h) {
      const cx = w / 2; const cy = h / 2; const R = Math.min(w, h) / 2 - 8;
      ctx.strokeStyle = site.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 5, cy); ctx.lineTo(cx + 5, cy); ctx.moveTo(cx, cy - 5); ctx.lineTo(cx, cy + 5); ctx.stroke();
      if (!result) return;
      // Sizes run from thousandths to tens, so the distance is a logarithm.
      const place = ([, , re, im]) => { const m = Math.hypot(re, im); const r = R * clamp((Math.log10(m) + 2) / 3.6, 0.04, 1); return [cx + (r * re) / m, cy - (r * im) / m]; };
      ctx.lineWidth = 1.5;
      for (let i = Math.max(1, at - 260); i <= at; i++) {
        const p = result.walk[i];
        ctx.globalAlpha = 1 - (at - i) / 280;
        ctx.strokeStyle = hueColour(p[2], p[3]);
        ctx.beginPath(); ctx.moveTo(...place(result.walk[i - 1])); ctx.lineTo(...place(p)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = site.fg;
      ctx.beginPath(); ctx.arc(...place(result.walk[at]), 4, 0, 2 * Math.PI); ctx.fill();
      ctx.font = `13px ${MONO}`; ctx.fillStyle = site.dim;
      ctx.fillText(`${result.walk[at][4].toFixed(2).replace('-', '−')} turns`, 0, 12);
    },
  });
  const inputs = [['from t =', 0], ['to t =', 1]].map(([label, i]) => {
    const n = el('input', { type: 'number', min: 1.05, max: 100, step: 'any', value: range[i] });
    n.addEventListener('change', () => { if (n.value !== '') { range[i] = clamp(+n.value, LOW, HIGH); frame(); } });
    return [el('label', {}, label, n), n];
  });
  const form = el('form', { class: 'controls' }, ...inputs.map((x) => x[0]));
  form.addEventListener('submit', (e) => { e.preventDefault(); inputs.forEach(([, n], i) => { range[i] = clamp(+n.value || range[i], LOW, HIGH); }); count(); });
  form.append(el('button', { class: 'btn' }, 'count'));
  const out = el('p', { class: 'readout', role: 'status' });
  panel.append(form, out);
  button(panel, 'close', () => close());

  const walking = loop((now) => {
    const k = reduced.matches ? 1 : Math.min(1, (now - began) / 2600);
    at = Math.max(1, Math.round(k * (result.walk.length - 1)));
    dial.now(); frame();
    if (k < 1) return true;
    const n = result.count;
    out.textContent = `${n} ${n === 1 ? 'zero' : 'zeros'} inside, from t = ${result.t0.toFixed(2)} to ${result.t1.toFixed(2)}. ζ went around ${n} ${n === 1 ? 'time' : 'times'}.${nudged() ? ' An edge landed on a zero, so it was moved a little.' : ''}`;
    return false;
  });
  const nudged = () => Math.abs(result.t0 - Math.min(...range)) > 1e-9 || Math.abs(result.t1 - Math.max(...range)) > 1e-9;

  function count() {
    range.sort((a, b) => a - b);
    inputs.forEach(([, n], i) => { n.value = +range[i].toFixed(2); });
    result = wind(...range); at = 0; began = performance.now();
    out.textContent = 'Walking round the box.';
    walking.start();
  }

  /** The box on the rail. Its sides are the lines with real part 0 and 1. */
  function frame() {
    const [a, b] = [Math.min(...range), Math.max(...range)];
    const [x0, y0] = rail.point(Math.min(a, rail.reach), 0); const [x1, y1] = rail.point(Math.min(b, rail.reach), 1);
    Object.assign(box.style, { left: `${x0 - 4}px`, width: `${x1 - x0 + 8}px`, top: `${y0}px`, height: `${Math.max(2, y1 - y0)}px` });
    const mark = box.firstChild;
    mark.hidden = !result || !walking.on;
    if (result) {
      const [s, t] = result.walk[at]; const [x, y] = rail.point(Math.min(t, rail.reach), s);
      mark.style.transform = `translate(${x - x0 + (s < 0.5 ? 0 : 8)}px, ${y - y0}px)`;
    }
  }

  function show() {
    panel.hidden = cover.hidden = box.hidden = false;
    open.setAttribute('aria-expanded', 'true');
    result = null; out.textContent = 'Drag up or down anywhere outside this panel, or type two heights.';
    frame(); dial.redraw();
    inputs[0][1].focus({ preventScroll: true });
  }
  function close() {
    if (panel.hidden) return;
    walking.stop();
    if (panel.contains(document.activeElement)) open.focus({ preventScroll: true });
    panel.hidden = cover.hidden = box.hidden = true;
    open.setAttribute('aria-expanded', 'false');
  }

  let from = null;
  cover.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    cover.setPointerCapture(e.pointerId);
    walking.stop(); result = null;
    from = clamp(rail.height(e.clientY), LOW, HIGH); range = [from, from];
    frame();
  });
  cover.addEventListener('pointermove', (e) => {
    if (from == null) return;
    range = [from, clamp(rail.height(e.clientY), LOW, HIGH)];
    out.textContent = `t = ${Math.min(...range).toFixed(2)} to ${Math.max(...range).toFixed(2)}`;
    frame();
  });
  for (const type of ['pointerup', 'pointercancel']) cover.addEventListener(type, () => {
    if (from == null) return;
    from = null;
    if (Math.abs(range[1] - range[0]) > 0.2) count(); else out.textContent = 'That box was too thin. Drag further.';
  });

  return {
    close,
    get open() { return !panel.hidden; },
    /** The box can only be drawn on a straight line. */
    draw(alpha) {
      const bent = rail.bend > 0.02;
      open.style.opacity = alpha;
      open.style.visibility = bent ? 'hidden' : '';
      if (bent) close();
      if (!panel.hidden) frame();
    },
  };
}
