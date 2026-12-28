import { site, stage, button, slider, controls, readout, loop, clamp, mix, smooth, reduced, MONO } from '../site.js';

export default function mount(root) {
  let workers = 3; let free = []; let jobs = []; let now = 0; let last = 0;

  const view = stage(root, {
    label: 'Requests waiting on the left and workers answering them on the right.',
    draw(ctx, w, h) {
      const left = w * 0.36; const right = w - 14; const lane = (k) => ((k + 0.5) / workers) * h;
      ctx.lineWidth = 1; ctx.strokeStyle = site.line;
      for (let k = 0; k < workers; k++) { ctx.beginPath(); ctx.moveTo(left, lane(k)); ctx.lineTo(right, lane(k)); ctx.stroke(); }
      ctx.font = `13px ${MONO}`; ctx.fillStyle = site.dim;
      ctx.fillText('waiting', 2, 12); ctx.textAlign = 'right'; ctx.fillText('answered', right, 12); ctx.textAlign = 'left';

      const rows = Math.max(1, Math.floor((h - 40) / 16));
      const tall = Math.min(rows, jobs.filter((j) => j.start > now).length);
      const seat = (n) => [left - 26 - Math.floor(n / rows) * 16, h / 2 + 8 + ((n % rows) - (tall - 1) / 2) * 16];
      let n = 0;
      for (const j of jobs) {
        if (j.end <= now) continue;
        let x; let y;
        if (j.start > now) { [x, y] = seat(n++); if (x < 4) continue; ctx.fillStyle = site.two; } else {
          const k = (now - j.start) / (j.end - j.start);
          x = mix(left, right, k); y = lane(j.worker); ctx.fillStyle = site.fg;
          ctx.globalAlpha = 1 - smooth(0.92, 1, k);
        }
        ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      }
    },
  });

  const row = controls(root);
  button(row, 'send 1', () => send(1));
  button(row, 'send 40', () => send(40));
  slider(row, { label: 'workers', min: 1, max: 8, value: workers, oninput: (v) => { workers = v; clear(); } });
  const out = readout(root, { role: 'status' });

  function clear() { run.stop(); jobs = []; free = Array(workers).fill(0); now = 0; say(); view.redraw(); }
  function send(count) {
    if (!run.on) { jobs = []; free.fill(0); now = 0; last = performance.now(); }
    for (let i = 0; i < count; i++) {
      const worker = free.indexOf(Math.min(...free));
      const start = Math.max(now, free[worker]); const end = start + 0.25 + 0.5 * Math.random();
      free[worker] = end; jobs.push({ worker, start, end, came: now });
    }
    if (reduced.matches) now = Math.max(...free); else run.start();
    say(); view.redraw();
  }
  const run = loop((time) => {
    now += clamp((time - last) / 1000, 0, 0.1); last = time;
    view.now(); say();
    return jobs.some((j) => j.end > now);
  });
  function say() {
    const waiting = jobs.filter((j) => j.start > now).length;
    const worst = Math.max(0, ...jobs.map((j) => j.start - j.came));
    out.textContent = !jobs.length ? 'Nothing to do.'
      : jobs.some((j) => j.end > now) ? `${waiting} waiting, ${jobs.filter((j) => j.end <= now).length} answered.`
        : `${jobs.length} answered. The unluckiest one waited ${worst.toFixed(1)} s.`;
  }
  clear();
}
