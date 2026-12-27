// Dots in two inks and the boundary between them: logistic regression, nearest
// neighbours, a ring that needs a third input, and a trap about accuracy.

import { site, stage, button, choice, controls, slider, readout, exhibits, crosshair, dragging, loop, gauss, clamp, mix, count, reduced, el, MONO, parse } from '../site.js';

const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const ONE = parse(site.one); const TWO = parse(site.two); const PAPER = parse(site.bg);

/** One step of gradient descent on logistic loss. Rows end with their label. */
export function descend(w, rows, rate) {
  const g = w.map(() => 0); let loss = 0;
  for (const row of rows) {
    const y = row[row.length - 1];
    let z = w[0]; for (let i = 1; i < w.length; i++) z += w[i] * row[i - 1];
    const p = sigmoid(z); const e = p - y;
    loss -= Math.log(Math.max(y ? p : 1 - p, 1e-12));
    g[0] += e; for (let i = 1; i < w.length; i++) g[i] += e * row[i - 1];
  }
  for (let i = 0; i < w.length; i++) w[i] -= rate * (g[i] / rows.length + (i ? 0.0008 * w[i] : 0));
  return loss / rows.length;
}

const cloud = (n, x, y, s, label) => Array.from({ length: n }, () => [x + s * gauss(), y + s * gauss(), label]);
const ring = (n, r, s, label) => Array.from({ length: n }, () => { const q = Math.random() * 2 * Math.PI; const d = r + s * gauss(); return [d * Math.cos(q), d * Math.sin(q), label]; });
const PRESETS = {
  'two clouds': () => [...cloud(26, -0.42, 0.28, 0.24, 1), ...cloud(26, 0.4, -0.26, 0.24, 0)],
  'a ring': () => [...ring(44, 0.74, 0.06, 1), ...ring(30, 0.2, 0.12, 0)],
};

function painting(root, { loss, isOpen }, isNow) {
  let dots = PRESETS['two clouds'](); let ink = 1; let near = false; let k = 5; let third = false;
  let w = [0, 0, 0, 0]; let tilt = 0; let aim = 0;
  const image = document.createElement('canvas'); const small = image.getContext('2d');

  // The page runs from −1 to 1 upwards, and as wide as the screen allows.
  const scale = () => view.h / 2.1;
  const toPage = (x, y) => [(x - view.w / 2) / scale(), (view.h / 2 - y) / scale()];

  function sure(x, y) {
    if (!near) return sigmoid(w[0] + w[1] * x + w[2] * y + (third ? w[3] * (x * x + y * y) : 0));
    if (!dots.length) return 0.5;
    const d = dots.map((p) => [(p[0] - x) ** 2 + (p[1] - y) ** 2, p[2]]).sort((a, b) => a[0] - b[0]);
    const n = Math.min(k, d.length); let s = 0; for (let i = 0; i < n; i++) s += d[i][1];
    return s / n;
  }
  const shade = (p) => { const c = p > 0.5 ? ONE : TWO; const a = 0.06 + 0.5 * Math.abs(2 * p - 1); return c.map((v, i) => Math.round(mix(PAPER[i], v, a))); };

  const view = stage(root, {
    grab: true, label: 'A page of dots in two colours, shaded by which side the model thinks each place is on.',
    draw(ctx, W, H) { if (tilt > 0.001) bowl(ctx, W, H); else flat(ctx, W, H); },
  });

  function flat(ctx, W, H) {
    const cell = near ? 7 : 9; const nx = Math.ceil(W / cell); const ny = Math.ceil(H / cell);
    image.width = nx; image.height = ny;
    const px = small.createImageData(nx, ny); const P = new Float32Array((nx + 1) * (ny + 1));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = P[j * (nx + 1) + i] = sure(...toPage((i + 0.5) * cell, (j + 0.5) * cell));
      px.data.set([...shade(p), 255], 4 * (j * nx + i));
    }
    small.putImageData(px, 0, 0);
    ctx.imageSmoothingEnabled = !near;
    ctx.drawImage(image, 0, 0, nx * cell, ny * cell);
    // The boundary, where the model is exactly undecided.
    ctx.strokeStyle = site.fg; ctx.lineWidth = 2; ctx.beginPath();
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = P[j * (nx + 1) + i] - 0.5; const b = P[j * (nx + 1) + i + 1] - 0.5;
      const c = P[(j + 1) * (nx + 1) + i] - 0.5; const d = P[(j + 1) * (nx + 1) + i + 1] - 0.5;
      const x = (i + 0.5) * cell; const y = (j + 0.5) * cell;
      if (near) {
        if (a > 0 !== b > 0) { ctx.moveTo(x + cell / 2, y - cell / 2); ctx.lineTo(x + cell / 2, y + cell / 2); }
        if (a > 0 !== c > 0) { ctx.moveTo(x - cell / 2, y + cell / 2); ctx.lineTo(x + cell / 2, y + cell / 2); }
        continue;
      }
      const cut = [];
      if (a > 0 !== b > 0) cut.push([x + (cell * a) / (a - b), y]);
      if (c > 0 !== d > 0) cut.push([x + (cell * c) / (c - d), y + cell]);
      if (a > 0 !== c > 0) cut.push([x, y + (cell * a) / (a - c)]);
      if (b > 0 !== d > 0) cut.push([x + cell, y + (cell * b) / (b - d)]);
      if (cut.length >= 2) { ctx.moveTo(...cut[0]); ctx.lineTo(...cut[1]); }
    }
    ctx.stroke();
    for (const [x, y, c] of dots) spot(ctx, W / 2 + x * scale(), H / 2 - y * scale(), c, 5);
  }
  function spot(ctx, x, y, c, r) {
    ctx.fillStyle = c ? site.one : site.two; ctx.strokeStyle = site.bg; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
  }

  /** The same page lifted to the height x² + y², seen from the side. */
  function bowl(ctx, W, H) {
    const e = tilt * tilt * (3 - 2 * tilt); const lean = e * 1.12; const s = mix(H / 2.1, Math.min(H / 2.9, W / 2.9), e);
    const cos = Math.cos(lean); const sin = Math.sin(lean);
    const at = (x, y, z) => [W / 2 + x * s, H / 2 + e * H * 0.24 - (y * cos + z * e * sin) * s];
    const rings = 9; const spokes = 40; const quads = [];
    for (let i = 0; i < rings; i++) for (let j = 0; j < spokes; j++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => { const r = (a / rings) * 1.08; const q = (b / spokes) * 2 * Math.PI; return [r * Math.cos(q), r * Math.sin(q)]; });
      const mx = (c[0][0] + c[2][0]) / 2; const my = (c[0][1] + c[2][1]) / 2;
      quads.push({ c, my, p: sure(mx, my) });
    }
    quads.sort((a, b) => b.my - a.my);
    const level = w[3] ? (x, y) => -(w[0] + w[1] * x + w[2] * y) / w[3] : null;
    const above = (x, y) => level && x * x + y * y > level(x, y);
    const points = [...dots].sort((a, b) => b[1] - a[1]);
    const mesh = (test) => { for (const { c, p } of quads) {
      const [mx, my] = [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2];
      if (above(mx, my) !== test) continue;
      ctx.fillStyle = `rgb(${shade(p).join(' ')})`; ctx.strokeStyle = site.line; ctx.lineWidth = 0.7;
      ctx.globalAlpha = 0.55; ctx.beginPath(); c.forEach(([x, y]) => ctx.lineTo(...at(x, y, x * x + y * y))); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 0.8; ctx.stroke();
    } ctx.globalAlpha = 1; };
    const drops = (test) => points.forEach(([x, y, c]) => { if (above(x, y) === test) spot(ctx, ...at(x, y, x * x + y * y), c, 4.5); });
    // Under the cut, then the cut, then over it.
    mesh(false); drops(false);
    if (level && e > 0.3) {
      const R = 1.12; const corner = [[-R, -R], [R, -R], [R, R], [-R, R]];
      if (corner.every(([x, y]) => Math.abs(level(x, y)) < 2.4)) {
        ctx.fillStyle = ctx.strokeStyle = site.fg; ctx.globalAlpha = 0.16 * e; ctx.lineWidth = 1.5;
        ctx.beginPath(); corner.forEach(([x, y]) => ctx.lineTo(...at(x, y, level(x, y)))); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 0.9 * e; ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    mesh(true); drops(true);
  }

  const lean = loop(() => {
    tilt = reduced.matches ? aim : tilt + clamp(aim - tilt, -0.025, 0.025);
    view.now();
    return tilt !== aim;
  });
  let steps = 0; let cost = null;
  const train = loop(() => {
    if (near || dots.length < 2) return false;
    const rows = dots.map(([x, y, c]) => (third ? [x, y, x * x + y * y, c] : [x, y, c]));
    const v = third ? w : w.slice(0, 3);
    for (let i = 0; i < 12; i++) { cost = descend(v, rows, 1.6); steps++; }
    v.forEach((x, i) => { w[i] = x; });
    loss.push(cost);
    if (!lean.on) view.now();
    say();
    return steps < 6000 && isOpen() && isNow();
  });
  const wake = () => { steps = 0; view.redraw(); say(); if (!near) train.start(); };

  let last = null;
  const add = (x, y) => {
    if (tilt > 0.01) return;
    if (last && Math.hypot(x - last[0], y - last[1]) < 14) return;
    last = [x, y]; dots.push([...toPage(x, y), ink]);
    if (dots.length > 400) dots.shift();
    wake();
  };
  dragging(view, { start: (x, y) => { last = null; add(x, y); }, move: add });
  crosshair(view, { what: 'The arrows move a crosshair and Space paints a dot.', onpress: (x, y) => { last = null; add(x * view.w, y * view.h); } });

  const row = controls(root);
  choice(row, 'Ink', ['blue ink', 'amber ink'], (i) => { ink = i ? 0 : 1; });
  for (const name of Object.keys(PRESETS)) button(row, name, () => { dots = PRESETS[name](); w = [0, 0, 0, 0]; loss.clear(); wake(); });
  button(row, 'clear', () => { dots = []; w = [0, 0, 0, 0]; loss.clear(); wake(); });
  const row2 = controls(root);
  choice(row2, 'Model', ['logistic regression', 'nearest neighbours'], (i) => {
    near = !!i; votes.input.parentNode.hidden = !near; lift.hidden = near; if (near) { aim = 0; lean.start(); } else { aim = third ? 1 : 0; lean.start(); }
    wake();
  });
  const votes = slider(row2, { label: 'who votes', min: 1, max: 31, step: 2, value: k, oninput: (v) => { k = v; view.redraw(); say(); } });
  votes.input.parentNode.hidden = true;
  const lift = button(row2, 'add x² + y²', () => {
    third = !third; lift.setAttribute('aria-pressed', String(third));
    w = [0, 0, 0, 0]; aim = third ? 1 : 0; loss.clear(); lean.start(); wake();
  }, { 'aria-pressed': 'false' });
  const out = readout(root);
  function say() {
    const right = dots.filter((p) => sure(p[0], p[1]) > 0.5 === !!p[2]).length;
    out.textContent = dots.length < 2 ? 'Paint some dots in both inks.'
      : near ? `The ${k === 1 ? 'nearest dot decides' : `nearest ${k} dots vote`}. ${k === 1 ? 'It is right about every dot it has seen, which proves nothing.' : `Right about ${right} of ${dots.length}.`}`
        : `Right about ${right} of ${dots.length} dots. ${third ? 'The cut through the bowl is flat, and it falls on the page as a ring.' : 'The boundary is a straight line, and it can be nothing else.'}`;
  }
  say();
  return { open: wake };
}

function trap(root, { loss, isOpen }, isNow) {
  const N = 1000;
  const prime = new Uint8Array(N + 1).fill(1); prime[0] = prime[1] = 0;
  for (let p = 2; p * p <= N; p++) if (prime[p]) for (let m = p * p; m <= N; m += p) prime[m] = 0;
  const rows = []; for (let n = 2; n <= N; n++) rows.push([n / 500 - 1, prime[n]]);
  let w = [0, 0]; let steps = 0; let cost = 0;
  const view = stage(root, {
    label: 'The numbers from 2 to 1,000. Primes are blue, the rest amber. A line shows how likely the model thinks a number of that size is to be prime.',
    draw(ctx, W, H) {
      const Y = (p) => 8 + (1 - p) * (H - 34); const X = (n) => ((n - 2) / (N - 2)) * W;
      for (let n = 2; n <= N; n++) {
        ctx.fillStyle = prime[n] ? site.one : site.two; ctx.globalAlpha = prime[n] ? 0.95 : 0.4;
        // Height inside each band is only there to keep the dots apart.
        const j = ((n * 0.61803) % 1) * 0.17; ctx.fillRect(X(n) - 1, Y(prime[n] ? 0.98 - j : 0.02 + j), 2.4, 2.4);
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = site.dim; ctx.setLineDash([3, 5]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, Y(0.5)); ctx.lineTo(W, Y(0.5)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = site.fg; ctx.lineWidth = 2;
      ctx.beginPath(); for (let n = 2; n <= N; n += 4) ctx.lineTo(X(n), Y(sigmoid(w[0] + w[1] * (n / 500 - 1)))); ctx.stroke();
      ctx.font = `12px ${MONO}`; ctx.fillStyle = site.dim;
      ctx.fillText('says prime above this line', 2, Y(0.5) - 6); ctx.fillText('2', 0, H - 4); ctx.textAlign = 'right'; ctx.fillText('1,000', W, H - 4); ctx.textAlign = 'left';
    },
  });
  view.canvas.classList.add('mid');
  const row = controls(root);
  button(row, 'train again', () => { w = [3 * Math.random() - 0.5, 3 * Math.random() - 1.5]; steps = 0; loss.clear(); train.start(); });
  const table = el('table', { class: 'answers' }); root.append(table);
  const out = readout(root);
  const train = loop(() => {
    for (let i = 0; i < 6; i++) { cost = descend(w, rows, 1); steps++; }
    loss.push(cost); view.now(); say();
    return steps < 1500 && isOpen() && isNow();
  });
  function say() {
    const c = [0, 0, 0, 0];   // said prime and was, said prime and was not, missed, right to say no
    for (const [x, y] of rows) { const yes = w[0] + w[1] * x > 0; c[yes ? (y ? 0 : 1) : y ? 2 : 3]++; }
    const cell = (v, wrong) => el('td', { class: wrong ? 'wrong' : null }, count(v));
    table.replaceChildren(
      el('tr', {}, el('th', {}), el('th', { scope: 'col' }, 'is prime'), el('th', { scope: 'col' }, 'is not')),
      el('tr', {}, el('th', { scope: 'row' }, 'said “prime”'), cell(c[0]), cell(c[1], true)),
      el('tr', {}, el('th', { scope: 'row' }, 'said “not prime”'), cell(c[2], true), cell(c[3])));
    out.textContent = `Accuracy ${((100 * (c[0] + c[3])) / rows.length).toFixed(1)}%. It found ${c[0]} of the ${c[0] + c[2]} primes. ${c[0] ? 'Still learning.' : 'Saying “not prime” every time scores well, because most numbers are not.'}`;
  }
  say();
  return { open() { if (steps < 1500) train.start(); } };
}

export default function mount(root, room) {
  return exhibits(root, 'Exhibits', [
    ['paint and divide', (box, isNow) => painting(box, room, isNow)],
    ['a trap', (box, isNow) => trap(box, room, isNow)],
  ], () => room.loss.clear());
}
