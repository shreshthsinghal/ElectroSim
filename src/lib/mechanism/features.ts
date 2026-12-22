/**
 * Mechanism-engine preprocessing - TypeScript port of ml/features.py.
 * Keep the two files in lock-step: the model was trained on the Python output
 * and ml/parity_check.ts verifies both produce the same vector.
 */

export const RT_F_MV = 25.693;

export interface GridSpec {
  start: number;
  end: number;
  n: number;
  halfBin: number;
}

export interface PreparedCycle {
  /** Forward / reverse sweeps in the file's own units and orientation. */
  fwdE: number[];
  fwdI: number[];
  revE: number[];
  revI: number[];
  hasReverse: boolean;
  /** True when the forward sweep runs toward positive potential (oxidation first). */
  oxidationFirst: boolean;
  /** True when the file reports cathodic current as positive (US convention). */
  cathodicPositive: boolean;
}

export interface Featurized {
  features: Float32Array;
  cycle: PreparedCycle;
  /** Forward half-wave potential in the file's units (mV). */
  halfWaveMv: number;
}

function gridValues(g: GridSpec): number[] {
  const out: number[] = [];
  for (let k = 0; k < g.n; k++) out.push(g.start + ((g.end - g.start) * k) / (g.n - 1));
  return out;
}

/** Monotonic sweeps as [start, endExclusive] index pairs. */
export function splitSweeps(E: number[], minPts = 5): [number, number][] {
  const sgn: number[] = [];
  for (let k = 0; k < E.length - 1; k++) sgn.push(Math.sign(E[k + 1] - E[k]));
  let last = 0;
  for (let k = 0; k < sgn.length; k++) {
    if (sgn[k] === 0) sgn[k] = last;
    else last = sgn[k];
  }
  if (sgn.length && sgn[0] === 0) {
    const nz = sgn.find((v) => v !== 0) ?? 1;
    for (let k = 0; k < sgn.length; k++) if (sgn[k] === 0) sgn[k] = nz;
  }
  const segs: [number, number][] = [];
  let s = 0;
  for (let k = 1; k < sgn.length; k++) {
    if (sgn[k] !== sgn[k - 1]) {
      segs.push([s, k + 1]);
      s = k;
    }
  }
  segs.push([s, E.length]);
  const merged: [number, number][] = [];
  for (const [a, b] of segs) {
    if (merged.length && b - a < minPts) merged[merged.length - 1][1] = b;
    else merged.push([a, b]);
  }
  return merged;
}

function pickCycle(E: number[]): { fwd: [number, number]; rev: [number, number] | null } {
  const segs = splitSweeps(E);
  if (segs.length === 1) return { fwd: segs[0], rev: null };
  let best = 0;
  let bestSpan = -1;
  for (let k = 0; k < segs.length - 1; k++) {
    const [a1, b1] = segs[k];
    const [a2, b2] = segs[k + 1];
    const span = Math.min(Math.abs(E[b1 - 1] - E[a1]), Math.abs(E[b2 - 1] - E[a2]));
    if (span > bestSpan * 1.05) {
      best = k;
      bestSpan = span;
    }
  }
  return { fwd: segs[best], rev: segs[best + 1] };
}

/** numpy.interp semantics: x ascending, clamps outside the range. */
function interp(x: number, xs: number[], ys: number[]): number {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid;
  }
  const dx = xs[hi] - xs[lo];
  if (dx === 0) return ys[hi];
  return ys[lo] + ((x - xs[lo]) * (ys[hi] - ys[lo])) / dx;
}

function lowerBound(a: number[], v: number): number {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function upperBound(a: number[], v: number): number {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] <= v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function binResample(u: number[], y: number[], grid: number[], halfBin: number): number[] {
  const order = u.map((_, i) => i).sort((a, b) => u[a] - u[b]);
  const us = order.map((i) => u[i]);
  const ys = order.map((i) => y[i]);
  return grid.map((g) => {
    const lo = lowerBound(us, g - halfBin);
    const hi = upperBound(us, g + halfBin);
    if (hi > lo) {
      let s = 0;
      for (let k = lo; k < hi; k++) s += ys[k];
      return s / (hi - lo);
    }
    return interp(g, us, ys);
  });
}

function oddMedianFirst(arr: number[]): number {
  const n0 = arr.length < 120 ? 1 : arr.length < 240 ? 3 : 5;
  if (n0 === 1) return arr[0];
  const slice = arr.slice(0, n0).sort((a, b) => a - b);
  return slice[n0 >> 1];
}

export function prepareCycle(potentialMv: number[], current: number[]): PreparedCycle {
  const E: number[] = [];
  const I: number[] = [];
  for (let k = 0; k < potentialMv.length; k++) {
    if (Number.isFinite(potentialMv[k]) && Number.isFinite(current[k])) {
      E.push(potentialMv[k]);
      I.push(current[k]);
    }
  }
  if (E.length < 20) throw new Error("Need at least 20 valid data points.");
  const { fwd, rev } = pickCycle(E);
  const fwdE = E.slice(fwd[0], fwd[1]);
  const fwdI = I.slice(fwd[0], fwd[1]);
  const revE = rev ? E.slice(rev[0], rev[1]) : [...fwdE].reverse();
  const revI = rev ? I.slice(rev[0], rev[1]) : [...fwdI].reverse();
  const oxidationFirst = fwdE[fwdE.length - 1] > fwdE[0];
  // In the reduction-first frame the forward faradaic excursion must be negative.
  const m = oxidationFirst ? -1 : 1;
  const y0 = m * oddMedianFirst(fwdI);
  let maxUp = -Infinity;
  let maxDown = -Infinity;
  for (const v of fwdI) {
    maxUp = Math.max(maxUp, m * v - y0);
    maxDown = Math.max(maxDown, -(m * v - y0));
  }
  return {
    fwdE, fwdI, revE, revI,
    hasReverse: rev !== null,
    oxidationFirst,
    cathodicPositive: oxidationFirst ? maxUp <= maxDown : maxUp > maxDown,
  };
}

export function featurize(potentialMv: number[], current: number[], grid: GridSpec): Featurized {
  const cycle = prepareCycle(potentialMv, current);
  let Ef = cycle.fwdE.slice();
  let Er = cycle.revE.slice();
  let If = cycle.fwdI.slice();
  let Ir = cycle.revI.slice();

  if (Ef[Ef.length - 1] > Ef[0]) {
    Ef = Ef.map((v) => -v);
    Er = Er.map((v) => -v);
    If = If.map((v) => -v);
    Ir = Ir.map((v) => -v);
  }
  let y0 = oddMedianFirst(If);
  let up = -Infinity;
  let down = Infinity;
  for (const v of If) {
    up = Math.max(up, v - y0);
    down = Math.min(down, v - y0);
  }
  if (up > -down) {
    If = If.map((v) => -v);
    Ir = Ir.map((v) => -v);
    y0 = oddMedianFirst(If);
  }
  const yf = If.map((v) => v - y0);
  const yr = Ir.map((v) => v - y0);
  let scale = Infinity;
  for (const v of yf) scale = Math.min(scale, v);
  scale = -scale;
  if (!Number.isFinite(scale) || scale <= 0) throw new Error("No faradaic response found in the forward sweep.");
  for (let k = 0; k < yf.length; k++) yf[k] /= scale;
  for (let k = 0; k < yr.length; k++) yr[k] /= scale;

  let kHalf = yf.findIndex((v) => v <= -0.5);
  if (kHalf < 0) kHalf = 0;
  let eAnchor: number;
  if (kHalf === 0) eAnchor = Ef[0];
  else {
    const t = (-0.5 - yf[kHalf - 1]) / (yf[kHalf] - yf[kHalf - 1]);
    eAnchor = Ef[kHalf - 1] + t * (Ef[kHalf] - Ef[kHalf - 1]);
  }
  const uf = Ef.map((v) => (v - eAnchor) / RT_F_MV);
  const ur = Er.map((v) => (v - eAnchor) / RT_F_MV);
  const g = gridValues(grid);
  const ff = binResample(uf, yf, g, grid.halfBin);
  const fr = binResample(ur, yr, g, grid.halfBin);
  const clip = (v: number) => Math.min(Math.max(v, grid.end), grid.start);

  const features = new Float32Array(2 * grid.n + 3);
  features.set(ff, 0);
  features.set(fr, grid.n);
  features[2 * grid.n] = clip(uf[0]) / 10;
  features[2 * grid.n + 1] = clip(uf[uf.length - 1]) / 10;
  features[2 * grid.n + 2] = cycle.hasReverse ? 1 : 0;

  return {
    features,
    cycle,
    halfWaveMv: cycle.oxidationFirst ? -eAnchor : eAnchor,
  };
}
