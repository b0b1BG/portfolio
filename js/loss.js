// The thin line down the right edge of the machine learning rooms: the loss of
// whatever is training. Time runs down, and a smaller loss is further right.

import { site, fitLayer, MONO } from './site.js';

const MOST = 360;

export function createLoss(canvas) {
  let ctx; let w = 0; let h = 0;
  const lines = new Map();
  let now = null; let level = 0;

  function paint() {
    ctx.clearRect(0, 0, w, h);
    const line = lines.get(now);
    if (!line?.length) return;
    const wide = w > 30;
    const top = wide ? 26 : 6; const bottom = h - (wide ? 26 : 6);
    const logs = line.map((v) => Math.log(Math.max(v, 1e-9)));
    const hi = Math.max(...logs); const lo = Math.min(...logs, hi - 0.5);
    const X = (v) => 5 + (w - 12) * ((hi - v) / (hi - lo));
    const Y = (i) => top + (bottom - top) * (i / Math.max(line.length - 1, 60));
    ctx.strokeStyle = site.two;
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    logs.forEach((v, i) => ctx.lineTo(X(v), Y(i)));
    ctx.stroke();
    const at = line.mark ?? logs.length - 1;
    ctx.fillStyle = site.two;
    ctx.beginPath(); ctx.arc(X(logs[at]), Y(at), 3, 0, 2 * Math.PI); ctx.fill();
    if (!wide) return;
    ctx.font = `12px ${MONO}`;
    ctx.fillStyle = site.dim;
    ctx.textAlign = 'right';
    ctx.fillText('loss', w - 6, 14);
    const v = line[at];
    ctx.fillText(v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(2) : v.toFixed(3), w - 6, h - 8);
  }

  return {
    resize(W, H, top, bottom) {
      [w, h] = [W, H - top - bottom];
      Object.assign(canvas.style, { top: `${top}px`, width: `${w}px`, height: `${h}px` });
      ctx = fitLayer(canvas, w, h);
      paint();
    },
    /** Which room's line to show, and how strongly. */
    show(id, alpha) {
      level = alpha;
      canvas.style.opacity = lines.get(id)?.length ? alpha : 0;
      if (id !== now && alpha > 0) { now = id; paint(); }
    },
    /** What one room holds to write to its own line. */
    of(id) {
      const mine = () => { if (id === now) { canvas.style.opacity = lines.get(id)?.length ? level : 0; paint(); } };
      return {
        clear() { lines.set(id, []); mine(); },
        push(v) {
          if (!Number.isFinite(v)) return;
          if (!lines.has(id)) lines.set(id, []);
          const line = lines.get(id);
          // A full line drops every second point and then keeps every second one.
          line.skip = (line.skip ?? 0) + 1;
          if (line.skip % (line.every ?? 1)) return;
          line.push(v);
          if (line.length > MOST) {
            const half = line.filter((_, i) => i % 2 === 0);
            half.every = (line.every ?? 1) * 2;
            half.skip = 0;
            lines.set(id, half);
          }
          mine();
        },
        /** A finished run, with a dot at one moment in it. */
        set(values, mark) { const line = [...values]; line.mark = Math.min(Math.max(mark, 0), line.length - 1); lines.set(id, line); mine(); },
      };
    },
  };
}
