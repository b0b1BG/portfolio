import { site, stage, button, choice, controls, readout, crosshair, gauss, clamp, el, reduced } from '../site.js';

const VISITS = 4;

export default function mount(root, { isOpen }) {
  let stars = []; let mover = null; let visit = 0; let found = false; let timer = 0; let miss = null;

  const view = stage(root, {
    label: 'A patch of sky with one moving object among the stars.',
    draw(ctx, w, h) {
      const size = Math.min(w, h) / 420;
      const dot = (x, y, r, light) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        g.addColorStop(0, site.fg); g.addColorStop(0.3, 'rgb(236 230 216 / .55)'); g.addColorStop(1, 'rgb(236 230 216 / 0)');
        ctx.globalAlpha = light; ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r * 3, 0, 7); ctx.fill();
      };
      for (const s of stars) dot(s.x * w, s.y * h, s.r * size, s.light * s.flicker[visit]);
      const at = (v) => [(mover.x + mover.dx * v) * w, (mover.y + mover.dy * v) * h];
      dot(...at(visit), mover.r * size, 0.8);
      ctx.globalAlpha = 1; ctx.lineWidth = 1.5;
      if (found) {
        ctx.strokeStyle = site.two; ctx.beginPath();
        for (let v = 0; v < VISITS; v++) ctx.lineTo(...at(v));
        ctx.stroke();
        ctx.beginPath(); ctx.arc(...at(visit), 14, 0, 7); ctx.stroke();
      } else if (miss) {
        ctx.strokeStyle = site.dim; ctx.beginPath(); ctx.arc(miss[0] * w, miss[1] * h, 12, 0, 7); ctx.stroke();
      }
    },
  });
  view.canvas.style.cursor = 'crosshair';
  crosshair(view, { what: 'Move with the arrow keys, press Space on the thing that moved.', onpress: guess });
  view.canvas.addEventListener('click', (e) => guess(e.offsetX / view.w, e.offsetY / view.h));

  const row = controls(root);
  const pick = choice(row, 'Visit', ['1', '2', '3', '4'], (i) => { visit = i; view.redraw(); });
  const blinker = button(row, 'blink', () => (timer ? stop() : start()), { 'aria-pressed': 'false' });
  button(row, 'another patch', fresh);
  const out = readout(root, { role: 'status' });
  root.append(el('p', { class: 'note' }, 'This sky is made up. The real one is on the site.'));

  function start() {
    timer = setInterval(() => { if (isOpen()) pick((visit + 1) % VISITS); else stop(); }, reduced.matches ? 1200 : 420);
    blinker.setAttribute('aria-pressed', 'true');
  }
  function stop() { clearInterval(timer); timer = 0; blinker.setAttribute('aria-pressed', 'false'); }

  function guess(x, y) {
    if (found) return;
    found = Array.from({ length: VISITS }, (_, v) => Math.hypot((x - mover.x - mover.dx * v) * view.w, (y - mover.y - mover.dy * v) * view.h)).some((d) => d < 20);
    miss = found ? null : [x, y];
    out.textContent = found ? 'That’s it. Everything else stayed put.' : 'That one is a star.';
    view.redraw();
  }
  function fresh() {
    const r = () => 0.03 + 0.94 * Math.random();
    stars = Array.from({ length: 110 }, () => ({
      x: r(), y: r(), r: 1 + 2.2 * Math.random() ** 4, light: 0.3 + 0.7 * Math.random(),
      flicker: Array.from({ length: VISITS }, () => clamp(1 + 0.07 * gauss(), 0.7, 1.2)),
    }));
    const a = 2 * Math.PI * Math.random();
    mover = { x: 0.25 + 0.5 * Math.random(), y: 0.25 + 0.5 * Math.random(), dx: 0.022 * Math.cos(a), dy: 0.035 * Math.sin(a), r: 1.7 };
    found = false; miss = null;
    out.textContent = 'One of these is not a star. Click it.';
    view.redraw();
  }
  fresh();
}
