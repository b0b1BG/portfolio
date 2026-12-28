import { site, stage, button, controls, readout, dragging, loop, clamp, mix, wheelColour, reduced } from '../site.js';

const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.26];
const CROSSING = 15;

export default function mount(root, { sound, isOpen }) {
  let boat = { x: 0.04, y: 0 }; let aim = null; let drifting = false; let last = 0; let rung = 0;
  const middle = (x) => 0.5 + 0.09 * Math.sin(x * 7.5) + 0.04 * Math.sin(x * 17 + 1);
  const WIDE = 0.24;
  const things = Array.from({ length: 22 }, (_, i) => ({
    x: 0.08 + (i / 21) * 0.88, y: (i % 2 ? 1 : -1) * (0.5 + 0.42 * Math.abs(Math.sin(i * 2.3))),
    note: (i * 4 + (i % 3)) % SCALE.length, ring: 0,
  }));

  const view = stage(root, {
    grab: true, label: 'A river seen from above, with a boat and things along the banks that ring.',
    draw(ctx, w, h) {
      const Y = (x, y) => (middle(x) + y * WIDE) * h;
      ctx.lineJoin = ctx.lineCap = 'round';
      for (const [y, colour, dash] of [[-1.2, site.dim, []], [1.2, site.dim, []], [-0.4, site.line, [14, 26]], [0.35, site.line, [22, 34]]]) {
        ctx.strokeStyle = colour; ctx.lineWidth = 1.2; ctx.setLineDash(dash);
        ctx.beginPath(); for (let i = 0; i <= 100; i++) ctx.lineTo((i / 100) * w, Y(i / 100, y)); ctx.stroke();
      }
      ctx.setLineDash([]);
      for (const s of things) {
        const x = s.x * w; const y = Y(s.x, s.y); const colour = wheelColour(Math.round((s.note / SCALE.length) * 96) % 96);
        if (s.ring > 0) {
          ctx.strokeStyle = colour; ctx.lineWidth = 1.5; ctx.globalAlpha = s.ring;
          ctx.beginPath(); ctx.arc(x, y, 6 + (1 - s.ring) * 34, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
        }
        ctx.fillStyle = s.ring > 0 ? colour : site.dim;
        ctx.beginPath(); ctx.arc(x, y, 3 + SCALE[SCALE.length - 1 - s.note] / 220, 0, 7); ctx.fill();
      }
      const x = boat.x * w; const y = Y(boat.x, boat.y);
      ctx.save(); ctx.translate(x, y);
      ctx.rotate(Math.atan2(Y(boat.x + 0.01, boat.y) - y, 0.01 * w));
      ctx.fillStyle = site.fg; ctx.beginPath();
      ctx.moveTo(15, 0); ctx.quadraticCurveTo(3, -8, -13, -5); ctx.lineTo(-13, 5); ctx.quadraticCurveTo(3, 8, 15, 0); ctx.fill();
      ctx.restore();
    },
  });

  const pull = (px, py) => {
    const x = clamp(px / view.w, 0.02, 0.98);
    aim = { x, y: clamp((py / view.h - middle(x)) / WIDE, -1, 1) };
    wake();
  };
  dragging(view, { start: (x, y) => { if (!drifting) aim = null; pull(x, y); }, move: pull, end: () => { if (drifting) aim = null; } });
  view.canvas.tabIndex = 0;
  view.canvas.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.3], ArrowDown: [0, 0.3] }[e.key];
    if (!d) return;
    e.preventDefault();
    const from = aim ?? boat;
    aim = { x: clamp(from.x + d[0], 0.02, 0.98), y: clamp(from.y + d[1], -1, 1) };
    wake();
  });
  const row = controls(root);
  const drift = button(row, 'drift', () => {
    drifting = !drifting; aim = null;
    if (drifting && boat.x > 0.95) boat = { x: 0.04, y: boat.y };
    show(); wake();
  }, { 'aria-pressed': 'false' });
  const out = readout(root);
  const show = () => {
    drift.setAttribute('aria-pressed', String(drifting));
    out.textContent = rung ? `${rung} ${rung === 1 ? 'note' : 'notes'} so far.` : 'Drag the boat, or let it drift and steer.';
  };

  function wake() { if (!water.on) { last = performance.now(); water.start(); } }
  const water = loop((now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
    if (!isOpen()) drifting = false;
    const before = boat.x;
    const ease = reduced.matches ? 1 : 1 - Math.exp(-dt * 5);
    if (aim) boat.y = mix(boat.y, aim.y, ease);
    if (drifting) boat.x += dt / CROSSING; else if (aim) boat.x = mix(boat.x, aim.x, ease);
    if (boat.x >= 0.98) { boat.x = 0.98; drifting = false; }
    for (const s of things) {
      s.ring = Math.max(0, s.ring - dt * 0.8);
      const near = Math.abs(s.y - boat.y);
      if ((before - s.x) * (boat.x - s.x) < 0 && near < 0.95) { s.ring = 1 - near * 0.5; rung++; sound.pluck(SCALE[s.note], 1 - near * 0.8); }
    }
    if (aim && !drifting && Math.hypot(aim.x - boat.x, aim.y - boat.y) < 0.002) aim = null;
    show(); view.now();
    return drifting || aim !== null || things.some((s) => s.ring > 0);
  });
  show();
}
