/**
 * Shared ElectroSim types - mirroring the Python API response shapes.
 * Backend: python_api/main.py (/simulate, /extract endpoints).
 */

export type SolverId = "newton" | "rk4" | "bdf" | "adam";

export type ValidationMode = "randles_sevcik" | "fowa";

export interface CurvePoint {
  potential: number;   // mV
  current: number;     // µA (simulated, Bug-1-corrected scaling)
  currentRef: number;  // µA (reversible reference, λ=0)
}

export interface PeakData {
  Epc: number | string | null;
  ipc: number;
  Epa: number | string | null;
  ipa: number | null;
  deltaEp: number | string | null;
  ipRatio: number | string | null;
  regime?: "reversible" | "catalytic";
  plateau_current?: number;
}

export interface KineticParams {
  kcat: number;
  alpha: number;
  k0: number | null; // null: Nernstian electron transfer assumed
  D: number;
  nElectrons?: number;
  catalystConc?: number; // mM
}

export interface Performance {
  solver: SolverId | string;
  convergence: number;
  iterations: number;
  computeTime: number;
  accuracy: number;
}

/** Reversible-branch validation (Randles-Ševčík). */
export interface RandlesSevcikValidation {
  mode: "randles_sevcik";
  predicted_ipa: number;
  measured_ipa: number;
  deviation: number;
}

/** Catalytic-branch validation (FOWA self-consistency). */
export interface FowaValidation {
  mode: "fowa";
  psi_cat: number | null;
  lambda_input: number;
  lambda_fowa: number | null;
  deviation: number | null;
  // Phase 1.4: Tafel analysis
  tafel_slope?: number | null;  // mV/decade
  tafel_r2?: number | null;
  // Phase 1.5: TOF calculation
  k_cat_extracted?: number | null;  // s⁻¹
  tof?: number | null;  // s⁻¹
  tof_from_current?: number | null;  // s⁻¹
}

export type Validation = RandlesSevcikValidation | FowaValidation;

export interface SimulationResponse {
  curveData: CurvePoint[];
  peakData: PeakData;
  kineticParams: KineticParams;
  performance: Performance;
  randlesSevcik: Validation;
  validation: Validation;
  lambda: number;
  psiPeak: number;
  regime: "reversible" | "catalytic";
  // Phase 1: new fields
  engineVersion?: string;
  nElectrons?: number;
  tafelSlope?: number | null;
  tof?: number | null;
  kCatExtracted?: number | null;
  tafelData?: { eta_mV: number; logI: number }[] | null;
}

export interface SimulationRequest {
  scanRate: number;   // mV/s
  kcat: number;       // s⁻¹
  alpha: number;      // transfer coefficient (accepted but not yet used - Bug 4)
  solver: SolverId;
  nPoints?: number;
  // Phase 1: multi-electron + catalyst concentration
  nElectrons?: number;      // 1, 2, or 3 (default 1)
  catalystConc?: number;    // mM (for TOF calculation)
  substrateConc?: number;   // mM (for EC' substrate-limited regime)
}

/** /extract response shapes */
export interface ExtractedPeak {
  type: string;
  potential: number;
  current: number;
  confidence: number;
}

export interface ExtractedParameter {
  name: string;
  value: string;
  uncertainty: string;
  confidence: number;
}

export interface MechanismGuess {
  type: string;
  confidence: number;
  reasoning?: string;
}

export interface ScanResult {
  label: string;
  top: string;
  confidence: number;
}

export interface OodInfo {
  score: number;
  isOutOfDomain: boolean;
  reconRatio: number;
  mahaRatio: number;
  flaggedScans?: number;
  totalScans?: number;
}

export interface ExtractResponse {
  engineVersion?: string;
  /** "multi-scan" when several CVs of the same system were combined. */
  mechanismMode?: "single" | "multi-scan";
  scans?: ScanResult[];
  ood?: OodInfo;
  peaks: ExtractedPeak[];
  mechanisms: MechanismGuess[];
  parameters: ExtractedParameter[];
  confidence: {
    overall: number;
    peakDetection: number;
    mechanismID: number;
    parameterFit: number;
    dataQuality: number;
  };
}
