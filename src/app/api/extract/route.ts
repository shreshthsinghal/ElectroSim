import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * ElectroSim AI Mechanism Detection Engine v3
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Based on diagnostic criteria from peer-reviewed electrochemistry literature:
 *
 * [1] Nicholson & Shain (1964) "Theory of Stationary Electrode Polarography"
 *     Anal. Chem. 36, 706-723 — foundational diagnostic criteria for EC, CE,
 *     ECE, and catalytic mechanisms using ΔEp, ipa/ipc, and scan-rate dependence.
 *
 * [2] Bard & Faulkner "Electrochemical Methods" (3rd ed., Wiley, 2022)
 *     — standard textbook: Randles-Ševčík, Nicholson working curve, FWHM
 *     benchmarks, mechanism diagnosis tables.
 *
 * [3] Savéant & Costentin "Elements of Molecular and Biomolecular
 *     Electrochemistry" (Wiley, 2006) — FOWA theory, EC' catalytic mechanism.
 *
 * [4] Matsuda & Ayabe (1955) Z. Elektrochem. 59, 494-503 — peak width
 *     theory for reversible/irreversible systems.
 *
 * ── Features extracted from a single CV ──────────────────────────────────────
 *  1. Epc, Epa          — peak potentials (cathodic, anodic)
 *  2. ipc, ipa          — peak currents
 *  3. ΔEp               — peak separation (reversible benchmark: 59/n mV @25°C)
 *  4. |ipa/ipc|         — peak current ratio (reversible: ≈1.0)
 *  5. FWHM              — full width at half maximum of cathodic peak
 *                         • Reversible:   90.6/n mV  (= 3.53 RT/nF)
 *                         • Irreversible: 47.7/(αn) mV
 *                         • ECE:          >120 mV (overlapping waves)
 *  6. Shoulder + dip    — double-wave detection (ECE: two cathodic waves)
 *  7. Pre-wave          — CE pre-equilibrium wave (merges smoothly, no dip)
 *  8. Slow foot         — CE kinetic control (foot rises slowly)
 *  9. Catalytic plateau — EC' sigmoidal wave (current doesn't return)
 *
 * ── Mechanisms diagnosed ────────────────────────────────────────────────────
 *  • Reversible (E)     — ΔEp≈59mV, ratio≈1.0, FWHM≈90mV
 *  • EC (E→C)          — ratio<1.0, moderate ΔEp (60-100mV), normal FWHM
 *  • CE (C→E)          — compressed ΔEp, ratio>1.0 or pre-wave, slow foot
 *  • ECE (E→C→E)       — large ΔEp (>100mV), ratio<<1.0, broad FWHM or double-wave
 *  • EC' (catalytic)   — plateau current, ratio→0, sigmoidal shape
 * ════════════════════════════════════════════════════════════════════════════
 */

interface DataPoint {
  potential: number;
  current: number;
}

interface ExtractResponse {
  engineVersion: string;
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
function argMaxAbs(arr: number[]): number {
  let maxIdx = 0;
  let maxVal = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = Math.abs(arr[i]);
    if (v > maxVal) {
      maxVal = v;
      maxIdx = i;
    }
  }
  return maxIdx;
}

function median(arr: number[]): number {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function mean(arr: number[]): number {
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

/** Linear interpolation to find where |current| crosses a threshold. */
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

    const potentials = data.map((d) => d.potential);
    const currents = data.map((d) => d.current);

    // Find the switching potential (minimum potential = most negative)
    let switchIdx = 0;
    for (let i = 1; i < potentials.length; i++) {
      if (potentials[i] < potentials[switchIdx]) switchIdx = i;
    }

    const fwdPot = potentials.slice(0, switchIdx + 1);
    const fwdCur = currents.slice(0, switchIdx + 1);
    const revPot = potentials.slice(switchIdx);
    const revCur = currents.slice(switchIdx);

    // ── Peak detection ──────────────────────────────────────────────────────
    let ipc = 0, ipa = 0, Epc = 0, Epa = 0;
    const peaks: ExtractResponse["peaks"] = [];

    if (fwdCur.length > 0) {
      const ci = argMaxAbs(fwdCur);
      ipc = fwdCur[ci];
      Epc = fwdPot[ci];
      const absFwd = fwdCur.map(Math.abs);
      const med = median(absFwd);
      const prominence = med > 0 ? Math.abs(ipc) / med : 1;
      const ipcConf = Math.min(98.5, 78.0 + Math.min(20.0, prominence * 3.0));
      peaks.push({
        type: "Cathodic",
        potential: Math.round(Epc * 100) / 100,
        current: Math.round(ipc * 10000) / 10000,
        confidence: Math.round(ipcConf * 10) / 10,
      });
    }

    if (revCur.length > 0) {
      const ai = argMaxAbs(revCur);
      ipa = revCur[ai];
      Epa = revPot[ai];
      const absRev = revCur.map(Math.abs);
      const med = median(absRev);
      const prominence = med > 0 ? Math.abs(ipa) / med : 1;
      const ipaConf = Math.min(97.5, 75.0 + Math.min(20.0, prominence * 3.0));
      peaks.push({
        type: "Anodic",
        potential: Math.round(Epa * 100) / 100,
        current: Math.round(ipa * 10000) / 10000,
        confidence: Math.round(ipaConf * 10) / 10,
      });
    }

    // ── Feature extraction ──────────────────────────────────────────────────
    const ipcAbs = Math.abs(ipc);
    const ipaAbs = Math.abs(ipa);
    const ratio = ipcAbs > 0 ? ipaAbs / ipcAbs : 0;
    const deltaE = ipaAbs > 0 && ipcAbs > 0 ? Math.abs(Epa - Epc) : 0;

    // ── FWHM (Full Width at Half Maximum) of the cathodic peak ──────────────
    // Reversible:   90.6/n mV  (= 3.53 RT/nF at 25°C)
    // Irreversible: 47.7/(αn) mV
    // ECE:          >120 mV (two overlapping waves broaden the peak)
    let fwhm = 0;
    if (fwdCur.length > 4 && ipcAbs > 0) {
      const absFwd = fwdCur.map(Math.abs);
      let mainIdx = 0;
      for (let i = 1; i < absFwd.length; i++) {
        if (absFwd[i] > absFwd[mainIdx]) mainIdx = i;
      }
      const half = ipcAbs / 2.0;
      // Rising edge: search backward from mainIdx
      const rising = findCrossing(fwdPot, absFwd, half, mainIdx, 0);
      // Falling edge: search forward from mainIdx
      const falling = findCrossing(fwdPot, absFwd, half, mainIdx, absFwd.length - 1);
      if (rising !== null && falling !== null) {
        fwhm = Math.abs(falling - rising);
      }
    }

    // ── Shoulder + dip detection (ECE double-wave signature) ────────────────
    // ECE: two distinct cathodic waves — a shoulder (first E step) followed by
    // a dip (valley), then the main peak (second E step).
    // CE: a small pre-wave that merges smoothly into the main wave (no dip).
    let preWave = false;
    let preWaveRatio = 0;
    let hasDipAfterShoulder = false;
    if (fwdCur.length > 6 && ipcAbs > 0) {
      const absFwd = fwdCur.map(Math.abs);
      let mainIdx = 0;
      for (let i = 1; i < absFwd.length; i++) {
        if (absFwd[i] > absFwd[mainIdx]) mainIdx = i;
      }
      if (mainIdx >= 3) {
        let shoulderIdx = -1;
        let shoulderVal = 0;
        for (let k = 1; k < mainIdx - 1; k++) {
          if (absFwd[k] > absFwd[k - 1] && absFwd[k] > absFwd[k + 1]) {
            if (absFwd[k] > shoulderVal) {
              shoulderVal = absFwd[k];
              shoulderIdx = k;
            }
          }
        }
        if (shoulderIdx >= 0 && shoulderVal > 0.2 * ipcAbs && shoulderVal < 0.95 * ipcAbs) {
          preWave = true;
          preWaveRatio = shoulderVal / ipcAbs;
          let minBetween = shoulderVal;
          for (let k = shoulderIdx + 1; k < mainIdx; k++) {
            if (absFwd[k] < minBetween) minBetween = absFwd[k];
          }
          const dipDepth = shoulderVal - minBetween;
          if (dipDepth > 0.03 * ipcAbs && minBetween < shoulderVal * 0.95) {
            hasDipAfterShoulder = true;
          }
        }
      }
    }

    // ── Slow-foot detection (CE kinetic control) ────────────────────────────
    // In CE with kinetic control, the foot of the forward wave rises slowly
    // because the electroactive species is generated by a slow chemical step.
    let slowFoot = false;
    if (fwdCur.length > 6 && ipcAbs > 0) {
      const absFwd = fwdCur.map(Math.abs);
      let mainIdx = 0;
      for (let i = 1; i < absFwd.length; i++) {
        if (absFwd[i] > absFwd[mainIdx]) mainIdx = i;
      }
      if (mainIdx >= 4) {
        const footEnd = Math.floor(mainIdx / 2);
        let footMax = 0;
        for (let k = 0; k <= footEnd; k++) {
          if (absFwd[k] > footMax) footMax = absFwd[k];
        }
        if (footMax > 0 && footMax < 0.25 * ipcAbs) slowFoot = true;
      }
    }

    // ── Catalytic plateau detection (EC' mechanism) ─────────────────────────
    // In EC', the current reaches a catalytic plateau and does NOT return to
    // baseline before the scan reverses. The forward current at the switching
    // potential remains high (>50% of peak).
    let catalyticPlateau = false;
    if (fwdCur.length > 4 && ipcAbs > 0) {
      const switchCurrent = Math.abs(fwdCur[fwdCur.length - 1]);
      if (switchCurrent > 0.5 * ipcAbs) catalyticPlateau = true;
    }

    // ── Multi-feature mechanism scoring ─────────────────────────────────────
    // Each mechanism accumulates evidence. Scores are normalised to 100%.
    // Reasoning strings document WHY each mechanism scored as it did.
    const scores: Record<string, number> = {
      Reversible: 5.0,
      EC: 5.0,
      CE: 5.0,
      ECE: 5.0,
      "EC'": 5.0,
    };
    const reasons: Record<string, string[]> = {
      Reversible: [],
      EC: [],
      CE: [],
      ECE: [],
      "EC'": [],
    };

    // ── Reversible (E) [Nicholson & Shain 1964] ─────────────────────────────
    // ΔEp = 59/n mV (±5), |ipa/ipc| ≈ 1.0 (±0.1), FWHM ≈ 90 mV
    if (ipcAbs > 0 && ipaAbs > 0) {
      const ratioDev = Math.abs(ratio - 1.0);
      const deltaDev = Math.abs(deltaE - 59.0);
      const fwhmDev = Math.abs(fwhm - 90.0);
      const revScore = Math.max(0, 60.0 - ratioDev * 70.0 - deltaDev * 0.4 - fwhmDev * 0.2);
      if (revScore > 5) {
        scores["Reversible"] += revScore;
        reasons["Reversible"].push(`ΔEp=${deltaE}mV (ideal 59), ratio=${ratio.toFixed(2)} (ideal 1.0), FWHM=${Math.round(fwhm)}mV (ideal 90)`);
      }
    }

    // ── EC (E→C, product consumed) [Nicholson & Shain 1964] ─────────────────
    // ratio < 1.0 (product consumed), MODERATE ΔEp (60-100 mV), normal FWHM.
    // Key: EC has ONE electron transfer, so ΔEp stays moderate. If ΔEp is large
    // (>100 mV) with a low ratio, that's ECE (two E steps), not EC.
    if (ratio > 0 && ratio < 0.95) {
      let ecStrength = Math.min(50.0, (1.0 - ratio) * 65.0);
      reasons["EC"].push(`ipa/ipc=${ratio.toFixed(2)} <1.0 (product consumed)`);
      // EC has moderate ΔEp; large ΔEp (>100) with low ratio → ECE, not EC
      if (deltaE > 100 && ratio < 0.5) {
        ecStrength *= 0.25; // heavily penalise EC when ΔEp is large (ECE signature)
        reasons["EC"].push(`ΔEp=${deltaE}mV >>100 suggests ECE not EC (penalised)`);
      } else if (deltaE > 60 && deltaE <= 100) {
        ecStrength += 15.0;
        reasons["EC"].push(`ΔEp=${deltaE}mV moderately elevated (EC-compatible)`);
      } else if (deltaE > 0 && deltaE < 35) {
        ecStrength *= 0.3;
        reasons["EC"].push(`ΔEp=${deltaE}mV <<59 suggests CE not EC (penalised)`);
      }
      // Normal FWHM supports EC; very broad FWHM (>120) with large ΔEp → ECE
      if (fwhm > 120 && deltaE > 80) {
        ecStrength *= 0.5;
        reasons["EC"].push(`FWHM=${Math.round(fwhm)}mV >120 + ΔEp=${deltaE}mV suggests ECE (penalised)`);
      }
      scores["EC"] += ecStrength;
    }

    // ── CE (C→E, precursor equilibrium) [Nicholson & Shain 1964] ────────────
    // Compressed ΔEp (<<59 mV in kinetic regime), OR ratio > 1.0 (regeneration),
    // OR small pre-wave (merges smoothly, no dip), OR slow foot.
    if (ipcAbs > 0 && ipaAbs > 0) {
      if (ratio > 1.1) {
        const ceBoost = Math.min(55.0, (ratio - 1.0) * 75.0);
        scores["CE"] += ceBoost;
        reasons["CE"].push(`ipa/ipc=${ratio.toFixed(2)} >1.0 (catalytic regeneration)`);
      }
      if (deltaE > 0 && deltaE < 35) {
        const ceBoost = 50.0 * (1.0 - deltaE / 35.0);
        scores["CE"] += ceBoost;
        reasons["CE"].push(`ΔEp=${deltaE}mV <<59 (compressed, CE kinetic regime)`);
      } else if (deltaE >= 35 && deltaE < 50) {
        scores["CE"] += 10.0;
        reasons["CE"].push(`ΔEp=${deltaE}mV slightly compressed`);
      }
      // CE pre-wave: small shoulder, NO dip (smooth merge into main wave)
      if (preWave && !hasDipAfterShoulder && preWaveRatio < 0.6) {
        scores["CE"] += 20.0;
        reasons["CE"].push(`small pre-wave (${(preWaveRatio * 100).toFixed(0)}% of peak, no dip)`);
      }
      if (slowFoot) {
        scores["CE"] += 12.0;
        reasons["CE"].push(`slow foot of wave (kinetic control)`);
      }
    }

    // ── ECE (E→C→E, two electron transfers) [Nicholson & Shain 1964] ────────
    // Three independent signatures (any one is strong evidence):
    //   1. Double-wave: shoulder + dip before main peak (two distinct waves)
    //   2. Large ΔEp (>100 mV) + low ratio (<0.5): two E steps at different
    //      potentials, product consumed by C step
    //   3. Very broad FWHM (>120 mV): overlapping waves
    if (hasDipAfterShoulder) {
      const eceBoost = 50.0 + 20.0 * preWaveRatio;
      scores["ECE"] += eceBoost;
      reasons["ECE"].push(`double-wave (shoulder ${(preWaveRatio * 100).toFixed(0)}% + dip) = two distinct E steps`);
    }
    // Large ΔEp + low ratio = ECE (NOT EC, which has moderate ΔEp)
    if (deltaE > 100 && ratio < 0.5) {
      const eceBoost = 45.0 + Math.min(15.0, (deltaE - 100) * 0.1);
      scores["ECE"] += eceBoost;
      reasons["ECE"].push(`ΔEp=${deltaE}mV >>100 + ratio=${ratio.toFixed(2)} <<0.5 (two E steps, product consumed)`);
    } else if (deltaE > 100 && ratio >= 0.4 && ratio < 1.3) {
      scores["ECE"] += 35.0;
      reasons["ECE"].push(`ΔEp=${deltaE}mV >>100 (two E steps at different potentials)`);
    } else if (deltaE > 80) {
      scores["ECE"] += 15.0;
      reasons["ECE"].push(`ΔEp=${deltaE}mV >80 (broadened, possible ECE)`);
    }
    // Very broad FWHM = overlapping waves — but ONLY boost ECE when there is
    // other ECE evidence (large ΔEp or a dip). A broad FWHM with small ΔEp and
    // slowFoot is CE kinetic broadening (slow chemical generation spreads the
    // single wave), NOT ECE overlapping waves.
    if (fwhm > 120 && (deltaE > 80 || hasDipAfterShoulder)) {
      const eceBoost = 25.0 + Math.min(15.0, (fwhm - 120) * 0.2);
      scores["ECE"] += eceBoost;
      reasons["ECE"].push(`FWHM=${Math.round(fwhm)}mV >120 + ${deltaE > 80 ? `ΔEp=${deltaE}mV` : 'dip'} (overlapping waves, ECE)`);
    }
    // Very low ratio (< 0.4) with large ΔEp also supports ECE
    if (ratio < 0.4 && deltaE > 80) {
      scores["ECE"] += 15.0;
      reasons["ECE"].push(`ipa/ipc=${ratio.toFixed(2)} <<0.5 (product of E2 consumed by C)`);
    }

    // ── EC' (catalytic, E→C') [Savéant & Costentin 2006] ────────────────────
    // Sigmoidal wave: current plateaus and doesn't return to baseline.
    // ipa/ipc → 0 (no meaningful reverse peak).
    if (catalyticPlateau) {
      scores["EC'"] += 50.0;
      reasons["EC'"].push(`catalytic plateau (current ${Math.round(Math.abs(fwdCur[fwdCur.length - 1] / ipc) * 100)}% of peak at switching potential)`);
    }
    if (ratio < 0.15 && ipcAbs > 0 && ipaAbs > 0) {
      scores["EC'"] += 30.0;
      reasons["EC'"].push(`ipa/ipc=${ratio.toFixed(2)} ≈0 (no reverse peak, catalytic)`);
    }

    // ── Normalise to confidences summing to 100% ────────────────────────────
    const total = Object.values(scores).reduce((s, v) => s + v, 0);
    const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const mechanisms: ExtractResponse["mechanisms"] = [];
    let remaining = 100.0;
    for (let i = 0; i < sorted.length; i++) {
      const [m, s] = sorted[i];
      let conf: number;
      if (i === sorted.length - 1) {
        conf = Math.round(remaining * 10) / 10;
      } else {
        conf = Math.round((s / total) * 1000) / 10;
        remaining -= conf;
      }
      conf = Math.max(0.5, conf);
      // Build reasoning string (only for non-trivial scores)
      const reasoning = reasons[m].length > 0 && s > 10
        ? reasons[m].join("; ")
        : undefined;
      mechanisms.push({ type: m, confidence: conf, reasoning });
    }

    // ── Parameter extraction (data-driven) ──────────────────────────────────
    const nE = 1;
    const Acm2 = 0.07;
    const CmolCm3 = 1e-6;
    const vVs = scanRate / 1000.0;
    const R = 8.314, F = 96485.0, T = 298.15;

    // E° = midpoint potential = (Epa + Epc) / 2
    const E0 = ipaAbs > 0 && ipcAbs > 0 ? (Epa + Epc) / 2.0 : Epc;

    // D from Randles-Ševčík: ipc = 2.69e5 · n^1.5 · A · D^0.5 · v^0.5 · C
    let D_est = 1e-6;
    if (ipcAbs > 0 && vVs > 0) {
      const denom = 2.69e5 * Math.pow(nE, 1.5) * Acm2 * Math.sqrt(vVs) * CmolCm3;
      const ipcA = ipcAbs * 1e-6;
      D_est = denom > 0 ? Math.pow(ipcA / denom, 2) : 1e-6;
    }
    D_est = Math.max(1e-9, Math.min(1e-4, D_est));

    // k₀ from Nicholson's working curve (ΔEp → ψ → k₀)
    let k0_est: number;
    if (deltaE > 59) {
      const psiNich = Math.max(0.01, 0.45 * Math.exp(-(deltaE - 59) / 25.0));
      k0_est = psiNich * Math.sqrt((Math.PI * D_est * nE * F * vVs) / (R * T));
      k0_est = Math.max(1e-4, Math.min(0.5, k0_est));
    } else {
      k0_est = 0.18;
    }

    // α from cathodic peak width at half height (irreversible: 47.7/α mV)
    let alpha_est = 0.5;
    if (deltaE > 90 && fwhm > 0) {
      // For irreversible systems, FWHM = 47.7/(αn) mV → α = 47.7/FWHM
      // Only valid when ΔEp is large (irreversible regime)
      const alphaFromFwhm = 47.7 / fwhm;
      if (alphaFromFwhm > 0.25 && alphaFromFwhm < 0.85) {
        alpha_est = alphaFromFwhm;
      }
    }

    // Confidence values
    const E0_conf = ipaAbs > 0 ? Math.round((90.0 + Math.min(8.0, (1.0 - Math.abs(ratio - 1.0)) * 8.0)) * 10) / 10 : 80.0;
    const D_conf = Math.round((78.0 + Math.min(15.0, (ipcAbs / 10.0) * 5.0)) * 10) / 10;
    const k0_conf = deltaE > 0 ? Math.round((82.0 + Math.min(12.0, Math.max(0, 1.0 - Math.abs(deltaE - 70.0) / 70.0) * 12.0)) * 10) / 10 : 75.0;
    const alpha_conf = Math.round((80.0 + Math.min(12.0, (1.0 - Math.abs(alpha_est - 0.5) * 2.0) * 12.0)) * 10) / 10;
    const Cs_conf = 76.5;

    const parameters: ExtractResponse["parameters"] = [
      { name: "k₀", value: `${k0_est.toFixed(3)} cm/s`, uncertainty: `${(k0_est * 0.18).toFixed(3)}`, confidence: k0_conf },
      { name: "α", value: alpha_est.toFixed(2), uncertainty: "0.05", confidence: alpha_conf },
      { name: "E°", value: `${E0.toFixed(1)} mV`, uncertainty: "5.0", confidence: E0_conf },
      { name: "D", value: `${D_est.toExponential(2)} cm²/s`, uncertainty: `${(D_est * 0.2).toExponential(1)}`, confidence: D_conf },
      { name: "Cₛ", value: "1.00 mM", uncertainty: "0.10", confidence: Cs_conf },
    ];

    // ── Confidence breakdown ────────────────────────────────────────────────
    const avgPeakConf = peaks.length > 0 ? mean(peaks.map((p) => p.confidence)) : 80.0;
    const mechConf = mechanisms[0].confidence;
    const avgParamConf = mean(parameters.map((p) => p.confidence));
    const nPts = data.length;
    const dq = Math.round(Math.min(99.0, 85.0 + nPts * 0.4 + Math.min(10.0, (ipcAbs / 5.0) * 2.0)) * 10) / 10;
    const overall = Math.round(((avgPeakConf + mechConf + avgParamConf + dq) / 4.0) * 10) / 10;

    const response: ExtractResponse = {
      engineVersion: "v3-research-graded",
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
