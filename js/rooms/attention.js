// The attention weights of the model in the next room, letter by letter.

import { ask, about, showLoss } from '../ml/client.js';
import { CHARS, REACH } from '../ml/model.js';
import { site, stage, button, controls, readout, el, clamp, MONO } from '../site.js';

export default function mount(root, { loss }) {
  let text = 'The square has four sides'; let weights = null; let at = text.length - 1; let ahead = false; let info = null; let turn = 0;
  const show = (c) => (c === ' ' ? '␣' : c);
  const place = (w) => { const n = Math.max(text.length, 1); const gap = Math.min((w - 16) / n, 34); return { gap, x: (i) => w / 2 + (i - (n - 1) / 2) * gap }; };

  const view = stage(root, {
    label: 'A phrase. Arcs run from the chosen letter to the letters it pays attention to.',
    draw(ctx, w, h) {
      const { gap, x } = place(w); const base = h - 74;
      ctx.textAlign = 'center';
      const row = weights?.[at];
      if (row) {
        row.forEach((v, j) => {
          const forward = j > at;
          ctx.strokeStyle = forward ? site.two : site.one; ctx.lineWidth = Math.max(0.6, v * 22); ctx.globalAlpha = clamp(0.25 + v * 2, 0, 0.95); ctx.lineCap = 'round';
          ctx.beginPath();
          if (j === at) ctx.arc(x(at), base - 34, 8, 0.7 * Math.PI, 2.3 * Math.PI);
          else {
            // The furthest arc just fits, and none share a height.
            const rise = 24 + (base - 58) * (Math.abs(j - at) / Math.max(text.length - 1, 8)) ** 0.75;
            ctx.moveTo(x(at), base - 22); ctx.bezierCurveTo(x(at), base - 22 - rise * 1.3, x(j), base - 22 - rise * 1.3, x(j), base - 22);
          }
          ctx.stroke(); ctx.globalAlpha = 1;
          // The same weight again as a bar, which is easier to compare.
          ctx.fillStyle = forward ? site.two : site.one;
          ctx.fillRect(x(j) - gap * 0.3, base + 18, gap * 0.6, Math.max(1, v * 50));
        });
      }
      ctx.font = `${clamp(gap * 1.25, 11, 26)}px ${MONO}`;
      [...text].forEach((c, i) => {
        const hidden = row && i > at && !ahead;
        ctx.fillStyle = i === at ? site.fg : hidden ? site.line : site.dim;
        ctx.fillText(show(c), x(i), base);
        if (i === at) ctx.fillRect(x(i) - gap * 0.36, base + 8, gap * 0.72, 2);
      });
      ctx.textAlign = 'left';
    },
  });
  view.canvas.classList.add('mid');
  view.canvas.tabIndex = 0;
  view.canvas.setAttribute('role', 'application');
  view.canvas.setAttribute('aria-label', 'A phrase and the attention of one letter in it. Left and right choose the letter.');
  const choose = (i) => { i = clamp(i, 0, text.length - 1); if (i !== at) { at = i; tell(); } };
  const point = (e) => { const { gap, x } = place(view.w); choose(Math.round((e.offsetX - x(0)) / gap)); };
  view.canvas.addEventListener('pointermove', point);
  view.canvas.addEventListener('pointerdown', point);
  view.canvas.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); choose(at + d); }
  });

  const row = controls(root);
  const input = el('input', { type: 'text', value: text, maxlength: REACH, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  row.append(el('label', { class: 'wide' }, 'phrase', input));
  input.addEventListener('input', () => { text = [...input.value].filter((c) => CHARS.includes(c)).join('').slice(0, REACH); at = Math.max(0, text.length - 1); look(); });
  const peek = button(row, 'let letters look ahead', () => { ahead = !ahead; peek.setAttribute('aria-pressed', String(ahead)); look(); }, { 'aria-pressed': 'false' });
  const out = readout(root, { 'aria-live': 'polite' });
  const why = el('p', { class: 'note', style: 'min-height:4.4em' }); root.append(why);

  async function look() {
    why.textContent = ahead
      ? 'Now letters can see what comes after them. That would be cheating. While it learns, the model is asked to guess the next letter, and with this switch the answer is already on the page. It would copy it and learn nothing else.'
      : `The model reads up to ${REACH} characters and knows ${CHARS.length}: letters, the space and a little punctuation. Letters after the chosen one are dimmed, because it is not allowed to see them.`;
    if (!text) { weights = null; tell(); return; }
    const mine = ++turn;
    try {
      info ??= await about();
      showLoss(loss, info, info.checkpoints.length - 1);
      const w = await ask('attend', { text, ahead, file: info.checkpoints.at(-1).file });
      if (mine === turn) { weights = w; tell(); }
    } catch (e) { console.error(e); if (mine === turn) { weights = null; view.redraw(); out.textContent = 'The model did not load.'; } }
  }
  function tell() {
    const r = weights?.[at];
    if (!r) out.textContent = text ? '' : 'Type something for it to read.';
    else {
      const top = r.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]).slice(0, 3).filter(([v]) => v > 0.02);
      out.textContent = `Letter ${at + 1}, “${show(text[at])}”, looks at ${top.map(([v, j]) => `${j === at ? 'itself' : `“${show(text[j])}” (${j < at ? `${at - j} back` : `${j - at} ahead`})`} ${(100 * v).toFixed(0)}%`).join(', ')}.`;
    }
    view.redraw();
  }
  look();
}
