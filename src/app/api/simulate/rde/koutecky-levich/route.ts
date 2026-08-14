import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * Koutecký-Levich Analysis Endpoint (Phase 1.2)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Koutecký-Levich analysis separates the kinetic current from the diffusion-
 * limited current by measuring (or simulating) the steady-state current at
 * a fixed potential over a range of rotation rates.
 *
 * The Koutecký-Levich equation:
 *
 *     1/i   =   1/i_K   +   1/i_L(ω)
 *
 * where:
 *   i_K = kinetic current (potential-dependent, independent of ω)
 *   i_L = Levich limiting current = 0.62 · n · F · A · D^(2/3) · ω^(1/2) ·
 *                                    ν^(-1/6) · C*
 *
 * Plotting 1/i vs 1/√ω yields a straight line:
 *   • slope     = 1 / (0.62 · n · F · A · D^(2/3) · ν^(-1/6) · C*)
 *   • intercept = 1 / i_K
 *   • i_K       = 1 / intercept
 *   • k_cat     = i_K / (n · F · A · C_cat)   [s⁻¹, for catalytic systems]
 *
 * Two modes of operation:
 *  (A) Simulation mode — the caller supplies i_K (or k_cat + catalystConc)
 *      and the endpoint simulates the measured current at each rotation rate
 *      via the K-L equation, then performs the linear fit.
 *  (B) Analysis mode — the caller supplies measured currents directly; the
 *      endpoint uses them to construct the K-L plot.
 *
 * References:
 *  [1] Koutecký & Levich (1956) Zh. Fiz. Khim. 32, 1565
 *  [2] Bard & Faulkner, Electrochemical Methods (Wiley, 2001), §9.3.5
 *  [3] Costentin, Drouet, Robert, Savéant (2012) Science 338, 90-94
 * ════════════════════════════════════════════════════════════════════════════
 */

// ── Physical constants ───────────────────────────────────────────────────────
const R = 8.314;        // J/(mol·K)
const F = 96485.0;      // C/mol
const T = 298.15;       // K (25 °C)

// ── Defaults ─────────────────────────────────────────────────────────────────
const DEFAULT_N_ELECTRONS = 1;
const DEFAULT_CONCENTRATION = 1.0;       // mM (substrate / analyte)
const DEFAULT_DIFFUSION_COEFF = 1e-5;    // cm²/s
const DEFAULT_ELECTRODE_AREA = 0.0707;   // cm²
const DEFAULT_KINEMATIC_VISCOSITY = 0.01; // cm²/s

interface KLRequest {
  rotationRates?: number[];        // RPM array (required)
  potential?: number;              // mV vs Ag/AgCl — the potential at which K-L is performed
  nElectrons?: number;             // 1, 2, or 3
  concentration?: number;          // mM — substrate C*
  diffusionCoeff?: number;         // cm²/s
  electrodeArea?: number;          // cm²
  kinematicViscosity?: number;     // cm²/s
  // Mode A (simulation): supply either i_K (µA) or k_cat (s⁻¹) + catalystConc (mM)
  kineticCurrent?: number;         // µA — i_K
  kCat?: number;                   // s⁻¹ — for catalytic systems
  catalystConc?: number;           // mM — catalyst bulk concentration
  // Mode B (analysis): supply measured currents (µA) at each rotation rate
  measuredCurrents?: number[];     // µA, one per rotation rate
}

interface KLPerRate {
  rotationRate: number;   // RPM
  omegaRadS: number;      // rad/s
  sqrtOmega: number;      // √ω (rad/s)^(1/2)
  invSqrtOmega: number;   // 1/√ω
  levichCurrent: number;  // i_L in µA (positive magnitude)
  measuredCurrent: number; // i in µA (signed; reduction = negative)
  invCurrent: number;     // 1/|i| in 1/µA
}

interface KLResponse {
  engineVersion: string;
  mode: "simulation" | "analysis";
  potential: number;           // mV
  nElectrons: number;
  perRate: KLPerRate[];
  linearFit: {
    slope: number;            // 1/µA per (s/rad)^(1/2)
    intercept: number;        // 1/µA  (= 1/i_K)
    r2: number;
  };
  kineticCurrent: number | null; // i_K in µA (extracted from intercept; null if non-positive intercept)
  kCat: number | null;        // s⁻¹ (only if catalystConc provided)
  note: string | null;        // diagnostic note (e.g. if extraction failed)
  parameters: {
    nElectrons: number;
    concentration: number;       // mM
    concentrationMolCm3: number; // mol/cm³
    diffusionCoeff: number;      // cm²/s
    electrodeArea: number;       // cm²
    kinematicViscosity: number;  // cm²/s
    catalystConc: number | null; // mM
    temperature: number;
  };
  plotData: {
    x: number[];   // 1/√ω
    y: number[];   // 1/|i| (1/µA)
    labels: number[]; // RPM, for chart tooltip
  };
}

function rpmToRadS(rpm: number): number {
  return (2 * Math.PI * rpm) / 60;
}

function levichCurrentA(
  nE: number, A: number, D: number, omegaRadS: number, nu: number, CmolCm3: number
): number {
  if (D <= 0 || omegaRadS <= 0 || nu <= 0 || CmolCm3 <= 0 || A <= 0 || nE <= 0) return 0;
  return (
    0.62 * nE * F * A * Math.pow(D, 2 / 3) * Math.pow(omegaRadS, 1 / 2) *
    Math.pow(nu, -1 / 6) * CmolCm3
  );
}

/**
 * Ordinary least-squares fit of y = slope·x + intercept.
 * Returns slope, intercept, and R² (coefficient of determination).
 */
function linearRegression(xs: number[], ys: number[]): {
  slope: number; intercept: number; r2: number;
} {
  const n = xs.length;
  if (n < 2) return { slope: 0, intercept: ys[0] ?? 0, r2: 0 };
  const sumX = xs.reduce((s, v) => s + v, 0);
  const sumY = ys.reduce((s, v) => s + v, 0);
  const sumXY = xs.reduce((s, v, i) => s + v * ys[i], 0);
  const sumX2 = xs.reduce((s, v) => s + v * v, 0);
  const meanY = sumY / n;
  const denom = n * sumX2 - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = meanY - slope * (sumX / n);
  const ssRes = xs.reduce((s, v, i) => {
    const pred = intercept + slope * v;
    return s + (ys[i] - pred) ** 2;
  }, 0);
  const ssTot = ys.reduce((s, v) => s + (v - meanY) ** 2, 0);
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
  return { slope, intercept, r2 };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as KLRequest;

    const rotationRates: number[] = body.rotationRates ?? [];
    if (!Array.isArray(rotationRates) || rotationRates.length < 2) {
      return NextResponse.json(
        { error: "Need at least 2 rotation rates for Koutecký-Levich analysis" },
        { status: 400 }
      );
    }
    // Validate all rotation rates are positive
    if (rotationRates.some((r) => !Number.isFinite(r) || r <= 0)) {
      return NextResponse.json(
        { error: "All rotation rates must be positive numbers (RPM)" },
        { status: 400 }
      );
    }

    const nE_raw = body.nElectrons ?? DEFAULT_N_ELECTRONS;
    const nE = Math.max(1, Math.min(3, Math.round(nE_raw)));
    const concentration_mM = body.concentration ?? DEFAULT_CONCENTRATION;
    const D = body.diffusionCoeff ?? DEFAULT_DIFFUSION_COEFF;
    const A = body.electrodeArea ?? DEFAULT_ELECTRODE_AREA;
    const nu = body.kinematicViscosity ?? DEFAULT_KINEMATIC_VISCOSITY;
    const potential_mV = body.potential ?? -300;
    const catalystConc_mM = body.catalystConc ?? null;

    if (D <= 0 || A <= 0 || nu <= 0 || concentration_mM <= 0) {
      return NextResponse.json(
        { error: "D, A, ν, and concentration must all be positive" },
        { status: 400 }
      );
    }

    // 1 mM = 1e-6 mol/cm³
    const CmolCm3 = concentration_mM * 1e-6;
    const catalystMolCm3 = catalystConc_mM !== null ? catalystConc_mM * 1e-6 : null;

    // ── Determine mode + compute i_K (µA) ───────────────────────────────
    let mode: "simulation" | "analysis";
    let iK_uA: number; // kinetic current in µA (magnitude)

    if (Array.isArray(body.measuredCurrents) &&
        body.measuredCurrents.length === rotationRates.length) {
      // Mode B: analysis — caller supplied measured currents
      mode = "analysis";
      // i_K is unknown; we'll extract it from the linear fit below.
      // Set iK_uA = NaN as a placeholder so we know to extract from the fit.
      iK_uA = NaN;
    } else if (typeof body.kineticCurrent === "number" && body.kineticCurrent > 0) {
      // Mode A: caller supplied i_K directly (µA)
      mode = "simulation";
      iK_uA = body.kineticCurrent;
    } else if (typeof body.kCat === "number" && body.kCat > 0 && catalystMolCm3 !== null) {
      // Mode A: caller supplied k_cat (s⁻¹) + catalystConc → i_K = n·F·A·k_cat·C_cat
      mode = "simulation";
      iK_uA = (nE * F * A * body.kCat * catalystMolCm3) * 1e6; // A → µA
    } else {
      return NextResponse.json(
        {
          error:
            "Provide either measuredCurrents (array, one per rotation rate), or kineticCurrent (µA), or kCat + catalystConc",
        },
        { status: 400 }
      );
    }

    // ── Compute per-rate data ───────────────────────────────────────────
    const perRate: KLPerRate[] = rotationRates.map((rpm, idx) => {
      const omegaRadS = rpmToRadS(rpm);
      const sqrtOmega = Math.sqrt(omegaRadS);
      const invSqrtOmega = 1 / sqrtOmega;

      // Levich limiting current (A → µA, magnitude)
      const iL_A = levichCurrentA(nE, A, D, omegaRadS, nu, CmolCm3);
      const iL_uA = iL_A * 1e6;

      // Measured current i at this ω
      let measured_uA: number;
      if (mode === "analysis") {
        // Use supplied measured current. Sign convention: reductions are
        // reported negative; we use |i| for the K-L plot.
        measured_uA = body.measuredCurrents![idx];
      } else {
        // Simulation: 1/i = 1/i_K + 1/i_L  (sign of i is taken to match i_K)
        if (iK_uA <= 0 || iL_uA <= 0) {
          measured_uA = 0;
        } else {
          // We treat i as positive magnitudes here, then re-sign below.
          const invI = 1 / iK_uA + 1 / iL_uA;
          measured_uA = invI > 0 ? 1 / invI : 0;
        }
      }

      const invCurrent = Math.abs(measured_uA) > 0 ? 1 / Math.abs(measured_uA) : 0;

      return {
        rotationRate: rpm,
        omegaRadS: Math.round(omegaRadS * 10000) / 10000,
        sqrtOmega: Math.round(sqrtOmega * 10000) / 10000,
        invSqrtOmega: Math.round(invSqrtOmega * 100000) / 100000,
        levichCurrent: Math.round(iL_uA * 10000) / 10000,
        measuredCurrent: Math.round(measured_uA * 10000) / 10000,
        invCurrent: Math.round(invCurrent * 1e8) / 1e8,
      };
    });

    // ── Linear fit of 1/i vs 1/√ω ──────────────────────────────────────
    const xs = perRate.map((p) => p.invSqrtOmega);
    const ys = perRate.map((p) => p.invCurrent);
    const fit = linearRegression(xs, ys);

    // Extract i_K from the intercept (1/i_K = intercept).
    // If the intercept is ≤ 0, the K-L plot doesn't pass through a positive
    // y-intercept — this happens when i_K >> i_L (no kinetic limitation) or
    // when the data is too noisy. In that case we report i_K as null and add
    // a diagnostic note.
    const iK_extracted_uA: number | null = fit.intercept > 0
      ? 1 / fit.intercept
      : null;
    const extractionNote = fit.intercept <= 0
      ? "K-L intercept is non-positive — the kinetic current is very large (i_K >> i_L, mass-transport limited) or the data is too noisy for a reliable extraction."
      : null;

    // For simulation mode, the "true" i_K is what the caller supplied. For
    // analysis mode, we report the extracted value (which may be null).
    const reported_iK_uA: number | null = mode === "simulation"
      ? iK_uA
      : iK_extracted_uA;

    // ── Extract k_cat ──────────────────────────────────────────────────
    // i_K = n·F·A·k_cat·C_cat   →   k_cat = i_K / (n·F·A·C_cat)
    // i_K in A (convert from µA), C_cat in mol/cm³, A in cm².
    let kCat_extracted: number | null = null;
    if (catalystMolCm3 !== null && catalystMolCm3 > 0 && reported_iK_uA !== null && reported_iK_uA > 0) {
      const iK_A = reported_iK_uA * 1e-6;
      kCat_extracted = iK_A / (nE * F * A * catalystMolCm3); // s⁻¹
    }

    const response: KLResponse = {
      engineVersion: "v3-rde-kl",
      mode,
      potential: potential_mV,
      nElectrons: nE,
      perRate,
      linearFit: {
        slope: Math.round(fit.slope * 1e8) / 1e8,
        intercept: Math.round(fit.intercept * 1e8) / 1e8,
        r2: Math.round(fit.r2 * 100000) / 100000,
      },
      kineticCurrent: reported_iK_uA !== null
        ? Math.round(reported_iK_uA * 10000) / 10000
        : null,
      kCat: kCat_extracted !== null ? Math.round(kCat_extracted * 1000) / 1000 : null,
      note: extractionNote,
      parameters: {
        nElectrons: nE,
        concentration: concentration_mM,
        concentrationMolCm3: CmolCm3,
        diffusionCoeff: D,
        electrodeArea: A,
        kinematicViscosity: nu,
        catalystConc: catalystConc_mM,
        temperature: T,
      },
      plotData: {
        x: xs,
        y: ys,
        labels: rotationRates,
      },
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
      { error: `Koutecký-Levich analysis failed: ${msg}` },
      { status: 500 }
    );
  }
}
