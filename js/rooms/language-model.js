// The tiny model continues whatever the visitor types, one character at a time.
// It runs in a worker. The bars are its real chances for the next character.

import { ask, about, showLoss, checkpointName } from '../ml/client.js';
import { CHARS, VOCAB, sample } from '../ml/model.js';
import { softmax } from '../ml/tensor.js';
import { button, controls, slider, readout, el, reduced } from '../site.js';

const BARS = 8;
const ENOUGH = 600;
const show = (c) => (c === ' ' ? 'space' : c);

export default function mount(root, { loss, isOpen }) {
  let info = null; let step = 4; let heat = 0.7;
  let given = 'The square '; let grown = []; let scores = null;
  let writing = false; let timer = 0; let turn = 0;

  const input = el('input', { type: 'text', value: given, maxlength: 60, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const row = controls(root); row.style.marginTop = '0';
  row.append(el('label', { class: 'wide' }, 'begin with', input));
  const go = button(row, 'write', () => (writing ? pause() : start()));
  button(row, 'one letter', () => { pause(); write(); });
  button(row, 'start again', () => { pause(); clear(); });

  const said = el('span', { class: 'given' }); const page = el('p', { class: 'speech', style: 'margin-top:1rem' }, said); root.append(page);
  const bars = el('div', { class: 'guesses', role: 'group', 'aria-label': 'Its top guesses for the next character. Press one to choose it.' }); root.append(bars);
  const rows = Array.from({ length: BARS }, () => {
    const b = el('button', { type: 'button' }, el('span', {}), el('span', {}, el('i', {})), el('b', {}));
    b.addEventListener('click', () => choose(+b.dataset.c));
    bars.append(b);
    return b;
  });
  const row2 = controls(root);
  slider(row2, { label: 'temperature', min: 0.1, max: 2, step: 0.05, value: heat, format: (v) => v.toFixed(2), oninput: (v) => { heat = v; paint(); } });
  const back = slider(row2, {
    label: 'training', min: 0, max: 4, value: step, format: (i) => (info ? checkpointName(info.checkpoints[i]) : '…'),
    oninput: (i) => { step = i; showLoss(loss, info, i); think(); tell(); },
  });
  const out = readout(root, { style: 'min-height:3.1em' });

  const text = () => given + grown.join('');
  function odds() {
    const p = new Float64Array(VOCAB);
    softmax(p, scores.map((s) => s / heat), 1, VOCAB);
    return p;
  }
  /** Ask for the next guesses. Resolves false if something newer was asked. */
  async function think() {
    const mine = ++turn;
    const s = await ask('guess', { text: text() || ' ', file: info.checkpoints[step].file });
    if (mine !== turn) return false;
    scores = s; paint();
    return true;
  }
  function paint() {
    if (!scores) return;
    const p = odds(); const top = [...p.keys()].sort((a, b) => p[b] - p[a]).slice(0, BARS);
    rows.forEach((b, i) => {
      const c = top[i]; b.dataset.c = c;
      b.children[0].textContent = show(CHARS[c]);
      b.children[1].firstChild.style.transform = `scaleX(${p[c]})`;
      b.children[2].textContent = `${(100 * p[c]).toFixed(p[c] < 0.0995 ? 1 : 0)}%`;
      b.setAttribute('aria-label', `${show(CHARS[c])}, ${(100 * p[c]).toFixed(0)} percent`);
    });
  }
  function put(c, chosen) {
    grown.push(CHARS[c]);
    page.append(el('span', { class: chosen ? 'wet chosen' : 'wet' }, CHARS[c]));
    page.scrollTop = page.scrollHeight;
  }
  async function write() {
    if (!scores) return;
    put(sample(odds()), false);
    await think();
  }
  async function choose(c) { if (!scores) return; clearTimeout(timer); put(c, true); if (await think() && writing) next(); }
  function next() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!writing) return;
      if (!isOpen() || grown.length >= ENOUGH) { pause(); return; }
      const before = grown.length;
      await write();
      if (writing && grown.length > before) next();
    }, reduced.matches ? 30 : 95);
  }
  function start() { if (!scores) return; if (grown.length >= ENOUGH) clear(); writing = true; go.textContent = 'pause'; next(); }
  function pause() { writing = false; clearTimeout(timer); go.textContent = 'write'; }
  function clear() { grown = []; page.replaceChildren(said); if (info) think(); }

  input.addEventListener('input', () => {
    pause();
    given = [...input.value].filter((c) => CHARS.includes(c)).join('');
    said.textContent = given;
    clear(); tell();
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); start(); } });

  function tell() {
    const lost = input.value.length - given.length;
    const c = info.checkpoints[step];
    out.textContent = (lost ? `It only knows ${VOCAB} characters, so ${lost} of yours ${lost === 1 ? 'was' : 'were'} left out. ` : '')
      + (step === 0 ? 'Before training, every character is as likely as any other.'
        : `After ${c.step.toLocaleString('en-US')} steps it gives the right next letter a ${(100 * Math.exp(-c.loss)).toFixed(0)}% chance, on text it has never seen. Guessing blindly would give ${(100 / VOCAB).toFixed(1)}%.`);
  }

  said.textContent = given;
  about().then((i) => { info = i; back.value = step; showLoss(loss, info, step); tell(); return think(); })
    .catch((e) => { console.error(e); out.textContent = 'The model did not load.'; });
}
