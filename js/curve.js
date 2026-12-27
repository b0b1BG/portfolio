// The looping curve ζ(½ + it), drawn on a full-screen 2D canvas.

import { zeta, velocity } from './zeta.js';
import { site, fitLayer, clamp, mix, smooth, hueIndex, wheelColour, arrow } from './site.js';
import { collapse } from './ink.js';

const DT = 0.01;
const RUN = 4; // samples per stroke of one colour

export function createCurve(canvas) {
  let ctx; let w = 0; let h = 0; let rail = 0; let strip = 0;
  const xs = []; const ys = []; const hues = [];

  function extend(t) {
    for (let i = xs.length; i <= t / DT + 1; i++) {
      const [re, im] = zeta(i * DT);
      xs.push(re); ys.push(im); hues.push(hueIndex(re, im));
    }
  }

  /** Where the plane sits on screen. It zooms out a little past the ending. */
  function view(t) {
    const far = smooth(68, 78, t);
    const [x0, x1, y1] = [-1.6, mix(4.3, 4.65, far), mix(2.8, 3, far)];
    const W = w - rail - 24; const H = h - strip - 40;
    const k = Math.min(W / (x1 - x0), H / (2 * y1));
    return { k, ox: rail + 12 + W / 2 - k * (x0 + x1) / 2, oy: 40 + H / 2 };
  }

  return {
    resize(W, H, railW, stripH) {
      [w, h, rail, strip] = [W, H, railW, stripH];
      ctx = fitLayer(canvas, w, h);
    },
    /** The calculus room can leave its tangent on the curve. */
    tangent: false,
    view,
    draw(t, alpha, tau) {
      ctx.clearRect(0, 0, w, h);
      if (alpha <= 0.003) return;
      extend(t);
      const { k, ox, oy } = view(t);
      const place = (re, im) => {
        const p = [ox + k * re, oy - k * im];
        return tau > 0 ? collapse(p[0], p[1], tau, ox, oy, Math.min(w, h)) : p;
      };

      // Zero itself.
      ctx.globalAlpha = alpha * (1 - tau);
      ctx.strokeStyle = site.dim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox - 6, oy); ctx.lineTo(ox + 6, oy);
      ctx.moveTo(ox, oy - 6); ctx.lineTo(ox, oy + 6);
      ctx.stroke();

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const last = Math.floor(t / DT);
      const head = zeta(t);
      for (let i = 0; i <= last; i += RUN) {
        const age = t - i * DT;
        const recent = Math.exp(-age / 3);
        // Old loops fade back, so fifteen of them stay readable.
        ctx.globalAlpha = alpha * (0.2 + 0.3 * Math.exp(-age / 14) + 0.5 * recent);
        ctx.lineWidth = 1.6 * (0.62 + 0.75 * recent);
        ctx.strokeStyle = wheelColour(hues[i]);
        ctx.beginPath();
        ctx.moveTo(...place(xs[i], ys[i]));
        const end = Math.min(i + RUN, last);
        for (let j = i + 1; j <= end; j++) ctx.lineTo(...place(xs[j], ys[j]));
        if (end === last) ctx.lineTo(...place(head[0], head[1]));
        ctx.stroke();
      }

      ctx.globalAlpha = clamp(alpha * 1.4);
      ctx.fillStyle = site.fg;
      ctx.beginPath();
      ctx.arc(...place(head[0], head[1]), 4.5, 0, 2 * Math.PI);
      ctx.fill();
      if (this.tangent && tau <= 0) {
        const [vx, vy] = velocity(t);
        ctx.strokeStyle = site.fg;
        ctx.lineWidth = 2;
        arrow(ctx, ...place(head[0], head[1]), ...place(head[0] + vx * 0.4, head[1] + vy * 0.4), 10);
      }
      ctx.globalAlpha = 1;
    },
  };
}
