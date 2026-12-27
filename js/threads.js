// Faint ink threads between rooms that share an idea. Each one is a link in the
// room's text, drawn as far as the other room's zero on the rail.

import { ZEROS } from './zeta.js';

const SVG = 'http://www.w3.org/2000/svg';

export function createThreads({ roomEls, rail }) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.id = 'threads';
  svg.setAttribute('aria-hidden', 'true');
  document.body.append(svg);
  const height = (id) => ZEROS[roomEls.findIndex((e) => e.id === id)];
  const line = (cls) => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('class', cls); svg.append(p); return p; };

  const threads = [];
  const pairs = new Map();
  roomEls.forEach((room, i) => {
    for (const a of room.querySelectorAll('.thread a')) {
      const to = a.getAttribute('href').slice(1);
      const path = line('reach');
      const t = { i, a, to: height(to), path };
      for (const type of ['pointerenter', 'focus']) a.addEventListener(type, () => path.classList.add('held'));
      for (const type of ['pointerleave', 'blur']) a.addEventListener(type, () => path.classList.remove('held'));
      threads.push(t);
      const key = [room.id, to].sort().join();
      if (!pairs.has(key)) pairs.set(key, { a: ZEROS[i], b: t.to, path: line('tie') });
    }
  });

  return {
    /** `open` is the room at rest, or −1. */
    draw(open, alpha) {
      const straight = rail.bend < 0.02;
      svg.style.opacity = straight ? alpha : 0;
      if (!straight || alpha <= 0) return;
      for (const { a, b, path } of pairs.values()) {
        const [x, y0] = rail.point(a); const [, y1] = rail.point(b);
        const out = Math.min(x - 4, 8 + Math.abs(y1 - y0) * 0.07);
        path.setAttribute('d', `M${x - 6} ${y0}C${x - out * 1.3} ${y0} ${x - out * 1.3} ${y1} ${x - 6} ${y1}`);
      }
      for (const t of threads) {
        t.path.style.display = t.i === open ? '' : 'none';
        if (t.i !== open) continue;
        const r = t.a.getBoundingClientRect(); const box = roomEls[t.i].getBoundingClientRect();
        if (r.bottom < box.top + 4 || r.bottom > box.bottom) { t.path.style.display = 'none'; continue; }
        const [x, y] = rail.point(t.to);
        const [u, v] = [r.left - 5, r.top + 13];
        const k = (u - x) * 0.55;
        t.path.setAttribute('d', `M${x + 7} ${y}C${x + 7 + k} ${y} ${u - k} ${v} ${u} ${v}`);
      }
    },
  };
}
