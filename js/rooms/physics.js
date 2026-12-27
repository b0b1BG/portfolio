// Ink between two cylinders. The fluid's speed v(r) solves
//   ∂v/∂t = ν (v″ + v′/r − v/r²)
// with the inner wall driven by hand. In thick fluid v follows the wall at once
// and the motion reverses exactly. In thin fluid it lags, coasts, and a few
// drawn-in eddies stir the ink across the layers.

import { site, stage, button, slider, controls, readout, el, clamp, mix, smooth, reduced } from '../site.js';

const R1 = 0.34; const R2 = 0.97;
const M = 56;            // radial cells
const DT = 1 / 60;
const COUNT = 9000;
const DROPS = [[0.62, -2.2, 'fg'], [0.74, -0.7, 'two'], [0.52, 0.9, 'one'], [0.8, 2.3, 'fg']];

export default function mount(root) {
  const dr = (R2 - R1) / M;
  const v = new Float64Array(M + 1);
  const r = new Float64Array(COUNT); const a = new Float64Array(COUNT);
  const r0 = new Float64Array(COUNT); const a0 = new Float64Array(COUNT);
  let thin = 0;            // 0 syrup, 1 water
  let wall = 0; let past = []; let queue = []; let rewinding = false;
  let clock = 0; let raf = 0; let grip = null; let pull = 0;

  for (let i = 0; i < COUNT; i++) {
    const [R, A] = DROPS[i % DROPS.length];
    const q = 0.095 * Math.sqrt(Math.random()); const f = Math.random() * 2 * Math.PI;
    const x = R * Math.cos(A) + q * Math.cos(f); const y = R * Math.sin(A) + q * Math.sin(f);
    r0[i] = Math.hypot(x, y); a0[i] = Math.atan2(y, x);
  }

  const view = stage(root, {
    grab: true,
    label: 'Drops of ink in fluid between two cylinders. Drag to turn the inner one.',
    draw(ctx, w, h) {
      const R = Math.min(w, h) / 2 - 3; const cx = w / 2; const cy = h / 2;
      ctx.lineWidth = 1;
      ctx.strokeStyle = site.dim;
      ctx.beginPath(); ctx.arc(cx, cy, R * (R2 + 0.02), 0, 2 * Math.PI); ctx.stroke();
      DROPS.forEach(([, , colour], d) => {
        ctx.fillStyle = site[colour];
        for (let i = d; i < COUNT; i += DROPS.length) {
          ctx.fillRect(cx + R * r[i] * Math.cos(a[i]) - 0.8, cy + R * r[i] * Math.sin(a[i]) - 0.8, 1.7, 1.7);
        }
      });
      // The inner cylinder, with a mark so its turning can be seen.
      ctx.fillStyle = site.bg;
      ctx.strokeStyle = site.fg;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, R * (R1 - 0.015), 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + R * 0.2 * Math.cos(wall), cy + R * 0.2 * Math.sin(wall));
      ctx.lineTo(cx + R * (R1 - 0.015) * Math.cos(wall), cy + R * (R1 - 0.015) * Math.sin(wall));
      ctx.stroke();
      ctx.font = '13px "JetBrains Mono", monospace';
      ctx.fillStyle = site.dim;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('drag', cx, cy);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    },
  });

  // Implicit step, so syrup (huge ν) settles in one go.
  const A = new Float64Array(M + 1); const B = new Float64Array(M + 1); const C = new Float64Array(M + 1);
  function flow(speed) {
    const nu = 10 ** mix(3, -3.2, thin);
    const drag = 1 + DT * 0.9 * smooth(0.3, 1, thin);
    v[0] = speed * R1; v[M] = 0;
    B[0] = 1; C[0] = 0;
    for (let j = 1; j < M; j++) {
      const R = R1 + j * dr; const k = (nu * DT) / (dr * dr);
      A[j] = -k * (1 - dr / (2 * R)); C[j] = -k * (1 + dr / (2 * R)); B[j] = drag + 2 * k + (nu * DT) / (R * R);
    }
    A[M] = 0; B[M] = 1;
    for (let j = 1; j <= M; j++) { const m = A[j] / B[j - 1]; B[j] -= m * C[j - 1]; v[j] -= m * v[j - 1]; }
    for (let j = M; j >= 0; j--) v[j] = (v[j] - (j < M ? C[j] * v[j + 1] : 0)) / B[j];
  }

  const WAVES = [[2, 1, 1.3, 0.4], [3, 2, -1.9, 2.1], [5, 1, 2.6, 4.4], [4, 3, -3.1, 1.2]];
  function step(turn) {
    clock += DT;
    wall += turn;
    flow(turn / DT);
    let top = 0;
    for (let j = 0; j <= M; j++) top = Math.max(top, Math.abs(v[j]));
    const eddy = 0.055 * Math.min(top, 3) * smooth(0.35, 0.9, thin);
    for (let i = 0; i < COUNT; i++) {
      const x = clamp((r[i] - R1) / dr, 0, M - 1e-9); const j = x | 0;
      let va = mix(v[j], v[j + 1], x - j);
      if (eddy) {
        const y = (r[i] - R1) / (R2 - R1);
        let vr = 0;
        for (const [m, n, om, ph] of WAVES) {
          const f = m * a[i] + ph + om * clock; const g = n * Math.PI * y;
          vr += m * Math.cos(f) * Math.sin(g);
          va -= eddy * 1.4 * n * Math.sin(f) * Math.cos(g);
        }
        r[i] = clamp(r[i] + eddy * vr * DT, R1 + 0.004, R2 - 0.004);
      }
      a[i] += (va / r[i]) * DT;
    }
    return top;
  }

  const strayed = () => {
    let s = 0;
    for (let i = 0; i < COUNT; i++) s += Math.hypot(r[i] * Math.cos(a[i]) - r0[i] * Math.cos(a0[i]), r[i] * Math.sin(a[i]) - r0[i] * Math.sin(a0[i]));
    return s / COUNT;
  };

  function tick() {
    raf = 0;
    let top = 0;
    // A long history plays back several steps to the frame.
    const times = queue.length > 400 ? Math.ceil(queue.length / 300) : 1;
    for (let k = 0; k < times; k++) {
      let turn = 0;
      if (queue.length) turn = queue.pop();
      else if (grip) { turn = clamp(pull, -0.35, 0.35); pull -= turn; }
      if (!rewinding && turn) past.push(turn);
      top = step(turn);
      if (rewinding && !queue.length) { rewinding = false; past = []; finished = true; break; }
    }
    view.now();
    tell();
    if (queue.length || grip || top > 0.02) wake();
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
  let finished = false;

  function tell() {
    back.disabled = rewinding || !past.length;
    const turns = Math.abs(wall / (2 * Math.PI));
    if (rewinding) out.textContent = 'Running backwards.';
    else if (finished) {
      const s = strayed() * 100;
      out.textContent = s < 1 ? `The wall is back where it began, and so is the ink: off by ${s < 0.01 ? 'less than 0.01' : s.toFixed(2)}% of the dish.`
        : `The wall is back where it began. The ink is not: off by ${s.toFixed(0)}% of the dish on average.`;
    } else out.textContent = past.length ? `Inner wall turned ${turns.toFixed(2)} times.` : 'Drag the inner cylinder round, or press stir.';
  }

  const angle = (e) => Math.atan2(e.offsetY - view.h / 2, e.offsetX - view.w / 2);
  view.canvas.addEventListener('pointerdown', (e) => {
    if (rewinding) return;
    view.canvas.setPointerCapture(e.pointerId);
    queue = []; finished = false; pull = 0;
    grip = angle(e);
    wake();
  });
  view.canvas.addEventListener('pointermove', (e) => {
    if (grip == null) return;
    const now = angle(e);
    let d = now - grip;
    if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    pull += d; grip = now;
  });
  for (const type of ['pointerup', 'pointercancel']) view.canvas.addEventListener(type, () => { grip = null; });

  function play(list) {
    if (!reduced.matches) { queue = list; wake(); return; }
    while (list.length) { const d = list.pop(); if (!rewinding) past.push(d); step(d); }
    if (rewinding) { rewinding = false; past = []; finished = true; }
    view.now(); tell();
  }

  const row = controls(root);
  button(row, 'stir', () => {
    if (rewinding) return;
    finished = false;
    const n = 170;
    play(Array.from({ length: n }, (_, i) => (6 * Math.PI / n) * (1 - Math.cos((2 * Math.PI * (i + 0.5)) / n))));
  });
  const back = button(row, 'run time backwards', () => {
    if (!past.length) return;
    rewinding = true;
    grip = null;
    play(past.map((d) => -d));
  });
  button(row, 'fresh ink', fresh);
  const row2 = controls(root);
  slider(row2, {
    label: 'fluid', min: 0, max: 1, step: 0.01, value: 0,
    format: (x) => (x < 0.3 ? 'syrup' : x < 0.65 ? 'oil' : 'water'),
    oninput: (x) => { thin = x; },
  });
  const out = readout(root);
  root.append(el('p', { class: 'note' }, 'The flow between the walls is solved from the real equation. The eddies in thin fluid are drawn in by hand.'));

  function fresh() {
    v.fill(0); r.set(r0); a.set(a0);
    wall = 0; past = []; queue = []; rewinding = false; finished = false; grip = null;
    view.redraw(); tell();
  }
  fresh();
}
