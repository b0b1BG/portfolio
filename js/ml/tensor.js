export function mul(out, A, B, n, k, m) {
  for (let i = 0; i < n; i++) {
    const o = i * m;
    for (let p = 0; p < k; p++) {
      const a = A[i * k + p];
      if (a === 0) continue;
      const b = p * m;
      for (let j = 0; j < m; j++) out[o + j] += a * B[b + j];
    }
  }
}

export function mulTA(out, A, B, n, k, m) {
  for (let i = 0; i < n; i++) {
    const b = i * m;
    for (let p = 0; p < k; p++) {
      const a = A[i * k + p];
      if (a === 0) continue;
      const o = p * m;
      for (let j = 0; j < m; j++) out[o + j] += a * B[b + j];
    }
  }
}

export function mulBT(out, A, B, n, k, m) {
  for (let i = 0; i < n; i++) {
    const a = i * k;
    for (let j = 0; j < m; j++) {
      const b = j * k;
      let s = 0;
      for (let p = 0; p < k; p++) s += A[a + p] * B[b + p];
      out[i * m + j] += s;
    }
  }
}

export function norm(out, r, x, n, d) {
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * d; j < (i + 1) * d; j++) s += x[j] * x[j];
    r[i] = Math.sqrt(s / d + 1e-6);
    for (let j = i * d; j < (i + 1) * d; j++) out[j] = x[j] / r[i];
  }
}

export function normBack(dx, dy, y, r, n, d) {
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * d; j < (i + 1) * d; j++) s += y[j] * dy[j];
    s /= d;
    for (let j = i * d; j < (i + 1) * d; j++) dx[j] += (dy[j] - y[j] * s) / r[i];
  }
}

export function softmax(out, x, n, m, width = () => m) {
  for (let i = 0; i < n; i++) {
    const o = i * m; const w = width(i);
    let top = -Infinity;
    for (let j = 0; j < w; j++) top = Math.max(top, x[o + j]);
    let sum = 0;
    for (let j = 0; j < w; j++) sum += out[o + j] = Math.exp(x[o + j] - top);
    for (let j = 0; j < w; j++) out[o + j] /= sum;
    for (let j = w; j < m; j++) out[o + j] = 0;
  }
}

export function adam(size, { b1 = 0.9, b2 = 0.99, decay = 0 } = {}) {
  const m = new Float64Array(size); const v = new Float64Array(size);
  let t = 0;
  return (w, g, rate) => {
    t++;
    const c1 = 1 - b1 ** t; const c2 = 1 - b2 ** t;
    for (let i = 0; i < size; i++) {
      m[i] += (1 - b1) * (g[i] - m[i]);
      v[i] += (1 - b2) * (g[i] * g[i] - v[i]);
      w[i] -= rate * ((m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8) + decay * w[i]);
    }
  };
}
