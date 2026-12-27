// Small things every other file needs: colours, easing, DOM helpers.

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/** The colours of style.css, for the canvases. */
export const site = {
  bg: '#0b0b0c', fg: '#ece6d8', dim: '#a19a8c', line: '#4a463f',
  one: '#3987e5', two: '#c98500',
};
export const MONO = '"JetBrains Mono", monospace';

export const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// An OKLCH wheel: equal steps of angle look like equal steps of colour, and no
// angle is brighter than another.
const WHEEL = 96;
const makeWheel = (L) => Array.from({ length: WHEEL }, (_, i) => {
  const h = (i / WHEEL) * 2 * Math.PI;
  const C = 0.125;
  const a = C * Math.cos(h); const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.round(255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
  return `rgb(${rgb.join(' ')})`;
});
const wheel = makeWheel(0.79);

/** Index on the wheel for the angle of a complex number. */
export const hueIndex = (re, im) => {
  const turn = Math.atan2(im, re) / (2 * Math.PI) + 1;
  return Math.floor((turn % 1) * WHEEL);
};
export const hueColour = (re, im) => wheel[hueIndex(re, im)];
export const wheelColour = (i) => wheel[i];

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children);
  return node;
}

/** Size a full-screen canvas for the display and return its 2D context. */
export function fitLayer(canvas, w, h) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** Counts every change a room makes to its own picture. */
export const picture = { stamp: 0 };

// ---- pieces for the rooms -------------------------------------------------

/**
 * A canvas that keeps itself sharp and redraws only when told to.
 * `draw(ctx, w, h)` always starts from a cleared canvas.
 */
export function stage(parent, { label, draw, grab = false }) {
  const canvas = el('canvas', { class: grab ? 'stage grab' : 'stage', role: 'img', 'aria-label': label });
  parent.append(canvas);
  const ctx = canvas.getContext('2d');
  let queued = 0;
  const self = { canvas, w: 0, h: 0, redraw, now: paint };
  function paint() {
    cancelAnimationFrame(queued);
    queued = 0;
    const box = [canvas.clientWidth, canvas.clientHeight];
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = Math.round(box[0] * dpr); const H = Math.round(box[1] * dpr);
    if (!W || !H) return;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    [self.w, self.h] = box;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, self.w, self.h);
    draw(ctx, self.w, self.h);
    picture.stamp++;
  }
  function redraw() { if (!queued) queued = requestAnimationFrame(paint); }
  new ResizeObserver(paint).observe(canvas);
  return self;
}

export function button(parent, label, onclick, props = {}) {
  const b = el('button', { type: 'button', class: 'btn', onclick, ...props }, label);
  parent.append(b);
  return b;
}

/** A row of buttons where exactly one is pressed. */
export function choice(parent, label, options, onpick) {
  const group = el('span', { class: 'group', role: 'group', 'aria-label': label });
  const buttons = options.map((name, i) => button(group, name, () => pick(i), { 'aria-pressed': String(i === 0) }));
  function pick(i) {
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    onpick(i);
  }
  parent.append(group);
  return pick;
}

export function slider(parent, { label, min, max, step = 1, value, format = String, oninput }) {
  const out = el('output', {}, format(value));
  const input = el('input', { type: 'range', min, max, step, value, 'aria-label': label, 'aria-valuetext': format(value) });
  const show = () => {
    out.textContent = format(+input.value);
    input.setAttribute('aria-valuetext', out.textContent);
  };
  input.addEventListener('input', () => { show(); oninput(+input.value); });
  parent.append(el('label', { class: 'slider' }, label, input, out));
  return { input, get value() { return +input.value; }, set value(v) { input.value = v; show(); } };
}

export const controls = (parent) => { const d = el('div', { class: 'controls' }); parent.append(d); return d; };
export const readout = (parent, props = {}) => { const p = el('p', { class: 'readout', ...props }); parent.append(p); return p; };
export const count = (n) => Math.round(n).toLocaleString('en-US');

/** A box around a stage's canvas, so buttons can be placed over the drawing. */
function field(view) {
  if (!view.field) {
    view.field = el('div', { class: 'field' });
    view.canvas.replaceWith(view.field);
    view.field.append(view.canvas);
  }
  return view.field;
}

/**
 * Things to drag. Each is a real button over the drawing, so a pointer can pull
 * it and the arrow keys can nudge it. `at(i)` gives pixels, `move(i, x, y)`
 * takes them. Call `place()` whenever the points have moved.
 */
export function grips(view, { count: n, label, at, move, step = 8 }) {
  const box = field(view);
  const buttons = Array.from({ length: n }, (_, i) => {
    const b = el('button', { type: 'button', class: 'grip', 'aria-label': `${label(i)}. Move it with the arrow keys.` });
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => {
      if (!b.hasPointerCapture(e.pointerId)) return;
      const r = view.canvas.getBoundingClientRect();
      move(i, clamp(e.clientX - r.left, 0, view.w), clamp(e.clientY - r.top, 0, view.h));
    });
    b.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      const [x, y] = at(i);
      move(i, clamp(x + d[0] * step, 0, view.w), clamp(y + d[1] * step, 0, view.h));
    });
    box.append(b);
    return b;
  });
  return {
    place() { if (view.w) buttons.forEach((b, i) => { const [x, y] = at(i); b.style.transform = `translate(${x}px, ${y}px)`; }); },
    show(on) { buttons.forEach((b) => { b.hidden = !on; }); },
  };
}

/**
 * A crosshair for a drawing that is worked with a pointer. With focus, the
 * arrows move it and Space or Enter presses. x and y run from 0 to 1.
 */
export function crosshair(view, { x = 0.5, y = 0.5, step = 0.04, what, onmove, onpress }) {
  const box = field(view);
  const mark = el('span', { class: 'cross', 'aria-hidden': 'true' });
  box.append(mark);
  const c = view.canvas;
  c.tabIndex = 0;
  c.setAttribute('role', 'application');
  c.setAttribute('aria-label', `${c.getAttribute('aria-label')} ${what}`);
  const self = { x, y };
  const place = () => { mark.style.left = `${self.x * 100}%`; mark.style.top = `${self.y * 100}%`; };
  c.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      self.x = clamp(self.x + d[0] * step); self.y = clamp(self.y + d[1] * step);
      onmove?.(self.x, self.y);
    } else if (e.key === ' ' || e.key === 'Enter') onpress?.(self.x, self.y);
    else return;
    e.preventDefault();
    place();
  });
  place();
  return self;
}

/** Report a pointer held down and dragged over a stage, in pixels. */
export function dragging(view, { start, move, end }) {
  const c = view.canvas;
  c.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    c.setPointerCapture(e.pointerId);
    start?.(e.offsetX, e.offsetY);
  });
  c.addEventListener('pointermove', (e) => { if (c.hasPointerCapture(e.pointerId)) move?.(e.offsetX, e.offsetY); });
  for (const type of ['pointerup', 'pointercancel']) c.addEventListener(type, () => end?.());
}

/**
 * Several small exhibits in one room, one on screen at a time. An exhibit's
 * `open` runs when it is chosen and whenever its room opens again.
 */
export function exhibits(root, label, parts, onswitch) {
  const bar = controls(root); bar.classList.add('exhibits');
  const boxes = parts.map(() => el('div'));
  const made = parts.map(() => null);
  let now = -1;
  const open = (i) => {
    now = i;
    boxes.forEach((b, j) => { b.hidden = i !== j; });
    made[i] ??= parts[i][1](boxes[i], () => now === i) ?? {};
    made[i].open?.();
  };
  choice(bar, label, parts.map(([name]) => name), (i) => { if (i !== now) onswitch?.(); open(i); });
  root.append(...boxes);
  open(0);
  return { open: () => made[now].open?.() };
}

/** Call `step` every frame while it returns true. */
export function loop(step) {
  let raf = 0;
  const tick = (now) => { raf = 0; if (step(now) !== false) self.start(); };
  const self = {
    get on() { return raf !== 0; },
    start() { if (!raf) raf = requestAnimationFrame(tick); },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };
  return self;
}

export const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/** An arrow from (x, y) to (u, v), with a head of the given size. */
export function arrow(ctx, x, y, u, v, head = 8) {
  const a = Math.atan2(v - y, u - x);
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(u, v);
  ctx.moveTo(u - head * Math.cos(a - 0.45), v - head * Math.sin(a - 0.45));
  ctx.lineTo(u, v);
  ctx.lineTo(u - head * Math.cos(a + 0.45), v - head * Math.sin(a + 0.45));
  ctx.stroke();
}
