"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Sliders,
  Cpu,
  Activity,
  Gauge,
  Zap,
  TrendingUp,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { CvChart, CV_CHART_COLORS as C, type CvPoint } from "./cv-chart";
import type { SimulationRequest, SimulationResponse, SolverId } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════════════════
 * Solver definitions — labels map to: Crank-Nicolson, EFD/RK4, FIRM-BDF, FIRM-Adam
 * ════════════════════════════════════════════════════════════════════════════ */
const SOLVERS: { id: SolverId; label: string; short: string; desc: string }[] = [
  { id: "newton", label: "Crank-Nicolson", short: "CN", desc: "Implicit · 200 nodes" },
  { id: "rk4", label: "EFD (RK4)", short: "EFD", desc: "Explicit · 200 nodes" },
  { id: "bdf", label: "FIRM (BDF)", short: "FIRM-BDF", desc: "Non-uniform sinh · 50 nodes" },
  { id: "adam", label: "FIRM (Adam)", short: "FIRM-Adam", desc: "Non-uniform · gamma=4" },
];

const DEFAULTS = {
  scanRate: 100,
  kcat: 50,
  nElectrons: 1 as 1 | 2 | 3,
  solver: "bdf" as SolverId,
};

/* ════════════════════════════════════════════════════════════════════════════
 * Parameter Explorer
 * ════════════════════════════════════════════════════════════════════════════ */
export function ParameterExplorer() {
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

  const run = useCallback(
    async (params: { scanRate: number; kcat: number; nElectrons: number; solver: SolverId }) => {
      const id = ++reqIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const body: SimulationRequest = {
          scanRate: params.scanRate,
          kcat: params.kcat,
          alpha: 0.5,
          solver: params.solver,
          nPoints: 200,
          nElectrons: params.nElectrons,
        };
        const resp = await fetch("/api/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scanRate: body.scanRate,
            kcat: body.kcat,
            alpha: body.alpha,
            solver: body.solver,
            nPoints: body.nPoints,
            nElectrons: body.nElectrons,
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
        }
      } catch (e) {
        if (id === reqIdRef.current) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (id === reqIdRef.current) setLoading(false);
      }
    },
    []
  );

  // Debounced fetch whenever any input changes (300ms)
  useEffect(() => {
    setIsStale(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      run({ scanRate, kcat, nElectrons, solver });
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [scanRate, kcat, nElectrons, solver, run]);

  // Initial run on mount
  useEffect(() => {
    run({ scanRate, kcat, nElectrons, solver });
  }, []);

  const reset = () => {
    setScanRate(DEFAULTS.scanRate);
    setKcat(DEFAULTS.kcat);
    setNElectrons(DEFAULTS.nElectrons);
    setSolver(DEFAULTS.solver);
  };

  // RefData: the reversible reference (currentRef from each point)
  const refData: CvPoint[] | undefined = data?.curveData?.length
    ? data.curveData.map((d) => ({ potential: d.potential, current: d.currentRef }))
    : undefined;

  // Readouts
  const lambda = data?.lambda ?? null;
  const regime = data?.regime ?? null;
  const isCat = regime === "catalytic";
  const ipc = typeof data?.peakData.ipc === "number" ? data.peakData.ipc : null;
  const ipa = typeof data?.peakData.ipa === "number" ? data.peakData.ipa : null;
  const deltaEp = typeof data?.peakData.deltaEp === "number" ? data.peakData.deltaEp : null;

  // FOWA deviation: only meaningful in catalytic regime
  const fowaDeviation =
    data?.validation?.mode === "fowa" && typeof data.validation.deviation === "number"
      ? data.validation.deviation
      : null;

  // Tafel slope + TOF (catalytic regime)
  const tafelSlope =
    data?.tafelSlope != null
      ? data.tafelSlope
      : data?.validation?.mode === "fowa" && "tafel_slope" in data.validation
      ? (data.validation as { tafel_slope?: number | null }).tafel_slope
      : null;
  const tof =
    data?.tof != null
      ? data.tof
      : data?.validation?.mode === "fowa" && "tof" in data.validation
      ? (data.validation as { tof?: number | null }).tof
      : null;

  return (
    <div className="min-h-screen px-4 py-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#1F2937] bg-[#0F1421] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
              <Sliders className="h-3 w-3" style={{ color: C.primary }} />
              Playground
            </div>
            <h1 className="text-[22px] font-bold text-[#E5E5E5]">Parameter Explorer</h1>
            <p className="mt-1 text-[13px] text-[#737373]">
              Live CV with full kinetic readout. Inputs are debounced 300 ms.
            </p>
          </div>
          <button
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2937] bg-[#0F1421] px-3 py-2 text-[12px] font-medium text-[#A3A3A3] transition-colors hover:border-[#06B6D4]/40 hover:text-[#E5E5E5]"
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
              caption={`${SOLVERS.find((s) => s.id === solver)?.label} · n=${nElectrons} e⁻`}
            />

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[11.5px] text-[#EF4444]">
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
              </div>
            )}

            {/* Readout grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <ReadoutCard
                icon={Activity}
                label="λ (dimensionless)"
                value={lambda != null ? lambda.toFixed(3) : "—"}
                color={isCat ? C.warning : C.primary}
                accent
              />
              <ReadoutCard
                icon={Gauge}
                label="Regime"
                value={regime ?? "—"}
                color={isCat ? C.warning : C.ref}
              />
              <ReadoutCard
                icon={Zap}
                label="i_pc (µA)"
                value={ipc != null ? ipc.toFixed(2) : "—"}
                color={C.primary}
              />
              <ReadoutCard
                icon={Zap}
                label="i_pa (µA)"
                value={ipa != null ? ipa.toFixed(2) : "—"}
                color={C.secondary}
              />
              <ReadoutCard
                icon={TrendingUp}
                label="ΔE_p (mV)"
                value={deltaEp != null ? deltaEp.toFixed(1) : "—"}
                color={C.textSec}
                hint={deltaEp != null ? (Math.abs(deltaEp - 59 / nElectrons) < 10 ? "reversible" : "kinetic") : undefined}
              />
              <ReadoutCard
                icon={Activity}
                label="FOWA deviation"
                value={fowaDeviation != null ? `${fowaDeviation.toFixed(1)}%` : "n/a"}
                color={fowaDeviation != null ? (fowaDeviation < 15 ? C.ref : C.warning) : C.textDim}
                hint={isCat ? undefined : "reversible regime"}
              />
              <ReadoutCard
                icon={TrendingUp}
                label="Tafel slope"
                value={tafelSlope != null ? `${tafelSlope.toFixed(1)} mV/dec` : "n/a"}
                color={tafelSlope != null ? C.secondary : C.textDim}
                hint={isCat ? undefined : "catalytic only"}
              />
              <ReadoutCard
                icon={Gauge}
                label="TOF (s⁻¹)"
                value={tof != null ? tof.toFixed(2) : "n/a"}
                color={tof != null ? C.warning : C.textDim}
                hint={isCat ? undefined : "catalytic only"}
              />
            </div>
          </div>

          {/* Right: controls */}
          <div className="space-y-4">
            {/* Sliders */}
            <div className="rounded-xl border border-[#1F2937] bg-[#0F1421] p-4">
              <div className="mb-1 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-[#06B6D4]" />
                <h2 className="text-[12.5px] font-semibold text-[#E5E5E5]">Parameters</h2>
                {isStale && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0.4, 1, 0.4] }}
                    transition={{ duration: 1, repeat: Infinity }}
                    className="ml-auto text-[9.5px] font-semibold uppercase tracking-wider text-[#F59E0B]"
                  >
                    updating…
                  </motion.span>
                )}
              </div>

              <LiquidSlider
                label="Scan rate"
                value={scanRate}
                min={1}
                max={1000}
                step={1}
                unit=" mV/s"
                onChange={setScanRate}
                color={C.primary}
              />
              <LiquidSlider
                label="k_cat"
                value={kcat}
                min={0}
                max={500}
                step={1}
                unit=" s⁻¹"
                onChange={setKcat}
                color={C.secondary}
              />

              {/* nElectrons dropdown */}
              <div className="py-2.5">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[12.5px] font-medium text-[#A3A3A3]">Electrons (n)</label>
                  <span className="text-[13px] font-semibold tabular-nums text-[#E5E5E5]">{nElectrons} e⁻</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([1, 2, 3] as const).map((n) => (
                    <button
                      key={n}
                      onClick={() => setNElectrons(n)}
                      className={cn("rounded-lg border py-1.5 text-[12px] font-semibold transition-all")}
                      style={{
                        borderColor: nElectrons === n ? C.warning : C.border,
                        background: nElectrons === n ? `${C.warning}15` : "#0A0E1A",
                        color: nElectrons === n ? C.warning : C.textSec,
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Solver selector */}
            <div className="rounded-xl border border-[#1F2937] bg-[#0F1421] p-4">
              <div className="mb-2 flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-[#8B5CF6]" />
                <h2 className="text-[12.5px] font-semibold text-[#E5E5E5]">Solver</h2>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SOLVERS.map((s) => {
                  const active = solver === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => setSolver(s.id)}
                      className="rounded-lg border px-2.5 py-2 text-left transition-all"
                      style={{
                        borderColor: active ? C.secondary : C.border,
                        background: active ? `${C.secondary}12` : "#0A0E1A",
                        boxShadow: active ? `0 0 0 1px ${C.secondary}, 0 4px 12px ${C.secondary}22` : undefined,
                      }}
                    >
                      <div className="text-[12px] font-semibold" style={{ color: active ? C.secondary : C.text }}>
                        {s.short}
                      </div>
                      <div className="text-[10px] text-[#525252] mt-0.5">{s.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live summary */}
            {data && (
              <div className="rounded-xl border border-[#1F2937] bg-[#0F1421] p-4">
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#525252]">
                  Live summary
                </div>
                <div className="space-y-1.5 text-[11.5px]">
                  <SummaryRow label="Engine" value={data.engineVersion ?? "v2"} />
                  <SummaryRow label="Compute time" value={`${data.performance.computeTime.toFixed(1)} ms`} />
                  <SummaryRow label="Iterations" value={`${data.performance.iterations}`} />
                  <SummaryRow label="Convergence" value={`${(data.performance.convergence * 100).toFixed(2)}%`} />
                  <SummaryRow label="Solver accuracy" value={`${(data.performance.accuracy * 100).toFixed(2)}%`} />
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
function LiquidSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  color = C.primary,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
  color?: string;
}) {
  const fillPct = ((value - min) / (max - min)) * 100;
  return (
    <div className="py-2.5">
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
        className="w-full h-1.5 cursor-pointer appearance-none rounded-full focus:outline-none"
        style={{
          background: `linear-gradient(90deg, ${color} ${fillPct}%, ${C.border} ${fillPct}%)`,
          accentColor: color,
        }}
      />
      <div className="mt-1 flex items-center justify-between text-[10px] text-[#525252]">
        <span>{min}{unit}</span>
        <span>{max}{unit}</span>
      </div>
    </div>
  );
}

function ReadoutCard({
  icon: Icon,
  label,
  value,
  color,
  accent,
  hint,
}: {
  icon: typeof Activity;
  label: string;
  value: React.ReactNode;
  color?: string;
  accent?: boolean;
  hint?: string;
}) {
  return (
    <div
      className="rounded-lg border p-2.5"
      style={{
        borderColor: accent ? `${color}40` : C.border,
        background: accent ? `${color}08` : "#0F1421",
      }}
    >
      <div className="flex items-center gap-1.5">
        <Icon className="h-3 w-3" style={{ color: color ?? C.textSec }} />
        <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#525252]">{label}</span>
      </div>
      <div className="mt-1 text-[14px] font-bold tabular-nums" style={{ color: color ?? C.text }}>
        {value}
      </div>
      {hint && <div className="mt-0.5 text-[9.5px] text-[#525252]">{hint}</div>}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[#737373]">{label}</span>
      <span className="font-semibold tabular-nums text-[#E5E5E5]">{value}</span>
    </div>
  );
}
