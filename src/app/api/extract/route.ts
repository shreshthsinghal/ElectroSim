import { NextRequest, NextResponse } from "next/server";
import { classify, MODEL_VERSION, MECHANISM_CLASSES, SYNTHETIC_TEST, TEMPERATURE } from "@/lib/mechanism/model";
import { SAMPLE_CV } from "@/lib/mechanism/sample";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * ElectroSim Mechanism Detection Engine v5 (trained)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Mechanism identification uses a trained classifier (src/lib/mechanism):
 * an ensemble of 3 neural networks trained on ~24,000 CVs simulated with
 * ml/sim.py across E (reversible, quasi-reversible/irreversible), EC, CE,
 * ECE, EE, EC' and ECEC, with realistic lab artifacts (double-layer charging,
 * sloping background, noise, uncompensated resistance, unequal diffusion
 * coefficients, either scan direction and either current-sign convention).
 *
 * Held-out accuracy and the confusion matrix ship with the weights
 * (model-weights.json → syntheticTest); see ml/README.md for real-data results.
 *
 * Peak detection and parameter estimates (k₀, α, E°, D) are classical
 * (Randles–Ševčík, Nicholson) and run on the same oriented sweep pair.
 * ════════════════════════════════════════════════════════════════════════════
 */

interface DataPoint {
  potential: number;
  current: number;
}

interface ExtractResponse {
  engineVersion: string;
  mechanismMode: "single" | "multi-scan";
  scans: { label: string; top: string; confidence: number; oodScore?: number }[];
  ood: {
    score: number;
    isOutOfDomain: boolean;
    reconRatio: number;
    mahaRatio: number;
    flaggedScans: number;
    totalScans: number;
  };
  peaks: { type: string; potential: number; current: number; confidence: number }[];
  mechanisms: { type: string; confidence: number; reasoning?: string }[];
  parameters: { name: string; value: string; uncertainty: string; confidence: number }[];
  confidence: {
    overall: number;
    peakDetection: number;
    mechanismID: number;
    parameterFit: number;
    dataQuality: number;
  };
}

// ── Math helpers ─────────────────────────────────────────────────────────────
function median(arr: number[]): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function mean(arr: number[]): number {
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

/** Find where |current| crosses a threshold via linear interpolation. */
function findCrossing(
  pots: number[],
  absCur: number[],
  threshold: number,
  fromIdx: number,
  toIdx: number
): number | null {
  const step = fromIdx < toIdx ? 1 : -1;
  for (let k = fromIdx; k !== toIdx; k += step) {
    const next = k + step;
    if (next < 0 || next >= absCur.length) break;
    const a = absCur[k];
    const b = absCur[next];
    if ((a >= threshold && b < threshold) || (a < threshold && b >= threshold)) {
      const frac = (threshold - a) / (b - a);
      return pots[k] + frac * (pots[next] - pots[k]);
    }
  }
  return null;
}

// ── GET: engine info + self-test on the bundled sample (simulated EC) ───────
export async function GET() {
  const t0 = Date.now();
  const r = classify(SAMPLE_CV.map((d) => d.potential), SAMPLE_CV.map((d) => d.current));
  return NextResponse.json({
    engineVersion: `v5-trained (${MODEL_VERSION})`,
    classes: MECHANISM_CLASSES,
    temperature: TEMPERATURE,
    syntheticTestAccuracy: SYNTHETIC_TEST.accuracy,
    syntheticTestSize: SYNTHETIC_TEST.n,
    selfTest: {
      input: "bundled sample (simulated EC mechanism)",
      expected: "EC",
      predicted: r.probabilities[0].type,
      confidence: Math.round(r.probabilities[0].probability * 1000) / 10,
      oodScore: Math.round(r.ood.score * 1000) / 1000,
      isOutOfDomain: r.ood.isOutOfDomain,
      passed: r.probabilities[0].type === "EC" && !r.ood.isOutOfDomain,
      ms: Date.now() - t0,
    },
  });
}

// ── Main handler ─────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data: DataPoint[] = body.data;
    const scanRate: number = body.scanRate ?? 100;

    if (!data || data.length < 10) {
      return NextResponse.json(
        { error: "Need at least 10 data points" },
        { status: 400 }
      );
    }

    const potentials = data.map((d) => Number(d.potential));
    const currents = data.map((d) => Number(d.current));

    // Trained classifier + the oriented forward/reverse sweep pair it used.
    // Handles oxidation-first scans, either current-sign convention and
    // multi-cycle files (picks the main cycle).
    let classification;
    try {
      classification = classify(potentials, currents);
    } catch (e) {
      const why = e instanceof Error ? e.message : "Unreadable CV data.";
      return NextResponse.json({ error: why }, { status: 400 });
    }

    // Optional extra CVs of the same system (other scan rates). Averaging the
    // class probabilities over a scan-rate series is far more reliable than a
    // single CV — it is how chemists separate e.g. weak EC from E.
    const extras: { data: DataPoint[]; label?: string }[] = Array.isArray(body.extraScans)
      ? body.extraScans.slice(0, 11)
      : [];
    const scans: { label: string; top: string; confidence: number; oodScore: number }[] = [];
    const sum = new Map<string, number>(classification.probabilities.map((p) => [p.type, p.probability]));
    let worstOod = classification.ood;
    let flaggedScans = classification.ood.isOutOfDomain ? 1 : 0;
    scans.push({
      label: String(body.label ?? "Scan 1"),
      top: classification.probabilities[0].type,
      confidence: Math.round(classification.probabilities[0].probability * 1000) / 10,
      oodScore: Math.round(classification.ood.score * 1000) / 1000,
    });
    for (let k = 0; k < extras.length; k++) {
      const ex = extras[k];
      if (!Array.isArray(ex?.data) || ex.data.length < 20) {
        return NextResponse.json({ error: `Scan ${k + 2} needs at least 20 data points.` }, { status: 400 });
      }
      try {
        const r = classify(ex.data.map((d) => Number(d.potential)), ex.data.map((d) => Number(d.current)));
        r.probabilities.forEach((p) => sum.set(p.type, (sum.get(p.type) ?? 0) + p.probability));
        if (r.ood.isOutOfDomain) flaggedScans++;
        if (r.ood.score > worstOod.score) worstOod = r.ood;
        scans.push({
          label: String(ex.label ?? `Scan ${k + 2}`),
          top: r.probabilities[0].type,
          confidence: Math.round(r.probabilities[0].probability * 1000) / 10,
          oodScore: Math.round(r.ood.score * 1000) / 1000,
        });
      } catch (e) {
        const why = e instanceof Error ? e.message : "Unreadable CV data.";
        return NextResponse.json({ error: `Scan ${k + 2}: ${why}` }, { status: 400 });
      }
    }
    const nScans = 1 + extras.length;
    const oodSummary: ExtractResponse["ood"] = {
      score: Math.round(worstOod.score * 1000) / 1000,
      isOutOfDomain: worstOod.isOutOfDomain,
      reconRatio: Math.round(worstOod.reconRatio * 1000) / 1000,
      mahaRatio: Math.round(worstOod.mahaRatio * 1000) / 1000,
      flaggedScans,
      totalScans: nScans,
    };
    const combined = [...sum.entries()]
      .map(([type, s]) => ({ type, probability: s / nScans }))
      .sort((a, b) => b.probability - a.probability);
    const cycle = classification.prepared.cycle;
    const fwdPot = cycle.fwdE;
    const fwdCur = cycle.fwdI;
    const revPot = cycle.hasReverse ? cycle.revE : [];
    const revCur = cycle.hasReverse ? cycle.revI : [];
    // Name peaks by chemistry, not by sign: the first sweep is a reduction
    // unless the scan starts toward positive potential.
    const fwdPeakType = cycle.oxidationFirst ? "Anodic" : "Cathodic";
    const revPeakType = cycle.oxidationFirst ? "Cathodic" : "Anodic";

    // ── Peak detection ──────────────────────────────────────────────────────
    // CRITICAL FIX: the anodic peak must be of OPPOSITE SIGN to the cathodic
    // peak (oxidation vs reduction). The previous code used argMaxAbs which
    // picked the switching-point tail of the forward scan as the "anodic peak",
    // giving bogus ratios. We now:
    //  1. Find the cathodic peak (max |current| in forward scan)
    //  2. Find the anodic peak as the max current of OPPOSITE SIGN in the
    //     reverse scan, skipping the first point (switching contamination).
    let ipc = 0, ipa = 0, Epc = 0, Epa = 0;
    const peaks: ExtractResponse["peaks"] = [];

    if (fwdCur.length > 0) {
      let ci = 0;
      for (let i = 1; i < fwdCur.length; i++) {
        if (Math.abs(fwdCur[i]) > Math.abs(fwdCur[ci])) ci = i;
      }
      ipc = fwdCur[ci];
      Epc = fwdPot[ci];
      const absFwd = fwdCur.map(Math.abs);
      const med = median(absFwd);
      const prominence = med > 0 ? Math.abs(ipc) / med : 1;
      const ipcConf = Math.min(98.5, 78.0 + Math.min(20.0, prominence * 3.0));
      peaks.push({
        type: fwdPeakType,
        potential: Math.round(Epc * 100) / 100,
        current: Math.round(ipc * 10000) / 10000,
        confidence: Math.round(ipcConf * 10) / 10,
      });
    }

    // Anodic peak: peak of OPPOSITE sign in the reverse scan.
    // If ipc < 0 (cathodic/reduction), the anodic peak is the most POSITIVE
    // current in the reverse scan (oxidation). Skip the first point (switching).
    if (revCur.length > 1) {
      const isCathodic = ipc < 0;
      let ai = -1;
      let bestVal = isCathodic ? -Infinity : Infinity;
      for (let i = 1; i < revCur.length; i++) {
        if (isCathodic) {
          if (revCur[i] > bestVal) { bestVal = revCur[i]; ai = i; }
        } else {
          if (revCur[i] < bestVal) { bestVal = revCur[i]; ai = i; }
        }
      }
      if (ai >= 0) {
        ipa = revCur[ai];
        Epa = revPot[ai];
        const ipaAbs = Math.abs(ipa);
        const absRev = revCur.slice(1).map(Math.abs);
        const med = median(absRev);
        const prominence = med > 0 ? ipaAbs / med : 1;
        const ipaConf = Math.min(97.5, 75.0 + Math.min(20.0, prominence * 3.0));
        peaks.push({
          type: revPeakType,
          potential: Math.round(Epa * 100) / 100,
          current: Math.round(ipa * 10000) / 10000,
          confidence: Math.round(ipaConf * 10) / 10,
        });
      }
    }

    // ── Feature extraction ──────────────────────────────────────────────────
    const ipcAbs = Math.abs(ipc);
    const ipaAbs = Math.abs(ipa);
    const ratio = ipcAbs > 0 ? ipaAbs / ipcAbs : 0;
    const deltaE = ipaAbs > 0 && ipcAbs > 0 ? Math.abs(Epa - Epc) : 0;
    const hasAnodicPeak = ipaAbs > 0.02 * ipcAbs; // meaningful anodic return

    // ── Ep − Ep/2 of the forward peak ───────────────────────────────────────
    // Standard Nicholson–Shain width: 56.5/n mV reversible, 47.7/(αn) mV
    // irreversible. Measured from the forward sweep's starting current so
    // charging current does not inflate it.
    let fwhm = 0;
    if (fwdCur.length > 4 && ipcAbs > 0) {
      const base = fwdCur[0];
      const rel = fwdCur.map((c) => Math.abs(c - base));
      let pk = 0;
      for (let i = 1; i < rel.length; i++) if (rel[i] > rel[pk]) pk = i;
      const halfPotential = findCrossing(fwdPot, rel, rel[pk] / 2.0, pk, 0);
      if (halfPotential !== null) fwhm = Math.abs(fwdPot[pk] - halfPotential);
    }

    // ── Mechanism identification (trained classifier) ──────────────────────
    const fmt = (v: number, digits = 0) => v.toFixed(digits);
    const evidence: string[] = [];
    if (ipcAbs > 0 && ipaAbs > 0 && hasAnodicPeak) {
      evidence.push(`ΔEp = ${fmt(deltaE)} mV`, `|i_rev/i_fwd| = ${fmt(ratio, 2)}`);
    } else {
      evidence.push("no return peak on the reverse sweep");
    }
    if (fwhm > 0) evidence.push(`Ep − Ep/2 = ${fmt(fwhm)} mV`);

    const WHAT: Record<string, string> = {
      Reversible: "fast, chemically reversible one-electron transfer",
      "Quasi-E": "electron transfer slow enough to widen the peak separation, no follow-up chemistry",
      EC: "electron transfer followed by a chemical step that consumes the product",
      CE: "a chemical equilibrium before electron transfer limits the supply of the active species",
      ECE: "electron transfer, chemical step, then a second electron transfer",
      EE: "two sequential electron transfers at separate potentials",
      "EC'": "catalytic regeneration of the starting species (S-shaped catalytic wave)",
      ECEC: "two-electron catalytic cycle with two chemical steps",
    };
    // Pairs that one CV at one scan rate cannot always separate.
    const AMBIGUOUS: [string, string, string][] = [
      ["Quasi-E", "CE", "Run the CV at several scan rates: CE currents fall below Randles–Ševčík at high rates, quasi-reversible ones do not."],
      ["EC'", "ECEC", "Vary substrate concentration and scan rate; one CV of a catalytic plateau rarely separates EC' from ECEC."],
      ["EC", "ECE", "Compare the forward peak current with a one-electron standard: ECE gives up to twice the charge."],
      ["Reversible", "Quasi-E", "Check ΔEp across scan rates: it stays ≈ 59/n mV only for a reversible couple."],
    ];

    const probs = combined;
    const top = probs[0];
    const second = probs[1];
    const mechanisms: ExtractResponse["mechanisms"] = probs.map((p, i) => {
      let reasoning: string | undefined;
      if (i === 0) {
        const oodPrefix = oodSummary.isOutOfDomain
          ? `Out-of-domain warning (score ${oodSummary.score.toFixed(2)} > 1.00): this voltammogram falls outside the 8-mechanism planar-diffusion training domain (e.g., blank/capacitive background, surface-adsorbed wave, clipped current, or >2 redox couples). Treat this forced label with caution. `
          : "";
        reasoning = `${oodPrefix}${WHAT[p.type]}. Evidence: ${evidence.join(", ")}${nScans > 1 ? ` (first scan); combined over ${nScans} scans` : ""}.`;
        const pair = AMBIGUOUS.find(
          ([a, b]) => (a === top.type && b === second.type) || (b === top.type && a === second.type)
        );
        if (pair && second.probability > 0.1) {
          reasoning += nScans > 1
            ? ` Still a close call with ${second.type} across the series.`
            : ` Close call with ${second.type}: ${pair[2]}`;
        }
      } else if (p.probability >= 0.05) {
        reasoning = WHAT[p.type];
      }
      return { type: p.type, confidence: Math.round(p.probability * 1000) / 10, reasoning };
    });

    // ── Parameter extraction (data-driven) ──────────────────────────────────
    // Electrode area and concentration cannot be read from a CV, so they are
    // inputs (defaults: 3 mm disk, 1 mM) and labelled as assumed. D and k₀
    // are only reported where the classic diffusion-peak analysis applies.
    const nE = 1;
    const Acm2 = typeof body.area === "number" && body.area > 0 ? body.area : 0.0707;
    const CmM = typeof body.concentration === "number" && body.concentration > 0 ? body.concentration : 1.0;
    const CmolCm3 = CmM * 1e-6;
    const assumedNote = `assumes A = ${Acm2} cm², C = ${CmM} mM`;
    const vVs = scanRate / 1000.0;
    const R = 8.314, F = 96485.0, T = 298.15;
    const topType = mechanisms[0].type;
    const catalytic = topType === "EC'" || topType === "ECEC";
    const peakShaped = !catalytic && topType !== "CE";

    const E0 = ipaAbs > 0 && ipcAbs > 0 ? (Epa + Epc) / 2.0 : Epc;

    // Randles–Ševčík (reversible peak): i_p = 2.69e5 n^1.5 A D^½ v^½ C
    let D_est: number | null = null;
    if (peakShaped && ipcAbs > 0 && vVs > 0) {
      const denom = 2.69e5 * Math.pow(nE, 1.5) * Acm2 * Math.sqrt(vVs) * CmolCm3;
      D_est = Math.pow((ipcAbs * 1e-6) / denom, 2);
    }

    // k₀ from ΔEp via Nicholson's ψ (Lavagnini et al. 2004 fit, valid for
    // ~61 < ΔEp < 212 mV): ψ = (−0.6288 + 0.0021ΔEp) / (1 − 0.017ΔEp),
    // k₀ = ψ·√(πDnFv/RT). Below ~61 mV the couple is reversible at this scan
    // rate and only a lower bound (ψ ≥ 7) can be given.
    let k0Value = "n/a";
    let k0Unc = "—";
    let k0Conf = 0;
    const Dk = D_est ?? 1e-5;
    const kScale = Math.sqrt((Math.PI * Dk * nE * F * vVs) / (R * T));
    // Only for a plain electron transfer: coupled chemistry also shifts the
    // peaks, so ΔEp no longer measures k₀ alone.
    const eFamily = topType === "Reversible" || topType === "Quasi-E";
    if (!eFamily) k0Unc = catalytic ? "—" : "coupled chemistry: ΔEp not kinetic";
    if (eFamily && hasAnodicPeak && deltaE > 0) {
      if (deltaE <= 61.5) {
        k0Value = `> ${(7 * kScale).toPrecision(2)} cm/s (reversible)`;
        k0Unc = "lower bound";
        k0Conf = 70;
      } else if (deltaE < 212) {
        const psi = (-0.6288 + 0.0021 * deltaE) / (1 - 0.017 * deltaE);
        const k0 = psi * kScale;
        k0Value = `${k0 < 0.01 ? k0.toExponential(2) : k0.toFixed(3)} cm/s`;
        k0Unc = `${(k0 * 0.2).toExponential(1)}`;
        k0Conf = 80;
      } else {
        const psi = (-0.6288 + 0.0021 * 212) / (1 - 0.017 * 212);
        k0Value = `< ${(psi * kScale).toExponential(1)} cm/s (irreversible)`;
        k0Unc = "upper bound";
        k0Conf = 70;
      }
    }

    // α from the forward-peak width |Ep − Ep/2| = 47.7/(αn) mV (irreversible waves).
    let alpha_est: number | null = null;
    if (!catalytic && deltaE > 90 && fwhm > 0) {
      const a = 47.7 / fwhm;
      if (a > 0.25 && a < 0.85) alpha_est = a;
    }

    const E0_conf = ipaAbs > 0 ? Math.round((90.0 + Math.min(8.0, (1.0 - Math.abs(ratio - 1.0)) * 8.0)) * 10) / 10 : 80.0;

    const parameters: ExtractResponse["parameters"] = [
      { name: catalytic ? "E_cat/2" : ipaAbs > 0 ? "E½" : "E_p", value: `${E0.toFixed(1)} mV`, uncertainty: "5.0", confidence: E0_conf },
      { name: "k₀", value: k0Value, uncertainty: k0Unc, confidence: k0Conf },
      { name: "α", value: alpha_est != null ? alpha_est.toFixed(2) : "n/a", uncertainty: alpha_est != null ? "0.05" : "—", confidence: alpha_est != null ? 80 : 0 },
      {
        name: "D",
        value: D_est != null ? `${D_est.toExponential(2)} cm²/s` : "n/a",
        uncertainty: D_est != null ? `${(D_est * 0.2).toExponential(1)} (${assumedNote})` : catalytic ? "catalytic plateau: use FOWA" : "—",
        confidence: D_est != null ? 75 : 0,
      },
    ];

    // ── Confidence breakdown ────────────────────────────────────────────────
    const avgPeakConf = peaks.length > 0 ? mean(peaks.map((p) => p.confidence)) : 80.0;
    const mechConf = mechanisms[0].confidence;
    const scored = parameters.filter((p) => p.confidence > 0);
    const avgParamConf = scored.length ? mean(scored.map((p) => p.confidence)) : 80;
    const nPts = data.length;
    const dq = Math.round(Math.min(99.0, 85.0 + nPts * 0.4 + Math.min(10.0, (ipcAbs / 5.0) * 2.0)) * 10) / 10;
    const overall = Math.round(((avgPeakConf + mechConf + avgParamConf + dq) / 4.0) * 10) / 10;

    const response: ExtractResponse = {
      engineVersion: `v5-trained (${MODEL_VERSION})`,
      mechanismMode: nScans > 1 ? "multi-scan" : "single",
      scans,
      ood: oodSummary,
      peaks,
      mechanisms,
      parameters,
      confidence: {
        overall,
        peakDetection: Math.round(avgPeakConf * 10) / 10,
        mechanismID: mechConf,
        parameterFit: Math.round(avgParamConf * 10) / 10,
        dataQuality: dq,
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
      { error: `Extract failed: ${msg}` },
      { status: 500 }
    );
  }
}
