import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * ElectroSim RDE (Rotating Disk Electrode) Simulation Endpoint (Phase 1.2)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Produces steady-state sigmoidal current–potential curves using the Levich
 * equation for the mass-transport-limited current at a rotating disk electrode.
 *
 * Unlike cyclic voltammetry (which sweeps potential back and forth and shows
 * transient peaks), RDE operates at steady state - at each potential the
 * current reaches a plateau determined by the rotation rate. The shape of
 * the wave is sigmoidal (Nernst-shaped under reversible conditions):
 *
 *     i(E) = i_L / (1 + exp((E - E½) · nF/RT))
 *
 * Limiting current (Levich equation):
 *
 *     i_L = 0.62 · n · F · A · D^(2/3) · ω^(1/2) · ν^(-1/6) · C*
 *
 * Where:
 *  • i_L = limiting current (A)
 *  • n   = number of electrons transferred
 *  • F   = Faraday constant (96485 C/mol)
 *  • A   = electrode geometric area (cm²)
 *  • D   = diffusion coefficient (cm²/s)
 *  • ω   = rotation rate (rad/s)   - input in RPM; ω = 2π·RPM/60
 *  • ν   = kinematic viscosity (cm²/s, default 0.01 for water at 25 °C)
 *  • C*  = bulk concentration (mol/cm³)
 *
 * References:
 *  [1] Levich (1942) Acta Physicochim. URSS 17, 257
 *  [2] Bard & Faulkner, Electrochemical Methods (Wiley, 2001), §9.3.2
 *  [3] Newman (1966) J. Electrochem. Soc. 113, 501 - corrections
 * ════════════════════════════════════════════════════════════════════════════
 */

// ── Physical constants ───────────────────────────────────────────────────────
const R = 8.314;        // J/(mol·K)
const F = 96485.0;      // C/mol
const T = 298.15;       // K (25 °C)

// ── Defaults (match the Phase 1.2 spec) ─────────────────────────────────────
const DEFAULT_ROTATION_RATE = 400;       // RPM
const DEFAULT_N_ELECTRONS = 1;
const DEFAULT_CONCENTRATION = 1.0;       // mM
const DEFAULT_DIFFUSION_COEFF = 1e-5;    // cm²/s
// 3 mm diameter disk → r = 0.15 cm → A = π·r² = π·0.0225 ≈ 0.0707 cm²
const DEFAULT_ELECTRODE_AREA = 0.0707;   // cm²
const DEFAULT_KINEMATIC_VISCOSITY = 0.01; // cm²/s (water at 25 °C)
const DEFAULT_N_POINTS = 100;

// Potential window (vs Ag/AgCl, mV)
const E_START = 200;     // +200 mV (no reaction yet)
const E_END = -800;      // -800 mV (full plateau)
const HALF_WAVE_POTENTIAL_MV = -300;  // E½ typical for a reduction

interface RdeRequest {
  rotationRate?: number;        // RPM
  nElectrons?: number;          // 1, 2, or 3
  concentration?: number;       // mM (1 mM = 1e-6 mol/cm³)
  diffusionCoeff?: number;      // cm²/s
  electrodeArea?: number;       // cm²
  kinematicViscosity?: number;  // cm²/s
  nPoints?: number;
}

interface RdeResponse {
  engineVersion: string;
  curveData: { potential: number; current: number }[];
  levichCurrent: number;       // µA
  halfWavePotential: number;   // mV
  parameters: {
    rotationRate: number;        // RPM
    omegaRadS: number;           // rad/s
    nElectrons: number;
    concentration: number;       // mM (as input)
    concentrationMolCm3: number; // mol/cm³
    diffusionCoeff: number;      // cm²/s
    electrodeArea: number;       // cm²
    kinematicViscosity: number;  // cm²/s
    nPoints: number;
    temperature: number;         // K
  };
  rotationRate: number;          // RPM
  nElectrons: number;
}

/**
 * Convert rotation rate from RPM to rad/s.
 *   ω = 2π · RPM / 60
 */
function rpmToRadS(rpm: number): number {
  return (2 * Math.PI * rpm) / 60;
}

/**
 * Compute the Levich limiting current (in amperes).
 *
 *   i_L = 0.62 · n · F · A · D^(2/3) · ω^(1/2) · ν^(-1/6) · C*
 *
 * Returns a positive magnitude; the caller applies the sign convention
 * (reduction currents are reported as negative in the sigmoid).
 */
function levichCurrent(
  nE: number,
  A: number,
  D: number,
  omegaRadS: number,
  nu: number,
  CmolCm3: number
): number {
  if (D <= 0 || omegaRadS <= 0 || nu <= 0 || CmolCm3 <= 0 || A <= 0 || nE <= 0) {
    return 0;
  }
  return (
    0.62 *
    nE *
    F *
    A *
    Math.pow(D, 2 / 3) *
    Math.pow(omegaRadS, 1 / 2) *
    Math.pow(nu, -1 / 6) *
    CmolCm3
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as RdeRequest;

    // ── Parse + clamp inputs ──────────────────────────────────────────────
    const rotationRate = body.rotationRate ?? DEFAULT_ROTATION_RATE;
    const nE_raw = body.nElectrons ?? DEFAULT_N_ELECTRONS;
    const nE = Math.max(1, Math.min(3, Math.round(nE_raw)));
    const concentration_mM = body.concentration ?? DEFAULT_CONCENTRATION;
    const D = body.diffusionCoeff ?? DEFAULT_DIFFUSION_COEFF;
    const A = body.electrodeArea ?? DEFAULT_ELECTRODE_AREA;
    const nu = body.kinematicViscosity ?? DEFAULT_KINEMATIC_VISCOSITY;
    const nPoints = Math.max(10, Math.min(2000, body.nPoints ?? DEFAULT_N_POINTS));

    if (rotationRate <= 0) {
      return NextResponse.json(
        { error: "rotationRate must be positive (RPM)" },
        { status: 400 }
      );
    }
    if (concentration_mM <= 0) {
      return NextResponse.json(
        { error: "concentration must be positive (mM)" },
        { status: 400 }
      );
    }
    if (D <= 0) {
      return NextResponse.json(
        { error: "diffusionCoeff must be positive (cm²/s)" },
        { status: 400 }
      );
    }
    if (A <= 0) {
      return NextResponse.json(
        { error: "electrodeArea must be positive (cm²)" },
        { status: 400 }
      );
    }
    if (nu <= 0) {
      return NextResponse.json(
        { error: "kinematicViscosity must be positive (cm²/s)" },
        { status: 400 }
      );
    }

    // ── Unit conversions ─────────────────────────────────────────────────
    // 1 mM = 1e-3 mol/L, and 1 L = 1000 cm³ → 1 mM = 1e-6 mol/cm³
    const CmolCm3 = concentration_mM * 1e-6;
    const omegaRadS = rpmToRadS(rotationRate);

    // ── Levich limiting current (A → µA) ────────────────────────────────
    const iL_A = levichCurrent(nE, A, D, omegaRadS, nu, CmolCm3);
    const iL_uA = iL_A * 1e6; // A → µA

    // ── Build sigmoidal steady-state curve ──────────────────────────────
    // For a reduction (cathodic), current is reported negative following
    // the IUPAC convention used throughout ElectroSim. The sigmoid is:
    //
    //     i(E) = -i_L / (1 + exp((E - E½) · nF/RT))
    //
    // (E and E½ in volts; nF/RT has units 1/V.)
    const nF_RT = (nE * F) / (R * T); // 1/V
    const Ehalf_V = HALF_WAVE_POTENTIAL_MV / 1000; // V

    const curveData: { potential: number; current: number }[] = [];
    const dE = (E_END - E_START) / (nPoints - 1);
    for (let i = 0; i < nPoints; i++) {
      const E_mV = E_START + i * dE;
      const E_V = E_mV / 1000;
      // Cathodic (reduction) current → negative
      const i_uA = -iL_uA / (1 + Math.exp((E_V - Ehalf_V) * nF_RT));
      curveData.push({
        potential: Math.round(E_mV * 1000) / 1000,
        current: Math.round(i_uA * 10000) / 10000,
      });
    }

    const response: RdeResponse = {
      engineVersion: "v3-rde",
      curveData,
      levichCurrent: Math.round(iL_uA * 10000) / 10000,
      halfWavePotential: HALF_WAVE_POTENTIAL_MV,
      parameters: {
        rotationRate,
        omegaRadS: Math.round(omegaRadS * 10000) / 10000,
        nElectrons: nE,
        concentration: concentration_mM,
        concentrationMolCm3: CmolCm3,
        diffusionCoeff: D,
        electrodeArea: A,
        kinematicViscosity: nu,
        nPoints,
        temperature: T,
      },
      rotationRate,
      nElectrons: nE,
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
      { error: `RDE simulation failed: ${msg}` },
      { status: 500 }
    );
  }
}
