import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * Multi-Scan Automation Endpoint (Phase 1.6)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Runs simulations at multiple scan rates and returns:
 *  - All CV curves (downsampled)
 *  - iₚ vs √v plot data with linear fit (Randles-Ševčík test)
 *  - FOWA consistency check (k_cat should be scan-rate-independent)
 *
 * This is the gold-standard validation method for confirming diffusion
 * control and extracting reliable kinetic parameters.
 * ════════════════════════════════════════════════════════════════════════════
 */

// We reuse the simulation logic by calling the /api/simulate endpoint internally
async function runSingleSimulation(params: {
  scanRate: number;
  kcat: number;
  alpha: number;
  solver: string;
  nPoints: number;
  nElectrons?: number;
  catalystConc?: number;
}): Promise<any> {
  const resp = await fetch("http://localhost:3000/api/simulate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    cache: "no-store",
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Simulation at ${params.scanRate} mV/s failed: ${text.slice(0, 200)}`);
  }
  return resp.json();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const kcat = body.kcat ?? 50;
    const alpha = body.alpha ?? 0.5;
    const solver = body.solver ?? "newton";
    const nPoints = body.nPoints ?? 100;
    const nElectrons = body.nElectrons ?? 1;
    const catalystConc = body.catalystConc ?? 1.0;

    // Scan rates to run (mV/s). Default: 10, 25, 50, 100, 200, 500
    const scanRates: number[] = body.scanRates ?? [10, 25, 50, 100, 200, 500];

    if (scanRates.length < 3) {
      return NextResponse.json(
        { error: "Need at least 3 scan rates for meaningful analysis" },
        { status: 400 }
      );
    }

    // Run all simulations sequentially (parallel would overload serverless)
    const results: {
      scanRate: number;
      curveData: { potential: number; current: number }[];
      ipc: number;
      Epc: number;
      lambda: number;
      regime: string;
      validation: any;
      psiPeak: number;
      tafelSlope: number | null;
      tof: number | null;
      kCatExtracted: number | null;
    }[] = [];

    for (const scanRate of scanRates) {
      try {
        const sim = await runSingleSimulation({
          scanRate,
          kcat,
          alpha,
          solver,
          nPoints,
          nElectrons,
          catalystConc,
        });

        const ipc = sim.peakData?.ipc ?? 0;
        const Epc = sim.peakData?.Epc ?? 0;

        results.push({
          scanRate,
          curveData: sim.curveData?.map((c: any) => ({
            potential: c.potential,
            current: c.current,
          })) ?? [],
          ipc,
          Epc,
          lambda: sim.lambda ?? 0,
          regime: sim.regime ?? "unknown",
          validation: sim.validation ?? {},
          psiPeak: sim.psiPeak ?? 0,
          tafelSlope: sim.tafelSlope ?? null,
          tof: sim.tof ?? null,
          kCatExtracted: sim.kCatExtracted ?? null,
        });
      } catch (e) {
        results.push({
          scanRate,
          curveData: [],
          ipc: 0,
          Epc: 0,
          lambda: 0,
          regime: "error",
          validation: {},
          psiPeak: 0,
          tafelSlope: null,
          tof: null,
          kCatExtracted: null,
        });
      }
    }

    // ── iₚ vs √v analysis (Randles-Ševčík linearity test) ────────────────────
    const ipVsSqrtV = results
      .filter((r) => r.ipc > 0)
      .map((r) => ({
        scanRate: r.scanRate,
        sqrtV: Math.sqrt(r.scanRate),
        ipc: r.ipc,
      }));

    let linearFit: { slope: number; intercept: number; r2: number } | null = null;
    if (ipVsSqrtV.length >= 3) {
      const n = ipVsSqrtV.length;
      const sumX = ipVsSqrtV.reduce((s, p) => s + p.sqrtV, 0);
      const sumY = ipVsSqrtV.reduce((s, p) => s + p.ipc, 0);
      const sumXY = ipVsSqrtV.reduce((s, p) => s + p.sqrtV * p.ipc, 0);
      const sumX2 = ipVsSqrtV.reduce((s, p) => s + p.sqrtV * p.sqrtV, 0);
      const meanY = sumY / n;
      const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
      const intercept = meanY - slope * (sumX / n);
      const ssRes = ipVsSqrtV.reduce((s, p) => {
        const pred = intercept + slope * p.sqrtV;
        return s + (p.ipc - pred) ** 2;
      }, 0);
      const ssTot = ipVsSqrtV.reduce((s, p) => s + (p.ipc - meanY) ** 2, 0);
      const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
      linearFit = { slope, intercept, r2 };
    }

    // ── FOWA consistency check ───────────────────────────────────────────────
    const fowaResults = results.filter(
      (r) => r.regime === "catalytic" && r.kCatExtracted !== null && r.kCatExtracted > 0
    );
    let fowaConsistency: {
      kCatValues: { scanRate: number; kCat: number; deviation: number }[];
      meanKCat: number;
      stdKCat: number;
      cvPercent: number;
    } | null = null;

    if (fowaResults.length >= 2) {
      const kCatValues = fowaResults.map((r) => ({
        scanRate: r.scanRate,
        kCat: r.kCatExtracted!,
        deviation: 0,
      }));
      const mean = kCatValues.reduce((s, p) => s + p.kCat, 0) / kCatValues.length;
      kCatValues.forEach((p) => {
        p.deviation = ((p.kCat - mean) / mean) * 100;
      });
      const std = Math.sqrt(
        kCatValues.reduce((s, p) => s + (p.kCat - mean) ** 2, 0) / kCatValues.length
      );
      fowaConsistency = {
        kCatValues,
        meanKCat: mean,
        stdKCat: std,
        cvPercent: mean > 0 ? (std / mean) * 100 : 0,
      };
    }

    // ── Tafel slope consistency ──────────────────────────────────────────────
    const tafelResults = results.filter(
      (r) => r.tafelSlope !== null && r.tafelSlope > 0
    );
    let tafelSummary: {
      slopes: { scanRate: number; slope: number }[];
      meanSlope: number;
      stdSlope: number;
    } | null = null;

    if (tafelResults.length >= 2) {
      const slopes = tafelResults.map((r) => ({
        scanRate: r.scanRate,
        slope: r.tafelSlope!,
      }));
      const mean = slopes.reduce((s, p) => s + p.slope, 0) / slopes.length;
      const std = Math.sqrt(
        slopes.reduce((s, p) => s + (p.slope - mean) ** 2, 0) / slopes.length
      );
      tafelSummary = { slopes, meanSlope: mean, stdSlope: std };
    }

    return NextResponse.json({
      engineVersion: "v3-multi-scan",
      scanRates,
      results,
      ipVsSqrtV,
      linearFit,
      isDiffusionControlled: linearFit ? linearFit.r2 > 0.95 : false,
      fowaConsistency,
      tafelSummary,
      summary: {
        totalScans: results.length,
        successful: results.filter((r) => r.regime !== "error").length,
        diffusionControlled: linearFit ? linearFit.r2 > 0.95 : false,
        r2Value: linearFit ? linearFit.r2 : null,
        meanKCat: fowaConsistency?.meanKCat ?? null,
        kCatCV: fowaConsistency?.cvPercent ?? null,
        meanTafelSlope: tafelSummary?.meanSlope ?? null,
        meanTOF: results.filter((r) => r.tof !== null).length > 0
          ? results.filter((r) => r.tof !== null).reduce((s, r) => s + (r.tof ?? 0), 0) / results.filter((r) => r.tof !== null).length
          : null,
      },
    }, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `Multi-scan simulation failed: ${msg}` },
      { status: 500 }
    );
  }
}
