"use client";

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
import { CvChart, type CvAnnotation, CV_CHART_COLORS as C } from "./cv-chart";
import type { SimulationRequest, SimulationResponse } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════════════════
 * useSim — debounced / immediate simulation hook.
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
 * Slider — minimal range control styled to match the dark theme.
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
  color = C.primary,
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
        <label className="text-[12.5px] font-medium text-[#A3A3A3]">{label}</label>
        <span className="text-[13px] font-semibold tabular-nums text-[#E5E5E5]">
          {value}
          {unit && <span className="ml-0.5 text-[10.5px] text-[#737373]">{unit}</span>}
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
      <div className="mt-1 flex items-center justify-between text-[10px] text-[#525252]">
        <span>{min}{unit}</span>
        {hint && <span className="text-[#737373]">{hint}</span>}
        <span>{max}{unit}</span>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * Stat chip
 * ════════════════════════════════════════════════════════════════════════════ */
function Stat({ label, value, color }: { label: string; value: React.ReactNode; color?: string }) {
  return (
    <div className="rounded-lg border px-3 py-2" style={{ borderColor: C.border, background: "#0A0E1A" }}>
      <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#525252]">{label}</div>
      <div className="mt-0.5 text-[14px] font-semibold tabular-nums" style={{ color: color ?? C.text }}>
        {value}
      </div>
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
    color: C.primary,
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
    color: C.secondary,
    description:
      "The peak current in a reversible CV grows with the square root of the scan rate — the Randles-Ševčík equation. Faster scans probe thinner diffusion layers and yield larger peaks.",
    theory: [
      "Randles-Ševčík (25 °C): i_p = 0.4463 · n · F · A · C* · √(D · n · F · v / R · T)",
      "Equivalently, i_p ∝ √v. A plot of i_p vs √v is linear for reversible systems.",
      "If i_p / √v drifts upward at high v, the mechanism is no longer reversible (kinetic or catalytic contribution).",
      "Use the slider below to scan from 10 mV/s to 500 mV/s and watch i_p track the theoretical prediction.",
    ],
  },
  {
    id: 3,
    title: "The Lambda Effect",
    icon: Activity,
    color: C.warning,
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
 * Tutorials — main component
 * ════════════════════════════════════════════════════════════════════════════ */
export function Tutorials() {
  const [lessonIdx, setLessonIdx] = useState(0);
  const lesson = LESSONS[lessonIdx];

  return (
    <div className="min-h-screen px-4 py-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-5xl">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#1F2937] bg-[#0F1421] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
              <BookOpen className="h-3 w-3" style={{ color: C.primary }} />
              Student Module
            </div>
            <h1 className="text-[22px] font-bold text-[#E5E5E5]">Interactive Tutorials</h1>
            <p className="mt-1 text-[13px] text-[#737373]">
              Three guided lessons with live CV simulations from the ElectroSim engine.
            </p>
          </div>

          {/* Lesson pills */}
          <div className="flex items-center gap-1.5">
            {LESSONS.map((l, i) => {
              const Icon = l.icon;
              const active = i === lessonIdx;
              return (
                <button
                  key={l.id}
                  onClick={() => setLessonIdx(i)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-all",
                    active ? "text-[#E5E5E5]" : "text-[#737373] hover:text-[#A3A3A3]"
                  )}
                  style={{
                    borderColor: active ? l.color : C.border,
                    background: active ? `${l.color}12` : "transparent",
                  }}
                >
                  <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold",
                    active ? "text-[#0A0E1A]" : "")} style={{ background: active ? l.color : C.surface }}>
                    {l.id}
                  </span>
                  <span className="hidden sm:inline">{l.title.split(":")[0]}</span>
                  <Icon className="h-3.5 w-3.5 sm:hidden" />
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={lesson.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {lessonIdx === 0 && <Lesson1 />}
            {lessonIdx === 1 && <Lesson2 />}
            {lessonIdx === 2 && <Lesson3 />}
          </motion.div>
        </AnimatePresence>

        {/* Footer nav */}
        <div className="mt-6 flex items-center justify-between border-t border-[#1F2937] pt-4">
          <button
            onClick={() => setLessonIdx((i) => Math.max(0, i - 1))}
            disabled={lessonIdx === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2937] bg-[#0F1421] px-3 py-2 text-[12.5px] font-medium text-[#A3A3A3] transition-colors hover:border-[#06B6D4]/40 hover:text-[#E5E5E5] disabled:opacity-40 disabled:hover:border-[#1F2937] disabled:hover:text-[#A3A3A3]"
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </button>
          <div className="text-[11px] text-[#525252]">
            Lesson {lessonIdx + 1} of {LESSONS.length}
          </div>
          <button
            onClick={() => setLessonIdx((i) => Math.min(LESSONS.length - 1, i + 1))}
            disabled={lessonIdx === LESSONS.length - 1}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#06B6D4]/40 bg-[#06B6D4]/10 px-3 py-2 text-[12.5px] font-semibold text-[#06B6D4] transition-colors hover:bg-[#06B6D4]/20 disabled:opacity-40 disabled:hover:bg-[#06B6D4]/10"
          >
            Next <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * LESSON 1 — Anatomy of a CV
 * ────────────────────────────────────────────────────────────────────────── */
function Lesson1() {
  const lesson = LESSONS[0];
  const { data, loading, error, run } = useSim();

  useEffect(() => {
    run({ scanRate: 100, kcat: 0, alpha: 0.5, solver: "rk4", nPoints: 200, nElectrons: 1 });
  }, [run]);

  // Build annotations from peak data once data arrives
  const annotations: CvAnnotation[] = [];
  if (data) {
    const pd = data.peakData;
    if (typeof pd.Epc === "number" && Number.isFinite(pd.ipc)) {
      annotations.push({
        x: pd.Epc,
        y: pd.ipc,
        label: `Cathodic peak\nE_pc=${pd.Epc.toFixed(0)} mV`,
        color: C.primary,
        dir: "down",
      });
    }
    if (typeof pd.Epa === "number" && pd.ipa != null && Number.isFinite(pd.ipa)) {
      annotations.push({
        x: pd.Epa,
        y: pd.ipa,
        label: `Anodic peak\nE_pa=${pd.Epa.toFixed(0)} mV`,
        color: C.secondary,
        dir: "up",
      });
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
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      {/* Chart */}
      <div>
        <CvChart
          data={data?.curveData ?? []}
          annotations={annotations}
          loading={loading && !data}
          height={360}
          caption="Reversible E mechanism · scanRate=100 mV/s · k_cat=0"
        />
        {error && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[11.5px] text-[#EF4444]">
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
          </div>
        )}
      </div>

      {/* Theory */}
      <div className="rounded-xl border border-[#1F2937] bg-[#0F1421] p-5">
        <div className="flex items-center gap-2 mb-2">
          <lesson.icon className="h-4 w-4" style={{ color: lesson.color }} />
          <h2 className="text-[15px] font-semibold text-[#E5E5E5]">{lesson.title}</h2>
        </div>
        <p className="text-[12.5px] leading-relaxed text-[#A3A3A3] mb-3">{lesson.description}</p>
        <div className="space-y-2">
          {lesson.theory.map((t, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1 inline-block h-1 w-1 shrink-0 rounded-full" style={{ background: lesson.color }} />
              <p className="text-[12px] leading-relaxed text-[#737373]">{t}</p>
            </div>
          ))}
        </div>

        {data && (
          <div className="mt-4 grid grid-cols-3 gap-2">
            <Stat label="i_pc (µA)" value={typeof data.peakData.ipc === "number" ? data.peakData.ipc.toFixed(2) : "—"} color={C.primary} />
            <Stat label="i_pa (µA)" value={typeof data.peakData.ipa === "number" ? data.peakData.ipa.toFixed(2) : "—"} color={C.secondary} />
            <Stat label="ΔE_p (mV)" value={typeof data.peakData.deltaEp === "number" ? data.peakData.deltaEp.toFixed(1) : "—"} color={C.warning} />
          </div>
        )}

        <div className="mt-4 rounded-lg border border-[#06B6D4]/20 bg-[#06B6D4]/5 p-3">
          <div className="flex items-start gap-2">
            <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#06B6D4]" />
            <p className="text-[11px] leading-relaxed text-[#A3A3A3]">
              For a 1-electron reversible system at 25 °C, the theoretical ΔE_p is 59 mV.
              Compare it to the measured value above to assess reversibility.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * LESSON 2 — Scan Rate Effect (Randles-Ševčík)
 * ────────────────────────────────────────────────────────────────────────── */
function Lesson2() {
  const lesson = LESSONS[1];
  const { data, loading, error, run } = useSim();
  const [scanRate, setScanRate] = useState(100);

  // Debounced fetch
  useEffect(() => {
    const t = setTimeout(() => {
      run({ scanRate, kcat: 0, alpha: 0.5, solver: "rk4", nPoints: 200, nElectrons: 1 });
    }, 250);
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

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <CvChart
          data={data?.curveData ?? []}
          loading={loading && !data}
          height={360}
          caption={`scanRate = ${scanRate} mV/s · k_cat = 0`}
        />
        {error && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[11.5px] text-[#EF4444]">
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <div className="mt-3 rounded-xl border border-[#1F2937] bg-[#0F1421] p-4">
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
              value={ipMeasured != null ? `${ipMeasured.toFixed(2)} µA` : "—"}
              color={C.primary}
            />
            <Stat
              label="Randles-Ševčík i_p"
              value={`${ipTheo.toFixed(2)} µA`}
              color={C.ref}
            />
            <Stat
              label="i_p / √v (measured)"
              value={ratio != null ? ratio.toFixed(3) : "—"}
              color={C.textSec}
            />
            <Stat
              label="i_p / √v (theory)"
              value={theoRatio.toFixed(3)}
              color={C.textSec}
            />
          </div>
          {ipMeasured != null && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#10B981]/20 bg-[#10B981]/5 p-2.5">
              <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#10B981]" />
              <p className="text-[11px] leading-relaxed text-[#A3A3A3]">
                {Math.abs(ipMeasured - ipTheo) / ipTheo < 0.1
                  ? "Excellent agreement (<10% deviation): the system is reversible at this scan rate."
                  : "Deviation > 10%: a kinetic or catalytic contribution is starting to appear. The Randles-Ševčík assumption breaks down."}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#1F2937] bg-[#0F1421] p-5">
        <div className="flex items-center gap-2 mb-2">
          <lesson.icon className="h-4 w-4" style={{ color: lesson.color }} />
          <h2 className="text-[15px] font-semibold text-[#E5E5E5]">{lesson.title}</h2>
        </div>
        <p className="text-[12.5px] leading-relaxed text-[#A3A3A3] mb-3">{lesson.description}</p>
        <div className="space-y-2">
          {lesson.theory.map((t, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1 inline-block h-1 w-1 shrink-0 rounded-full" style={{ background: lesson.color }} />
              <p className="text-[12px] leading-relaxed text-[#737373]">{t}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#525252] mb-1">
            Try this
          </div>
          <ul className="space-y-1.5 text-[11.5px] text-[#A3A3A3]">
            <li className="flex items-start gap-1.5"><span className="text-[#06B6D4]">→</span> Set scan rate to 10 mV/s. Note i_pc.</li>
            <li className="flex items-start gap-1.5"><span className="text-[#06B6D4]">→</span> Increase to 250 mV/s. i_pc should ~√(25) = 5× larger.</li>
            <li className="flex items-start gap-1.5"><span className="text-[#06B6D4]">→</span> Verify i_p / √v stays constant — that's reversibility.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * LESSON 3 — Lambda Effect (reversible → catalytic transition)
 * ────────────────────────────────────────────────────────────────────────── */
function Lesson3() {
  const lesson = LESSONS[2];
  const { data, loading, error, run } = useSim();
  const [kcat, setKcat] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      run({ scanRate: 100, kcat, alpha: 0.5, solver: "rk4", nPoints: 200, nElectrons: 1 });
    }, 250);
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

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <CvChart
          data={data?.curveData ?? []}
          refData={data?.curveData.map((d) => ({ potential: d.potential, current: d.currentRef })) ?? []}
          loading={loading && !data}
          height={360}
          caption={`k_cat = ${kcat} s⁻¹ · scanRate = 100 mV/s`}
        />
        {error && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[11.5px] text-[#EF4444]">
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <div className="mt-3 rounded-xl border border-[#1F2937] bg-[#0F1421] p-4">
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
              value={lambda != null ? lambda.toFixed(3) : "—"}
              color={isCat ? C.warning : C.primary}
            />
            <Stat
              label="λ (predicted)"
              value={lambdaPredicted.toFixed(3)}
              color={C.textSec}
            />
            <Stat
              label="Regime"
              value={regime ?? "—"}
              color={isCat ? C.warning : C.ref}
            />
            <Stat
              label="i_pc (µA)"
              value={typeof data?.peakData.ipc === "number" ? data.peakData.ipc.toFixed(2) : "—"}
              color={C.textSec}
            />
          </div>

          {/* Regime indicator bar */}
          <div className="mt-3">
            <div className="relative h-2 rounded-full overflow-hidden" style={{ background: C.surface }}>
              <div
                className="absolute inset-y-0 left-0 transition-all duration-300"
                style={{
                  width: `${Math.min(100, (lambdaPredicted / 5) * 100)}%`,
                  background: `linear-gradient(90deg, ${C.ref} 0%, ${C.primary} 40%, ${C.warning} 100%)`,
                }}
              />
              {/* Threshold marker at λ=0.5 */}
              <div
                className="absolute inset-y-0 w-px bg-white/40"
                style={{ left: `${(0.5 / 5) * 100}%` }}
                title="λ = 0.5 (reversible → catalytic)"
              />
            </div>
            <div className="mt-1 flex justify-between text-[9.5px] text-[#525252]">
              <span>λ = 0 (reversible)</span>
              <span>λ = 0.5 (threshold)</span>
              <span>λ = 5+ (fully catalytic)</span>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#1F2937] bg-[#0F1421] p-5">
        <div className="flex items-center gap-2 mb-2">
          <lesson.icon className="h-4 w-4" style={{ color: lesson.color }} />
          <h2 className="text-[15px] font-semibold text-[#E5E5E5]">{lesson.title}</h2>
        </div>
        <p className="text-[12.5px] leading-relaxed text-[#A3A3A3] mb-3">{lesson.description}</p>
        <div className="space-y-2">
          {lesson.theory.map((t, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1 inline-block h-1 w-1 shrink-0 rounded-full" style={{ background: lesson.color }} />
              <p className="text-[12px] leading-relaxed text-[#737373]">{t}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#525252] mb-1.5">
            Observe the morphology
          </div>
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 inline-block h-3 w-3 rounded-sm" style={{ background: C.ref }} />
              <p className="text-[11px] text-[#A3A3A3]">
                <span className="font-semibold text-[#10B981]">k_cat = 0:</span> Classic duck shape. Equal cathodic & anodic peaks.
              </p>
            </div>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 inline-block h-3 w-3 rounded-sm" style={{ background: C.primary }} />
              <p className="text-[11px] text-[#A3A3A3]">
                <span className="font-semibold text-[#06B6D4]">k_cat ≈ 2–20:</span> Return peak shrinks. The catalytic step consumes the reduced species before it can be re-oxidised.
              </p>
            </div>
            <div className="flex items-start gap-2">
              <span className="mt-0.5 inline-block h-3 w-3 rounded-sm" style={{ background: C.warning }} />
              <p className="text-[11px] text-[#A3A3A3]">
                <span className="font-semibold text-[#F59E0B]">k_cat ≥ 50:</span> Full S-shape. The forward wave plateaus at the catalytic current; no return peak at all.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
