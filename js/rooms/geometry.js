// Bends the page's own scrollbar. The drawing happens in rail.js; this room
// only decides how far, how close, and where on screen.

import { site, stage, button, slider, controls, readout, el, reduced, smooth } from '../site.js';

export default function mount(root, { rail, invalidate, isOpen }) {
  let bend = 0; let zoom = 1; let aim = null; let sent = '';

  const plot = stage(root, {
    label: 'Space where the critical line bends into a circle through zero.',
    draw(ctx, w, h) {
      if (bend < 0.98) return;
      const { x, y, r } = spot(w, h);
      ctx.strokeStyle = site.dim;
      ctx.fillStyle = site.dim;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y); ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7); ctx.stroke();
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText('0', x - 10, y + 5);
      ctx.fillText('t = ∞', x - 10, y + 22);
      ctx.textAlign = 'left';
      if (zoom < 1.3) { ctx.fillText('2', x + 2 * r * zoom + 12, y + 5); ctx.fillText('t = 0', x + 2 * r * zoom + 12, y + 22); }
    },
  });
  // Zero sits at the left. Radius 1 of the circle is r pixels.
  const spot = (w, h) => { const r = Math.min(h * 0.44, (w - 130) / 2.1); return { x: Math.max(62, w / 2 - r), y: h / 2 + smooth(1, 20, zoom) * h * 0.36, r }; };

  const row = controls(root);
  const b = slider(row, { label: 'bend', min: 0, max: 1, step: 0.005, value: 0, format: (v) => `${Math.round(v * 180)}°`, oninput: (v) => { aim = null; bend = v; update(); } });
  const z = slider(row, { label: 'zoom at 0', min: 0, max: 1, step: 0.005, value: 0, format: () => `${zoom.toFixed(zoom < 10 ? 1 : 0)}×`, oninput: (v) => { aim = null; zoom = 90 ** v; z.value = v; update(); } });
  z.input.disabled = true;
  const row2 = controls(root);
  button(row2, '1/s', () => to(1, 1));
  button(row2, 'find the rooms', () => to(1, 45));
  button(row2, 'straighten', () => to(0, 1));
  const out = readout(root);

  function to(b1, z1) {
    if (reduced.matches) { bend = b1; zoom = z1; update(); return; }
    aim = { b0: bend, z0: zoom, b1, z1, start: performance.now() };
    requestAnimationFrame(step);
  }
  function step(now) {
    if (!aim) return;
    const total = 1100;
    const k = Math.min(1, Math.max(0, (now - aim.start) / total));
    const e = k * k * (3 - 2 * k);
    bend = aim.b0 + (aim.b1 - aim.b0) * e;
    zoom = aim.z0 * (aim.z1 / aim.z0) ** e;
    if (k >= 1) aim = null; else requestAnimationFrame(step);
    update();
  }

  function update() {
    b.value = bend;
    z.input.disabled = bend < 0.98;
    if (bend < 0.98 && !aim) zoom = 1;
    z.value = Math.log(zoom) / Math.log(90);
    out.replaceChildren(...(bend === 0 ? ['A straight line is a circle through infinity.']
      : bend < 1 ? [`Turned ${Math.round(bend * 180)}° of 180°. Still a circle.`]
        : zoom < 5 ? ['This is 1/s. The whole line is one circle of radius 1, and all fifteen rooms crowd beside 0, because 1/s is small when t is large.']
          : ['Closer in, the fifteen rooms sit about 1/t away from zero. Follow any of them.']));
    plot.redraw();
    invalidate();
  }
  root.closest('.room').addEventListener('scroll', invalidate, { passive: true });
  update();

  return {
    /** Called every frame with how settled this room is, 0 to 1. */
    frame(settled) {
      const amount = isOpen() || settled > 0 ? bend * settled : 0;
      if (!amount && sent === '0') return;
      const box = plot.canvas.getBoundingClientRect();
      const s = spot(box.width, box.height);
      rail.setBend(amount, amount < 0.98 ? 1 + (zoom - 1) * settled : zoom, { x: box.left + s.x, y: box.top + s.y, r: s.r, floor: box.bottom,
        // Stacked layouts put the controls above the drawing.
        ceiling: root.closest('.room').clientWidth < 860 ? box.top : 0 });
      sent = String(amount);
    },
  };
}
