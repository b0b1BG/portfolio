// Three balls of ink walk downhill on a landscape hidden in fog: plain steps,
// momentum, and Adam. Lifting the fog shows the valleys they missed.

import { site, stage, button, controls, slider, readout, crosshair, loop, clamp, mix, reduced, parse, el, MONO } from '../site.js';

const HILLS = [   // height, x, y, width
  [-1.0, 0.8, 0.26, 0.15], [-0.72, 0.24, 0.3, 0.17], [-0.6, 0.5, 0.78, 0.16], [-0.42, 0.13, 0.8, 0.12], [-0.5, 0.86, 0.75, 0.12],
  [0.55, 0.52, 0.42, 0.13], [0.35, 0.32, 0.6, 0.1], [0.3, 0.7, 0.58, 0.1], [0.25, 0.1, 0.52, 0.1],
];
/** Height and slope at (x, y). */
export function ground(x, y) {
  let z = 0.5 * ((x - 0.5) ** 2 + (y - 0.5) ** 2) + 1; let gx = x - 0.5; let gy = y - 0.5;
  for (const [a, cx, cy, s] of HILLS) {
    const dx = x - cx; const dy = y - cy; const e = a * Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
    z += e; gx -= (e * dx) / (s * s); gy -= (e * dy) / (s * s);
  }
  return [z, gx, gy];
}
/** The bottom of the valley below a point, by many tiny steps. */
export function settle(x, y) {
  for (let i = 0; i < 4000; i++) { const [, a, b] = ground(x, y); x = clamp(x - 0.004 * a); y = clamp(y - 0.004 * b); }
  return [x, y];
}
const valleys = [];
for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
  const p = settle((i + 0.5) / 6, (j + 0.5) / 6);
  if (Math.hypot(...ground(...p).slice(1)) < 1e-3 && !valleys.some((v) => Math.hypot(v[0] - p[0], v[1] - p[1]) < 0.02)) valleys.push(p);
}
valleys.sort((a, b) => ground(...a)[0] - ground(...b)[0]);

const KINDS = [
  ['plain', 'fg', () => (b, g, r) => [-r * g[0], -r * g[1]]],
  ['momentum', 'one', () => { const v = [0, 0]; return (b, g, r) => v.map((u, i) => (v[i] = 0.88 * u - 0.35 * r * g[i])); }],
  // Adam's step does not depend on how steep the ground is, only on its direction.
  ['Adam', 'two', () => { const m = [0, 0]; const v = [0, 0]; let t = 0; return (b, g, r) => { t++; return g.map((x, i) => { m[i] = 0.9 * m[i] + 0.1 * x; v[i] = 0.99 * v[i] + 0.01 * x * x; return (-r * 1.4 * (m[i] / (1 - 0.9 ** t))) / (Math.sqrt(v[i] / (1 - 0.99 ** t)) + 1e-8); }); }; }],
];
const SIGHT = 0.1;
const LIMIT = 320;

export default function mount(root, { loss, isOpen }) {
  let rate = 0.006; let balls = []; let fog = 1; let lifting = 1; let steps = 0; let pace = 0;
  const GW = 480; const GH = 300;
  const map = document.createElement('canvas'); map.width = GW; map.height = GH;
  const veil = document.createElement('canvas');
  {
    // Height as brightness, with a contour line at every tenth.
    const c = map.getContext('2d'); const px = c.createImageData(GW, GH);
    const Z = Float32Array.from({ length: GW * GH }, (_, k) => ground((k % GW) / (GW - 1), Math.floor(k / GW) / (GH - 1))[0]);
    let lo = Infinity; let hi = -Infinity; for (const z of Z) { lo = Math.min(lo, z); hi = Math.max(hi, z); }
    const A = parse(site.bg); const B = parse(site.dim);
    Z.forEach((z, k) => {
      const v = (z - lo) / (hi - lo); const right = Z[k + 1] ?? z; const below = Z[k + GW] ?? z;
      const contour = Math.floor(z * 12) !== Math.floor(right * 12) || Math.floor(z * 12) !== Math.floor(below * 12);
      px.data.set([...A.map((a, i) => mix(a, B[i], 0.05 + 0.6 * v + (contour ? 0.16 : 0))), 255], 4 * k);
    });
    c.putImageData(px, 0, 0);
  }

  const view = stage(root, {
    label: 'A landscape seen from above, dark in the valleys. Fog covers everything except the ground next to each ball.',
    draw(ctx, w, h) {
      ctx.drawImage(map, 0, 0, w, h);
      if (fog > 0) {
        veil.width = Math.round(w); veil.height = Math.round(h);
        const v = veil.getContext('2d');
        v.fillStyle = '#1b1a1a'; v.fillRect(0, 0, w, h);
        v.globalCompositeOperation = 'destination-out';
        for (const b of balls) {
          const r = SIGHT * Math.min(w, h * 1.4); const x = clamp(b.x, -0.2, 1.2) * w; const y = clamp(b.y, -0.2, 1.2) * h;
          const hole = v.createRadialGradient(x, y, 0, x, y, r); hole.addColorStop(0.35, '#000'); hole.addColorStop(1, 'transparent');
          v.fillStyle = hole; v.fillRect(x - r, y - r, 2 * r, 2 * r);
        }
        ctx.globalAlpha = fog; ctx.drawImage(veil, 0, 0, w, h); ctx.globalAlpha = 1;
      }
      if (fog < 1) {
        ctx.font = `13px ${MONO}`; ctx.textAlign = 'center'; ctx.globalAlpha = 1 - fog;
        valleys.forEach((p, i) => {
          const found = balls.some((b) => b.found === i);
          ctx.strokeStyle = ctx.fillStyle = found ? site.fg : site.dim; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(p[0] * w, p[1] * h, 13, 0, 7); ctx.stroke();
          ctx.fillText(i === 0 ? 'deepest' : found ? 'found' : balls.length ? 'missed' : '', p[0] * w, p[1] * h + 30);
        });
        ctx.textAlign = 'left'; ctx.globalAlpha = 1;
      }
      for (const b of balls) {
        ctx.strokeStyle = ctx.fillStyle = site[b.colour]; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.globalAlpha = 0.75;
        ctx.beginPath(); b.trail.forEach(([x, y]) => ctx.lineTo(x * w, y * h)); ctx.stroke(); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(b.x * w, b.y * h, 6.5, 0, 7); ctx.fill(); ctx.strokeStyle = site.bg; ctx.stroke();
      }
      if (!balls.length) { ctx.font = `italic 22px "Old Standard", serif`; ctx.fillStyle = site.dim; ctx.textAlign = 'center'; ctx.fillText('drop a ball anywhere', w / 2, h / 2); ctx.textAlign = 'left'; }
    },
  });

  function step() {
    steps++;
    let low = Infinity;
    for (const b of balls) {
      if (b.lost || b.still) continue;
      const [, gx, gy] = ground(b.x, b.y);
      const [dx, dy] = b.move(b, [gx, gy], rate);
      b.x += dx; b.y += dy; b.trail.push([b.x, b.y]);
      if (!(b.x > -0.02 && b.x < 1.02 && b.y > -0.02 && b.y < 1.02)) b.lost = true;
      b.z = ground(b.x, b.y)[0];
      if (Math.hypot(gx, gy) < 4e-3 && Math.hypot(dx, dy) < 4e-4) b.still = true;
    }
    for (const b of balls) if (!b.lost) low = Math.min(low, b.z);
    // Height above the deepest point of the map, for the lowest ball.
    loss.push(low - ground(...valleys[0])[0] + 0.002);
  }
  const walk = loop((now) => {
    if (now - pace < 45 && !reduced.matches) return true;
    pace = now;
    for (let i = 0; i < (reduced.matches ? LIMIT : 1) && steps < LIMIT; i++) step();
    const go = steps < LIMIT && balls.some((b) => !b.lost && !b.still) && isOpen();
    if (!go) for (const b of balls) if (!b.lost) { const v = settle(b.x, b.y); const i = valleys.findIndex((p) => Math.hypot(p[0] - v[0], p[1] - v[1]) < 0.02); b.found = Math.hypot(b.x - v[0], b.y - v[1]) < 0.05 ? i : -1; }
    view.now(); say(!go);
    return go;
  });
  let start = null;
  function drop(x, y) {
    start = [x, y]; steps = 0; loss.clear();
    if (lifting === 0) { lifting = 1; fog = 1; lift.textContent = 'lift the fog'; }
    balls = KINDS.map(([name, colour, make]) => ({ name, colour, move: make(), x, y, z: ground(x, y)[0], trail: [[x, y]] }));
    view.now(); say(); walk.start();
  }
  view.canvas.style.cursor = 'crosshair';
  view.canvas.addEventListener('click', (e) => drop(e.offsetX / view.w, e.offsetY / view.h));
  crosshair(view, { what: 'The arrows move a crosshair and Space drops the balls.', onpress: drop });

  const legend = el('p', { class: 'readout' }, ...KINDS.map(([name, colour]) => el('span', { class: 'key', style: `--c:var(--${colour});margin-right:1.4em` }, name)));
  root.append(legend);
  const row = controls(root);
  slider(row, {
    label: 'step size', min: 0, max: 1, step: 0.01, value: Math.log(rate / 0.00004) / Math.log(4000), format: (v) => { const r = 0.00004 * 4000 ** v; return r.toFixed(r < 0.001 ? 5 : r < 0.01 ? 4 : 3); },
    oninput: (v) => { rate = 0.00004 * 4000 ** v; if (start) drop(...start); },
  });
  const row2 = controls(root);
  button(row2, 'drop them somewhere', () => drop(0.12 + 0.76 * Math.random(), 0.12 + 0.76 * Math.random()));
  const clearing = loop(() => { fog = reduced.matches ? lifting : clamp(fog + Math.sign(lifting - fog) * 0.03); view.now(); return fog !== lifting; });
  const lift = button(row2, 'lift the fog', () => { lifting = lifting ? 0 : 1; lift.textContent = lifting ? 'lift the fog' : 'bring the fog back'; clearing.start(); say(!walk.on); });
  const out = readout(root, { style: 'min-height:4.65em' });

  function say(done) {
    if (!balls.length) { out.textContent = 'Click the fog to drop three balls in the same place. Each one feels only the slope under it.'; return; }
    if (!done) { out.textContent = `Step ${steps}. Heights: ${balls.map((b) => `${b.name} ${b.lost ? 'gone' : b.z.toFixed(2)}`).join(', ')}.`; return; }
    const tell = (b) => (b.lost ? `${b.name} flew off the map` : b.found >= 0 ? `${b.name} ${b.found === 0 ? 'found the deepest valley' : `settled in valley ${b.found + 1}`}` : `${b.name} is still on its way`);
    const got = new Set(balls.filter((b) => b.found >= 0).map((b) => b.found)).size;
    const s = balls.map(tell).join(', ');
    out.textContent = `After ${steps} steps, ${s}. ${lifting ? '' : `There are ${valleys.length} valleys, counted from the deepest, and they missed ${valleys.length - got}.`}`;
  }
  say();
  return { open() { if (balls.length && steps < LIMIT) walk.start(); } };
}
