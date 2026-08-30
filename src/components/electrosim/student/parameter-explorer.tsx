"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sliders,
  Cpu,
  Activity,
  Gauge,
  Zap,
  TrendingUp,
  AlertCircle,
  RotateCcw,
  Info,
  Lightbulb,
} from "lucide-react";
import { CvChart, type CvPoint } from "./cv-chart";
import type { SimulationRequest, SimulationResponse, SolverId } from "@/lib/electrosim-types";
import { useElectrosimStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/* ══ Theme tokens ═════════════════════════════════════════════════════════ */
const T = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  accent: "var(--accent)",
  success: "#10B981",
  danger: "#EF4444",
  warning: "#F59E0B",
};

/* ══ Chart-only colors ════════════════════════════════════════════════════ */
const CHART_CATHODIC = "#10B981"; // i_pc
const CHART_ANODIC = "#EF4444";   // i_pa

/* ══ Solver definitions — role-aware ══════════════════════════════════════ */
const SOLVER_TECHNICAL: Record<SolverId, { label: string; desc: string }> = {
  bdf: { label: "FIRM (BDF)", desc: "Non-uniform sinh grid · 50 nodes" },
  newton: { label: "Crank-Nicolson", desc: "Implicit · 200 nodes" },
  rk4: { label: "EFD (RK4)", desc: "Explicit · 200 nodes" },
  adam: { label: "FIRM (Adam)", desc: "Non-uniform · gamma=4" },
};

const SOLVER_PLAIN: Record<SolverId, { label: string; desc: string }> = {
  bdf: { label: "Fast (recommended)", desc: "Best for most simulations" },
  newton: { label: "Classic method", desc: "Gold standard for accuracy" },
  rk4: { label: "Simple method", desc: "Fast but less stable" },
  adam: { label: "Fast (wider range)", desc: "Handles a wider parameter range" },
};

const SOLVER_ORDER: SolverId[] = ["bdf", "newton", "rk4", "adam"];

const DEFAULTS = {
  scanRate: 100,
  kcat: 50,
  nElectrons: 1 as 1 | 2 | 3,
  solver: "bdf" as SolverId,
};

/* ══ Glossary tooltips (reused from glossary data) ═══════════════════════ */
const GLOSSARY_TOOLTIPS: Record<string, string> = {
  "λ": "Dimensionless catalytic parameter — controls the reversible-to-catalytic transition. λ < 0.5: reversible, λ > 100: total catalysis.",
  "FOWA deviation": "How closely the extracted catalytic rate matches the input. Lower = better. Only meaningful in catalytic regime.",
  "Tafel slope": "Rate of potential change per decade of current (mV/decade). Lower = more efficient catalyst. Catalytic regime only.",
  "TOF": "Turnover frequency — catalytic events per second per catalyst molecule (s⁻¹). Catalytic regime only.",
  "i_pc": "Cathodic peak current — maximum current during the forward (reduction) scan.",
  "i_pa": "Anodic peak current — maximum current during the reverse (oxidation) scan.",
  "ΔE_p": "Peak separation — voltage difference between anodic and cathodic peaks. 59 mV = reversible.",
};

/* ══ InfoButton ══════════════════════════════════════════════════════════ */
function InfoButton({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
        onBlur={() => setOpen(false)}
        className="inline-flex items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)]"
        style={{ width: 16, height: 16 }}
        aria-label="More info"
      >
        <Info className="h-3 w-3" style={{ color: T.textMuted }} />
      </button>
      {open && (
        <span
          className="absolute top-full left-0 mt-1 z-20 rounded-lg px-3 py-2 text-[11px] leading-relaxed"
          style={{
            background: T.bg, border: `1px solid ${T.border}`, color: T.text,
            fontFamily: "system-ui, sans-serif", minWidth: 180, maxWidth: 260,
            boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
          }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {text}
        </span>
      )}
    </span>
  );
}

/* ══ Count-up hook ════════════════════════════════════════════════════════ */
function useCountUp(target: number | null, duration = 500): string {
  const [display, setDisplay] = useState<string>(target != null ? target.toFixed(2) : "—");
  const prevRef = useRef<number | null>(target);
  useEffect(() => {
    if (target == null) { queueMicrotask(() => { setDisplay("—"); prevRef.current = null; }); return; }
    if (target === prevRef.current) return;
    const start = prevRef.current ?? 0;
    const diff = target - start;
    let raf = 0;
    const startTime = performance.now();
    const step = (now: number) => {
      const p = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay((start + diff * eased).toFixed(2));
      if (p < 1) raf = requestAnimationFrame(step);
      else { setDisplay(target.toFixed(2)); prevRef.current = target; }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return display;
}

/* ══ Parameter Explorer ══════════════════════════════════════════════════ */
export function ParameterExplorer() {
  const role = useElectrosimStore((s) => s.role);
  const isResearcher = role === "researcher";
  const [showTechnical, setShowTechnical] = useState(isResearcher);

  const [scanRate, setScanRate] = useState(DEFAULTS.scanRate);
  const [kcat, setKcat] = useState(DEFAULTS.kcat);
  const [nElectrons, setNElectrons] = useState<1 | 2 | 3>(DEFAULTS.nElectrons);
  const [solver, setSolver] = useState<SolverId>(DEFAULTS.solver);

  const [data, setData] = useState<SimulationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isStale, setIsStale] = useState(false);

  const reqIdRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const usageCountRef = useRef(0);

  const run = useCallback(
    async (params: { scanRate: number; kcat: number; nElectrons: number; solver: SolverId }) => {
      const id = ++reqIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const resp = await fetch("/api/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scanRate: params.scanRate, kcat: params.kcat, alpha: 0.5,
            solver: params.solver, nPoints: 200, nElectrons: params.nElectrons,
          }),
          cache: "no-store",
        });
        if (!resp.ok) {
          const t = await resp.text().catch(() => "");
          throw new Error(`Simulation failed (${resp.status}): ${t.slice(0, 160)}`);
        }
        const json = (await resp.json()) as SimulationResponse;
        if (id === reqIdRef.current) {
          setData(json);
          setIsStale(false);
          // Track usage for badge (independent of Reset)
          usageCountRef.current++;
          try {
            const raw = localStorage.getItem("electrosim-progress-v1");
            const progress = raw ? JSON.parse(raw) : {};
            if ((progress.explorerUses || 0) < usageCountRef.current) {
              progress.explorerUses = usageCountRef.current;
              localStorage.setItem("electrosim-progress-v1", JSON.stringify(progress));
            }
          } catch { /* ignore */ }
        }
      } catch (e) {
        if (id === reqIdRef.current) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (id === reqIdRef.current) setLoading(false);
      }
    }, []
  );

  useEffect(() => {
    setIsStale(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      run({ scanRate, kcat, nElectrons, solver });
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [scanRate, kcat, nElectrons, solver, run]);

  useEffect(() => { run({ scanRate, kcat, nElectrons, solver }); }, []);

  const reset = () => {
    setScanRate(DEFAULTS.scanRate);
    setKcat(DEFAULTS.kcat);
    setNElectrons(DEFAULTS.nElectrons);
    setSolver(DEFAULTS.solver);
  };

  const refData: CvPoint[] | undefined = data?.curveData?.length
    ? data.curveData.map((d) => ({ potential: d.potential, current: d.currentRef }))
    : undefined;

  const lambda = data?.lambda ?? null;
  const regime = data?.regime ?? null;
  const isCat = regime === "catalytic";
  const ipc = typeof data?.peakData.ipc === "number" ? data.peakData.ipc : null;
  const ipa = typeof data?.peakData.ipa === "number" ? data.peakData.ipa : null;
  const deltaEp = typeof data?.peakData.deltaEp === "number" ? data.peakData.deltaEp : null;
  const fowaDeviation = data?.validation?.mode === "fowa" && typeof data.validation.deviation === "number" ? data.validation.deviation : null;
  const tafelSlope = data?.tafelSlope ?? (data?.validation?.mode === "fowa" && "tafel_slope" in (data.validation as any) ? (data.validation as any).tafel_slope : null);
  const tof = data?.tof ?? (data?.validation?.mode === "fowa" && "tof" in (data.validation as any) ? (data.validation as any).tof : null);

  const prefersReducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const solverLabel = (isResearcher || showTechnical ? SOLVER_TECHNICAL : SOLVER_PLAIN)[solver].label;

  return (
    <div className="min-h-screen px-4 py-6 lg:px-8 lg:py-8" style={{ background: T.bg, color: T.text, fontFamily: "system-ui, sans-serif" }}>
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ borderColor: T.border, background: T.surface, color: T.textSec }}>
              <Sliders className="h-3 w-3" style={{ color: T.accent }} />
              Playground
            </div>
            <h1 className="text-[22px] font-bold" style={{ color: T.text }}>Parameter Explorer</h1>
            <p className="mt-1 text-[13px]" style={{ color: T.textSec }}>
              Live CV — adjust the controls below and watch the results update.
            </p>
          </div>
          <button
            onClick={reset}
            title="Resets slider values to defaults only — your usage count and badges are unaffected."
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12px] font-medium transition-colors"
            style={{ borderColor: T.border, background: T.surface, color: T.textSec }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = T.accent; e.currentTarget.style.color = T.text; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.color = T.textSec; }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          {/* Left: chart + readout */}
          <div className="space-y-3">
            <CvChart
              data={data?.curveData ?? []}
              refData={refData}
              loading={loading && !data}
              height={420}
              caption={`Simulated · ${solverLabel} · n=${nElectrons} e⁻`}
            />

            {error && (
              <div className="flex items-start gap-2 rounded-lg border px-3 py-2 text-[11.5px]" style={{ borderColor: `${T.danger}40`, background: `${T.danger}10`, color: T.danger }}>
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
              </div>
            )}

            {/* Readout grid — canonical colors */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* λ — neutral (derived, not anodic/cathodic) */}
              <ReadoutCard label="λ" value={lambda != null ? lambda.toFixed(3) : "—"} tooltip={GLOSSARY_TOOLTIPS["λ"]} />
              {/* Regime — neutral */}
              <ReadoutCard label="Regime" value={regime ?? "—"} />
              {/* i_pc — chart-cathodic (green) */}
              <ReadoutCard label="i_pc (µA)" value={ipc != null ? ipc.toFixed(2) : "—"} color={CHART_CATHODIC} tooltip={GLOSSARY_TOOLTIPS["i_pc"]} />
              {/* i_pa — chart-anodic (red) */}
              <ReadoutCard label="i_pa (µA)" value={ipa != null ? ipa.toFixed(2) : "—"} color={CHART_ANODIC} tooltip={GLOSSARY_TOOLTIPS["i_pa"]} />
              {/* ΔE_p — neutral */}
              <ReadoutCard label="ΔE_p (mV)" value={deltaEp != null ? deltaEp.toFixed(1) : "—"} tooltip={GLOSSARY_TOOLTIPS["ΔE_p"]} />
              {/* FOWA deviation — neutral, catalytic only */}
              <ReadoutCard label="FOWA deviation" value={fowaDeviation != null ? `${fowaDeviation.toFixed(1)}%` : "n/a"} tooltip={GLOSSARY_TOOLTIPS["FOWA deviation"]} hint={isCat ? undefined : "catalytic only"} />
              {/* Tafel slope — neutral, catalytic only */}
              <ReadoutCard label="Tafel slope" value={tafelSlope != null ? `${tafelSlope.toFixed(1)} mV/dec` : "n/a"} tooltip={GLOSSARY_TOOLTIPS["Tafel slope"]} hint={isCat ? undefined : "catalytic only"} />
              {/* TOF — neutral, catalytic only */}
              <ReadoutCard label="TOF (s⁻¹)" value={tof != null ? tof.toFixed(2) : "n/a"} tooltip={GLOSSARY_TOOLTIPS["TOF"]} hint={isCat ? undefined : "catalytic only"} />
            </div>
          </div>

          {/* Right: controls */}
          <div className="space-y-4">
            {/* Sliders */}
            <div className="rounded-xl border p-4" style={{ borderColor: T.border, background: T.surface }}>
              <div className="mb-1 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5" style={{ color: T.accent }} />
                <h2 className="text-[12.5px] font-semibold" style={{ color: T.text }}>Parameters</h2>
                <AnimatePresence>
                  {isStale && (
                    <motion.span
                      initial={{ opacity: 0 }}
                      animate={{ opacity: [0.4, 1, 0.4] }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 1, repeat: Infinity }}
                      className="ml-auto text-[9.5px] font-semibold uppercase tracking-wider"
                      style={{ color: T.warning }}
                    >
                      updating…
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              {/* Scan rate slider — accent only */}
              <ExplorerSlider label="Scan rate" value={scanRate} min={1} max={1000} step={1} unit=" mV/s" onChange={setScanRate} />
              {/* k_cat slider — accent only */}
              <ExplorerSlider label="k_cat" value={kcat} min={0} max={500} step={1} unit=" s⁻¹" onChange={setKcat} />

              {/* nElectrons — accent only */}
              <div className="py-2.5">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[12.5px] font-medium" style={{ color: T.textSec }}>Electrons (n)</label>
                  <span className="text-[13px] font-semibold tabular-nums" style={{ color: T.text }}>{nElectrons} e⁻</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([1, 2, 3] as const).map((n) => (
                    <button
                      key={n}
                      onClick={() => setNElectrons(n)}
                      className="rounded-lg border py-1.5 text-[12px] font-semibold transition-all"
                      style={{
                        borderColor: nElectrons === n ? T.accent : T.border,
                        background: nElectrons === n ? "color-mix(in srgb, var(--accent) 8%, transparent)" : T.bg,
                        color: nElectrons === n ? T.accent : T.textSec,
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Solver selector — role-aware, plain border (no glow) */}
            <div className="rounded-xl border p-4" style={{ borderColor: T.border, background: T.surface }}>
              <div className="mb-2 flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5" style={{ color: T.accent }} />
                <h2 className="text-[12.5px] font-semibold" style={{ color: T.text }}>Solver</h2>
                {!isResearcher && (
                  <button
                    onClick={() => setShowTechnical(!showTechnical)}
                    className="ml-auto text-[10px] font-medium transition-colors hover:opacity-70"
                    style={{ color: T.accent }}
                  >
                    {showTechnical ? "Hide" : "Show"} technical details
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SOLVER_ORDER.map((sid) => {
                  const labels = (isResearcher || showTechnical ? SOLVER_TECHNICAL : SOLVER_PLAIN)[sid];
                  const active = solver === sid;
                  return (
                    <button
                      key={sid}
                      onClick={() => setSolver(sid)}
                      className="rounded-lg border px-2.5 py-2 text-left transition-all"
                      style={{
                        borderColor: active ? T.accent : T.border,
                        background: active ? "color-mix(in srgb, var(--accent) 6%, transparent)" : T.bg,
                      }}
                    >
                      <div className="text-[12px] font-semibold" style={{ color: active ? T.accent : T.text }}>
                        {labels.label}
                      </div>
                      <div className="text-[10px] mt-0.5" style={{ color: T.textMuted }}>{labels.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live summary */}
            {data && (
              <div className="rounded-xl border p-4" style={{ borderColor: T.border, background: T.surface }}>
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider" style={{ color: T.textMuted }}>
                  Live summary
                </div>
                <div className="space-y-1.5 text-[11.5px]">
                  <SummaryRow label="Engine" value={data.engineVersion ?? "v2"} />
                  <SummaryRow label="Compute time" value={`${data.performance.computeTime.toFixed(1)} ms`} />
                  <SummaryRow label="Iterations" value={`${data.performance.iterations}`} />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Sub-components
 * ────────────────────────────────────────────────────────────────────────── */

function ExplorerSlider({
  label, value, min, max, step, unit, onChange,
}: {
  label: string; value: number; min: number; max: number; step: number;
  unit?: string; onChange: (v: number) => void;
}) {
  const fillPct = ((value - min) / (max - min)) * 100;
  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[12.5px] font-medium" style={{ color: T.textSec }}>{label}</label>
        <span className="text-[13px] font-semibold tabular-nums" style={{ color: T.text }}>
          {value}{unit && <span className="ml-0.5 text-[10.5px]" style={{ color: T.textMuted }}>{unit}</span>}
        </span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 cursor-pointer appearance-none rounded-full focus:outline-none focus:ring-2 focus:ring-offset-1"
        style={{
          background: `linear-gradient(90deg, var(--accent) ${fillPct}%, var(--border) ${fillPct}%)`,
          accentColor: "var(--accent)",
        }}
      />
      <div className="mt-1 flex items-center justify-between text-[10px]" style={{ color: T.textMuted }}>
        <span>{min}{unit}</span>
        <span>{max}{unit}</span>
      </div>
    </div>
  );
}

function ReadoutCard({
  label, value, color, tooltip, hint,
}: {
  label: string; value: React.ReactNode; color?: string; tooltip?: string; hint?: string;
}) {
  return (
    <div className="rounded-lg border p-2.5" style={{ borderColor: T.border, background: T.surface }}>
      <div className="flex items-center gap-1.5">
        <span className="text-[9.5px] font-semibold uppercase tracking-wider" style={{ color: T.textMuted }}>
          {label}
        </span>
        {tooltip && <InfoButton text={tooltip} />}
      </div>
      <div className="mt-1 text-[14px] font-bold tabular-nums" style={{ color: color ?? T.text }}>
        {value}
      </div>
      {hint && <div className="mt-0.5 text-[9.5px]" style={{ color: T.textMuted }}>{hint}</div>}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span style={{ color: T.textSec }}>{label}</span>
      <span className="font-semibold tabular-nums" style={{ color: T.text }}>{value}</span>
    </div>
  );
}
