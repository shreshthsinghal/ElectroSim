import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * Noisy CV Simulation Endpoint (Phase 1.8)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Runs a CV simulation (delegating to /api/simulate) and then adds Gaussian
 * (white) noise to the current signal. The noise magnitude is scaled by the
 * peak cathodic current |iₚ| so that "5% noise" means 5% of |iₚ| as the
 * 1-σ amplitude — this is the convention used in real potentiostats.
 *
 * Useful for:
 *   • Generating realistic test datasets for students
 *   • Stress-testing the AI mechanism-detection engine on noisy data
 *   • Monte-Carlo style uncertainty propagation studies
 *
 * The endpoint is fully reproducible: the same `seed` always produces the
 * same noise realisation (mulberry32 PRNG + Box-Muller transform).
 *
 * Request body: same as /api/simulate plus:
 *   • noiseLevel: number  (relative noise level; 0.05 = 5% of |iₚ|)
 *   • seed:       number  (optional, default = random)
 * ════════════════════════════════════════════════════════════════════════════
 */

// ── Seeded PRNG: mulberry32 ──────────────────────────────────────────────────
// Tiny, fast, deterministic PRNG that produces a uniform float in [0, 1).
// Reproducible across V8/Node/browsers — same seed → same sequence.
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Gaussian random via Box-Muller transform ─────────────────────────────────
// Consumes two uniform samples from the supplied PRNG and returns a single
// standard-normal (μ=0, σ=1) sample. The second sample is discarded; for
// most simulation purposes this is fine and avoids carrying state.
function randomGaussian(rng: () => number): number {
  // Rejection-guard: ensure u1 is never exactly 0 (would give -Infinity).
  let u1 = rng();
  while (u1 <= 0) u1 = rng();
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

interface NoiseSimRequest {
  // Same as /api/simulate:
  scanRate?: number;
  kcat?: number;
  alpha?: number;
  solver?: string;
  nPoints?: number;
  nElectrons?: number;
  catalystConc?: number;
  substrateConc?: number;
  // Noise-specific:
  noiseLevel?: number;
  seed?: number;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as NoiseSimRequest;

    const noiseLevel = typeof body.noiseLevel === "number" && body.noiseLevel >= 0
      ? body.noiseLevel
      : 0.05;
    // Default seed: a fixed value (42) so calls without a seed are still
    // reproducible across runs. The user can override with their own seed.
    const seed = typeof body.seed === "number" ? body.seed >>> 0 : 42;

    // ── Build the simulation request body (strip noise-specific fields) ──
    const simBody = {
      scanRate: body.scanRate ?? 100,
      kcat: body.kcat ?? 0,
      alpha: body.alpha ?? 0.5,
      solver: body.solver ?? "newton",
      nPoints: body.nPoints ?? 200,
      nElectrons: body.nElectrons ?? 1,
      catalystConc: body.catalystConc ?? 1.0,
      ...(body.substrateConc !== undefined ? { substrateConc: body.substrateConc } : {}),
    };

    // ── Call the main /api/simulate endpoint internally ──────────────────
    // Using localhost:3000 (same pattern as /api/simulate/multi-scan). This
    // works in Vercel serverless because the request is dispatched on the
    // same origin. For local dev, port 3000 is the Next.js dev server.
    const simResp = await fetch("http://localhost:3000/api/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(simBody),
      cache: "no-store",
    });

    if (!simResp.ok) {
      const txt = await simResp.text().catch(() => "");
      return NextResponse.json(
        {
          error: `Underlying simulation failed (${simResp.status}): ${txt.slice(0, 300)}`,
        },
        { status: 502 }
      );
    }

    const sim = await simResp.json();

    // ── Extract peak current |iₚ| for noise scaling ──────────────────────
    // IMPORTANT: sim.peakData.ipc is in DIMENSIONLESS psi units (the
    // /api/simulate response reports the psi value at the peak, not µA).
    // The noise must be scaled by the ACTUAL current in µA, so we always
    // compute |iₚ| from the curveData (which is in µA).
    let ipc_uA: number;
    if (Array.isArray(sim.curveData) && sim.curveData.length > 0) {
      ipc_uA = sim.curveData.reduce(
        (m: number, p: { current: number }) => Math.max(m, Math.abs(p.current)),
        0
      );
    } else if (sim.peakData && typeof sim.peakData.ipc === "number" && sim.peakData.ipc > 0) {
      // Fallback: use peakData.ipc (psi units) — less accurate but better than 0
      ipc_uA = sim.peakData.ipc;
    } else {
      ipc_uA = 0;
    }

    // ── Inject Gaussian noise ────────────────────────────────────────────
    const rng = mulberry32(seed);
    const noiseAmplitude = noiseLevel * ipc_uA; // 1-σ of the Gaussian noise (µA)

    const noisyCurveData = Array.isArray(sim.curveData)
      ? sim.curveData.map((p: { potential: number; current: number; currentRef?: number }) => {
          const noise = randomGaussian(rng) * noiseAmplitude;
          const noisyCurrent = p.current + noise;
          return {
            potential: p.potential,
            current: Math.round(noisyCurrent * 10000) / 10000,
            ...(p.currentRef !== undefined
              ? { currentRef: p.currentRef }
              : {}),
          };
        })
      : [];

    // ── Re-detect peaks on noisy data (so the response is self-consistent) ─
    // We don't re-run the full extract engine here; we just update ipc/Epc
    // from the noisy curve. The original (clean) peak data is preserved as
    // peakDataClean for reference.
    let noisyIpc = 0;
    let noisyEpc = 0;
    if (noisyCurveData.length > 0) {
      // Forward scan ends at the most-negative potential (the switching point).
      let switchIdx = 0;
      for (let i = 1; i < noisyCurveData.length; i++) {
        if (noisyCurveData[i].potential < noisyCurveData[switchIdx].potential) {
          switchIdx = i;
        }
      }
      const fwd = noisyCurveData.slice(0, switchIdx + 1);
      if (fwd.length > 0) {
        let ci = 0;
        for (let i = 1; i < fwd.length; i++) {
          if (Math.abs(fwd[i].current) > Math.abs(fwd[ci].current)) ci = i;
        }
        noisyIpc = fwd[ci].current;
        noisyEpc = fwd[ci].potential;
      }
    }

    // Keep the original peakData (in psi units, consistent with /api/simulate)
    // but also report the noisy µA peak in the noise field.
    const peakData = sim.peakData ?? null;

    // ── Return same shape as /api/simulate + a `noise` field ─────────────
    const response = {
      ...sim,
      curveData: noisyCurveData,
      peakData,
      peakDataClean: sim.peakData ?? null,
      psiPeak: Math.round(noisyIpc * 10000) / 10000,
      noise: {
        level: noiseLevel,
        seed,
        applied: true,
        noiseAmplitudeUa: Math.round(noiseAmplitude * 100000) / 100000,
        ipcCleanUa: Math.round(ipc_uA * 10000) / 10000,
        noisyIpcUa: Math.round(Math.abs(noisyIpc) * 10000) / 10000,
        noisyEpcMv: Math.round(noisyEpc * 100) / 100,
      },
      engineVersion: "v3-noise",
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
      { error: `Noisy simulation failed: ${msg}` },
      { status: 500 }
    );
  }
}
