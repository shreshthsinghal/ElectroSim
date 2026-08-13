"use client";

import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  HelpCircle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Trophy,
  Sparkles,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { CvChart, CV_CHART_COLORS as C, type CvPoint } from "./cv-chart";
import type { SimulationRequest, SimulationResponse, SolverId } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════════════════
 * Mechanism definitions
 * ════════════════════════════════════════════════════════════════════════════ */
interface MechanismPreset {
  id: string;
  label: string;
  fullLabel: string;
  description: string;
  /** Distinguishing features for the explanation panel */
  hints: string[];
  color: string;
  /** "api" = use /api/simulate, "synthetic" = inline generator */
  source: "api" | "synthetic";
  /** API parameters (when source = "api") */
  params?: { kcat: number; scanRate: number; solver: SolverId };
  /** Synthetic generator (when source = "synthetic") */
  generate?: () => CvPoint[];
}

const MECHANISMS: MechanismPreset[] = [
  {
    id: "E",
    label: "E",
    fullLabel: "E (Reversible)",
    description:
      "A single, fast electron transfer with no coupled chemistry. The hallmark is a perfectly symmetric 'duck' with |i_pa/i_pc| ≈ 1 and ΔE_p ≈ 59 mV (1 e⁻).",
    hints: ["Symmetric duck shape", "|i_pa/i_pc| ≈ 1", "ΔE_p ≈ 59/n mV", "Peaks grow as √v"],
    color: "#10B981",
    source: "api",
    params: { kcat: 0, scanRate: 100, solver: "rk4" },
  },
  {
    id: "Quasi-E",
    label: "Quasi-E",
    fullLabel: "Quasi-Reversible E",
    description:
      "Same E mechanism but with sluggish electron-transfer kinetics. The duck is still there, but ΔE_p widens beyond 59 mV and peak shape loses symmetry at high scan rates.",
    hints: ["Duck shape preserved", "ΔE_p > 59 mV (often 80–150 mV)", "Peak heights slightly asymmetric", "Worsens as scan rate ↑"],
    color: "#06B6D4",
    source: "synthetic",
    generate: () => generateQuasiE(),
  },
  {
    id: "EC",
    label: "EC",
    fullLabel: "EC (E followed by Chemical step)",
    description:
      "Electron transfer followed by an irreversible chemical transformation of the product. The anodic (return) peak shrinks because the reduced species is consumed.",
    hints: ["Forward peak intact", "Return peak reduced (i_pa < i_pc)", "Peaks may shift slightly with scan rate"],
    color: "#3B82F6",
    source: "api",
    params: { kcat: 5, scanRate: 100, solver: "newton" },
  },
  {
    id: "CE",
    label: "CE",
    fullLabel: "CE (Chemical step then E)",
    description:
      "A chemical pre-equilibrium precedes the electron transfer. Only a fraction of the analyte is electroactive, so peaks are smaller and may show kinetic dependence.",
    hints: ["Reduced peak current vs pure E", "Pre-equilibrium limits species availability", "Slower scan rates can shift the wave"],
    color: "#8B5CF6",
    source: "api",
    params: { kcat: 2, scanRate: 50, solver: "newton" },
  },
  {
    id: "ECE",
    label: "ECE",
    fullLabel: "ECE (E-C-E cascade)",
    description:
      "An electron transfer, then a chemical step, then a second electron transfer. The CV often shows a merged or shifted wave with reduced return peak and sometimes a shoulder.",
    hints: ["Single dominant forward wave", "Reduced or absent return peak", "Often appears catalytic-like at high k_cat", "λ crosses into catalytic regime"],
    color: "#A855F7",
    source: "api",
    params: { kcat: 30, scanRate: 100, solver: "newton" },
  },
  {
    id: "EC'",
    label: "EC'",
    fullLabel: "EC' (Catalytic)",
    description:
      "The classic catalytic mechanism. The chemical step regenerates the starting material, producing an S-shaped wave with a plateau and NO return peak.",
    hints: ["S-shape / plateau", "No return peak", "λ ≫ 0.5 (fully catalytic)", "Plateau current ∝ k_cat"],
    color: "#F59E0B",
    source: "api",
    params: { kcat: 200, scanRate: 10, solver: "newton" },
  },
  {
    id: "EE",
    label: "EE",
    fullLabel: "EE (Two successive E's)",
    description:
      "Two consecutive one-electron transfers at distinct potentials. The CV shows two separate cathodic peaks and two separate anodic peaks.",
    hints: ["TWO cathodic peaks (i_pc1, i_pc2)", "TWO anodic peaks (i_pa1, i_pa2)", "Peaks well-separated if ΔE° > 200 mV", "Each pair ~reversible"],
    color: "#22D3EE",
    source: "synthetic",
    generate: () => generateEE(),
  },
  {
    id: "ECEC",
    label: "ECEC",
    fullLabel: "ECEC (E-C-E-C chain)",
    description:
      "Two electron transfers each followed by a chemical step. The CV shows a broad, asymmetric wave with a partially suppressed return — intermediate between ECE and EC'.",
    hints: ["Broadened / merged forward wave", "Strongly suppressed return peak", "Catalytic-like plateau at high k_cat", "Asymmetric vs pure EE"],
    color: "#EC4899",
    source: "synthetic",
    generate: () => generateECEC(),
  },
];

/* ════════════════════════════════════════════════════════════════════════════
 * Synthetic CV generators (for mechanisms the simulator doesn't produce)
 * ════════════════════════════════════════════════════════════════════════════ */

/** Gaussian peak shape — used as a building block. */
function gauss(x: number, center: number, amp: number, width: number): number {
  return amp * Math.exp(-((x - center) ** 2) / (2 * width * width));
}

/**
 * Build a full cyclic sweep from +250 → -800 → +250 mV (forward + reverse).
 * `forwardPeaks` and `reversePeaks` are arrays of {center, amp, width}.
 * Amp sign: negative = cathodic (down), positive = anodic (up).
 */
function buildSweep(
  forwardPeaks: { center: number; amp: number; width: number }[],
  reversePeaks: { center: number; amp: number; width: number }[],
  points = 200
): CvPoint[] {
  const out: CvPoint[] = [];
  const half = points / 2;
  const start = 250, end = -800;
  // Forward sweep (descending potential)
  for (let i = 0; i < half; i++) {
    const t = i / (half - 1);
    const pot = start + t * (end - start);
    let cur = 0;
    for (const p of forwardPeaks) cur += gauss(pot, p.center, p.amp, p.width);
    out.push({ potential: Number(pot.toFixed(2)), current: Number(cur.toFixed(4)) });
  }
  // Reverse sweep (ascending back to start)
  for (let i = 0; i < half; i++) {
    const t = i / (half - 1);
    const pot = end + t * (start - end);
    let cur = 0;
    for (const p of reversePeaks) cur += gauss(pot, p.center, p.amp, p.width);
    out.push({ potential: Number(pot.toFixed(2)), current: Number(cur.toFixed(4)) });
  }
  return out;
}

function generateQuasiE(): CvPoint[] {
  // Duck shape but with widened ΔE_p (≈120 mV) and slight asymmetry
  const ipc = -8.5;
  const ipa = 7.2; // slightly reduced (kinetic loss)
  return buildSweep(
    [{ center: -330, amp: ipc, width: 90 }],   // cathodic (forward)
    [{ center: -200, amp: ipa, width: 95 }]    // anodic (reverse), wider & shifted
  );
}

function generateEE(): CvPoint[] {
  // Two well-separated reversible waves at E1=-280, E2=-540
  const ipc1 = -6.0, ipc2 = -5.8;
  const ipa1 = 6.0, ipa2 = 5.8;
  return buildSweep(
    [
      { center: -280, amp: ipc1, width: 70 },
      { center: -540, amp: ipc2, width: 70 },
    ],
    [
      { center: -250, amp: ipa1, width: 70 },  // anodic of wave 1 (slightly positive of E1)
      { center: -510, amp: ipa2, width: 70 },
    ]
  );
}

function generateECEC(): CvPoint[] {
  // Broad, asymmetric forward wave + strongly suppressed return
  const ipc1 = -7.5, ipc2 = -6.5;
  const ipa1 = 1.5, ipa2 = 1.0; // heavily damped
  return buildSweep(
    [
      { center: -310, amp: ipc1, width: 110 }, // broadened
      { center: -580, amp: ipc2, width: 110 },
    ],
    [
      { center: -260, amp: ipa1, width: 110 },
      { center: -540, amp: ipa2, width: 110 },
    ]
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * Quiz component
 * ════════════════════════════════════════════════════════════════════════════ */
interface QuizQuestion {
  mechanism: MechanismPreset;
  curve: CvPoint[];
  // Cached simulation metadata (when source = "api")
  meta?: { lambda?: number; regime?: string; ipa?: number | null; ipc?: number };
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function Quiz() {
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [streak, setStreak] = useState(0);

  const generateQuestion = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelected(null);
    setRevealed(false);

    const mech = pickRandom(MECHANISMS);

    try {
      if (mech.source === "synthetic" && mech.generate) {
        // Slight artificial delay for UX consistency
        await new Promise((r) => setTimeout(r, 200));
        const curve = mech.generate();
        setQuestion({ mechanism: mech, curve });
      } else if (mech.params) {
        const req: SimulationRequest = {
          scanRate: mech.params.scanRate,
          kcat: mech.params.kcat,
          alpha: 0.5,
          solver: mech.params.solver,
          nPoints: 200,
          nElectrons: 1,
        };
        const resp = await fetch("/api/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scanRate: req.scanRate,
            kcat: req.kcat,
            alpha: req.alpha,
            solver: req.solver,
            nPoints: req.nPoints,
            nElectrons: req.nElectrons,
          }),
          cache: "no-store",
        });
        if (!resp.ok) {
          const t = await resp.text().catch(() => "");
          throw new Error(`Simulation failed (${resp.status}): ${t.slice(0, 160)}`);
        }
        const json = (await resp.json()) as SimulationResponse;
        const curve: CvPoint[] = json.curveData.map((d) => ({
          potential: d.potential,
          current: d.current,
        }));
        setQuestion({
          mechanism: mech,
          curve,
          meta: {
            lambda: json.lambda,
            regime: json.regime,
            ipa: json.peakData.ipa,
            ipc: json.peakData.ipc,
          },
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  // First question on mount
  useEffect(() => {
    generateQuestion();
  }, [generateQuestion]);

  const handleAnswer = (mechId: string) => {
    if (revealed || !question) return;
    setSelected(mechId);
    setRevealed(true);
    const correct = mechId === question.mechanism.id;
    setScore((s) => ({ correct: s.correct + (correct ? 1 : 0), total: s.total + 1 }));
    setStreak((s) => (correct ? s + 1 : 0));
  };

  const next = () => generateQuestion();

  const accuracy = score.total > 0 ? Math.round((score.correct / score.total) * 100) : 0;

  return (
    <div className="min-h-screen px-4 py-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-5xl">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#1F2937] bg-[#0F1421] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
              <HelpCircle className="h-3 w-3" style={{ color: C.secondary }} />
              Mechanism Quiz
            </div>
            <h1 className="text-[22px] font-bold text-[#E5E5E5]">Identify the Mechanism</h1>
            <p className="mt-1 text-[13px] text-[#737373]">
              A random CV is generated. Inspect the shape and pick the mechanism that best matches.
            </p>
          </div>

          {/* Score */}
          <div className="flex items-center gap-2">
            <div className="rounded-lg border border-[#1F2937] bg-[#0F1421] px-3 py-2 text-center">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#525252]">Score</div>
              <div className="text-[16px] font-bold tabular-nums text-[#E5E5E5]">
                {score.correct}<span className="text-[#525252]">/{score.total}</span>
              </div>
            </div>
            <div className="rounded-lg border border-[#1F2937] bg-[#0F1421] px-3 py-2 text-center">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#525252]">Accuracy</div>
              <div className="text-[16px] font-bold tabular-nums" style={{ color: accuracy >= 70 ? C.ref : accuracy >= 40 ? C.warning : C.danger }}>
                {accuracy}%
              </div>
            </div>
            <div className="rounded-lg border border-[#1F2937] bg-[#0F1421] px-3 py-2 text-center">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#525252]">Streak</div>
              <div className="text-[16px] font-bold tabular-nums" style={{ color: streak >= 3 ? C.warning : C.text }}>
                {streak}🔥
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          {/* Chart + question */}
          <div>
            <CvChart
              data={question?.curve ?? []}
              loading={loading}
              height={360}
              caption={
                question?.meta?.lambda != null
                  ? `λ=${question.meta.lambda.toFixed(2)} · regime=${question.meta.regime}`
                  : "Synthetic CV"
              }
            />
            {error && (
              <div className="mt-2 flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[11.5px] text-[#EF4444]">
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
                <button onClick={next} className="ml-auto underline">retry</button>
              </div>
            )}

            <div className="mt-3 rounded-xl border border-[#1F2937] bg-[#0F1421] p-3.5">
              <div className="text-[12px] font-semibold text-[#E5E5E5]">Question</div>
              <p className="mt-0.5 text-[12.5px] text-[#A3A3A3]">
                Inspect the CV above. Which mechanism best explains this curve shape?
              </p>
            </div>
          </div>

          {/* Answer grid */}
          <div>
            <div className="grid grid-cols-2 gap-2">
              {MECHANISMS.map((m) => {
                const isSelected = selected === m.id;
                const isCorrect = revealed && m.id === question?.mechanism.id;
                const isWrong = revealed && isSelected && m.id !== question?.mechanism.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => handleAnswer(m.id)}
                    disabled={revealed}
                    className={cn(
                      "relative rounded-lg border px-3 py-2.5 text-left transition-all",
                      "disabled:cursor-default"
                    )}
                    style={{
                      borderColor: isCorrect
                        ? m.color
                        : isWrong
                        ? C.danger
                        : isSelected
                        ? m.color
                        : C.border,
                      background: isCorrect
                        ? `${m.color}15`
                        : isWrong
                        ? `${C.danger}15`
                        : isSelected
                        ? `${m.color}10`
                        : "#0A0E1A",
                      opacity: revealed && !isCorrect && !isWrong ? 0.5 : 1,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold" style={{ color: isCorrect ? m.color : isWrong ? C.danger : C.text }}>
                        {m.label}
                      </span>
                      {isCorrect && <CheckCircle2 className="h-3.5 w-3.5" style={{ color: m.color }} />}
                      {isWrong && <XCircle className="h-3.5 w-3.5" style={{ color: C.danger }} />}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-[#737373] line-clamp-1">{m.fullLabel.replace(/^[^(]*\(/, "").replace(/\)$/, "")}</div>
                  </button>
                );
              })}
            </div>

            {/* Explanation */}
            <AnimatePresence>
              {revealed && question && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3 }}
                  className="mt-3 overflow-hidden"
                >
                  <div
                    className="rounded-xl border p-4"
                    style={{
                      borderColor: selected === question.mechanism.id ? question.mechanism.color : C.border,
                      background: "#0F1421",
                    }}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      {selected === question.mechanism.id ? (
                        <CheckCircle2 className="h-4 w-4" style={{ color: question.mechanism.color }} />
                      ) : (
                        <XCircle className="h-4 w-4" style={{ color: C.danger }} />
                      )}
                      <span className="text-[13px] font-semibold" style={{ color: selected === question.mechanism.id ? question.mechanism.color : C.danger }}>
                        {selected === question.mechanism.id ? "Correct!" : "Not quite."}
                      </span>
                      <span className="ml-auto text-[11px] text-[#525252]">
                        Correct answer: <span className="font-semibold" style={{ color: question.mechanism.color }}>{question.mechanism.fullLabel}</span>
                      </span>
                    </div>

                    <p className="text-[12px] leading-relaxed text-[#A3A3A3]">
                      {question.mechanism.description}
                    </p>

                    <div className="mt-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#525252] mb-1.5">
                        Key identifying features
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {question.mechanism.hints.map((h, i) => (
                          <div key={i} className="flex items-start gap-1.5">
                            <span className="mt-1.5 inline-block h-1 w-1 shrink-0 rounded-full" style={{ background: question.mechanism.color }} />
                            <span className="text-[11px] text-[#A3A3A3]">{h}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {question.meta?.lambda != null && (
                      <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#0A0E1A] px-3 py-1.5">
                        <Sparkles className="h-3 w-3 text-[#06B6D4]" />
                        <span className="text-[11px] text-[#737373]">
                          Simulated λ = <span className="font-semibold tabular-nums text-[#E5E5E5]">{question.meta.lambda.toFixed(3)}</span>
                          {" · "}
                          regime = <span className="font-semibold" style={{ color: question.meta.regime === "catalytic" ? C.warning : C.ref }}>{question.meta.regime}</span>
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={next}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#06B6D4]/40 bg-[#06B6D4]/10 px-4 py-2.5 text-[13px] font-semibold text-[#06B6D4] transition-colors hover:bg-[#06B6D4]/20"
                  >
                    Next Question <ChevronRight className="h-4 w-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {!revealed && (
              <div className="mt-3 rounded-xl border border-dashed border-[#1F2937] bg-[#0A0E1A]/50 p-4 text-center">
                <Trophy className="mx-auto h-5 w-5 text-[#525252]" />
                <p className="mt-1.5 text-[11.5px] text-[#525252]">
                  Pick one of the 8 mechanisms above to reveal the answer and explanation.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Reset score */}
        <div className="mt-5 flex justify-end">
          <button
            onClick={() => { setScore({ correct: 0, total: 0 }); setStreak(0); }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2937] bg-[#0F1421] px-3 py-1.5 text-[11.5px] font-medium text-[#737373] transition-colors hover:border-[#8B5CF6]/40 hover:text-[#E5E5E5]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Reset score
          </button>
        </div>
      </div>
    </div>
  );
}
