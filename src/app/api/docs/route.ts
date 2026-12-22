import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * ElectroSim REST API Documentation Endpoint (Phase 4.8)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Returns a structured description of every ElectroSim API endpoint. Serves
 * as the machine-readable API reference for researchers who want to call
 * ElectroSim from Python, MATLAB, or any other HTTP client.
 *
 * A human-readable rendering of this same data is available at /api-doc.
 * ════════════════════════════════════════════════════════════════════════════
 */

interface EndpointDoc {
  path: string;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  description: string;
  parameters?: Record<string, { type: string; required?: boolean; default?: string | number | boolean | unknown[]; description: string }>;
  response?: Record<string, string>;
  example?: Record<string, unknown>;
}

interface ApiDocs {
  name: string;
  version: string;
  baseUrl: string;
  description: string;
  endpoints: EndpointDoc[];
}

const endpoints: EndpointDoc[] = [
  {
    path: "/api/simulate",
    method: "POST",
    description:
      "Run a single cyclic voltammetry (CV) simulation. Supports four numerical solvers (Crank-Nicolson, EFD/RK4, FIRM-BDF, FIRM-Adam), multi-electron transfers (n=1,2,3), and the EC' catalytic mechanism. Returns the curve, peak data, kinetic parameters, validation (Randles-Ševčík or FOWA), Tafel slope, TOF, and uncertainty estimates.",
    parameters: {
      scanRate: { type: "number", required: true, description: "Scan rate in mV/s (e.g. 100)" },
      kcat: { type: "number", required: true, description: "Catalytic rate constant in s⁻¹ (0 = pure reversible)" },
      alpha: { type: "number", default: 0.5, description: "Transfer coefficient (0–1)" },
      solver: { type: "string", default: "newton", description: "One of: newton (Crank-Nicolson), rk4 (EFD), bdf (FIRM-BDF), adam (FIRM-Adam)" },
      nPoints: { type: "number", default: 200, description: "Number of points in the returned curve" },
      nElectrons: { type: "number", default: 1, description: "Electrons transferred (1, 2, or 3)" },
      catalystConc: { type: "number", default: 1.0, description: "Catalyst concentration in mM (for TOF calculation)" },
    },
    response: {
      curveData: "Array<{potential: number, current: number, currentRef: number}> - mV, µA",
      peakData: "{Epa, ipa, Epc, ipc, deltaEp, ipRatio, regime}",
      kineticParams: "{kcat, alpha, k0, D, nElectrons, catalystConc}",
      validation: "Randles-Ševčík (reversible) or FOWA (catalytic) results",
      lambda: "Dimensionless kinetic parameter λ = kcat·RT/(nFv)",
      regime: "'reversible' or 'catalytic'",
      tafelSlope: "Tafel slope in mV/decade (catalytic only)",
      tof: "Turnover frequency in s⁻¹ (catalytic only)",
      uncertainty: "{D, k0, E0, alpha, tafelSlope} with value, uncertainty, relativePercent",
      engineVersion: "Engine version string",
    },
    example: {
      request: { scanRate: 100, kcat: 50, alpha: 0.5, solver: "newton", nPoints: 200, nElectrons: 1 },
      note: "Returns 200 curve points with currentRef + regime='catalytic' for kcat=50",
    },
  },
  {
    path: "/api/simulate/multi-scan",
    method: "POST",
    description:
      "Run CV simulations at multiple scan rates and aggregate the results. Performs the Randles-Ševčík linearity test (iₚ vs √v) and a FOWA self-consistency check (k_cat should be scan-rate-independent). This is the gold-standard validation for diffusion-controlled mechanisms.",
    parameters: {
      scanRates: { type: "number[]", default: "[10, 25, 50, 100, 200, 500]", description: "Array of scan rates in mV/s (≥3 required)" },
      kcat: { type: "number", default: 50, description: "Catalytic rate constant in s⁻¹" },
      alpha: { type: "number", default: 0.5, description: "Transfer coefficient" },
      solver: { type: "string", default: "newton", description: "Solver (see /api/simulate)" },
      nPoints: { type: "number", default: 100, description: "Points per curve" },
      nElectrons: { type: "number", default: 1, description: "Electrons (1, 2, 3)" },
      catalystConc: { type: "number", default: 1.0, description: "Catalyst concentration in mM" },
    },
    response: {
      results: "Array of per-scan-rate results (curveData, ipc, Epc, lambda, regime, tafelSlope, tof, kCatExtracted)",
      ipVsSqrtV: "Array<{scanRate, sqrtV, ipc}> - Randles-Ševčík plot data",
      linearFit: "{slope, intercept, r2} - linear regression of iₚ vs √v",
      isDiffusionControlled: "Boolean (R² > 0.95)",
      fowaConsistency: "{kCatValues, meanKCat, stdKCat, cvPercent} - FOWA consistency check",
      tafelSummary: "{slopes, meanSlope, stdSlope}",
      summary: "Aggregate statistics",
    },
    example: {
      request: { scanRates: [10, 25, 50, 100, 200, 500], kcat: 50, solver: "newton" },
      note: "Returns 6 results, meanKCat ≈ 49.6 s⁻¹, CV% < 1% (excellent FOWA consistency)",
    },
  },
  {
    path: "/api/simulate/rde",
    method: "POST",
    description:
      "Rotating Disk Electrode (RDE) simulation. Produces steady-state sigmoidal current–potential curves using the Levich equation for the mass-transport-limited current. Unlike CV (transient), RDE operates at steady state - the plateau current is set by the rotation rate.",
    parameters: {
      rotationRate: { type: "number", default: 400, description: "Rotation rate in RPM" },
      nElectrons: { type: "number", default: 1, description: "Electrons (1, 2, 3)" },
      concentration: { type: "number", default: 1.0, description: "Bulk concentration in mM" },
      diffusionCoeff: { type: "number", default: 1e-5, description: "Diffusion coefficient in cm²/s" },
      electrodeArea: { type: "number", default: 0.0707, description: "Electrode area in cm² (default = 3 mm disk)" },
      kinematicViscosity: { type: "number", default: 0.01, description: "Kinematic viscosity in cm²/s (water = 0.01)" },
      nPoints: { type: "number", default: 100, description: "Number of points in the curve" },
    },
    response: {
      curveData: "Array<{potential, current}> - mV, µA (sigmoid from +200 to -800 mV)",
      levichCurrent: "Limiting current i_L in µA",
      halfWavePotential: "E½ in mV (default -300 mV)",
      parameters: "Echoed input parameters with derived ω in rad/s",
      rotationRate: "Echoed rotation rate (RPM)",
      nElectrons: "Echoed electron count",
    },
    example: {
      request: { rotationRate: 400, nElectrons: 1, concentration: 1.0, diffusionCoeff: 1e-5 },
      note: "Returns a sigmoid curve with i_L ≈ 27 µA at 400 RPM",
    },
  },
  {
    path: "/api/simulate/rde/koutecky-levich",
    method: "POST",
    description:
      "Koutecký-Levich analysis. Separates the kinetic current (i_K) from the diffusion-limited current (i_L) by varying the rotation rate at a fixed potential. The intercept of 1/i vs 1/√ω gives 1/i_K, from which the catalytic rate constant k_cat is extracted. Supports both simulation mode (caller supplies i_K or k_cat) and analysis mode (caller supplies measured currents).",
    parameters: {
      rotationRates: { type: "number[]", required: true, description: "Array of rotation rates in RPM (≥2 required)" },
      potential: { type: "number", default: -300, description: "Working potential in mV vs Ag/AgCl" },
      nElectrons: { type: "number", default: 1, description: "Electrons (1, 2, 3)" },
      concentration: { type: "number", default: 1.0, description: "Substrate concentration in mM" },
      diffusionCoeff: { type: "number", default: 1e-5, description: "cm²/s" },
      electrodeArea: { type: "number", default: 0.0707, description: "cm²" },
      kinematicViscosity: { type: "number", default: 0.01, description: "cm²/s" },
      kineticCurrent: { type: "number", description: "(Mode A) i_K in µA - supply this OR kCat+catalystConc OR measuredCurrents" },
      kCat: { type: "number", description: "(Mode A) Catalytic rate constant in s⁻¹ (requires catalystConc)" },
      catalystConc: { type: "number", description: "(Mode A) Catalyst concentration in mM" },
      measuredCurrents: { type: "number[]", description: "(Mode B) Measured currents in µA, one per rotation rate" },
    },
    response: {
      mode: "'simulation' or 'analysis'",
      perRate: "Array<{rotationRate, omegaRadS, sqrtOmega, levichCurrent, measuredCurrent, invCurrent}>",
      linearFit: "{slope, intercept, r2} - fit of 1/i vs 1/√ω",
      kineticCurrent: "i_K in µA (extracted from intercept)",
      kCat: "k_cat in s⁻¹ (only if catalystConc provided)",
      plotData: "{x, y, labels} - chart-ready K-L plot data",
    },
    example: {
      request: { rotationRates: [100, 200, 400, 800, 1600], kCat: 50, catalystConc: 1.0, potential: -300 },
      note: "Returns linear K-L plot with R² ≈ 1.0 and k_cat ≈ 50 s⁻¹",
    },
  },
  {
    path: "/api/simulate/with-noise",
    method: "POST",
    description:
      "Run a CV simulation with added Gaussian noise. Useful for creating realistic test datasets for students and for stress-testing the AI mechanism-detection engine. The noise is scaled by the peak cathodic current |iₚ| (5% noise = 5% of |iₚ| as the 1-σ amplitude). Fully reproducible: same seed → same noise realisation.",
    parameters: {
      scanRate: { type: "number", default: 100, description: "mV/s" },
      kcat: { type: "number", default: 0, description: "s⁻¹" },
      alpha: { type: "number", default: 0.5, description: "Transfer coefficient" },
      solver: { type: "string", default: "newton", description: "Solver" },
      nPoints: { type: "number", default: 200, description: "Points" },
      nElectrons: { type: "number", default: 1, description: "Electrons" },
      catalystConc: { type: "number", default: 1.0, description: "mM" },
      noiseLevel: { type: "number", default: 0.05, description: "Relative noise level (0.05 = 5% of |iₚ|)" },
      seed: { type: "number", default: 42, description: "PRNG seed for reproducibility" },
    },
    response: {
      curveData: "Noisy curve (same shape as /api/simulate)",
      peakData: "Re-detected peak data on noisy curve",
      peakDataClean: "Original (noise-free) peak data",
      noise: "{level, seed, applied, noiseAmplitudeUa, ipcClean}",
      engineVersion: "'v3-noise'",
    },
    example: {
      request: { scanRate: 100, kcat: 50, noiseLevel: 0.05, seed: 42 },
      note: "Returns the same CV curve as /api/simulate plus Gaussian noise (5% of |iₚ|)",
    },
  },
  {
    path: "/api/extract",
    method: "POST",
    description:
        "Mechanism detection engine (v5, trained). Classifies a CV as Reversible, Quasi-E (quasi-reversible / irreversible), EC, CE, ECE, EE, EC' or ECEC using an ensemble of neural networks trained on ~24,000 simulated voltammograms with realistic lab artifacts (charging current, noise, iR drop, unequal diffusion). Accepts either scan direction and either current-sign convention, picks the main cycle of multi-cycle files, and returns ranked probabilities with evidence (ΔEp, peak ratio, Ep − Ep/2) plus classical kinetic estimates (k₀, α, E°, D).",
    parameters: {
      data: { type: "Array<{potential, current}>", required: true, description: "Raw CV data (mV, µA)" },
      scanRate: { type: "number", default: 100, description: "Scan rate in mV/s (used for D extraction)" },
    },
    response: {
      peaks: "Array<{type, potential, current, confidence}> - detected cathodic + anodic peaks",
      mechanisms: "Array<{type, confidence, reasoning}> - ranked mechanism hypotheses",
      parameters: "Array<{name, value, uncertainty, confidence}> - extracted k₀, α, E°, D, Cₛ",
      confidence: "{overall, peakDetection, mechanismID, parameterFit, dataQuality}",
      engineVersion: "'v5-trained (es-mech-v1.1)'",
    },
    example: {
      request: { data: [{ potential: 200, current: 0 }, { potential: 100, current: -0.5 }, "..."], scanRate: 100 },
      note: "Returns mechanisms (e.g. EC 63.2%), parameters (k₀, α, E°, D, Cₛ), confidence breakdown",
    },
  },
  {
    path: "/api/process",
    method: "POST",
    description:
      "Data pre-processing endpoint. Applies Savitzky-Golay smoothing, baseline subtraction (linear or polynomial), and/or capacitive-current subtraction to raw CV data. Operations are applied in the order specified by the caller.",
    parameters: {
      data: { type: "Array<{potential, current}>", required: true, description: "Raw CV data" },
      operations: { type: "string[]", default: ["smooth"], description: "Ordered list: 'smooth', 'baseline', 'subtract_capacitive'" },
      smoothWindow: { type: "number", default: 5, description: "Savitzky-Golay window size (odd)" },
      smoothOrder: { type: "number", default: 2, description: "Polynomial order for SG filter" },
      baselineType: { type: "string", default: "linear", description: "'linear' or 'polynomial'" },
      baselineDegree: { type: "number", default: 2, description: "Polynomial degree (if baselineType='polynomial')" },
      capacitiveSlope: { type: "number", default: 0, description: "Capacitive slope in µA/mV (for subtract_capacitive)" },
    },
    response: {
      processedData: "Array<{potential, current}> - processed CV data",
      originalData: "Array<{potential, current}> - original input data",
      operationsApplied: "Array of operation names actually applied",
      baselineFit: "{type, coefficients} - baseline fit (only if 'baseline' was applied)",
    },
    example: {
      request: {
        data: [{ potential: 0, current: 1 }, "..."],
        operations: ["smooth", "baseline", "subtract_capacitive"],
        smoothWindow: 5,
        baselineType: "linear",
        capacitiveSlope: 0.01,
      },
      note: "Returns processed data with all 3 operations applied in order",
    },
  },
  {
    path: "/api/assignments",
    method: "GET",
    description:
      "List all assignments. Optionally filter by professorId or published status via query parameters.",
    parameters: {
      professorId: { type: "string (query)", description: "Filter by professor" },
      published: { type: "boolean (query)", description: "Filter: 'true' for published only" },
    },
    response: {
      assignments: "Array<Assignment> with submission count",
    },
    example: {
      request: "GET /api/assignments?published=true",
      note: "Returns all published assignments with submission counts",
    },
  },
  {
    path: "/api/assignments",
    method: "POST",
    description: "Create a new assignment (professor only).",
    parameters: {
      title: { type: "string", required: true, description: "Assignment title" },
      description: { type: "string", description: "Assignment description" },
      professorId: { type: "string", default: "default-professor", description: "Professor ID" },
      cvData: { type: "Array<{potential, current}>", description: "CV data for the assignment" },
      expectedMechanism: { type: "string", description: "Expected mechanism (for auto-grading)" },
      expectedParams: { type: "object", description: "Expected parameters" },
      dueDate: { type: "string (ISO date)", description: "Due date" },
      published: { type: "boolean", default: false, description: "Publish immediately?" },
    },
    response: {
      assignment: "Created Assignment object",
    },
    example: {
      request: { title: "Lab 3: EC' Catalysis", expectedMechanism: "EC'", published: true },
      note: "Returns 201 with the created assignment",
    },
  },
  {
    path: "/api/assignments/[id]",
    method: "GET",
    description: "Fetch a single assignment by ID.",
    parameters: {
      id: { type: "string (path)", required: true, description: "Assignment ID" },
    },
    response: {
      assignment: "Assignment object with submission count",
    },
    example: {
      request: "GET /api/assignments/clx123",
      note: "Returns the assignment or 404",
    },
  },
  {
    path: "/api/assignments/[id]/submissions",
    method: "GET",
    description: "List all student submissions for an assignment.",
    parameters: {
      id: { type: "string (path)", required: true, description: "Assignment ID" },
    },
    response: {
      submissions: "Array<Submission> ordered by submittedAt desc",
    },
    example: {
      request: "GET /api/assignments/clx123/submissions",
      note: "Returns all submissions for the assignment",
    },
  },
  {
    path: "/api/assignments/[id]/submissions",
    method: "POST",
    description: "Submit a student's analysis. Auto-grades by comparing detected mechanism with the expected mechanism.",
    parameters: {
      id: { type: "string (path)", required: true, description: "Assignment ID" },
      studentId: { type: "string", default: "anonymous-student", description: "Student identifier" },
      detectedMechanism: { type: "string", description: "Mechanism detected by the student" },
      extractedParams: { type: "object", description: "Parameters extracted by the student" },
      notes: { type: "string", description: "Optional student notes" },
    },
    response: {
      submission: "Created Submission object with grade and feedback",
    },
    example: {
      request: { studentId: "alice", detectedMechanism: "EC'", extractedParams: { k0: 0.18 } },
      note: "Returns 201 with auto-computed grade (100 if correct, 0 otherwise)",
    },
  },
  {
    path: "/api/grading",
    method: "GET",
    description: "Get all submissions across all assignments for grading. Includes summary statistics (average grade, pass rate, mechanism breakdown).",
    parameters: {
      professorId: { type: "string (query)", description: "Filter by professor" },
    },
    response: {
      assignments: "Array of assignments with their submissions",
      summary: "{totalAssignments, totalSubmissions, averageGrade, passRate, mechanismStats}",
    },
    example: {
      request: "GET /api/grading",
      note: "Returns all assignments + submissions + summary stats",
    },
  },
  {
    path: "/api/catalysts",
    method: "GET",
    description: "List all active catalysts (for the catalyst benchmark view).",
    response: {
      "": "Array<Catalyst> sorted by tier",
    },
    example: {
      request: "GET /api/catalysts",
      note: "Returns active catalysts ordered by tier",
    },
  },
  {
    path: "/api/docs",
    method: "GET",
    description: "This endpoint. Returns structured documentation for all API endpoints (machine-readable).",
    response: {
      name: "API name",
      version: "API version",
      baseUrl: "/api",
      endpoints: "Array<EndpointDoc>",
    },
    example: {
      request: "GET /api/docs",
      note: "Returns this documentation",
    },
  },
  {
    path: "/api/health",
    method: "GET",
    description: "Health check. Returns 'ok' if the backend (and database) are reachable.",
    response: {
      status: "'ok' or 'offline'",
    },
    example: {
      request: "GET /api/health",
      note: "Returns {status: 'ok'} on success, 503 if offline",
    },
  },
];

export async function GET() {
  const docs: ApiDocs = {
    name: "ElectroSim API",
    version: "v3",
    baseUrl: "/api",
    description:
      "ElectroSim is a web-based electrochemistry simulation platform. This API exposes CV simulation (Crank-Nicolson, FIRM-BDF, FIRM-Adam solvers), RDE/Levich simulation, Koutecký-Levich analysis, AI mechanism detection, data processing (Savitzky-Golay smoothing, baseline correction), and assignment/grading management for professors. All endpoints accept and return JSON. Simulations run entirely on Vercel serverless - no Python backend required.",
    endpoints,
  };

  return NextResponse.json(docs, {
    headers: {
      "Cache-Control": "public, max-age=300", // cache 5 min - docs are stable
    },
  });
}
