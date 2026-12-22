"use client";

import { UnitText } from "@/lib/unit-text";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Activity,
  Gauge,
  Info,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { CvChart, type CvAnnotation } from "./cv-chart";
import { useStudentProgress } from "./progress";
import type { SimulationRequest, SimulationResponse } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════════════════
 * Theme palette - CSS variables resolved at runtime (light/dark aware).
 *
 * - `bg`, `surface`, `border`, `text`, `textSec` map to AppShell theme tokens.
 * - `accent` is the single brand accent (var(--accent)).
 * - `anodic` / `cathodic` are chart-specific semantic colors that stay
 *   consistent across themes (per Fix 3 canonicalization).
 * - `warning` / `danger` / `ref` retained for non-chart semantic UI.
 * ════════════════════════════════════════════════════════════════════════════ */
const C = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  accent: "var(--accent)",
  // Backwards-compatible aliases (LESSONS metadata references .primary/.secondary)
  primary: "var(--accent)",
  secondary: "var(--accent)",
  // Chart-specific semantic colors (canonicalized per spec)
  anodic: "#EF4444",     // red - anodic peak marker, I_pa, E_pa values
  cathodic: "#10B981",   // green - cathodic peak marker, I_pc, E_pc values
  ref: "#10B981",        // reference (reversible) overlay - green
  warning: "#F59E0B",
  danger: "#EF4444",
} as const;

/** color-mix helper - works for both CSS variables and hex literals. */
function tint(color: string, pct: number): string {
  return `color-mix(in srgb, ${color} ${pct}%, transparent)`;
}

/* ════════════════════════════════════════════════════════════════════════════
 * usePrefersReducedMotion - lazy initial read + live listener.
 * Returns true when the user has requested reduced motion.
 * ════════════════════════════════════════════════════════════════════════════ */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReduced(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return reduced;
}

/* ════════════════════════════════════════════════════════════════════════════
 * useCountUp - eased count-up animation for numeric metric values.
 * Returns 0 → target over `duration` ms using cubic ease-out.
 * Respects prefers-reduced-motion (jumps to target instantly).
 * ════════════════════════════════════════════════════════════════════════════ */
function useCountUp(target: number, duration = 900): number {
  const reduced = usePrefersReducedMotion();
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (target === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resetting to 0 when target clears
      setVal(0);
      return;
    }
    if (reduced) {
      setVal(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      setVal(Math.floor(easeOut(p) * target));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, reduced]);
  return val;
}

/* ════════════════════════════════════════════════════════════════════════════
 * useIsMobile - viewport-width breakpoint check.
 * Used to collapse in-chart annotations into a legend below 640px.
 * ════════════════════════════════════════════════════════════════════════════ */
function useIsMobile(breakpoint = 640): boolean {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const check = () => setIsMobile(window.innerWidth < breakpoint);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [breakpoint]);
  return isMobile;
}

/* ════════════════════════════════════════════════════════════════════════════
 * useTutorialsCompleted - tracks which lesson IDs the student has finished.
 *
 * Persists the array of completed lesson IDs to localStorage
 * (`electrosim-tutorials-completed-v1`). When a NEW lesson is marked complete,
 * it also calls `recordTutorial` from useStudentProgress - which increments
 * `tutorialsCompleted` (0–3) and recomputes the first-steps / curious-mind
 * badges. This keeps the Student Dashboard's progress ring + badge grid in
 * sync without duplicating logic.
 * ════════════════════════════════════════════════════════════════════════════ */
const COMPLETED_KEY = "electrosim-tutorials-completed-v1";

function useTutorialsCompleted() {
  const { recordTutorial } = useStudentProgress();
  const [completed, setCompleted] = useState<number[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(COMPLETED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          // eslint-disable-next-line react-hooks/set-state-in-effect -- deferring the localStorage read to the client avoids SSR hydration mismatch
          setCompleted(parsed.filter((n) => typeof n === "number"));
        }
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(COMPLETED_KEY, JSON.stringify(completed));
    } catch {
      /* ignore quota errors */
    }
  }, [completed, hydrated]);

  const markComplete = useCallback(
    (lessonId: number, lessonName: string) => {
      setCompleted((prev) => {
        if (prev.includes(lessonId)) return prev;
        // First-time completion - bump tutorialsCompleted + recompute badges.
        recordTutorial(lessonName);
        return [...prev, lessonId];
      });
    },
    [recordTutorial]
  );

  return { completed, markComplete, hydrated };
}

/* ════════════════════════════════════════════════════════════════════════════
 * useSim - debounced / immediate simulation hook.
 * Calls /api/simulate with cache: no-store; exposes loading + error.
 * ════════════════════════════════════════════════════════════════════════════ */
function useSim() {
  const [data, setData] = useState<SimulationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  const run = useCallback(async (req: SimulationRequest) => {
    const id = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scanRate: req.scanRate,
          kcat: req.kcat,
          alpha: req.alpha ?? 0.5,
          solver: req.solver,
          nPoints: req.nPoints ?? 200,
          nElectrons: req.nElectrons ?? 1,
        }),
        cache: "no-store",
      });
      if (!resp.ok) {
        const t = await resp.text().catch(() => "");
        throw new Error(`Simulation failed (${resp.status}): ${t.slice(0, 160)}`);
      }
      const json = (await resp.json()) as SimulationResponse;
      // Only commit if this is the latest request
      if (id === reqIdRef.current) setData(json);
    } catch (e) {
      if (id === reqIdRef.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === reqIdRef.current) setLoading(false);
    }
  }, []);

  return { data, loading, error, run };
}

/* ════════════════════════════════════════════════════════════════════════════
 * Slider - minimal range control styled via theme tokens.
 * ════════════════════════════════════════════════════════════════════════════ */
function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  disabled,
  color = C.accent,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
  disabled?: boolean;
  color?: string;
  hint?: string;
}) {
  const fillPct = ((value - min) / (max - min)) * 100;
  return (
    <div className={cn("py-2", disabled && "opacity-50")}>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[12.5px] font-medium" style={{ color: C.textSec }}>{label}</label>
        <span className="text-[13px] font-semibold tabular-nums" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>
          {value}
          {unit && <span className="ml-0.5 text-[10.5px]" style={{ color: C.textMuted }}>{unit}</span>}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
        className="w-full h-1.5 cursor-pointer appearance-none rounded-full focus:outline-none"
        style={{
          background: `linear-gradient(90deg, ${color} ${fillPct}%, ${C.border} ${fillPct}%)`,
          accentColor: color,
        }}
      />
      <div className="mt-1 flex items-center justify-between text-[10px]" style={{ color: C.textDim, fontFamily: "system-ui, sans-serif" }}>
        <span>{min}{unit}</span>
        {hint && <span style={{ color: C.textMuted }}>{hint}</span>}
        <span>{max}{unit}</span>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * Stat chip - compact metric tile. Accepts an animated numeric `value`.
 * ════════════════════════════════════════════════════════════════════════════ */
function Stat({
  label,
  value,
  color,
  animateKey,
}: {
  label: string;
  value: React.ReactNode;
  color?: string;
  /** When this string changes, the value fades back in (count-up replay). */
  animateKey?: string | number;
}) {
  const reduced = usePrefersReducedMotion();
  return (
    <div className="rounded-lg border px-3 py-2" style={{ borderColor: C.border, background: C.bg }}>
      <div className="text-[9.5px] font-semibold uppercase tracking-wider" style={{ color: C.textDim }}><UnitText text={label} /></div>
      <motion.div
        key={reduced ? "static" : animateKey ?? "default"}
        initial={reduced ? false : { opacity: 0.35, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="mt-0.5 text-[14px] font-semibold tabular-nums"
        style={{ color: color ?? C.text, fontFamily: "system-ui, sans-serif" }}
      >
        {value}
      </motion.div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * ChartCard - wraps CvChart with a fade/redraw motion when `signature` changes.
 *
 * We can't add a stroke-dashoffset animation to the chart itself without
 * touching cv-chart.tsx (out of scope). Instead we retrigger a fade + slight
 * y-translate on every parameter change so the user perceives a "redraw".
 * ════════════════════════════════════════════════════════════════════════════ */
function ChartCard({
  data,
  refData,
  annotations,
  loading,
  height,
  caption,
  signature,
}: {
  data: Parameters<typeof CvChart>[0]["data"];
  refData?: Parameters<typeof CvChart>[0]["refData"];
  annotations?: CvAnnotation[];
  loading?: boolean;
  height?: number;
  caption?: string;
  signature: string | number;
}) {
  const reduced = usePrefersReducedMotion();
  return (
    <motion.div
      key={reduced ? "static" : signature}
      initial={reduced ? false : { opacity: 0.55, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <CvChart
        data={data}
        refData={refData}
        annotations={annotations}
        loading={loading}
        height={height}
        caption={caption}
      />
    </motion.div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MobileLegend - inline legend shown below the chart on small screens,
 * replacing in-curve peak annotations.
 * ════════════════════════════════════════════════════════════════════════════ */
function MobileLegend({ items }: { items: { label: string; color: string }[] }) {
  if (!items.length) return null;
  return (
    <div
      className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border px-3 py-2"
      style={{ borderColor: C.border, background: C.bg }}
    >
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1.5 text-[10.5px]" style={{ color: C.textSec, fontFamily: "system-ui, sans-serif" }}>
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * Lesson metadata
 * ════════════════════════════════════════════════════════════════════════════ */
const LESSONS = [
  {
    id: 1,
    title: "What is Cyclic Voltammetry?",
    icon: BookOpen,
    color: C.accent,
    description:
      "Cyclic voltammetry (CV) sweeps the electrode potential linearly forward and back, recording the current response. The resulting 'duck-shaped' curve reveals the redox behaviour of the species in solution.",
    theory: [
      "The x-axis is the applied potential E (mV). The y-axis is the measured current i (µA).",
      "On the forward (cathodic) scan, the potential is driven to increasingly negative values, reducing the analyte. This builds a diffusion layer and the current rises to a peak (i_pc) at E_pc.",
      "At the switching potential the scan reverses. Now the reduced species near the electrode is re-oxidised, producing the anodic peak (i_pa) at E_pa.",
      "For a fully reversible system, |i_pa / i_pc| ≈ 1 and ΔE_p ≈ 59/n mV at 25 °C.",
    ],
  },
  {
    id: 2,
    title: "The Scan Rate Effect",
    icon: Gauge,
    color: C.accent,
    description:
      "The peak current in a reversible CV grows with the square root of the scan rate - the Randles-Ševčík equation. Faster scans probe thinner diffusion layers and yield larger peaks.",
    theory: [
      "Randles-Ševčík (25 °C): i_p = 0.4463 · n · F · A · C* · √(D · n · F · v / (R · T))",
      "Equivalently, i_p ∝ √v. A plot of i_p vs √v is linear for reversible systems.",
      "If i_p / √v is not constant, the process is not simple diffusion control: it falls as v increases for catalysis or slow electron transfer, and rises (i_p ∝ v) for an adsorbed species.",
      "Use the slider below to scan from 10 mV/s to 500 mV/s and watch i_p track the theoretical prediction.",
    ],
  },
  {
    id: 3,
    title: "The Lambda Effect",
    icon: Activity,
    color: C.accent,
    description:
      "When a chemical step follows the electron transfer (EC' catalytic mechanism), the dimensionless parameter λ = k_cat · R · T / (n · F · v) governs the transition from a reversible 'duck' to a catalytic S-shape.",
    theory: [
      "λ = k_cat · R · T / (n · F · v). Small λ (slow catalysis or fast scan) → reversible duck.",
      "Large λ (fast catalysis or slow scan) → the catalytic step replenishes the electroactive species, flattening the return peak and producing an S-shaped plateau.",
      "At λ ≈ 0.5 the system crosses from the reversible regime (Randles-Ševčík) to the catalytic regime (FOWA).",
      "Slide k_cat from 0 to 200 s⁻¹ and observe the morphological transition.",
    ],
  },
] as const;

/* ════════════════════════════════════════════════════════════════════════════
 * Tutorials - main component
 * ════════════════════════════════════════════════════════════════════════════ */
export function Tutorials() {
  const [lessonIdx, setLessonIdx] = useState(0);
  const lesson = LESSONS[lessonIdx];
  const { completed, markComplete } = useTutorialsCompleted();
  const reduced = usePrefersReducedMotion();

  const goToLesson = useCallback(
    (next: number) => {
      // Mark the current lesson as complete when advancing past it.
      const current = LESSONS[lessonIdx];
      if (next > lessonIdx && !completed.includes(current.id)) {
        markComplete(current.id, current.title);
      }
      setLessonIdx(Math.max(0, Math.min(LESSONS.length - 1, next)));
    },
    [lessonIdx, completed, markComplete]
  );

  const handleNext = useCallback(() => {
    if (lessonIdx < LESSONS.length - 1) {
      goToLesson(lessonIdx + 1);
    } else {
      // On the last lesson, mark complete (idempotent).
      const last = LESSONS[lessonIdx];
      markComplete(last.id, last.title);
    }
  }, [lessonIdx, goToLesson, markComplete]);

  const atLast = lessonIdx === LESSONS.length - 1;
  const lastComplete = atLast && completed.includes(lesson.id);

  return (
    <div className="min-h-screen px-4 py-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-5xl">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div
              className="mb-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{ borderColor: C.border, background: C.surface, color: C.textSec }}
            >
              <BookOpen className="h-3 w-3" style={{ color: C.accent }} />
              Student Module
            </div>
            <h1 className="text-[22px] font-bold" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>Interactive Tutorials</h1>
            <p className="mt-1 text-[13px]" style={{ color: C.textMuted }}>
              Three guided lessons with live CV simulations from the ElectroSim engine.
            </p>
          </div>

          {/* Lesson pills */}
          <div className="flex items-center gap-1.5">
            {LESSONS.map((l, i) => {
              const Icon = l.icon;
              const active = i === lessonIdx;
              const done = completed.includes(l.id);
              return (
                <motion.button
                  key={l.id}
                  onClick={() => setLessonIdx(i)}
                  whileTap={reduced ? undefined : { scale: 0.96 }}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-all duration-200",
                    active ? "" : "hover:bg-[var(--bg-subtle)]"
                  )}
                  style={{
                    borderColor: active ? C.accent : C.border,
                    background: active ? tint(C.accent, 8) : "transparent",
                    color: active ? C.text : C.textMuted,
                  }}
                  aria-current={active ? "page" : undefined}
                  aria-label={`Lesson ${l.id}: ${l.title}${done ? " (completed)" : ""}`}
                >
                  <span
                    className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold")}
                    style={{
                      background: active ? C.accent : C.surface,
                      color: active ? "var(--accent-contrast)" : C.textSec,
                      fontFamily: "system-ui, sans-serif",
                    }}
                  >
                    {done ? <CheckCircle2 className="h-3.5 w-3.5" style={{ color: active ? "var(--accent-contrast)" : C.cathodic }} /> : l.id}
                  </span>
                  <span className="hidden sm:inline">{l.title.split(":")[0]}</span>
                  <Icon className="h-3.5 w-3.5 sm:hidden" />
                </motion.button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={lesson.id}
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {lessonIdx === 0 && <Lesson1 />}
            {lessonIdx === 1 && <Lesson2 />}
            {lessonIdx === 2 && <Lesson3 />}
          </motion.div>
        </AnimatePresence>

        {/* Footer nav */}
        <div className="mt-6 flex items-center justify-between border-t pt-4" style={{ borderColor: C.border }}>
          <button
            onClick={() => goToLesson(lessonIdx - 1)}
            disabled={lessonIdx === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors disabled:opacity-40"
            style={{
              borderColor: C.border,
              background: C.surface,
              color: C.textSec,
            }}
            aria-label="Previous lesson"
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </button>
          <div className="text-[11px]" style={{ color: C.textDim, fontFamily: "system-ui, sans-serif" }}>
            Lesson {lessonIdx + 1} of {LESSONS.length}
          </div>
          <button
            onClick={handleNext}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-semibold transition-colors"
            )}
            style={{
              borderColor: tint(C.accent, 40),
              background: tint(C.accent, 10),
              color: C.accent,
            }}
            aria-label={atLast ? "Complete lesson" : "Next lesson"}
          >
            {atLast ? (
              lastComplete ? (
                <>Completed <CheckCircle2 className="h-4 w-4" /></>
              ) : (
                <>Complete <CheckCircle2 className="h-4 w-4" /></>
              )
            ) : (
              <>Next <ChevronRight className="h-4 w-4" /></>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * LESSON 1 - Anatomy of a CV
 * ────────────────────────────────────────────────────────────────────────── */
function Lesson1() {
  const lesson = LESSONS[0];
  const { data, loading, error, run } = useSim();
  const isMobile = useIsMobile();

  // Crank-Nicolson (`newton`) gives sharper reversible peak shapes than RK4.
  // nPoints: 200 is sufficient resolution for clean ΔE_p ≈ 59 mV at v=100 mV/s.
  useEffect(() => {
    run({ scanRate: 100, kcat: 0, alpha: 0.5, solver: "newton", nPoints: 200, nElectrons: 1 });
  }, [run]);

  // Build annotations from peak data once data arrives.
  // Cathodic peak → green; anodic peak → red; switching potential → amber.
  const annotations: CvAnnotation[] = [];
  const legendItems: { label: string; color: string }[] = [];
  if (data) {
    const pd = data.peakData;
    if (typeof pd.Epc === "number" && Number.isFinite(pd.ipc)) {
      annotations.push({
        x: pd.Epc,
        y: pd.ipc,
        label: `Cathodic peak\nE_pc=${pd.Epc.toFixed(0)} mV`,
        color: C.cathodic,
        dir: "down",
      });
      legendItems.push({ label: `Cathodic peak · E_pc=${pd.Epc.toFixed(0)} mV`, color: C.cathodic });
    }
    if (typeof pd.Epa === "number" && pd.ipa != null && Number.isFinite(pd.ipa)) {
      annotations.push({
        x: pd.Epa,
        y: -Math.abs(pd.ipa), // anodic current is negative; API gives |i_pa|
        label: `Anodic peak\nE_pa=${pd.Epa.toFixed(0)} mV`,
        color: C.anodic,
        dir: "up",
      });
      legendItems.push({ label: `Anodic peak · E_pa=${pd.Epa.toFixed(0)} mV`, color: C.anodic });
    }
    // Switching potential = most negative potential in the scan
    if (data.curveData.length) {
      const sw = data.curveData.reduce((a, b) => (b.potential < a.potential ? b : a));
      annotations.push({
        x: sw.potential,
        y: sw.current,
        label: "Switching\npotential",
        color: C.warning,
        dir: "right",
      });
      legendItems.push({ label: "Switching potential", color: C.warning });
    }
  }

  // Count-up metric values.
  const ipcVal = typeof data?.peakData.ipc === "number" ? data.peakData.ipc : 0;
  const ipaVal = typeof data?.peakData.ipa === "number" ? data.peakData.ipa : 0;
  const deltaEpVal = typeof data?.peakData.deltaEp === "number" ? data.peakData.deltaEp : 0;
  const ipcCount = useCountUp(Math.abs(ipcVal));
  const ipaCount = useCountUp(Math.abs(ipaVal));
  const deltaEpCount = useCountUp(Math.abs(deltaEpVal));

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      {/* Chart */}
      <div>
        <ChartCard
          data={data?.curveData ?? []}
          annotations={isMobile ? [] : annotations}
          loading={loading && !data}
          height={360}
          caption="Reversible E mechanism · scanRate=100 mV/s · k_cat=0"
          signature={`l1-${data ? data.curveData.length : 0}`}
        />
        {isMobile && <MobileLegend items={legendItems} />}
        {error && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11.5px]" style={{ borderColor: tint(C.danger, 30), background: tint(C.danger, 10), color: C.danger }}>
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
          </div>
        )}
      </div>

      {/* Theory */}
      <div className="rounded-xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
        <div className="flex items-center gap-2 mb-2">
          <lesson.icon className="h-4 w-4" style={{ color: lesson.color }} />
          <h2 className="text-[15px] font-semibold" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>{lesson.title}</h2>
        </div>
        <p className="text-[12.5px] leading-relaxed mb-3" style={{ color: C.textSec }}>{lesson.description}</p>
        <div className="space-y-2">
          {lesson.theory.map((t, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1 inline-block h-1 w-1 shrink-0 rounded-full" style={{ background: lesson.color }} />
              <p className="text-[12px] leading-relaxed" style={{ color: C.textMuted }}>{t}</p>
            </div>
          ))}
        </div>

        {data && (
          <div className="mt-4 grid grid-cols-3 gap-2">
            <Stat
              label="i_pc (µA)"
              value={typeof data.peakData.ipc === "number" ? (ipcVal < 0 ? "-" : "") + ipcCount.toFixed(2) : "-"}
              color={C.cathodic}
              animateKey={ipcVal}
            />
            <Stat
              label="i_pa (µA)"
              value={typeof data.peakData.ipa === "number" ? (ipaVal < 0 ? "-" : "") + ipaCount.toFixed(2) : "-"}
              color={C.anodic}
              animateKey={ipaVal}
            />
            <Stat
              label="ΔE_p (mV)"
              value={typeof data.peakData.deltaEp === "number" ? deltaEpCount.toFixed(1) : "-"}
              color={C.text}
              animateKey={deltaEpVal}
            />
          </div>
        )}

        <div className="mt-4 rounded-lg border p-3" style={{ borderColor: tint(C.accent, 20), background: tint(C.accent, 5) }}>
          <div className="flex items-start gap-2">
            <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: C.accent }} />
            <p className="text-[11px] leading-relaxed" style={{ color: C.textSec }}>
              For a 1-electron reversible system at 25 °C, the theoretical ΔE_p is about 58 mV (57–59 mV, depending on how far past E°′ the scan reverses).
              Compare it to the measured value above to assess reversibility.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * LESSON 2 - Scan Rate Effect (Randles-Ševčík)
 * ────────────────────────────────────────────────────────────────────────── */
function Lesson2() {
  const lesson = LESSONS[1];
  const { data, loading, error, run } = useSim();
  const [scanRate, setScanRate] = useState(100);

  // Debounced fetch - slider updates redraw the chart in real time.
  useEffect(() => {
    const t = setTimeout(() => {
      run({ scanRate, kcat: 0, alpha: 0.5, solver: "newton", nPoints: 200, nElectrons: 1 });
    }, 200);
    return () => clearTimeout(t);
  }, [scanRate, run]);

  // Randles-Ševčík theoretical i_p (1 e-, 25°C):
  //   i_p = 0.4463 * n * F * A * C* * sqrt(D * n * F * v / (R * T))
  // With A=1e-4 cm², C*=1 mol/cm³, D=1e-9 cm²/s, n=1, T=298.15, v in V/s.
  const R = 8.314, F = 96485, T = 298.15, A = 1e-4, D = 1e-9, Cstar = 1.0;
  const vSI = scanRate / 1000; // mV/s → V/s
  const ipTheo =
    0.4463 * 1 * F * A * Cstar * Math.sqrt((D * 1 * F * vSI) / (R * T)) * 1e6; // A → µA

  // √v for side-by-side display
  const sqrtV = Math.sqrt(scanRate);
  const ipMeasured = typeof data?.peakData.ipc === "number" ? Math.abs(data.peakData.ipc) : null;
  const ratio = ipMeasured != null ? ipMeasured / sqrtV : null;
  const theoRatio = ipTheo / sqrtV;

  const ipMeasuredCount = useCountUp(ipMeasured ?? 0);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <ChartCard
          data={data?.curveData ?? []}
          loading={loading && !data}
          height={360}
          caption={`scanRate = ${scanRate} mV/s · k_cat = 0`}
          signature={`l2-${scanRate}-${data ? data.curveData.length : 0}`}
        />
        {error && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11.5px]" style={{ borderColor: tint(C.danger, 30), background: tint(C.danger, 10), color: C.danger }}>
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <div className="mt-3 rounded-xl border p-4" style={{ borderColor: C.border, background: C.surface }}>
          <Slider
            label="Scan rate"
            value={scanRate}
            min={10}
            max={500}
            step={5}
            unit=" mV/s"
            onChange={setScanRate}
            color={lesson.color}
            hint="i_p ∝ √v"
          />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Stat
              label="Measured |i_pc|"
              value={ipMeasured != null ? `${ipMeasuredCount.toFixed(2)} µA` : "-"}
              color={C.cathodic}
              animateKey={ipMeasured ?? 0}
            />
            <Stat
              label="Randles-Ševčík i_p"
              value={`${ipTheo.toFixed(2)} µA`}
              color={C.ref}
            />
            <Stat
              label="i_p / √v (measured)"
              value={ratio != null ? ratio.toFixed(3) : "-"}
              color={C.textSec}
              animateKey={ratio ?? 0}
            />
            <Stat
              label="i_p / √v (theory)"
              value={theoRatio.toFixed(3)}
              color={C.textSec}
            />
          </div>
          {ipMeasured != null && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border p-2.5" style={{ borderColor: tint(C.cathodic, 20), background: tint(C.cathodic, 5) }}>
              <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: C.cathodic }} />
              <p className="text-[11px] leading-relaxed" style={{ color: C.textSec }}>
                {Math.abs(ipMeasured - ipTheo) / ipTheo < 0.1
                  ? "Excellent agreement (<10% deviation): the system is reversible at this scan rate."
                  : "Deviation > 10%: a kinetic or catalytic contribution is starting to appear. The Randles-Ševčík assumption breaks down."}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
        <div className="flex items-center gap-2 mb-2">
          <lesson.icon className="h-4 w-4" style={{ color: lesson.color }} />
          <h2 className="text-[15px] font-semibold" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>{lesson.title}</h2>
        </div>
        <p className="text-[12.5px] leading-relaxed mb-3" style={{ color: C.textSec }}>{lesson.description}</p>
        <div className="space-y-2">
          {lesson.theory.map((t, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1 inline-block h-1 w-1 shrink-0 rounded-full" style={{ background: lesson.color }} />
              <p className="text-[12px] leading-relaxed" style={{ color: C.textMuted }}>{t}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-lg border p-3" style={{ borderColor: C.border, background: C.bg }}>
          <div className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: C.textDim }}>
            Try this
          </div>
          <ul className="space-y-1.5 text-[11.5px]" style={{ color: C.textSec, fontFamily: "system-ui, sans-serif" }}>
            <li className="flex items-start gap-1.5"><span style={{ color: C.accent }}>→</span> Set scan rate to 10 mV/s. Note i_pc.</li>
            <li className="flex items-start gap-1.5"><span style={{ color: C.accent }}>→</span> Increase to 250 mV/s. i_pc should ~√(25) = 5× larger.</li>
            <li className="flex items-start gap-1.5"><span style={{ color: C.accent }}>→</span> Verify i_p / √v stays constant - that&apos;s reversibility.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * LESSON 3 - Lambda Effect (reversible → catalytic transition)
 * ────────────────────────────────────────────────────────────────────────── */
function Lesson3() {
  const lesson = LESSONS[2];
  const { data, loading, error, run } = useSim();
  const [kcat, setKcat] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      run({ scanRate: 100, kcat, alpha: 0.5, solver: "newton", nPoints: 200, nElectrons: 1 });
    }, 200);
    return () => clearTimeout(t);
  }, [kcat, run]);

  const lambda = data?.lambda ?? null;
  const regime = data?.regime ?? null;
  const isCat = regime === "catalytic";

  // Suggested kcat to cross the λ=0.5 threshold at scanRate=100 mV/s:
  //   λ = kcat * R * T / (n * F * v) = kcat * 8.314*298.15 / (1 * 96485 * 0.1)
  //   = kcat * 2477.6 / 9648.5 = kcat * 0.2567
  //   → kcat ≈ 1.95 s⁻¹ gives λ = 0.5
  const lambdaPredicted = (kcat * 8.314 * 298.15) / (1 * 96485 * 0.1);

  const lambdaCount = useCountUp(lambda ?? 0);
  const lambdaPredCount = useCountUp(lambdaPredicted);
  const ipcVal = typeof data?.peakData.ipc === "number" ? Math.abs(data.peakData.ipc) : 0;
  const ipcCount = useCountUp(ipcVal);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <ChartCard
          data={data?.curveData ?? []}
          refData={data?.curveData.map((d) => ({ potential: d.potential, current: d.currentRef })) ?? []}
          loading={loading && !data}
          height={360}
          caption={`k_cat = ${kcat} s⁻¹ · scanRate = 100 mV/s`}
          signature={`l3-${kcat}-${data ? data.curveData.length : 0}`}
        />
        {error && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11.5px]" style={{ borderColor: tint(C.danger, 30), background: tint(C.danger, 10), color: C.danger }}>
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <div className="mt-3 rounded-xl border p-4" style={{ borderColor: C.border, background: C.surface }}>
          <Slider
            label="k_cat (catalytic rate constant)"
            value={kcat}
            min={0}
            max={200}
            step={1}
            unit=" s⁻¹"
            onChange={setKcat}
            color={lesson.color}
            hint="λ crosses 0.5 around k_cat ≈ 2 s⁻¹"
          />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Stat
              label="λ (dimensionless)"
              value={lambda != null ? lambdaCount.toFixed(3) : "-"}
              color={C.text}
              animateKey={lambda ?? 0}
            />
            <Stat
              label="λ (predicted)"
              value={lambdaPredCount.toFixed(3)}
              color={C.text}
              animateKey={lambdaPredicted}
            />
            <Stat
              label="Regime"
              value={regime ?? "-"}
              color={isCat ? C.warning : C.ref}
            />
            <Stat
              label="i_pc (µA)"
              value={typeof data?.peakData.ipc === "number" ? ipcCount.toFixed(2) : "-"}
              color={C.cathodic}
              animateKey={ipcVal}
            />
          </div>

          {/* Regime indicator bar */}
          <div className="mt-3">
            <div className="relative h-2 rounded-full overflow-hidden" style={{ background: C.surface }}>
              <div
                className="absolute inset-y-0 left-0 transition-all duration-300"
                style={{
                  width: `${Math.min(100, (lambdaPredicted / 5) * 100)}%`,
                  background: `linear-gradient(90deg, ${C.ref} 0%, ${C.accent} 40%, ${C.warning} 100%)`,
                }}
              />
              {/* Threshold marker at λ=0.5 */}
              <div
                className="absolute inset-y-0 w-px"
                style={{ left: `${(0.5 / 5) * 100}%`, background: "rgba(255,255,255,0.4)" }}
                title="λ = 0.5 (reversible → catalytic)"
              />
            </div>
            <div className="mt-1 flex justify-between text-[9.5px]" style={{ color: C.textDim, fontFamily: "system-ui, sans-serif" }}>
              <span>λ = 0 (reversible)</span>
              <span>λ = 0.5 (threshold)</span>
              <span>λ = 5+ (fully catalytic)</span>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
        <div className="flex items-center gap-2 mb-2">
          <lesson.icon className="h-4 w-4" style={{ color: lesson.color }} />
          <h2 className="text-[15px] font-semibold" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>{lesson.title}</h2>
        </div>
        <p className="text-[12.5px] leading-relaxed mb-3" style={{ color: C.textSec }}>{lesson.description}</p>
        <div className="space-y-2">
          {lesson.theory.map((t, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1 inline-block h-1 w-1 shrink-0 rounded-full" style={{ background: lesson.color }} />
              <p className="text-[12px] leading-relaxed" style={{ color: C.textMuted }}>{t}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-lg border p-3" style={{ borderColor: C.border, background: C.bg }}>
          <div className="text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: C.textDim }}>
            Observe the morphology
          </div>
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 inline-block h-3 w-3 rounded-sm" style={{ background: C.ref }} />
              <p className="text-[11px]" style={{ color: C.textSec }}>
                <span className="font-semibold" style={{ color: C.cathodic }}>k_cat = 0:</span> Classic duck shape. Equal cathodic & anodic peaks.
              </p>
            </div>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 inline-block h-3 w-3 rounded-sm" style={{ background: C.accent }} />
              <p className="text-[11px]" style={{ color: C.textSec }}>
                <span className="font-semibold" style={{ color: C.accent }}>k_cat ≈ 2–20:</span> Return peak shrinks. The catalytic step consumes the reduced species before it can be re-oxidised.
              </p>
            </div>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 inline-block h-3 w-3 rounded-sm" style={{ background: C.warning }} />
              <p className="text-[11px]" style={{ color: C.textSec }}>
                <span className="font-semibold" style={{ color: C.warning }}>k_cat ≥ 50:</span> Full S-shape. The forward wave plateaus at the catalytic current; no return peak at all.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
