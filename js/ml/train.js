import { CHARS, REACH, DIM, SIZE, createModel, views, encode, chances, sample } from './model.js';
import { adam } from './tensor.js';

export function clean(text) {
  return text
    .replace(/[“”"_*()[\]]/g, ' ').replace(/[‘’`]/g, "'").replace(/\s*(—|--+)\s*/g, ' - ').replace(/;/g, ',').replace(/…/g, '.')
    .split(/\s+/).filter((w) => w && [...w].every((c) => CHARS.includes(c))).join(' ')
    .replace(/ ([.,?!:])/g, '$1').replace(/([.,?!:])[.,:]+/g, '$1');
}

export function roomTexts(html) {
  return [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)]
    .map((m) => m[1].replace(/<sup>[\s\S]*?<\/sup>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, 'and')).join(' ');
}

export function bookText(raw) {
  const body = raw.split(/\*\*\* (?:START|END) OF[^\n]*\n/)[1] ?? raw;
  return body.split(/\r?\n\s*\r?\n/)
    .filter((para) => para.length > 90 && !/[|\\/]{2}|-{4}|\.{4}|^\s*Section \d/m.test(para)).join(' ');
}

export function corpus(html, book, times = 4) {
  const site = clean(roomTexts(html));
  return `${clean(bookText(book))} ${Array(times).fill(site).join(' ')}`;
}

export function initialise(flat, random = Math.random) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const p = views(flat);
  flat.forEach((_, i) => { flat[i] = gauss() / Math.sqrt(DIM); });
  for (const name of ['upBias', 'downBias', 'outBias']) p[name].fill(0);
  p.out.forEach((x, i) => { p.out[i] = x * 0.2; });
  return flat;
}

export function checkGradient(random = Math.random) {
  const flat = initialise(new Float64Array(SIZE), random);
  const model = createModel(flat);
  const ids = Array.from({ length: REACH }, () => Math.floor(random() * CHARS.length));
  const next = Array.from({ length: REACH }, () => Math.floor(random() * CHARS.length));
  const grad = new Float64Array(SIZE); const g = views(grad); const p = views(flat); const none = views(new Float64Array(SIZE));
  model.forward(ids); model.backward(next, g);
  const loss = () => { model.forward(ids); return model.backward(next, none); };
  const worst = {};
  for (const name of Object.keys(p)) {
    let a = 0; let b = 0;
    for (let s = 0; s < 24; s++) {
      const i = Math.floor(random() * p[name].length); const keep = p[name][i]; const e = 1e-5;
      p[name][i] = keep + e; const up = loss();
      p[name][i] = keep - e; const down = loss();
      p[name][i] = keep;
      a += (g[name][i] - (up - down) / (2 * e)) ** 2; b += g[name][i] ** 2;
    }
    worst[name] = Math.sqrt(a / (b || 1));
  }
  return worst;
}

export function createTrainer(text, { steps, batch = 24, rate = 0.006, random = Math.random } = {}) {
  const data = encode(text);
  const cut = Math.floor(data.length * 0.03);
  const flat = initialise(new Float32Array(SIZE), random);
  const model = createModel(flat);
  const grad = new Float32Array(SIZE); const g = views(grad);
  const move = adam(SIZE, { decay: 0.002 });
  const window = (at) => data.slice(at, at + REACH);
  let done = 0;
  return {
    flat, model, length: data.length,
    get done() { return done; },
    step() {
      grad.fill(0);
      let loss = 0;
      for (let b = 0; b < batch; b++) {
        const at = cut + Math.floor(random() * (data.length - cut - REACH - 1));
        model.forward(window(at));
        loss += model.backward(window(at + 1), g, batch);
      }
      const now = Math.min(1, (done + 1) / 200) * (0.03 + 0.97 * 0.5 * (1 + Math.cos(Math.PI * done / steps)));
      move(flat, grad, rate * now);
      done++;
      return loss / batch;
    },
    test() {
      const none = views(new Float32Array(SIZE)); let s = 0; let n = 0;
      for (let at = 0; at + REACH + 1 < cut; at += REACH) { model.forward(window(at)); s += model.backward(window(at + 1), none); n++; }
      return s / n;
    },
    write: (seed, length, temperature) => write(model, seed, length, temperature, random),
  };
}

export function write(model, seed, length, temperature, random = Math.random) {
  let text = seed;
  for (let i = 0; i < length; i++) text += CHARS[sample(chances(model.forward(encode(text.slice(-REACH))), temperature), random)];
  return text;
}

export const CHECKPOINTS = [0, 150, 700, 4000, 30000];
