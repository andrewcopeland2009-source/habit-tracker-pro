/** Small, dependency-free statistics. Every function ignores null/undefined/NaN instead of treating them as zero. */

export type Maybe = number | null | undefined;

export function valid(xs: Maybe[]): number[] {
  return xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
}

export function sum(xs: Maybe[]): number | null {
  const v = valid(xs);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
}

export function mean(xs: Maybe[]): number | null {
  const v = valid(xs);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export function median(xs: Maybe[]): number | null {
  const v = valid(xs).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

export function stdDev(xs: Maybe[]): number | null {
  const v = valid(xs);
  if (v.length < 2) return null;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
}

export function min(xs: Maybe[]) {
  const v = valid(xs);
  return v.length ? Math.min(...v) : null;
}
export function max(xs: Maybe[]) {
  const v = valid(xs);
  return v.length ? Math.max(...v) : null;
}

export type Aggregation = "sum" | "average" | "median" | "min" | "max" | "latest" | "completion";
export function aggregate(xs: Maybe[], how: Aggregation): number | null {
  switch (how) {
    case "sum":
      return sum(xs);
    case "average":
      return mean(xs);
    case "median":
      return median(xs);
    case "min":
      return min(xs);
    case "max":
      return max(xs);
    case "latest": {
      const v = valid(xs);
      return v.length ? v[v.length - 1] : null;
    }
    case "completion": {
      const v = valid(xs);
      return v.length ? v.filter((x) => x > 0).length / v.length : null;
    }
  }
}

/** Trailing rolling mean over a series that may contain gaps (null). Requires `minPoints` valid values in window. */
export function rolling(xs: Maybe[], window: number, minPoints = Math.ceil(window / 2)): (number | null)[] {
  return xs.map((_, i) => {
    const w = valid(xs.slice(Math.max(0, i - window + 1), i + 1));
    return w.length >= minPoints ? w.reduce((a, b) => a + b, 0) / w.length : null;
  });
}

/** Percentage change, null when the base is zero or missing. */
export function pctChange(curr: Maybe, prev: Maybe): number | null {
  if (curr == null || prev == null || !Number.isFinite(curr) || !Number.isFinite(prev) || prev === 0) return null;
  return (curr - prev) / Math.abs(prev);
}

export function safeDiv(a: Maybe, b: Maybe): number | null {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  return a / b;
}

/** Pairs where both values are present. */
export function pairs(xs: Maybe[], ys: Maybe[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
    const x = xs[i];
    const y = ys[i];
    if (typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y)) out.push([x, y]);
  }
  return out;
}

export function pearson(p: [number, number][]): number | null {
  const n = p.length;
  if (n < 3) return null;
  let sx = 0, sy = 0;
  for (const [x, y] of p) { sx += x; sy += y; }
  const mx = sx / n, my = sy / n;
  let num = 0, dx = 0, dy = 0;
  for (const [x, y] of p) {
    num += (x - mx) * (y - my);
    dx += (x - mx) ** 2;
    dy += (y - my) ** 2;
  }
  if (dx === 0 || dy === 0) return null; // no variance → undefined
  return num / Math.sqrt(dx * dy);
}

/** Average ranks (ties share the mean rank). */
export function ranks(xs: number[]): number[] {
  const idx = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(xs.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

export function spearman(p: [number, number][]): number | null {
  if (p.length < 3) return null;
  const rx = ranks(p.map((q) => q[0]));
  const ry = ranks(p.map((q) => q[1]));
  return pearson(rx.map((x, i) => [x, ry[i]]));
}

/**
 * Approximate 95% confidence interval for a correlation via Fisher z-transform.
 * Returns null for n < 4 or |r| = 1.
 */
export function correlationCI(r: number, n: number): [number, number] | null {
  if (n < 4 || Math.abs(r) >= 1) return null;
  const z = 0.5 * Math.log((1 + r) / (1 - r));
  const se = 1 / Math.sqrt(n - 3);
  const lo = z - 1.96 * se;
  const hi = z + 1.96 * se;
  const back = (v: number) => (Math.exp(2 * v) - 1) / (Math.exp(2 * v) + 1);
  return [back(lo), back(hi)];
}

/** Ordinary least squares slope/intercept. */
export function linreg(p: [number, number][]): { slope: number; intercept: number } | null {
  const n = p.length;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const [x, y] of p) { sx += x; sy += y; sxx += x * x; sxy += x * y; }
  const d = n * sxx - sx * sx;
  if (d === 0) return null;
  const slope = (n * sxy - sx * sy) / d;
  return { slope, intercept: (sy - slope * sx) / n };
}

export function histogram(xs: Maybe[], bins: number, lo?: number, hi?: number) {
  const v = valid(xs);
  if (!v.length) return [];
  const a = lo ?? Math.min(...v);
  const b = hi ?? Math.max(...v);
  const width = (b - a) / bins || 1;
  const out = Array.from({ length: bins }, (_, i) => ({ x0: a + i * width, x1: a + (i + 1) * width, count: 0 }));
  for (const x of v) {
    const i = Math.min(bins - 1, Math.max(0, Math.floor((x - a) / width)));
    out[i].count++;
  }
  return out;
}
