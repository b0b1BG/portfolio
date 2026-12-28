import { ZEROS, END, T_MAX, zeta } from './zeta.js';
import { site, reduced, clamp, mix, smooth, el, hueColour, picture } from './site.js';
import { createCurve } from './curve.js';
import { createPrimes } from './primes.js';
import { createInk } from './ink.js';
import { createRail } from './rail.js';
import { createThreads } from './threads.js';
import { createLasso } from './lasso.js';
import { createLoss } from './loss.js';
import { createKeys } from './keys.js';
import { createSound } from './sound.js';

const PX = 320;
const SCREENS = 1.5;
const STIR = 1.4;
const LINE = END + 0.35;
const DONE = END + 0.95;

const $ = (s) => document.querySelector(s);
const root = document.documentElement;

root.classList.add('js');
root.classList.remove('boot');
const roomEls = [...document.querySelectorAll('.room')];
const intro = $('#intro'); const ending = $('#ending'); const missing = $('#missing');
const links = [...document.querySelectorAll('.menu a')];
const names = links.map((a) => ({ name: a.textContent, href: a.getAttribute('href') }));
const wings = [...document.querySelectorAll('.menu .wing')].map((g) => {
  const own = [...g.querySelectorAll('a')];
  return { name: g.querySelector('h2').textContent.toLowerCase(), first: links.indexOf(own[0]), last: links.indexOf(own.at(-1)) };
});

const layer = (id) => { const c = el('canvas', { id, class: 'layer', 'aria-hidden': 'true' }); document.body.append(c); return c; };
const curve = createCurve(layer('curve'));
const primes = createPrimes(layer('primes'));
const inkCanvas = layer('ink');
const ink = createInk(inkCanvas);
const rail = createRail({ names, wings, onseek: (t) => go(t) });
const threads = createThreads({ roomEls, rail });
const lasso = createLasso({ rail });
const loss = createLoss(layer('loss'));
const spacer = el('div', { 'aria-hidden': 'true' });
const readout = el('p', { id: 'readout', class: 'chrome', 'aria-hidden': 'true' });
const readT = el('span'); const readZ = el('span', { class: 'value' });
readout.append(readT, readZ);
document.body.append(spacer, readout);
const menu = $('#menu'); menu.classList.add('chrome');
const details = menu.querySelector('details');

let w = 0; let h = 0; let railW = 0; let stripH = 0;
let t = 0;
let setY = 0;
let jump = null;
let raf = 0;
let lastFrame = 0;

const visited = new Set();
const amps = ZEROS.map(() => 0);
const loaded = ZEROS.map(() => null);
const running = ZEROS.map(() => null);
let shown = new Set();
let wasStill = -1;

const scenes = [{ el: intro, from: -1, to: 0.12 }, ...roomEls.map((e, i) => {
  const z = ZEROS[i];
  return { el: e, from: z - Math.min(0.6, (z - (ZEROS[i - 1] ?? 0)) / 4), to: z + Math.min(0.6, ((ZEROS[i + 1] ?? END) - z) / 4) };
})];
const LAST = scenes.length - 1;
const COLLAPSE = scenes[LAST].to;

export const invalidate = () => { if (!raf) raf = requestAnimationFrame(frame); };

function ensure(i) {
  const play = roomEls[i].querySelector('.play');
  if (!play) { running[i] ??= {}; loaded[i] ??= Promise.resolve(); return loaded[i]; }
  loaded[i] ??= import(`./rooms/${roomEls[i].id}.js`).then((m) => {
    running[i] = m.default(play, {
      gamma: ZEROS[i], rail, invalidate, curve, sound, loss: loss.of(i + 1),
      isOpen: () => shown.has(i + 1),
    });
    ink?.forget(i + 1);
    invalidate();
  }).catch((e) => { console.error(`room ${roomEls[i].id}:`, e); });
  return loaded[i];
}

function visit(i) {
  if (visited.has(i)) return;
  visited.add(i);
  rail.seen(i);
  sound.add(i);
  if (reduced.matches) amps[i] = 1;
  tally();
  invalidate();
}

function tally() {
  const left = ZEROS.map((_, k) => k).filter((k) => !visited.has(k));
  missing.hidden = !left.length;
  const few = left.length <= 6 ? left.flatMap((k, n) => [n ? ', ' : ': ', el('a', { href: names[k].href }, names[k].name)]) : [];
  missing.replaceChildren(`You have opened ${visited.size} of the ${ZEROS.length} rooms. The faint line is what the rest would add`, ...few, '.');
}

function stirring(at) {
  if (at >= COLLAPSE) return { a: LAST, b: null, s: 0, m: 0, alpha: 1, rest: -1 };
  const i = scenes.findIndex((s) => at <= s.to);
  if (at >= scenes[i].from) return { a: i, b: null, s: 0, m: 0, alpha: 1, rest: i };
  const start = scenes[i - 1].to; const gap = scenes[i].from - start;
  const L = Math.min(gap / 2, STIR);
  const out = at - start; const into = scenes[i].from - at;
  return {
    a: i - 1, b: i, rest: -1,
    s: clamp(Math.min(out, into) / L),
    m: smooth(gap * 0.4, gap * 0.6, out),
    alpha: 1 - smooth(0.9, 2.1, Math.min(out, into)),
    clear: smooth(0.05, Math.min(0.75, gap * 0.45), Math.min(i === 1 ? 9 : out, into)),
    distance: Math.min(i === 1 ? 9 : out, into),
  };
}

const sceneAt = (at) => {
  if (at >= COLLAPSE) return null;
  const v = stirring(at);
  if (v.rest >= 0) return v.rest;
  return v.alpha > 0.3 ? (v.m < 0.5 ? v.a : v.b) : null;
};

let knots = [[0, 0]];
function survey() {
  const stops = [0, ...ZEROS, END, T_MAX];
  knots = [[0, 0]];
  for (let i = 1; i < stops.length; i++) {
    const gap = stops[i] - stops[i - 1];
    const least = i === 1 ? 0 : SCREENS * h;
    knots.push([stops[i], knots[i - 1][1] + Math.max(gap * PX, least)]);
  }
}
function along(v, from, to) {
  let i = 1;
  while (i < knots.length - 1 && v > knots[i][from]) i++;
  const a = knots[i - 1]; const b = knots[i];
  return a[to] + ((v - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
}
const yOf = (v) => along(v, 0, 1);
const tOf = (y) => clamp(along(y, 1, 0), 0, T_MAX);

function setT(v) {
  t = clamp(v, 0, T_MAX);
  setY = yOf(t);
  scrollTo(0, setY);
  setY = scrollY;
}

function go(v) { jump = null; setT(v); invalidate(); }

async function fly(v, { push = true, focus = false } = {}) {
  details.open = false;
  lasso.close();
  const to = sceneAt(v);
  if (to > 0) await Promise.race([ensure(to - 1), new Promise((r) => setTimeout(r, 500))]);
  if (push && location.hash !== hashFor(v)) history.pushState(null, '', hashFor(v));
  if (reduced.matches || Math.abs(v - t) < 0.02) {
    go(v);
  } else {
    jump = { from: sceneAt(t), to, t0: t, t1: v, start: performance.now(), ms: 1300, seed: Math.round(v) };
    if (jump.from === to) jump.from = jump.to = null;
    if (jump.from != null) takeInk(jump.from);
    if (to != null) takeInk(to);
    invalidate();
  }
  if (focus && to > 0) {
    const wait = reduced.matches ? 60 : 1400;
    setTimeout(() => !jump && shown.has(to) && scenes[to].el.querySelector('h2').focus({ preventScroll: true }), wait);
  }
}

function step(by) {
  const at = jump ? jump.t1 : t;
  const stops = [0, ...ZEROS, T_MAX];
  let i = at >= END ? stops.length - 1 : stirring(at).rest;
  if (i < 0) i = by > 0 ? stops.findIndex((z) => z > at) - 1 : stops.findIndex((z) => z > at);
  const to = i + by;
  if (to < 0 || to >= stops.length) return false;
  if (to === stops.length - 1 || to === 0) fly(stops[to]); else fly(stops[to], { focus: true });
  return true;
}

const hashFor = (v) => `#t=${v.toFixed(4)}`;

function fromHash() {
  const m = /^#t=(\d+(?:\.\d+)?)/.exec(location.hash);
  if (m) {
    const v = clamp(+m[1], 0, T_MAX);
    return ZEROS.find((z) => Math.abs(z - v) < 1e-3) ?? v;
  }
  const i = roomEls.findIndex((e) => `#${e.id}` === location.hash);
  if (i >= 0) return ZEROS[i];
  return location.hash === '#ending' ? T_MAX : 0;
}

let hashTimer = 0;
function rememberHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    if (!jump && location.hash !== hashFor(t)) history.replaceState(null, '', hashFor(t));
  }, 180);
}

function show(set) {
  for (const [i, s] of scenes.entries()) {
    const on = set.has(i);
    s.el.classList.toggle('on', on);
    s.el.inert = !on;
  }
  const before = shown;
  shown = set;
  set.forEach((i) => { if (i > 0 && !before.has(i)) running[i - 1]?.open?.(); });
  links.forEach((a, i) => (set.has(i + 1) ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
}
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

function takeInk(i) {
  if (!ink || ink.lost || reduced.matches) return;
  if (ink.has(i) && taken.get(i) === picture.stamp) return;
  ink.take(i, [scenes[i].el]);
  taken.set(i, picture.stamp);
}
const taken = new Map();

let idle = 0;
function takeSoon() {
  clearTimeout(idle);
  idle = setTimeout(() => {
    if (jump || wasStill < 0 || !shown.has(wasStill)) return;
    const stamp = picture.stamp;
    (window.requestIdleCallback ?? setTimeout)(() => {
      if (stamp !== picture.stamp || wasStill < 0 || jump) return;
      takeInk(wasStill);
      const next = [wasStill + 1, wasStill - 1].find((i) => i > 0 && i <= LAST && running[i - 1] && ink && !ink.has(i));
      if (next) { takeInk(next); takeSoon(); }
    });
  }, 350);
}
for (const type of ['click', 'input', 'keyup', 'pointerup']) {
  addEventListener(type, () => { picture.stamp++; takeSoon(); }, { passive: true });
}

function frame(now) {
  raf = 0;
  const dt = Math.min(50, now - lastFrame || 16);
  lastFrame = now;
  let again = false;

  const before = t;
  if (jump) {
    const k = clamp((now - jump.start) / jump.ms);
    const e = k * k * (3 - 2 * k);
    t = mix(jump.t0, jump.t1, e);
    if (k >= 1) { const end = jump.t1; jump = null; setT(end); }
    again = true;
  } else if (Math.abs(scrollY - setY) > 1) {
    t = tOf(scrollY);
    setY = scrollY;
  }

  const v = jump ? flight(now) : stirring(t);
  const still = reduced.matches;
  if (still && !jump && v.rest < 0 && v.b != null) {
    v.a = v.m < 0.5 ? v.a : v.b; v.b = null; v.s = 0; v.gone = v.distance > 0.3 || v.a === 0;
  }
  const { ox, oy } = curve.view();
  const tau = jump || t <= COLLAPSE ? 0 : clamp((t - COLLAPSE) / (END - COLLAPSE));
  const collapsing = tau > 0 && !still;
  const ended = !jump && t >= END;

  if (!jump) {
    ZEROS.forEach((z, i) => {
      if (Math.abs(z - t) < 2.4) ensure(i);
      const crossed = (before - z) * (t - z) <= 0 && Math.abs(t - before) < 4;
      if (v.rest === i + 1 || (crossed && before !== t)) visit(i);
    });
  }
  const useInk = ink && !ink.lost && !still;
  const moving = v.s > 0 || collapsing;
  if (useInk && moving && !ended) {
    if (!jump && wasStill === v.a && v.a != null) takeInk(v.a);
    if (v.alpha > 0) for (const i of [v.a, v.b]) if (i != null && !ink.has(i)) takeInk(i);
  }
  if (!jump) { wasStill = v.rest >= 0 ? v.rest : -1; if (wasStill >= 0) takeSoon(); }
  if (ink) {
    ink.draw(useInk && !ended ? {
      a: v.a, b: v.b, s: v.s, m: v.m, tau: collapsing ? tau : 0, seed: v.seed ?? v.a, ox, oy,
      alpha: v.alpha * smooth(0, 0.05, Math.max(v.s, collapsing ? tau * 2 : 0)),
    } : {});
  }
  inkCanvas.dataset.live = useInk && moving && !ended ? '1' : '';

  const set = new Set();
  let solid = 0;
  if (!ended && !v.gone) {
    solid = useInk ? 1 - smooth(0, 0.06, Math.max(v.s, collapsing ? tau * 2 : 0)) : still ? 1 : 1 - smooth(0, 0.6, Math.max(v.s, tau));
    const i = v.b != null && v.m >= 0.5 ? v.b : v.a;
    if (solid > 0 && i != null) set.add(i);
  }
  if (!sameSet(set, shown)) show(set);
  set.forEach((i) => { scenes[i].el.style.opacity = solid; });

  running.forEach((r, i) => r?.frame?.(set.has(i + 1) || v.a === i + 1 || v.b === i + 1 ? 1 - clamp(v.s * 2.5) : 0));

  const dimmed = jump ? 0.75 : t < 1 || t > COLLAPSE ? 1 : mix(0.13, 1, v.rest > 0 ? 0 : v.clear ?? 1);
  let curveAlpha = dimmed;
  if (t > COLLAPSE && !jump) curveAlpha = mix(0.13, 1, smooth(0, 0.35, tau));
  if (t < 1) curveAlpha = smooth(0.1, 0.5, t);
  if (still && [...set].some((i) => i > 0)) curveAlpha = 0.13;
  if (ended) curveAlpha = 0;
  curve.draw(t, curveAlpha, collapsing && !ended ? tau : 0);

  for (const i of visited) {
    if (amps[i] < 1) { amps[i] = Math.min(1, amps[i] + dt / 900); again = true; }
  }
  const eased = amps.map((a) => smooth(0, 1, a));
  if (ended) {
    const grow = still ? 1 : smooth(LINE, DONE, t);
    const floor = ending.offsetHeight + 12;
    primes.finale({
      amps: eased, alpha: 1, ox, oy, floor, grow,
      widen: still ? 1 : smooth(END + 0.02, LINE, t),
      point: still ? 0 : 4 * (1 - smooth(END + 0.1, LINE, t)),
    });
    const text = still ? 1 : smooth(DONE - 0.12, DONE + 0.05, t);
    ending.style.opacity = text;
    ending.classList.toggle('on', text > 0);
    ending.inert = text < 0.5;
  } else {
    if (collapsing && tau > 0.75) {
      primes.finale({ amps: eased, alpha: 1, ox, oy, floor: 0, grow: 0, widen: 0, point: 4 * smooth(0.75, 1, tau) });
    } else {
      primes.strip(eased, 1, collapsing ? tau : 0, ox, oy);
    }
    ending.classList.remove('on');
    ending.inert = true;
  }

  const dark = still || jump ? 1 : 1 - smooth(0.7, 0.97, tau) * (1 - smooth(LINE, DONE, t));
  rail.draw(t, collapsing && !ended ? tau : 0, still || jump ? 1 : ended ? smooth(LINE, DONE, t) : 1, ox, oy);
  lasso.draw(t < 0.12 ? 1 : dark);
  readout.style.opacity = dark;
  menu.style.opacity = details.open ? 1 : dark;
  const open = [...set].find((i) => i > 0) ?? 0;
  threads.draw(open - 1, ended ? 0 : solid * (open ? 1 : 0.6) * (collapsing ? 0 : 1));
  loss.show(open, open ? solid : 0);
  if (t > ZEROS[LAST - 1] - 2) lastWord();
  const [re, im] = zeta(t);
  readT.textContent = `t = ${t.toFixed(4)}`;
  const f = (x) => `${x < -0.00005 ? '−' : ' '}${Math.abs(x).toFixed(4)}`;
  readZ.textContent = t < 0.12 ? '' : `   ζ(½ + it) = ${f(re)} ${im < -0.00005 ? '−' : '+'} ${Math.abs(im).toFixed(4)}i`;
  readT.style.color = Math.hypot(re, im) > 0.02 ? hueColour(re, im) : site.fg;

  if (t !== before) rememberHash();
  if (again) invalidate();
}

let asked = false;
async function lastWord() {
  if (asked) return;
  asked = true;
  const line = $('#last-word');
  try {
    const { oneLine } = await import('./ml/client.js');
    line.replaceChildren(el('q', {}, await oneLine()), el('span', {}, 'written by a 13,000-parameter language model running on this page'));
    line.hidden = false;
    invalidate();
  } catch (e) { console.error('last word:', e); }
}

function flight(now) {
  const k = clamp((now - jump.start) / jump.ms);
  return {
    a: jump.from, b: jump.to, rest: -1, alpha: 1, seed: jump.seed,
    s: clamp(k < 0.5 ? k / 0.42 : (1 - k) / 0.42),
    m: smooth(0.4, 0.6, k),
  };
}

function resize() {
  const W = innerWidth; const H = innerHeight;
  if (W === w && H === h) return;
  const style = getComputedStyle(root);
  [w, h] = [W, H];
  railW = parseFloat(style.getPropertyValue('--rail'));
  stripH = parseFloat(style.getPropertyValue('--strip'));
  survey();
  spacer.style.height = `${yOf(T_MAX) + h}px`;
  curve.resize(w, h, railW, stripH);
  primes.resize(w, h, railW, stripH);
  ink?.resize(w, h);
  rail.resize(w, h, railW);
  loss.resize(railW > 40 ? 58 : 14, h, railW > 40 ? 52 : 48, stripH);
  setT(t);
  invalidate();
}

const sound = createSound(visited);
createKeys({ sound, step, lasso, room: (i) => fly(ZEROS[i], { focus: true }) });

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#"]');
  if (a) {
    const i = roomEls.findIndex((r) => `#${r.id}` === a.getAttribute('href'));
    if (i >= 0) { e.preventDefault(); fly(ZEROS[i], { focus: true }); return; }
  }
  if (!e.target.closest?.('#menu')) details.open = false;
});
document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') { picture.stamp++; takeSoon(); } }, true);
addEventListener('scroll', invalidate, { passive: true });
for (const type of ['wheel', 'touchstart']) {
  addEventListener(type, () => { if (jump) go(jump.t1); }, { passive: true });
}
addEventListener('resize', resize);
addEventListener('popstate', () => fly(fromHash(), { push: false }));
reduced.addEventListener('change', invalidate);

let cursor = null;
addEventListener('pointermove', (e) => {
  if (cursor && ink && inkCanvas.dataset.live) {
    ink.push(e.clientX, e.clientY, e.clientX - cursor[0], e.clientY - cursor[1]);
    invalidate();
  }
  cursor = [e.clientX, e.clientY];
}, { passive: true });

tally();
history.scrollRestoration = 'manual';
t = fromHash();
history.replaceState(null, '', location.hash ? hashFor(t) : location.href);
resize();
{
  const first = t; let moved = false;
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(type, () => { moved = true; }, { once: true, passive: true });
  const hold = () => { if (!moved && !jump && Math.abs(t - first) + Math.abs(scrollY - yOf(first)) > 0.01) go(first); };
  if (first > 0) addEventListener('load', () => { hold(); requestAnimationFrame(() => requestAnimationFrame(hold)); });
}
document.fonts.ready.then(() => { scenes.forEach((_, i) => ink?.forget(i)); invalidate(); });
