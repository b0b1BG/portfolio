// Every character the language model knows, as a point. The vectors are the
// model's own, 32 numbers each, flattened to two by their principal directions.

import { ask, about, showLoss, checkpointName } from '../ml/client.js';
import { CHARS } from '../ml/model.js';
import { site, stage, button, controls, slider, readout, el, clamp, mix, loop, reduced, MONO } from '../site.js';

/** The two directions in which the rows of X spread out most, and their share of it. */
export function principal(X) {
  const d = X[0].length; const mean = Array.from({ length: d }, (_, j) => X.reduce((s, r) => s + r[j], 0) / X.length);
  const C = Array.from({ length: d }, (_, a) => Array.from({ length: d }, (_, b) => X.reduce((s, r) => s + (r[a] - mean[a]) * (r[b] - mean[b]), 0)));
  const total = C.reduce((s, r, i) => s + r[i], 0); const axes = []; let share = 0;
  for (let k = 0; k < 2; k++) {
    let v = Array.from({ length: d }, (_, i) => Math.cos(i * 1.7 + k)); let size = 0;
    for (let it = 0; it < 400; it++) {
      const u = C.map((r) => r.reduce((s, c, j) => s + c * v[j], 0));
      for (const a of axes) { const q = u.reduce((s, x, i) => s + x * a[i], 0); a.forEach((x, i) => { u[i] -= q * x; }); }
      size = Math.hypot(...u); v = u.map((x) => x / size);
    }
    axes.push(v); share += size / total;
  }
  return { mean, axes, share };
}
export const cosine = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b));

const kind = (c) => (/[aeiou]/i.test(c) ? 0 : /[a-z]/i.test(c) ? 1 : 2);
const show = (c) => (c === ' ' ? '␣' : c);
const word = (c) => (c === ' ' ? 'the space' : `“${c}”`);

export default function mount(root, { loss }) {
  let info = null; let maps = null; let vectors = null; let step = 4; let at = 4; let pair = [CHARS.indexOf('a'), CHARS.indexOf('e')]; let turn = 0; let share = 0; let focus = 0;

  const view = stage(root, {
    label: 'A map of the 60 characters the model knows.',
    draw(ctx, w, h) {
      if (!maps) return;
      const spots = where(w, h); const size = clamp(w / 34, 13, 21);
      if (pair.length === 2) { ctx.strokeStyle = site.fg; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(...spots[pair[0]]); ctx.lineTo(...spots[pair[1]]); ctx.stroke(); }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      spots.forEach(([x, y], i) => {
        const on = pair.includes(i);
        if (on) { ctx.fillStyle = site.bg; ctx.strokeStyle = site.fg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, size * 0.85, 0, 7); ctx.fill(); ctx.stroke(); }
        ctx.font = `${size}px ${MONO}`; ctx.fillStyle = [site.two, site.one, site.dim][kind(CHARS[i])];
        ctx.fillText(show(CHARS[i]), x, y + 1);
      });
      if (document.activeElement === view.canvas) { ctx.strokeStyle = site.fg; ctx.setLineDash([2, 3]); ctx.strokeRect(spots[focus][0] - size * 0.8, spots[focus][1] - size * 0.8, size * 1.6, size * 1.6); ctx.setLineDash([]); }
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    },
  });
  /** Between two checkpoints the points glide in straight lines. */
  function where(w, h) {
    const i = Math.min(3, Math.floor(at)); const k = at - i;
    return maps[i].map((p, c) => [w / 2 + mix(p[0], maps[i + 1][c][0], k) * (w / 2 - 22), h / 2 - mix(p[1], maps[i + 1][c][1], k) * (h / 2 - 22)]);
  }

  root.append(el('p', { class: 'readout' }, ...[['two', 'vowels'], ['one', 'other letters'], ['dim', 'space and punctuation']].map(([c, t]) => el('span', { class: 'key', style: `--c:var(--${c});margin-right:1.4em;display:inline-block` }, t))));
  const row = controls(root);
  const back = slider(row, { label: 'training', min: 0, max: 4, value: step, format: (i) => (info ? checkpointName(info.checkpoints[i]) : '…'), oninput: (i) => { step = i; glide.start(); showLoss(loss, info, i); tell(); } });
  button(row, 'replay the training', async () => {
    const mine = ++turn; at = step = 0; back.value = 0;
    for (let i = 0; i <= 4 && mine === turn; i++) { step = i; back.value = i; showLoss(loss, info, i); tell(); glide.start(); await new Promise((r) => setTimeout(r, reduced.matches ? 500 : 1100)); }
  });
  const glide = loop(() => { at = reduced.matches || Math.abs(step - at) < 0.02 ? step : at + clamp(step - at, -0.03, 0.03); view.now(); return at !== step; });
  const out = readout(root, { 'aria-live': 'polite', style: 'min-height:3.1em' });
  const note = el('p', { class: 'note' }); root.append(note);

  function pick(i) { pair = pair.length === 2 ? [i] : [...pair, i]; if (pair[0] === pair[1]) pair = [i]; tell(); }
  view.canvas.style.cursor = 'pointer';
  view.canvas.addEventListener('click', (e) => {
    if (!maps) return;
    let best = 0; let d = 1e9;
    where(view.w, view.h).forEach(([x, y], i) => { const q = Math.hypot(x - e.offsetX, y - e.offsetY); if (q < d) { d = q; best = i; } });
    if (d < 40) { focus = best; pick(best); }
  });
  view.canvas.tabIndex = 0;
  view.canvas.setAttribute('role', 'application');
  view.canvas.setAttribute('aria-label', 'A map of the 60 characters the model knows. The arrows go through them and Space picks one.');
  view.canvas.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (d) { focus = (focus + d + CHARS.length) % CHARS.length; out.textContent = `${word(CHARS[focus])}. Press Space to pick it.`; view.redraw(); } else if (e.key === ' ' || e.key === 'Enter') pick(focus); else return;
    e.preventDefault();
  });
  for (const type of ['focus', 'blur']) view.canvas.addEventListener(type, view.redraw);

  function tell() {
    if (!vectors) return;
    const V = vectors[step]; const [a, b] = pair;
    const close = V.map((v, i) => [cosine(V[a], v), i]).filter(([, i]) => i !== a).sort((x, y) => y[0] - x[0]).slice(0, 3).map(([, i]) => word(CHARS[i])).join(', ');
    out.textContent = (b == null ? `Pick a second character to compare with ${word(CHARS[a])}. ` : `${word(CHARS[a])} and ${word(CHARS[b])}: similarity ${cosine(V[a], V[b]).toFixed(2).replace('-', '−')}, where 1 is the same direction and 0 is unrelated. `) + `Closest to ${word(CHARS[a])}: ${close}.`;
    view.redraw();
  }

  (async () => {
    info = await about();
    vectors = await Promise.all(info.checkpoints.map((c) => ask('letters', { file: c.file })));
    const p = principal(vectors.at(-1)); share = p.share;
    // Every checkpoint is seen from the finished model's directions, each scaled to fill the map.
    maps = vectors.map((V) => {
      const flat = V.map((v) => p.axes.map((a) => a.reduce((s, x, j) => s + x * (v[j] - p.mean[j]), 0)));
      const mid = [0, 1].map((k) => (Math.max(...flat.map((q) => q[k])) + Math.min(...flat.map((q) => q[k]))) / 2);
      const top = [0, 1].map((k) => (Math.max(...flat.map((q) => q[k])) - Math.min(...flat.map((q) => q[k]))) / 2);
      return flat.map((q) => [(q[0] - mid[0]) / top[0], (q[1] - mid[1]) / top[1]]);
    });
    back.value = step; showLoss(loss, info, step); tell();
    const last = vectors.at(-1); const small = [...'abcdefghijklmnopqrstuvwxyz'];
    const nearest = (c) => { const v = last[CHARS.indexOf(c)]; return CHARS[last.reduce((b, u, i) => (CHARS[i] !== c && (b < 0 || cosine(u, v) > cosine(last[b], v)) ? i : b), -1)]; };
    const paired = small.filter((c) => nearest(c) === c.toUpperCase()).length;
    // This describes the weights in data/. Look at the map again after training anew.
    note.textContent = `After training, the marks . , ? ! : form a tight group of their own and the vowels a looser one. For ${paired} of the 26 small letters, the closest character is their own capital. The two directions shown hold ${(100 * share).toFixed(0)}% of the spread. The other 30 are flattened away.`;
  })().catch((e) => { console.error(e); out.textContent = 'The model did not load.'; });
}
