// The critical line down the left edge. It is the scrollbar, and in the
// geometry room it bends into a circle.
//
// The bend is a rotation of the Riemann sphere about the axis through ±1:
//   f_φ(s) = (s cos φ + i sin φ) / (i s sin φ + cos φ)
// φ = 0 leaves the line alone and φ = π/2 is 1/s. Every f_φ is a Möbius map,
// so every stage in between is a circle as well.

import { ZEROS, END, zerosBeyond } from './zeta.js';
import { el, mix, smooth, clamp } from './site.js';
import { collapse } from './ink.js';

const SVG = 'http://www.w3.org/2000/svg';
const SHORT = 68;   // how far the line reaches until somebody passes the ending
export const PROVEN = 'On the line. Proven by Alpöge, 2026.';

export function createRail({ names, onseek }) {
  let w = 0; let h = 0; let x0 = 0; let top = 28; let bottom = 28;
  let end = SHORT; // height at the bottom of the line
  let bend = 0; let zoom = 1; let place = null; let dirty = true;

  const track = el('div', {
    id: 'rail', class: 'chrome', role: 'slider', tabindex: 0, 'aria-orientation': 'vertical',
    'aria-label': 'Height t on the critical line', 'aria-valuemin': 0,
  });
  const svg = document.createElementNS(SVG, 'svg');
  svg.id = 'rail-line';
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag, cls) => { const n = document.createElementNS(SVG, tag); if (cls) n.setAttribute('class', cls); svg.append(n); return n; };
  const edges = [add('path', 'strip'), add('path', 'strip')];
  const rest = add('path', 'rest');
  const line = add('path');
  const handle = add('circle');
  handle.setAttribute('r', 6);
  line.setAttribute('stroke-width', 1.5);
  rest.setAttribute('stroke-dasharray', '2 5');

  const dots = el('ul', { id: 'dots', class: 'chrome', 'aria-label': 'Zeros' });
  const items = names.map(({ name, href }, i) => {
    const a = el('a', { href, 'aria-label': `${name}, zero at ${ZEROS[i].toFixed(6)}` },
      el('span', { class: 'n' }, String(i + 1)), el('span', { class: 'label' }, `${i + 1} ${name}`));
    const li = el('li', {}, a);
    dots.append(li);
    return { t: ZEROS[i], li };
  });
  // Zeros without a room. They join the line when they have been found.
  const nameless = [];
  function name(t) {
    const li = el('li', { class: 'nameless' }, el('a', { 'aria-hidden': 'true' }, el('span', { class: 'label' }, PROVEN)));
    dots.append(li);
    nameless.push({ t, li });
  }
  document.body.append(track, svg, dots);

  const flat = (t) => top + (t / end) * (h - top - bottom);

  /** Screen position of σ + it under the current bend. */
  function at(sigma, t) {
    if (bend <= 0 || !place) return [x0 + (sigma - 0.5) * 14, flat(t)];
    const phi = bend * Math.PI / 2;
    const c = Math.cos(phi); const n = Math.sin(phi);
    // numerator (σc) + i(tc + n), denominator (c − tn) + i(σn)
    const a = sigma * c; const b = t * c + n; const p = c - t * n; const q = sigma * n;
    const m = p * p + q * q;
    const re = (a * p + b * q) / m; const im = (b * p - a * q) / m;
    // The picture is scaled from "rail units" to circle units as it bends.
    const k0 = (h - top - bottom) / end;
    const k = k0 ** (1 - bend) * (place.r * zoom) ** bend;
    // Pin one point: s = ½ slides from the top of the rail to the far side of
    // the circle. Zooming then pulls everything about 1/s = 0.
    const p0 = (0.5 * c * c + 0.5 * n * n) / (c * c + 0.25 * n * n);
    const q0 = (n * c - 0.25 * n * c) / (c * c + 0.25 * n * n);
    const e = smooth(0, 1, bend);
    const px = mix(x0, place.x + place.r * zoom * 2, e);
    const py = mix(top, place.y, e);
    // Pinning that point alone would swing the circle off screen, so once the
    // circle is small enough its centre, 1/sin²φ − i cot φ, takes over.
    const g = smooth(0.12, 0.6, bend);
    let cx = px - k * p0; let cy = py - k * q0;
    if (g > 0) {
      cx = mix(cx, place.x + place.r * zoom - k / (n * n), g);
      cy = mix(cy, place.y + (k * c) / n, g);
    }
    return [cx + k * re, cy + k * im];
  }

  const path = (pts, floor = 0, ceiling = 0) => {
    let d = ''; let pen = 'M';
    for (const [x, y] of pts) {
      // Off screen, or running through the text and controls around the drawing.
      if (Math.abs(x) > 2e4 || Math.abs(y) > 2e4 || (floor && y > floor) || (ceiling && y < ceiling)) { pen = 'M'; continue; }
      d += `${pen}${x.toFixed(1)} ${y.toFixed(1)}`;
      pen = 'L';
    }
    return d || 'M0 0';
  };
  // The entire vertical line Re s = σ, sampled evenly around its final circle.
  const whole = (sigma) => {
    const pts = [];
    for (let i = 1; i < 720; i++) pts.push(at(sigma, 0.5 * Math.tan((i / 720 - 0.5) * Math.PI)));
    return pts;
  };

  const self = {
    track, dots,
    resize(W, H, railW) {
      [w, h] = [W, H];
      x0 = railW > 40 ? 30 : 13;
      top = railW > 40 ? 28 : 22; bottom = top;
      dirty = true;
    },
    seen(i) { items[i].li.className = 'seen'; },
    get bend() { return bend; },
    /** Where height t is on the screen, and which height is at y. */
    point: (t, sigma = 0.5) => at(sigma, t),
    height: (y) => clamp((y - top) / (h - top - bottom)) * end,
    get reach() { return end; },
    /** Bend by b into a circle whose left end is (x, y) with radius r. */
    setBend(b, z, where) {
      if (b === bend && z === zoom && where?.x === place?.x && where?.y === place?.y && where?.r === place?.r) return;
      [bend, zoom, place] = [b, z, where ?? place];
      dirty = true;
    },
    /** t: handle. tau: collapse. alpha: visibility. gone: how far the line has faded away. */
    draw(t, tau, alpha, ox, oy, gone = 0) {
      const e = SHORT + 34 * smooth(68.5, 73, t);
      if (e !== end) { end = e; dirty = true; }
      if (end > SHORT) {
        if (!nameless.length) { name(END); dirty = true; }
        const found = zerosBeyond(t + 2);
        while (nameless.length <= found.length) { name(found[nameless.length - 1]); dirty = true; }
      }
      // Past t = 100 the line lets go from its far end upwards.
      const veil = gone > 0 ? `linear-gradient(to top, transparent ${(gone * 130 - 30).toFixed(1)}%, #000 ${(gone * 130).toFixed(1)}%)` : '';
      if (veil !== self.veil) { svg.style.maskImage = veil; self.veil = veil; }
      const unit = Math.min(w, h);
      const warp = (p) => (tau > 0 ? collapse(p[0], p[1], tau, ox, oy, unit) : p);
      svg.style.opacity = alpha;
      dots.style.opacity = alpha * (1 - gone);
      dots.style.visibility = alpha < 0.05 ? 'hidden' : 'visible';
      if (dirty || tau > 0 || self.warped) {
        // A bent line needs heights spaced evenly along it and along its circle.
        let heights = [0, end];
        if (tau > 0 || bend > 0) heights = Array.from({ length: 201 }, (_, i) => (i / 200) * end);
        if (bend > 0) {
          for (let i = 1; i < 300; i++) heights.push(Math.min(end, 0.5 * Math.tan((i / 600) * Math.PI)));
          for (let i = 1; i < 200; i++) heights.push(end * (i / 200) ** 3);
          heights.sort((a, b) => a - b);
        }
        const pts = heights.map((z) => warp(at(0.5, z)));
        const floor = bend > 0.98 ? place.floor : 0;
        const ceiling = bend > 0.98 ? place.ceiling : 0;
        line.setAttribute('d', path(pts, 0, ceiling));
        rest.style.display = bend > 0 ? '' : 'none';
        edges.forEach((p) => { p.style.display = bend > 0 ? '' : 'none'; });
        if (bend > 0) {
          rest.setAttribute('d', path(whole(0.5), floor, ceiling));
          rest.style.opacity = bend;
          edges.forEach((p, i) => { p.setAttribute('d', path(whole(i), floor, ceiling)); p.style.opacity = bend; });
        }
        for (const { t: z, li } of [...items, ...nameless]) {
          const [x, y] = warp(at(0.5, z));
          li.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        }
        for (const { li } of nameless) li.hidden = end <= SHORT;
        // Far along the circle the rooms crowd together, so some numbers rest.
        const last = [-99, -99];
        items.forEach(({ li, t: z }, i) => {
          const y = at(0.5, z)[1];
          const free = Math.abs(y - last[i % 2]) > 13;
          li.classList.toggle('quiet', bend > 0.02 && !free);
          if (free) last[i % 2] = y;
        });
        dots.classList.toggle('bent', bend > 0.02);
        self.warped = tau > 0;
        dirty = false;
      }
      const [hx, hy] = warp(at(0.5, clamp(t, 0, end)));
      handle.setAttribute('cx', hx);
      handle.setAttribute('cy', hy);
      track.setAttribute('aria-valuenow', t.toFixed(2));
      track.setAttribute('aria-valuemax', Math.round(end));
      track.setAttribute('aria-valuetext', `t = ${t.toFixed(4)}`);
    },
  };

  // Dragging the line scrolls the page.
  const seek = (e) => onseek(clamp((e.clientY - top) / (h - top - bottom)) * end);
  track.addEventListener('pointerdown', (e) => {
    if (e.button || bend > 0.02) return;
    track.setPointerCapture(e.pointerId);
    seek(e);
  });
  track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) seek(e); });
  track.addEventListener('keydown', (e) => {
    const now = +track.getAttribute('aria-valuenow');
    const to = { ArrowUp: now - 0.25, ArrowLeft: now - 0.25, ArrowDown: now + 0.25, ArrowRight: now + 0.25, PageUp: now - 2, PageDown: now + 2, Home: 0, End: SHORT }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    onseek(clamp(to, 0, 100));
  });
  return self;
}
