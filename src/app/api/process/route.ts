import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * Data Processing Endpoint (Phase 4.6)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Pre-processes raw CV data with three classical electrochemistry operations:
 *
 *   1. Savitzky-Golay smoothing - polynomial least-squares convolution filter
 *      that preserves peak height/area better than a moving average.
 *   2. Baseline subtraction - fits a linear (or polynomial) baseline to the
 *      non-Faradaic regions (first/last 10% of the sweep) and subtracts it.
 *   3. Capacitive-current subtraction - removes the double-layer charging
 *      current i_cap = C_dl · v, modelled here as i_cap = slope · |E − E_start|.
 *
 * The operations are applied in the order specified by the caller. Each
 * operation is pure (deterministic, no side effects) so they can be chained
 * predictably. The original data is always returned alongside the processed
 * data for traceability.
 *
 * References:
 *  [1] Savitzky & Golay (1964) Anal. Chem. 36, 1627-1639
 *  [2] Bard & Faulkner, Electrochemical Methods (Wiley, 2001), §6.2
 * ════════════════════════════════════════════════════════════════════════════
 */

interface DataPoint {
  potential: number;
  current: number;
}

interface ProcessRequest {
  data: DataPoint[];
  operations?: string[];
  smoothWindow?: number;
  smoothOrder?: number;
  baselineType?: "linear" | "polynomial";
  baselineDegree?: number;
  capacitiveSlope?: number; // µA/mV
}

interface ProcessResponse {
  processedData: DataPoint[];
  originalData: DataPoint[];
  operationsApplied: string[];
  baselineFit?: { type: string; coefficients: number[] };
}

// ── Linear algebra: solve Mx = b via Gaussian elimination with partial pivoting
function gaussianSolve(M: number[][], b: number[]): number[] {
  const n = M.length;
  if (n === 0) return [];
  // Augmented matrix
  const A = M.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
    }
    [A[i], A[maxRow]] = [A[maxRow], A[i]];
    if (Math.abs(A[i][i]) < 1e-15) {
      throw new Error("Singular matrix in linear solve");
    }
    for (let k = i + 1; k < n; k++) {
      const factor = A[k][i] / A[i][i];
      for (let j = i; j <= n; j++) {
        A[k][j] -= factor * A[i][j];
      }
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = A[i][n];
    for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j];
    x[i] = s / A[i][i];
  }
  return x;
}

// ── Polynomial least-squares fit: returns coefficients [c0, c1, ..., c_degree]
// where y = c0 + c1·x + c2·x² + ... + c_degree·x^degree
function polyFit(xs: number[], ys: number[], degree: number): number[] {
  const n = degree + 1;
  if (xs.length < n) {
    throw new Error(`Need at least ${n} points for degree-${degree} fit`);
  }
  // Build normal equations: A^T A · c = A^T y
  const ATA: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  const ATy: number[] = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < xs.length; k++) {
        s += Math.pow(xs[k], i + j);
      }
      ATA[i][j] = s;
    }
    let sy = 0;
    for (let k = 0; k < xs.length; k++) {
      sy += Math.pow(xs[k], i) * ys[k];
    }
    ATy[i] = sy;
  }
  return gaussianSolve(ATA, ATy);
}

function polyEval(coeffs: number[], x: number): number {
  // Horner's method
  let y = 0;
  for (let i = coeffs.length - 1; i >= 0; i--) {
    y = y * x + coeffs[i];
  }
  return y;
}

// ── Savitzky-Golay coefficients for the central smoothing point ──────────────
// c = e_0^T · (A^T A)^-1 · A^T  where A is the (window × (order+1)) Vandermonde.
// Hardcoded common cases (matches the literature tables) + a generic fallback.
function savitzkyGolayCoeffs(windowSize: number, order: number): number[] {
  if (windowSize % 2 === 0) {
    throw new Error("Savitzky-Golay window size must be odd");
  }
  if (order < 0 || order >= windowSize) {
    throw new Error("Savitzky-Golay order must be in [0, window-1]");
  }
  // Hardcoded common cases (validated against literature)
  if (windowSize === 5 && order === 2) {
    return [-3, 12, 17, 12, -3].map((v) => v / 35);
  }
  if (windowSize === 7 && order === 2) {
    return [-2, 3, 6, 7, 6, 3, -2].map((v) => v / 21);
  }
  if (windowSize === 9 && order === 2) {
    return [-21, 14, 39, 54, 59, 54, 39, 14, -21].map((v) => v / 231);
  }
  if (windowSize === 5 && order === 1) {
    return [-3, 12, 17, 12, -3].map((v) => v / 35); // same as order=2 for window=5
  }
  if (windowSize === 3 && order === 1) {
    return [1, 1, 1].map((v) => v / 3); // simple moving average
  }

  // Generic: compute via least-squares (Vandermonde + normal equations)
  const m = Math.floor(windowSize / 2);
  const ncols = order + 1;
  // A is (windowSize × ncols)
  const A: number[][] = [];
  for (let i = 0; i < windowSize; i++) {
    const x = i - m;
    const row: number[] = [];
    for (let j = 0; j < ncols; j++) row.push(Math.pow(x, j));
    A.push(row);
  }
  // A^T A (ncols × ncols)
  const ATA: number[][] = Array.from({ length: ncols }, () => new Array(ncols).fill(0));
  for (let i = 0; i < ncols; i++) {
    for (let j = 0; j < ncols; j++) {
      let s = 0;
      for (let k = 0; k < windowSize; k++) s += A[k][i] * A[k][j];
      ATA[i][j] = s;
    }
  }
  // Solve (A^T A) y = e_0  (e_0 = [1, 0, 0, ..., 0])
  const e0 = new Array(ncols).fill(0);
  e0[0] = 1;
  const y = gaussianSolve(ATA, e0);
  // c[k] = sum_j y[j] * A[k][j]
  const c: number[] = new Array(windowSize).fill(0);
  for (let k = 0; k < windowSize; k++) {
    let s = 0;
    for (let j = 0; j < ncols; j++) s += y[j] * A[k][j];
    c[k] = s;
  }
  return c;
}

// ── Apply Savitzky-Golay smoothing ───────────────────────────────────────────
// Edge handling: extend the signal by replicating the first/last values
// (so the convolution has full coverage at the boundaries).
function smoothSavGol(
  data: DataPoint[],
  windowSize: number,
  order: number
): DataPoint[] {
  if (data.length < windowSize) {
    // Not enough points - return as-is (can't smooth meaningfully)
    return data.map((p) => ({ ...p }));
  }
  const coeffs = savitzkyGolayCoeffs(windowSize, order);
  const m = Math.floor(windowSize / 2);
  const currents = data.map((p) => p.current);

  // Odd (point-symmetric) extension: 2·y0 − y[k]. Unlike repeating the end
  // value, this keeps straight-line trends straight, so the first and last
  // points are not pulled toward a flat edge.
  const n = currents.length;
  const extended: number[] = new Array(n + 2 * m);
  for (let i = 0; i < m; i++) extended[i] = 2 * currents[0] - currents[Math.min(m - i, n - 1)];
  for (let i = 0; i < n; i++) extended[i + m] = currents[i];
  for (let i = 0; i < m; i++) extended[n + m + i] = 2 * currents[n - 1] - currents[Math.max(n - 2 - i, 0)];

  const smoothed = data.map((p, idx) => {
    let s = 0;
    for (let k = 0; k < windowSize; k++) {
      s += coeffs[k] * extended[idx + k];
    }
    return { potential: p.potential, current: Math.round(s * 10000) / 10000 };
  });
  return smoothed;
}

// ── Baseline subtraction ────────────────────────────────────────────────────
// Fits a polynomial to the first/last `edgeFraction` of the data (the
// non-Faradaic regions) and subtracts it from every point.
function subtractBaseline(
  data: DataPoint[],
  type: "linear" | "polynomial",
  degree: number
): { data: DataPoint[]; coefficients: number[] } {
  if (data.length < 6) {
    return { data: data.map((p) => ({ ...p })), coefficients: [] };
  }
  const edgeFraction = 0.10;
  const edgeCount = Math.max(2, Math.floor(data.length * edgeFraction));
  const firstEdge = data.slice(0, edgeCount);
  const lastEdge = data.slice(data.length - edgeCount);

  const fitPts = [...firstEdge, ...lastEdge];
  const xs = fitPts.map((p) => p.potential);
  const ys = fitPts.map((p) => p.current);

  const fitDegree = type === "linear" ? 1 : Math.max(1, Math.min(degree, 5));
  const coeffs = polyFit(xs, ys, fitDegree);

  const result = data.map((p) => ({
    potential: p.potential,
    current: Math.round((p.current - polyEval(coeffs, p.potential)) * 10000) / 10000,
  }));
  return { data: result, coefficients: coeffs };
}

// ── Capacitive-current subtraction ──────────────────────────────────────────
// i_cap(E) = capacitiveSlope · |E − E_start|, subtracted from each point.
function subtractCapacitive(
  data: DataPoint[],
  slope: number // µA/mV
): DataPoint[] {
  if (data.length === 0) return [];
  const E_start = data[0].potential;
  return data.map((p) => ({
    potential: p.potential,
    current: Math.round((p.current - slope * Math.abs(p.potential - E_start)) * 10000) / 10000,
  }));
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ProcessRequest;

    if (!Array.isArray(body.data) || body.data.length < 3) {
      return NextResponse.json(
        { error: "Need at least 3 data points to process" },
        { status: 400 }
      );
    }

    const originalData: DataPoint[] = body.data.map((p) => ({
      potential: Number(p.potential),
      current: Number(p.current),
    }));

    const operations: string[] = Array.isArray(body.operations)
      ? body.operations
      : ["smooth"];

    const validOps = new Set(["smooth", "baseline", "subtract_capacitive"]);
    const unknown = operations.filter((op) => !validOps.has(op));
    if (unknown.length > 0) {
      return NextResponse.json(
        { error: `Unknown operations: ${unknown.join(", ")}. Valid: smooth, baseline, subtract_capacitive` },
        { status: 400 }
      );
    }

    const smoothWindow = body.smoothWindow ?? 5;
    const smoothOrder = body.smoothOrder ?? 2;
    const baselineType = body.baselineType ?? "linear";
    const baselineDegree = body.baselineDegree ?? 2;
    const capacitiveSlope = body.capacitiveSlope ?? 0.0;

    let processed: DataPoint[] = originalData.map((p) => ({ ...p }));
    const operationsApplied: string[] = [];
    let baselineFit: { type: string; coefficients: number[] } | undefined;

    for (const op of operations) {
      if (op === "smooth") {
        try {
          processed = smoothSavGol(processed, smoothWindow, smoothOrder);
          operationsApplied.push("smooth");
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          return NextResponse.json(
            { error: `Smoothing failed: ${msg}` },
            { status: 400 }
          );
        }
      } else if (op === "baseline") {
        const result = subtractBaseline(processed, baselineType, baselineDegree);
        processed = result.data;
        baselineFit = {
          type: baselineType,
          coefficients: result.coefficients,
        };
        operationsApplied.push("baseline");
      } else if (op === "subtract_capacitive") {
        if (capacitiveSlope <= 0) {
          return NextResponse.json(
            { error: "capacitiveSlope must be > 0 for subtract_capacitive operation" },
            { status: 400 }
          );
        }
        processed = subtractCapacitive(processed, capacitiveSlope);
        operationsApplied.push("subtract_capacitive");
      }
    }

    const response: ProcessResponse = {
      processedData: processed,
      originalData,
      operationsApplied,
      ...(baselineFit ? { baselineFit } : {}),
    };

    return NextResponse.json(response, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Processing failed: ${msg}` },
      { status: 500 }
    );
  }
}
