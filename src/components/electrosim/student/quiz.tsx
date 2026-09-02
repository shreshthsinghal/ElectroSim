"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  HelpCircle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Flame,
  ChevronRight,
  AlertCircle,
  Target,
  Trophy,
} from "lucide-react";
import { CvChart, type CvPoint } from "./cv-chart";
import { useStudentProgress } from "./progress";
import type { SimulationRequest, SimulationResponse, SolverId } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════════════════
 * Theme tokens — fully CSS-variable driven (AppShell injects --bg / --bg-subtle
 * / --border / --text-primary / --text-secondary / --accent / --accent-contrast
 * for both light & dark themes). Single accent color, no per-mechanism hues in
 * the UI chrome (mechanism colors are only used as small ID chips on the cards).
 * ════════════════════════════════════════════════════════════════════════════ */
const T = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  surfaceAlt: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  accent: "var(--accent)",
  accentContrast: "var(--accent-contrast)",
  success: "#10B981",
  danger: "#EF4444",
  warning: "#F59E0B",
};

const SYS_FONT = "system-ui, sans-serif";
const EASE = [0.25, 1, 0.5, 1] as const;

/* ══ Chart-only functional colors ══════════════════════════════════════ */
const CHART_ACCENT = "var(--accent)";

/* ══ Reduced-motion detection ═══════════════════════════════════════════ */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/* ══ Count-up animation hook ═══════════════════════════════════════════ */
function useCountUp(value: number, duration = 600): number {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (reduced) {
      // No animation — sync via the fromRef so the next non-reduced change
      // starts from the right place. We DON'T call setDisplay here to avoid
      // a cascading-render lint violation; the render below handles it.
      fromRef.current = value;
      return;
    }
    const from = fromRef.current;
    const to = value;
    if (from === to) {
      // Already at the target — nothing to animate. Don't call setDisplay
      // (avoids cascading-render lint violation).
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
    };
  }, [value, duration, reduced]);

  // When reduced-motion is active, return the target value directly.
  return reduced ? value : display;
}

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
  /** Short explanation of WHY this CV shape indicates this mechanism */
  shapeExplanation: string;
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
    shapeExplanation:
      "The forward and reverse peaks are mirror images — fast electron transfer means the reduced species is immediately re-oxidized on the return scan, giving equal peak heights and the canonical 59 mV separation.",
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
    shapeExplanation:
      "The electron-transfer rate constant k⁰ is comparable to the scan rate, so the Nernst equilibrium can't keep up. This widens the peak separation beyond 59 mV and introduces slight asymmetry between forward and reverse peaks.",
    color: "#06B6D4",  // categorical: Quasi-E mechanism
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
    shapeExplanation:
      "After the electron transfer creates the reduced species, a chemical reaction consumes it before the reverse scan can re-oxidize it. The result: the forward (cathodic) peak is full-size, but the return (anodic) peak is diminished or absent.",
    color: "#3B82F6",
    source: "api",
    params: { kcat: 5, scanRate: 100, solver: "bdf" },
  },
  {
    id: "CE",
    label: "CE",
    fullLabel: "CE (Chemical step then E)",
    description:
      "A chemical pre-equilibrium precedes the electron transfer. Only a fraction of the analyte is electroactive, so peaks are smaller and may show kinetic dependence.",
    hints: ["Reduced peak current vs pure E", "Pre-equilibrium limits species availability", "Slower scan rates can shift the wave"],
    shapeExplanation:
      "Only the fraction of analyte that has already undergone the chemical pre-equilibrium is available for the electron transfer. This suppresses the peak current compared to a pure E mechanism and can shift the wave position with scan rate.",
    color: "#8B5CF6",
    source: "api",
    params: { kcat: 2, scanRate: 50, solver: "bdf" },
  },
  {
    id: "ECE",
    label: "ECE",
    fullLabel: "ECE (E-C-E cascade)",
    description:
      "An electron transfer, then a chemical step, then a second electron transfer. The CV often shows a merged or shifted wave with reduced return peak and sometimes a shoulder.",
    hints: ["Single dominant forward wave", "Reduced or absent return peak", "Often appears catalytic-like at high k_cat", "λ crosses into catalytic regime"],
    shapeExplanation:
      "The first electron transfer creates a species that reacts chemically, and the product of that reaction is itself electroactive — accepting a second electron. This merges the two waves into a single broadened forward peak with a diminished return.",
    color: "#A855F7",
    source: "api",
    params: { kcat: 30, scanRate: 100, solver: "bdf" },
  },
  {
    id: "EC'",
    label: "EC'",
    fullLabel: "EC' (Catalytic)",
    description:
      "The classic catalytic mechanism. The chemical step regenerates the starting material, producing an S-shaped wave with a plateau and NO return peak.",
    hints: ["S-shape / plateau", "No return peak", "λ ≫ 0.5 (fully catalytic)", "Plateau current ∝ k_cat"],
    shapeExplanation:
      "The chemical step regenerates the oxidized starting material from the reduced product, so the electrode never depletes the electroactive species. Instead of a peaked duck, you see a sigmoidal wave that plateaus at a current proportional to k_cat — and no return peak at all.",
    color: "#F59E0B",
    source: "api",
    params: { kcat: 100, scanRate: 50, solver: "bdf" },
  },
  {
    id: "EE",
    label: "EE",
    fullLabel: "EE (Two successive E's)",
    description:
      "Two consecutive one-electron transfers at distinct potentials. The CV shows two separate cathodic peaks and two separate anodic peaks.",
    hints: ["TWO cathodic peaks (i_pc1, i_pc2)", "TWO anodic peaks (i_pa1, i_pa2)", "Peaks well-separated if ΔE° > 200 mV", "Each pair ~reversible"],
    shapeExplanation:
      "Two separate redox centers at different formal potentials produce two distinct duck-shaped waves. If the formal potentials are >200 mV apart, you see four peaks total: two cathodic (forward) and two anodic (reverse).",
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
    shapeExplanation:
      "Each of the two electron transfers is followed by a chemical step, so both forward waves are broadened and both return peaks are suppressed. The result is intermediate between ECE (single broadened wave) and EC' (full catalytic plateau).",
    color: "#EC4899",
    source: "synthetic",
    generate: () => generateECEC(),
  },
];

/* ════════════════════════════════════════════════════════════════════════════
 * Synthetic CV generators (for mechanisms the simulator doesn't produce)
 * ════════════════════════════════════════════════════════════════════════════ */

function gauss(x: number, center: number, amp: number, width: number): number {
  return amp * Math.exp(-((x - center) ** 2) / (2 * width * width));
}

function buildSweep(
  forwardPeaks: { center: number; amp: number; width: number }[],
  reversePeaks: { center: number; amp: number; width: number }[],
  points = 200
): CvPoint[] {
  const out: CvPoint[] = [];
  const half = points / 2;
  const start = 250, end = -800;
  for (let i = 0; i < half; i++) {
    const t = i / (half - 1);
    const pot = start + t * (end - start);
    let cur = 0;
    for (const p of forwardPeaks) cur += gauss(pot, p.center, p.amp, p.width);
    out.push({ potential: Number(pot.toFixed(2)), current: Number(cur.toFixed(4)) });
  }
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
  const ipc = -8.5;
  const ipa = 7.2;
  return buildSweep(
    [{ center: -330, amp: ipc, width: 90 }],
    [{ center: -200, amp: ipa, width: 95 }]
  );
}

function generateEE(): CvPoint[] {
  const ipc1 = -6.0, ipc2 = -5.8;
  const ipa1 = 6.0, ipa2 = 5.8;
  return buildSweep(
    [
      { center: -280, amp: ipc1, width: 70 },
      { center: -540, amp: ipc2, width: 70 },
    ],
    [
      { center: -250, amp: ipa1, width: 70 },
      { center: -510, amp: ipa2, width: 70 },
    ]
  );
}

function generateECEC(): CvPoint[] {
  const ipc1 = -7.5, ipc2 = -6.5;
  const ipa1 = 1.5, ipa2 = 1.0;
  return buildSweep(
    [
      { center: -310, amp: ipc1, width: 110 },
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
  meta?: { lambda?: number; regime?: string; ipa?: number | null; ipc?: number; scanRate?: number };
}

/** Pick a random mechanism, excluding the last N IDs to avoid repetition. */
function pickRandomMechanism(excludeIds: string[]): MechanismPreset {
  const pool = MECHANISMS.filter((m) => !excludeIds.includes(m.id));
  const arr = pool.length > 0 ? pool : MECHANISMS;
  return arr[Math.floor(Math.random() * arr.length)];
}

export function Quiz() {
  const reduced = usePrefersReducedMotion();
  const { recordMechanismIdentified, state: progressState } = useStudentProgress();

  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [wasCorrect, setWasCorrect] = useState(false);

  // Session score (separate from lifetime progress-page stats).
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [streak, setStreak] = useState(0);

  // Last N mechanism IDs shown — used to avoid immediate repetition.
  const recentIdsRef = useRef<string[]>([]);
  const RECENT_LIMIT = 3;

  // Toast for mastery confirmation.
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const generateQuestion = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelected(null);
    setRevealed(false);
    setWasCorrect(false);

    const mech = pickRandomMechanism(recentIdsRef.current);

    try {
      if (mech.source === "synthetic" && mech.generate) {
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
            scanRate: mech.params.scanRate,
          },
        });
      }
      // Track this mechanism in the recent list.
      recentIdsRef.current = [...recentIdsRef.current, mech.id].slice(-RECENT_LIMIT);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    generateQuestion();
  }, [generateQuestion]);

  const handleAnswer = useCallback(
    (mechId: string) => {
      if (revealed || !question) return;
      setSelected(mechId);
      setRevealed(true);
      const correct = mechId === question.mechanism.id;
      setWasCorrect(correct);
      setScore((s) => ({ correct: s.correct + (correct ? 1 : 0), total: s.total + 1 }));
      setStreak((s) => (correct ? s + 1 : 0));

      // Connect to the shared Mechanism Mastery store on the Progress page.
      if (correct) {
        const mechId = question.mechanism.id;
        const alreadyMastered = progressState.mechanismsIdentified.includes(mechId);
        recordMechanismIdentified(mechId);
        // Show a toast only when the student masters a NEW mechanism.
        if (!alreadyMastered) {
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
          setToast(`${question.mechanism.label} marked as mastered!`);
          toastTimerRef.current = setTimeout(() => setToast(null), 3500);
        }
      }
    },
    [revealed, question, progressState.mechanismsIdentified, recordMechanismIdentified]
  );

  const next = useCallback(() => {
    generateQuestion();
  }, [generateQuestion]);

  const resetScore = useCallback(() => {
    setScore({ correct: 0, total: 0 });
    setStreak(0);
  }, []);

  // Keyboard support: number keys 1-8 select mechanisms. Enter/Space on the
  // "Next Question" button are handled natively by the <button> element — we
  // don't capture them globally to avoid double-firing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (loading || revealed) return;
      // Don't intercept if the user is typing in an input/textarea.
      const target = e.target as HTMLElement;
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= MECHANISMS.length) {
        e.preventDefault();
        handleAnswer(MECHANISMS[n - 1].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loading, revealed, handleAnswer]);

  const accuracy = score.total > 0 ? Math.round((score.correct / score.total) * 100) : 0;
  const hasAnswered = score.total > 0;

  // Caption: generic pre-answer, real params post-answer (CORRECTION fix).
  const caption = revealed && question?.meta
    ? `λ=${question.meta.lambda?.toFixed(2) ?? "—"} · regime=${question.meta.regime ?? "—"} · ${question.meta.scanRate ?? "—"} mV/s`
    : "Simulated · Synthetic CV";

  return (
    <div
      className="flex min-h-full flex-col"
      style={{ background: T.bg, color: T.text, fontFamily: SYS_FONT }}
    >
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
        {/* ══ Header ════════════════════════════════════════════════════ */}
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            {/* Neutral breadcrumb pill */}
            <div
              className="mb-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{
                background: T.surface,
                color: T.textSec,
                border: `1px solid ${T.border}`,
                fontFamily: SYS_FONT,
              }}
            >
              <HelpCircle className="h-3 w-3" style={{ color: T.textSec }} />
              Mechanism Quiz
            </div>
            {/* Fix 1: page title uses var(--text-primary) — high contrast in
                both themes, matching Dashboard / Glossary / Progress. */}
            <h1
              className="text-[22px] font-bold tracking-tight"
              style={{ color: T.text, fontFamily: SYS_FONT }}
            >
              Identify the Mechanism
            </h1>
            <p className="mt-1 text-[13px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
              A random CV is generated. Inspect the shape and pick the mechanism that best matches.
            </p>
          </div>

          {/* ══ Stat cards — Fix 2: neutral by default, semantic color only
              after the student has actually answered ≥1 question. ═══════ */}
          <div className="flex items-center gap-2">
            <StatCard
              label="Score"
              value={`${score.correct}`}
              suffix={`/${score.total}`}
              reduced={reduced}
            />
            <StatCard
              label="Accuracy"
              value={`${accuracy}%`}
              semanticColor={hasAnswered && accuracy >= 70 ? T.success : hasAnswered && accuracy < 40 ? T.danger : undefined}
              reduced={reduced}
              animateKey={accuracy}
            />
            <StatCard
              label="Streak"
              value={`${streak}`}
              suffix={<Flame className={cn("inline h-3.5 w-3.5", !reduced && streak > 0 && "animate-pulse")} style={{ color: streak >= 3 ? T.warning : T.textMuted }} />}
              reduced={reduced}
              animateKey={streak}
            />
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          {/* ══ Chart + question ══════════════════════════════════════════ */}
          <div>
            <motion.div
              key={question?.mechanism.id ?? "loading"}
              initial={reduced ? false : { opacity: 0.5, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
            >
              <CvChart
                data={question?.curve ?? []}
                loading={loading}
                height={360}
                caption={caption}
                accentColor={CHART_ACCENT}
                splitForwardReverse
                animateDraw={!reduced && !loading}
              />
            </motion.div>
            {error && (
              <div
                className="mt-2 flex items-start gap-2 rounded-lg px-3 py-2 text-[11.5px]"
                style={{
                  background: `color-mix(in srgb, ${T.danger} 10%, transparent)`,
                  border: `1px solid color-mix(in srgb, ${T.danger} 30%, transparent)`,
                  color: T.danger,
                  fontFamily: SYS_FONT,
                }}
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
                <button onClick={next} className="ml-auto underline">retry</button>
              </div>
            )}

            <div
              className="mt-3 rounded-xl p-3.5"
              style={{ background: T.surface, border: `1px solid ${T.border}` }}
            >
              <div className="text-[12px] font-semibold" style={{ color: T.text, fontFamily: SYS_FONT }}>Question</div>
              <p className="mt-0.5 text-[12.5px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                Inspect the CV above. Which mechanism best explains this curve shape?
              </p>
            </div>
          </div>

          {/* ══ Answer grid ═══════════════════════════════════════════════ */}
          <div>
            <div className="grid grid-cols-2 gap-2">
              {MECHANISMS.map((m, idx) => {
                const isSelected = selected === m.id;
                const isCorrect = revealed && m.id === question?.mechanism.id;
                const isWrong = revealed && isSelected && m.id !== question?.mechanism.id;
                const isDimmed = revealed && !isCorrect && !isWrong;
                return (
                  <AnswerCard
                    key={m.id}
                    index={idx}
                    label={m.label}
                    subLabel={m.fullLabel.replace(/^[^(]*\(/, "").replace(/\)$/, "")}
                    color={m.color}
                    isSelected={isSelected}
                    isCorrect={isCorrect}
                    isWrong={isWrong}
                    isDimmed={isDimmed}
                    disabled={revealed || loading}
                    reduced={reduced}
                    onClick={() => handleAnswer(m.id)}
                  />
                );
              })}
            </div>

            {/* ══ Post-answer feedback ═══════════════════════════════════ */}
            <AnimatePresence>
              {revealed && question && (
                <motion.div
                  initial={reduced ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="mt-3 overflow-hidden"
                >
                  <div
                    className="rounded-xl p-4"
                    style={{
                      background: T.surface,
                      border: `1px solid ${wasCorrect ? T.success : T.danger}`,
                    }}
                  >
                    {/* Header row */}
                    <div className="mb-1.5 flex items-center gap-2">
                      {wasCorrect ? (
                        <CheckCircle2 className="h-4 w-4" style={{ color: T.success }} />
                      ) : (
                        <XCircle className="h-4 w-4" style={{ color: T.danger }} />
                      )}
                      <span
                        className="text-[13px] font-semibold"
                        style={{ color: wasCorrect ? T.success : T.danger, fontFamily: SYS_FONT }}
                      >
                        {wasCorrect ? "Correct!" : "Not quite."}
                      </span>
                      <span className="ml-auto text-[11px]" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>
                        Correct answer:{" "}
                        <span className="font-semibold" style={{ color: T.text }}>
                          {question.mechanism.fullLabel}
                        </span>
                      </span>
                    </div>

                    {/* Why this shape → this mechanism (the core learning content) */}
                    <p className="text-[12px] leading-relaxed" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                      {question.mechanism.shapeExplanation}
                    </p>

                    {/* Key identifying features */}
                    <div className="mt-3">
                      <div
                        className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: T.textMuted, fontFamily: SYS_FONT }}
                      >
                        Key identifying features
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {question.mechanism.hints.map((h, i) => (
                          <div key={i} className="flex items-start gap-1.5">
                            <span
                              className="mt-1.5 inline-block h-1 w-1 shrink-0 rounded-full"
                              style={{ background: T.accent }}
                            />
                            <span className="text-[11px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>{h}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Real simulation parameters — now appropriate to show,
                        since the guessing part is over (CORRECTION fix). */}
                    {question.meta?.lambda != null && (
                      <div
                        className="mt-3 flex items-center gap-2 rounded-lg px-3 py-1.5"
                        style={{ background: T.bg, border: `1px solid ${T.border}` }}
                      >
                        <Target className="h-3 w-3" style={{ color: T.accent }} />
                        <span className="text-[11px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                          Simulated λ ={" "}
                          <span className="font-semibold tabular-nums" style={{ color: T.text }}>
                            {question.meta.lambda.toFixed(3)}
                          </span>
                          {" · "}
                          regime ={" "}
                          <span className="font-semibold" style={{ color: T.text }}>
                            {question.meta.regime}
                          </span>
                          {question.meta.scanRate != null && (
                            <>
                              {" · "}
                              <span className="font-semibold tabular-nums" style={{ color: T.text }}>
                                {question.meta.scanRate} mV/s
                              </span>
                            </>
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Next button */}
                  <motion.button
                    onClick={next}
                    whileTap={reduced ? undefined : { scale: 0.97 }}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    style={{
                      background: T.accent,
                      color: T.accentContrast,
                      fontFamily: SYS_FONT,
                    }}
                  >
                    Next Question <ChevronRight className="h-4 w-4" />
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Pre-answer empty state (kept as-is per audit) */}
            {!revealed && (
              <div
                className="mt-3 rounded-xl p-4 text-center"
                style={{
                  background: T.surface,
                  border: `1px dashed ${T.border}`,
                }}
              >
                <Trophy className="mx-auto h-5 w-5" style={{ color: T.textMuted }} />
                <p className="mt-1.5 text-[11.5px]" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>
                  Pick one of the 8 mechanisms above to reveal the answer and explanation.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* ══ Reset score (session-only, tooltip clarifies scope) ════════ */}
        <div className="mt-5 flex justify-end">
          <div className="group relative">
            <button
              onClick={resetScore}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{
                background: T.surface,
                color: T.textSec,
                border: `1px solid ${T.border}`,
                fontFamily: SYS_FONT,
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Reset score
            </button>
            {/* Tooltip — clarifies this only resets the session, not lifetime stats. */}
            <div
              className="pointer-events-none absolute bottom-full right-0 mb-2 w-56 rounded-lg p-2.5 text-[10.5px] opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100"
              style={{
                background: T.bg,
                border: `1px solid ${T.border}`,
                color: T.textSec,
                fontFamily: SYS_FONT,
              }}
              role="tooltip"
            >
              Resets this session&apos;s score only — your overall progress and badges are unaffected.
            </div>
          </div>
        </div>
      </div>

      {/* ══ Mastery toast ════════════════════════════════════════════════ */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 20, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 20, x: "-50%" }}
            transition={{ duration: 0.3, ease: EASE }}
            className="fixed bottom-6 left-1/2 z-50 flex items-center gap-2 rounded-xl px-4 py-2.5 shadow-lg"
            style={{
              background: T.surface,
              border: `1px solid ${T.accent}`,
              color: T.text,
              fontFamily: SYS_FONT,
            }}
          >
            <CheckCircle2 className="h-4 w-4" style={{ color: T.success }} />
            <span className="text-[12.5px] font-medium">{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * StatCard — neutral by default; semantic color only when explicitly passed
 * (and only after the student has answered ≥1 question, per Fix 2).
 * Value uses count-up animation.
 * ════════════════════════════════════════════════════════════════════════════ */
function StatCard({
  label,
  value,
  suffix,
  semanticColor,
  animateKey,
  reduced,
}: {
  label: string;
  value: string;
  suffix?: React.ReactNode;
  semanticColor?: string;
  animateKey?: number;
  reduced: boolean;
}) {
  // Count-up: parse the numeric portion of `value` and animate it.
  const numMatch = value.match(/^(-?\d+)/);
  const targetNum = numMatch ? parseInt(numMatch[1], 10) : 0;
  const prefix = numMatch ? value.slice(0, numMatch.index) : "";
  const rest = numMatch ? value.slice((numMatch.index ?? 0) + numMatch[1].length) : value;
  const displayNum = useCountUp(targetNum);
  // Re-trigger animation when animateKey changes.
  const displayValue = numMatch
    ? `${prefix}${displayNum}${rest}`
    : value;

  return (
    <div
      key={animateKey}
      className="rounded-lg px-3 py-2 text-center"
      style={{
        background: T.surface,
        border: `1px solid ${T.border}`,
        fontFamily: SYS_FONT,
      }}
    >
      <div
        className="text-[9.5px] font-semibold uppercase tracking-wider"
        style={{ color: T.textMuted }}
      >
        {label}
      </div>
      <div
        className="text-[16px] font-bold tabular-nums"
        style={{ color: semanticColor ?? T.text }}
      >
        {displayValue}
        {suffix && (
          <span style={{ color: T.textMuted, fontWeight: 400 }}>{suffix}</span>
        )}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * AnswerCard — clean neutral card with correct/wrong/selected reveal states.
 * Keyboard-accessible via the underlying <button> (Tab + Enter/Space).
 * Brief scale feedback on click before the reveal animates in.
 * ════════════════════════════════════════════════════════════════════════════ */
function AnswerCard({
  index,
  label,
  subLabel,
  color,
  isSelected,
  isCorrect,
  isWrong,
  isDimmed,
  disabled,
  reduced,
  onClick,
}: {
  index: number;
  label: string;
  subLabel: string;
  color: string;
  isSelected: boolean;
  isCorrect: boolean;
  isWrong: boolean;
  isDimmed: boolean;
  disabled: boolean;
  reduced: boolean;
  onClick: () => void;
}) {
  // Determine the border / background for the current state.
  // Correct → green border + green tint. Wrong → red border + red tint.
  // Selected (pre-reveal) → accent tint. Default → neutral.
  const borderColor = isCorrect
    ? T.success
    : isWrong
    ? T.danger
    : isSelected
    ? T.accent
    : T.border;
  const bgColor = isCorrect
    ? `color-mix(in srgb, ${T.success} 12%, transparent)`
    : isWrong
    ? `color-mix(in srgb, ${T.danger} 12%, transparent)`
    : isSelected
    ? `color-mix(in srgb, ${T.accent} 8%, transparent)`
    : T.surface;
  const labelColor = isCorrect ? T.success : isWrong ? T.danger : T.text;

  return (
    <motion.button
      whileTap={reduced || disabled ? undefined : { scale: 0.96 }}
      onClick={onClick}
      disabled={disabled}
      aria-label={`Answer ${index + 1}: ${label} — ${subLabel}`}
      className={cn(
        "relative rounded-lg border px-3 py-2.5 text-left outline-none transition-all duration-200",
        "focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
        "disabled:cursor-default"
      )}
      style={{
        borderColor,
        background: bgColor,
        opacity: isDimmed ? 0.45 : 1,
        fontFamily: SYS_FONT,
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-bold" style={{ color: labelColor }}>
          {label}
        </span>
        <div className="flex items-center gap-1">
          {/* Small keyboard hint badge */}
          {!disabled && (
            <span
              className="hidden h-4 w-4 items-center justify-center rounded text-[8.5px] font-semibold opacity-40 sm:flex"
              style={{ color: T.textMuted, border: `1px solid ${T.border}` }}
            >
              {index + 1}
            </span>
          )}
          {isCorrect && <CheckCircle2 className="h-3.5 w-3.5" style={{ color: T.success }} />}
          {isWrong && <XCircle className="h-3.5 w-3.5" style={{ color: T.danger }} />}
        </div>
      </div>
      <div className="mt-0.5 line-clamp-1 text-[10.5px]" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>
        {subLabel}
      </div>
    </motion.button>
  );
}
