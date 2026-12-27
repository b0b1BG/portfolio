// The page as ink. A room is rasterised into particles, the particles are
// carried along a known swirl, and the same swirl played backwards brings the
// next room's text back exactly. Nothing is simulated, so nothing drifts.

import { smooth } from './site.js';

const VORTICES = 7;

/**
 * The blow-up: a self-similar spiral into (ox, oy). Rotation grows like
 * −log(1 − τ), so the last instants hold unboundedly many turns.
 * The vertex shader below has the same few lines.
 */
export function collapse(x, y, tau, ox, oy, unit) {
  const dx = x - ox; const dy = y - oy;
  const left = Math.max(1 - tau, 1e-4);
  const L = -Math.log(left);
  const a = L * (0.9 + 2.4 * Math.exp(-Math.hypot(dx, dy) / (0.35 * unit)));
  const k = left ** 1.15;
  const c = Math.cos(a); const s = Math.sin(a);
  return [ox + k * (c * dx - s * dy), oy + k * (s * dx + c * dy)];
}

const VERT = `#version 300 es
in vec2 pa; in vec2 pb; in vec4 ca; in vec4 cb;
uniform vec2 res, eye;
uniform vec4 vortex[${VORTICES}];
uniform float s, m, alpha, size, dpr, tau, unit;
uniform sampler2D push;
out vec4 colour; out float soft;
vec2 turn(vec2 p, float a) { float c = cos(a), n = sin(a); return vec2(c*p.x - n*p.y, n*p.x + c*p.y); }
vec2 stir(vec2 p) {
  for (int i = 0; i < ${VORTICES}; i++) {
    float from = float(i) * 0.1;
    float k = smoothstep(from, from + 0.4, s);
    vec2 d = p - vortex[i].xy;
    float r = dot(d, d) / (vortex[i].z * vortex[i].z);
    p = vortex[i].xy + turn(d, vortex[i].w * k * exp(-r));
  }
  return p;
}
void main() {
  vec2 p = m <= 0.0 ? stir(pa) : m >= 1.0 ? stir(pb) : mix(stir(pa), stir(pb), m);
  p += texture(push, p / res).xy * max(smoothstep(0.0, 0.2, s), smoothstep(0.0, 0.1, tau) * (1.0 - tau));
  if (tau > 0.0) {
    vec2 d = p - eye;
    float left = max(1.0 - tau, 1e-4), L = -log(left);
    p = eye + pow(left, 1.15) * turn(d, L * (0.9 + 2.4 * exp(-length(d) / (0.35 * unit))));
  }
  vec4 c = mix(ca, cb, m);
  float wet = smoothstep(0.05, 0.6, s);
  colour = vec4(c.rgb * c.a, c.a) * alpha * mix(1.0, 0.5, wet);
  soft = wet;
  gl_Position = vec4(p.x / res.x * 2.0 - 1.0, 1.0 - p.y / res.y * 2.0, 0.0, 1.0);
  gl_PointSize = size * dpr * mix(1.0, 2.6, wet) * max(0.6, sqrt(1.0 - tau));
}`;

const FRAG = `#version 300 es
precision mediump float;
in vec4 colour; in float soft; out vec4 o;
void main() {
  vec2 d = 2.0 * gl_PointCoord - 1.0;
  o = colour * mix(1.0, max(0.0, 1.0 - dot(d, d)), soft);
}`;

// ---- turning a piece of the page into pixels ------------------------------

function raster(roots, w, h, q) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * q);
  canvas.height = Math.round(h * q);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.scale(q, q);
  const range = document.createRange();

  for (const root of roots) {
    const clip = root.getBoundingClientRect();
    ctx.save();
    ctx.beginPath();
    ctx.rect(clip.left, clip.top, clip.width, clip.height);
    ctx.clip();

    for (const node of root.querySelectorAll('canvas, button, input')) {
      const r = node.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (node.tagName === 'CANVAS') {
        if (node.width) ctx.drawImage(node, r.left, r.top, r.width, r.height);
        continue;
      }
      const css = getComputedStyle(node);
      if (node.type === 'range') {
        const k = (node.value - node.min) / (node.max - node.min || 1);
        ctx.strokeStyle = css.color;
        ctx.fillStyle = css.color;
        ctx.strokeRect(r.left, r.top + r.height / 2, r.width, 0.5);
        ctx.beginPath();
        ctx.arc(r.left + 7 + k * (r.width - 14), r.top + r.height / 2, 7, 0, 7);
        ctx.fill();
        continue;
      }
      if (css.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        ctx.fillStyle = css.backgroundColor;
        ctx.fillRect(r.left, r.top, r.width, r.height);
      }
      if (parseFloat(css.borderTopWidth) > 0) {
        ctx.strokeStyle = css.borderTopColor;
        ctx.strokeRect(r.left + 0.5, r.top + 0.5, r.width - 1, r.height - 1);
      }
      if (node.type === 'text') {
        ctx.font = `${css.fontSize} ${css.fontFamily}`;
        ctx.fillStyle = css.color;
        ctx.fillText(node.value, r.left + parseFloat(css.paddingLeft), r.top + r.height * 0.64);
      }
    }

    const styles = new Map();
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      const parent = node.parentElement;
      if (!parent || !node.data.trim()) continue;
      let style = styles.get(parent);
      if (!style) {
        const css = getComputedStyle(parent);
        style = {
          font: `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`,
          colour: css.color, hidden: css.visibility === 'hidden' && !root.contains(parent), spacing: css.letterSpacing,
        };
        styles.set(parent, style);
      }
      ctx.font = style.font;
      if ('letterSpacing' in ctx) ctx.letterSpacing = style.spacing === 'normal' ? '0px' : style.spacing;
      ctx.fillStyle = style.colour;
      const ascent = ctx.measureText('x').fontBoundingBoxAscent;
      for (const word of node.data.matchAll(/\S+/g)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const r = range.getClientRects()[0];
        if (!r || r.bottom < 0 || r.top > h) continue;
        ctx.fillText(word[0], r.left, r.top + ascent);
      }
    }
    ctx.restore();
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

// Interleaving the bits of x and y keeps neighbours together in the list, so
// particle n of one room and particle n of the next are never far apart.
const spread = Uint16Array.from({ length: 256 }, (_, v) => {
  let r = 0;
  for (let b = 0; b < 8; b++) r |= ((v >> b) & 1) << (2 * b);
  return r;
});

function toParticles(image, q, n) {
  const { data, width, height } = image;
  const px = new Uint32Array(data.buffer);
  // Nearly every pixel is empty, so test whole pixels against zero first.
  const all = new Uint32Array(px.length);
  let lit = 0;
  for (let i = 0; i < px.length; i++) if (px[i] !== 0 && data[4 * i + 3] > 48) all[lit++] = i;
  const pos = new Float32Array(2 * n);
  const col = new Uint8Array(4 * n);
  const ink32 = new Uint32Array(col.buffer);
  if (!lit) return { pos, col, size: 1 };

  const cells = Math.max(1, Math.ceil(Math.max(width, height) / 256));
  const key = new Uint16Array(lit);
  const start = new Uint32Array(65537);
  for (let j = 0; j < lit; j++) {
    const i = all[j];
    const x = i % width; const y = (i - x) / width;
    key[j] = spread[(x / cells) | 0] | (spread[(y / cells) | 0] << 1);
    start[key[j] + 1]++;
  }
  for (let i = 0; i < 65536; i++) start[i + 1] += start[i];
  const sorted = new Uint32Array(lit);
  for (let j = 0; j < lit; j++) sorted[start[key[j]]++] = all[j];

  const step = lit / n;
  for (let k = 0; k < n; k++) {
    const i = sorted[Math.min(lit - 1, Math.floor((k + (step > 1 ? Math.random() : 0)) * step))];
    const x = i % width;
    // Spread particles over the pixel, so stretching finds ink between them.
    pos[2 * k] = (x + Math.random()) / q;
    pos[2 * k + 1] = ((i - x) / width + Math.random()) / q;
    ink32[k] = px[i];
  }
  return { pos, col, size: Math.min(2.4, Math.max(1, Math.sqrt(step))) / Math.min(1, q) };
}

// ---- drawing --------------------------------------------------------------

/** Returns null when WebGL2 is missing; the page then fades instead. */
export function createInk(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(sh)); return null; }
    gl.attachShader(program, sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(program)); return null; }
  gl.useProgram(program);
  const u = (name) => gl.getUniformLocation(program, name);
  const at = Object.fromEntries(['pa', 'pb', 'ca', 'cb'].map((n) => [n, gl.getAttribLocation(program, n)]));
  const loc = Object.fromEntries(['res', 'eye', 'vortex', 's', 'm', 'alpha', 'size', 'dpr', 'tau', 'unit'].map((n) => [n, u(n)]));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // The cursor's push, as a coarse grid of displacements.
  const GW = 80; const GH = 48;
  const field = new Float32Array(2 * GW * GH);
  let pushed = false; let stale = true;
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

  const slots = new Map();
  let w = 0; let h = 0; let dpr = 1; let n = 0; let blank = true; let lost = false;
  canvas.addEventListener('webglcontextlost', () => { lost = true; });

  function slot(id) {
    if (!slots.has(id)) slots.set(id, { pos: gl.createBuffer(), col: gl.createBuffer(), size: 1, ready: false });
    return slots.get(id);
  }

  const swirls = new Map();
  function swirl(seed) {
    if (!swirls.has(seed)) {
      let x = (seed + 1) * 7919;
      const rnd = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
      rnd(); rnd();
      const unit = Math.min(w, h);
      const v = new Float32Array(4 * VORTICES);
      for (let i = 0; i < VORTICES; i++) {
        // Walk across the page so every part of it is reached.
        v[4 * i] = w * (0.08 + 0.84 * (((i * 3) % VORTICES) + rnd()) / VORTICES);
        v[4 * i + 1] = h * (0.18 + 0.6 * rnd());
        v[4 * i + 2] = unit * (0.24 + 0.2 * rnd());
        v[4 * i + 3] = (i % 2 ? -1 : 1) * (2.6 + 2.2 * rnd());
      }
      swirls.set(seed, v);
    }
    return swirls.get(seed);
  }

  return {
    get lost() { return lost; },
    resize(W, H) {
      [w, h] = [W, H];
      dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      n = w * h > 500000 ? 100000 : 50000;
      slots.forEach((s) => { s.ready = false; });
      swirls.clear();
      blank = false;
    },
    has: (id) => slots.get(id)?.ready ?? false,
    forget(id) { if (slots.has(id)) slots.get(id).ready = false; },

    /** Dip these elements in ink and keep the result under `id`. */
    take(id, elements) {
      const q = Math.min(1, Math.sqrt(1e6 / (w * h)));
      const p = toParticles(raster(elements, w, h, q), q, n);
      const s = slot(id);
      gl.bindBuffer(gl.ARRAY_BUFFER, s.pos);
      gl.bufferData(gl.ARRAY_BUFFER, p.pos, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, s.col);
      gl.bufferData(gl.ARRAY_BUFFER, p.col, gl.STATIC_DRAW);
      s.size = p.size;
      s.ready = true;
    },

    /** The cursor moved from (x − dx, y − dy) to (x, y). */
    push(x, y, dx, dy) {
      const R = Math.min(w, h) * 0.13;
      for (let j = 0; j < GH; j++) {
        const gy = ((j + 0.5) / GH) * h - y;
        if (Math.abs(gy) > 2.5 * R) continue;
        for (let i = 0; i < GW; i++) {
          const gx = ((i + 0.5) / GW) * w - x;
          const f = Math.exp(-(gx * gx + gy * gy) / (R * R));
          if (f < 0.01) continue;
          const k = 2 * (j * GW + i);
          const a = field[k] + 0.7 * f * dx; const b = field[k + 1] + 0.7 * f * dy;
          const cap = Math.min(1, (1.6 * R) / (Math.hypot(a, b) || 1));
          field[k] = a * cap; field[k + 1] = b * cap;
        }
      }
      pushed = true; stale = true;
    },

    /**
     * a, b: slots. s: how far stirred. m: how far a has become b.
     * tau: how far collapsed into (ox, oy).
     */
    draw({ a, b, s = 0, m = 0, alpha = 1, tau = 0, seed = 0, ox = 0, oy = 0 }) {
      if (lost) return;
      const from = slots.get(a)?.ready ? slots.get(a) : null;
      const to = slots.get(b)?.ready ? slots.get(b) : null;
      if (s <= 0 && tau <= 0 && pushed) { field.fill(0); pushed = false; stale = true; }
      const fade = alpha * (from ? 1 : smooth(0.2, 1, m)) * (to || tau > 0 || m === 0 ? 1 : 1 - smooth(0, 0.8, m));
      if ((!from && !to) || fade <= 0.004 || (s <= 0 && tau <= 0)) {
        if (!blank) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); blank = true; }
        return;
      }
      blank = false;
      if (stale) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, GW, GH, 0, gl.RG, gl.FLOAT, field); stale = false; }
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const A = from ?? to; const B = to ?? from;
      const bind = (name, buffer, size, type, norm) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(at[name]);
        gl.vertexAttribPointer(at[name], size, type, norm, 0, 0);
      };
      bind('pa', A.pos, 2, gl.FLOAT, false);
      bind('pb', B.pos, 2, gl.FLOAT, false);
      bind('ca', A.col, 4, gl.UNSIGNED_BYTE, true);
      bind('cb', B.col, 4, gl.UNSIGNED_BYTE, true);
      gl.uniform2f(loc.res, w, h);
      gl.uniform2f(loc.eye, ox, oy);
      gl.uniform4fv(loc.vortex, swirl(seed));
      gl.uniform1f(loc.s, s);
      gl.uniform1f(loc.m, m);
      gl.uniform1f(loc.alpha, fade);
      gl.uniform1f(loc.size, A.size + (B.size - A.size) * m);
      gl.uniform1f(loc.dpr, dpr);
      gl.uniform1f(loc.tau, tau);
      gl.uniform1f(loc.unit, Math.min(w, h));
      gl.drawArrays(gl.POINTS, 0, n);
    },
  };
}
