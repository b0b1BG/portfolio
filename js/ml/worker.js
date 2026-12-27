// Runs the language model off the main thread, so scrolling stays smooth.
// client.js imports `answer` directly where module workers are missing.

import { CHARS, DIM, REACH, VOCAB, createModel, encode, chances, sample } from './model.js';

const models = new Map();
/** The model as it was at one checkpoint, loaded once. */
function load(file) {
  if (!models.has(file)) {
    const wait = fetch(new URL(`../../data/${file}`, import.meta.url)).then((r) => {
      if (!r.ok) throw new Error(`${file}: ${r.status}`);
      return r.arrayBuffer();
    }).then((b) => createModel(new Float32Array(b)));
    wait.catch(() => models.delete(file));
    models.set(file, wait);
  }
  return models.get(file);
}
const recent = (text) => encode(text).slice(-REACH);

const JOBS = {
  /** Raw scores for the next character. */
  guess(model, { text }) {
    const { logit, n } = model.forward(recent(text));
    return Array.from(logit.subarray((n - 1) * VOCAB, n * VOCAB));
  },
  /** One row per letter: how it shares its attention. */
  attend(model, { text, ahead }) {
    const { weight, n } = model.forward(recent(text), ahead);
    return Array.from({ length: n }, (_, i) => Array.from(weight.subarray(i * n, (i + 1) * n)));
  },
  letters: (model) => Array.from({ length: VOCAB }, (_, c) => Array.from(model.p.letter.subarray(c * DIM, (c + 1) * DIM))),
  /** One short sentence of its own. */
  line(model, { temperature }) {
    let best = '';
    for (let tries = 0; tries < 12; tries++) {
      let text = '. ';
      while (text.length < 90 && !/[.?!]$/.test(text.slice(2))) text += CHARS[sample(chances(model.forward(recent(text)), temperature))];
      text = text.slice(2);
      if (/^[A-Z].{22,}[.?!]$/.test(text)) return text;
      if (text.length > best.length) best = text;
    }
    return `${best.replace(/\s+\S*$/, '')}.`;
  },
};

export async function answer({ job, file, ...rest }) { return JOBS[job](await load(file), rest); }

if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  addEventListener('message', async ({ data }) => {
    try { postMessage({ id: data.id, value: await answer(data) }); } catch (e) { postMessage({ id: data.id, error: String(e) }); }
  });
}
