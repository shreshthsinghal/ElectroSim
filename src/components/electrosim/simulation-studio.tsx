"use client";

import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Loader2,
  Zap,
  Info,
  AlertTriangle,
  TrendingUp,
  Activity,
  Gauge,
  Cpu,
  Clock,
  FlaskConical,
  Lock,
  HelpCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
} from "recharts";
import { useElectrosimStore } from "@/lib/store";
import { runSimulation } from "@/lib/api";
import type { SimulationResponse, SolverId, Validation } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";

const SOLVERS: { id: SolverId; label: string; desc: string }[] = [
  { id: "bdf", label: "FIRM (BDF)", desc: "Non-uniform sinh grid · 50 nodes" },
  { id: "newton", label: "Crank-Nicolson", desc: "Implicit · 200 nodes" },
  { id: "rk4", label: "EFD (RK4)", desc: "Explicit · 200 nodes" },
  { id: "adam", label: "FIRM (Adam)", desc: "Non-uniform · gamma=4" },
];

export function SimulationStudio() {
  const { simRequest, setSimRequest, simResult, setSimResult, simLoading, setSimLoading, simError, setSimError } = useElectrosimStore();

  const run = useCallback(async () => {
    setSimLoading(true);
    setSimError(null);
    try {
      const res = await runSimulation(simRequest);
      setSimResult(res);
    } catch (e) {
      setSimError(e instanceof Error ? e.message : String(e));
    } finally {
      setSimLoading(false);
    }
  }, [simRequest, setSimResult, setSimLoading, setSimError]);

  // Auto-run once on mount so the studio isn't empty.
  useEffect(() => {
    if (!simResult && !simLoading) run();
    // run is a useCallback that depends on simRequest; we intentionally only
    // run once on mount, so we disable the exhaustive-deps check.
  }, []);

  const validation = simResult?.validation;
  const isFowa = validation?.mode === "fowa";

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk)" }}>
            Simulation Studio
          </h1>
          <p className="mt-1 text-[14px] text-[#475569]">
            Run EC′ cyclic voltammetry simulations. The validator auto-switches between Randles-Ševčík (reversible) and FOWA self-consistency (catalytic) based on whether the forward wave returns to baseline.
          </p>
        </div>
        <button
          onClick={run}
          disabled={simLoading}
          className="btn-shimmer group relative inline-flex items-center gap-2 rounded-xl bg-[#0891A8] px-5 py-2.5 text-[14px] font-semibold text-white shadow-elev-md hover:bg-[#0B7E92] hover:-translate-y-0.5 transition-all overflow-hidden disabled:opacity-60 disabled:hover:translate-y-0"
        >
          {simLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-white" />}
          {simLoading ? "Simulating…" : "Run Simulation"}
        </button>
      </div>

      {/* 3-panel layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* ── LEFT: Parameter controls ──────────────────────────────────── */}
        <div className="lg:col-span-3 space-y-5">
          <Panel title="Scan Parameters" icon={<Gauge className="h-4 w-4" />}>
            <Slider
              label="Scan Rate"
              unit="mV/s"
              value={simRequest.scanRate}
              min={10}
              max={1000}
              step={10}
              onChange={(v) => setSimRequest({ scanRate: v })}
              hint="Potential sweep speed"
            />
            <Slider
              label="k_cat"
              unit="s⁻¹"
              value={simRequest.kcat}
              min={0}
              max={500}
              step={1}
              onChange={(v) => setSimRequest({ kcat: v })}
              hint="Catalytic rate constant"
            />

            {/* Bug 4: Transfer Coefficient slider DISABLED */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-1.5">
                <label className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#475569]">
                  <Lock className="h-3 w-3 text-[#94A3B8]" />
                  Transfer Coefficient (α)
                </label>
                <span className="font-mono text-[13px] font-semibold text-[#94A3B8] tabular-nums">
                  {simRequest.alpha.toFixed(2)}
                </span>
              </div>
              <div className="relative">
                <input
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  value={simRequest.alpha}
                  onChange={() => {}}
                  disabled
                  className="w-full h-2 rounded-full appearance-none cursor-not-allowed bg-[#E2E8F0] accent-[#94A3B8] opacity-60"
                />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span className="text-[9px] font-semibold uppercase tracking-wider text-[#94A3B8] bg-white/80 px-1.5 py-0.5 rounded">disabled</span>
                </div>
              </div>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-[#94A3B8] flex items-start gap-1">
                <Info className="h-3 w-3 mt-0.5 shrink-0" />
                Assumes reversible (Nernstian) electron transfer — k⁰ → ∞. Quasi-reversible kinetics coming in a future release.
              </p>
            </div>
          </Panel>

          <Panel title="Solver" icon={<Cpu className="h-4 w-4" />}>
            <div className="space-y-2">
              {SOLVERS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSimRequest({ solver: s.id })}
                  className={cn(
                    "w-full text-left rounded-lg border px-3 py-2.5 transition-all",
                    simRequest.solver === s.id
                      ? "border-[#0891A8] bg-[#EFF8FA] shadow-elev-sm"
                      : "border-[#E2E8F0] bg-white hover:border-[#0891A8]/40 hover:bg-[#F7F9FC]"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[#0F172A]">{s.label}</span>
                    {simRequest.solver === s.id && <span className="h-2 w-2 rounded-full bg-[#0891A8]" />}
                  </div>
                  <div className="text-[11px] text-[#94A3B8] mt-0.5">{s.desc}</div>
                </button>
              ))}
            </div>
          </Panel>
        </div>

        {/* ── CENTER: CV chart ───────────────────────────────────────────── */}
        <div className="lg:col-span-6">
          <Panel title="Cyclic Voltammogram" icon={<Activity className="h-4 w-4" />} noPad>
            <div className="h-[420px] sm:h-[460px] p-3">
              {simLoading && !simResult ? (
                <div className="h-full flex flex-col items-center justify-center gap-3">
                  <div className="flex items-end gap-1 h-10">
                    {[0.4, 0.7, 1, 0.7, 0.4].map((h, i) => (
                      <span key={i} className="w-1.5 rounded-full bg-[#0891A8] animate-waveform" style={{ height: `${h * 100}%`, animationDelay: `${i * 0.12}s` }} />
                    ))}
                  </div>
                  <span className="text-[12px] text-[#94A3B8] font-mono">solving diffusion equations…</span>
                </div>
              ) : simResult ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={simResult.curveData} margin={{ top: 10, right: 16, bottom: 28, left: 8 }}>
                    <CartesianGrid stroke="#F1F5F9" strokeDasharray="3 3" />
                    <XAxis dataKey="potential" type="number" domain={["dataMin", "dataMax"]} tick={{ fill: "#475569", fontSize: 11, fontFamily: "ui-monospace, monospace" }} tickFormatter={(v) => `${Math.round(v)}`} label={{ value: "Potential (mV vs Ag/AgCl)", position: "bottom", offset: 14, fill: "#475569", fontSize: 11 }} />
                    <YAxis tick={{ fill: "#475569", fontSize: 11, fontFamily: "ui-monospace, monospace" }} tickFormatter={(v) => `${v}`} label={{ value: "Current (µA)", angle: -90, position: "insideLeft", offset: 16, fill: "#475569", fontSize: 11, style: { textAnchor: "middle" } }} />
                    <Tooltip
                      contentStyle={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 10, boxShadow: "0 4px 12px rgba(15,23,42,0.08)", fontSize: 12, fontFamily: "ui-monospace, monospace" }}
                      labelStyle={{ color: "#475569" }}
                      formatter={(value: number, name: string) => {
                        const label = name === "current" ? "Simulated" : "Reference (λ=0)";
                        return [`${Number(value).toFixed(2)} µA`, label];
                      }}
                      labelFormatter={(v) => `E = ${Number(v).toFixed(1)} mV`}
                    />
                    <ReferenceLine y={0} stroke="#CBD5E1" strokeDasharray="4 4" />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} formatter={(v) => v === "current" ? "Simulated" : "Reference (λ=0)"} />
                    <Line type="monotone" dataKey="currentRef" stroke="#94D9E0" strokeWidth={1.5} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="current" stroke="#0891A8" strokeWidth={2.5} dot={false} isAnimationActive={true} animationDuration={900} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-[13px] text-[#94A3B8]">No simulation yet — press “Run Simulation”.</div>
              )}
            </div>
            {simResult && (
              <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] border-t border-[#E2E8F0]">
                <Stat label="λ (dimensionless)" value={simResult.lambda.toFixed(3)} tone="cyan" />
                <Stat label="ψ peak" value={simResult.psiPeak.toFixed(4)} tone="teal" />
                <Stat label="Regime" value={simResult.regime === "catalytic" ? "Catalytic" : "Reversible"} tone={simResult.regime === "catalytic" ? "gold" : "teal"} />
              </div>
            )}
          </Panel>

          {simError && (
            <div className="mt-4 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/5 p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" />
              <div>
                <div className="text-[13px] font-semibold text-[#DC2626]">Simulation failed</div>
                <div className="text-[12px] text-[#475569] mt-0.5 font-mono">{simError}</div>
              </div>
            </div>
          )}
        </div>

        {/* ── RIGHT: Peak Analysis + Validation + Kinetics ──────────────── */}
        <div className="lg:col-span-3 space-y-5">
          {/* Peak Analysis card — conditional on validation.mode */}
          <Panel title="Peak Analysis" icon={<TrendingUp className="h-4 w-4" />}>
            {simResult ? (
              <PeakAnalysisBlock result={simResult} isFowa={!!isFowa} />
            ) : (
              <p className="text-[12px] text-[#94A3B8] py-2">Run a simulation to see peak data.</p>
            )}
          </Panel>

          {/* Validation card — conditional mode */}
          <Panel
            title={isFowa ? "Validation (FOWA Self-Consistency)" : "Validation (Randles-Ševčík)"}
            icon={<FlaskConical className="h-4 w-4" />}
          >
            {validation ? (
              <ValidationBlock validation={validation} />
            ) : (
              <p className="text-[12px] text-[#94A3B8] py-2">Run a simulation to see validation.</p>
            )}
          </Panel>

          {/* Kinetic Parameters — Bug 4: k_0 labelled "not yet used" */}
          {simResult && (
            <Panel title="Kinetic Parameters" icon={<Zap className="h-4 w-4" />}>
              <dl className="space-y-2">
                <ParamRow label="k_cat" value={`${simResult.kineticParams.kcat} s⁻¹`} />
                <ParamRow label="α" value={simResult.kineticParams.alpha.toFixed(2)} muted />
                <ParamRow label="k₀ (not yet used)" value={`${simResult.kineticParams.k0}`} muted />
                <ParamRow label="D" value={`${simResult.kineticParams.D.toExponential(2)} cm²/s`} />
              </dl>
            </Panel>
          )}

          {/* Performance */}
          {simResult && (
            <Panel title="Solver Performance" icon={<Clock className="h-4 w-4" />}>
              <dl className="space-y-2">
                <ParamRow label="Solver" value={String(simResult.performance.solver)} />
                <ParamRow label="Convergence" value={`${simResult.performance.convergence}%`} />
                <ParamRow label="Iterations" value={simResult.performance.iterations.toLocaleString()} />
                <ParamRow label="Compute time" value={`${simResult.performance.computeTime} ms`} />
              </dl>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Peak Analysis block: renders different rows per validation.mode ──────── */
function PeakAnalysisBlock({ result, isFowa }: { result: SimulationResponse; isFowa: boolean }) {
  const p = result.peakData;
  if (isFowa) {
    return (
      <div className="space-y-2.5">
        <div className="rounded-lg bg-[#C2780A]/8 border border-[#C2780A]/20 px-3 py-2 flex items-start gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-[#C2780A] shrink-0 mt-0.5" />
          <p className="text-[10.5px] leading-relaxed text-[#C2780A]">
            No return peak — fully catalytic regime. The forward wave plateaus before the scan reverses, so E_pa/ΔEp are boundary artifacts.
          </p>
        </div>
        <ParamRow label="Plateau current (I_pc)" value={`${p.ipc} µA`} />
        <ParamRow label="E_pc" value="N/A — plateau" muted />
        <ParamRow label="E_pa" value="N/A — plateau" muted />
        <ParamRow label="ΔE_p" value="N/A" muted />
        <ParamRow label="I_pa / I_pc" value="N/A" muted />
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      <ParamRow label="E_pc" value={`${p.Epc} mV`} />
      <ParamRow label="I_pc" value={`${p.ipc} µA`} />
      <ParamRow label="E_pa" value={`${p.Epa} mV`} />
      <ParamRow label="I_pa" value={p.ipa != null ? `${p.ipa} µA` : "—"} />
      <ParamRow label="ΔE_p" value={`${p.deltaEp} mV`} />
      <ParamRow label="I_pa / I_pc" value={String(p.ipRatio)} />
      {/* Bug 3 footnote */}
      <div className="mt-1 pt-2 border-t border-[#F1F5F9]">
        <p className="text-[10px] leading-relaxed text-[#94A3B8] flex items-start gap-1" title="I_pa and I_pc are measured from the zero-current axis. Baseline-corrected values (per Nicholson, 1966) may differ.">
          <HelpCircle className="h-3 w-3 mt-0.5 shrink-0" />
          I_pa and I_pc are measured from the zero-current axis. Baseline-corrected values (per Nicholson, 1966) may differ.
        </p>
      </div>
    </div>
  );
}

/* ── Validation block: randles_sevcik vs fowa layouts ─────────────────────── */
function ValidationBlock({ validation }: { validation: Validation }) {
  if (validation.mode === "fowa") {
    const dev = validation.deviation;
    const devTone = dev == null ? "muted" : dev < 10 ? "teal" : dev < 25 ? "gold" : "error";
    return (
      <div className="space-y-3">
        <div className="rounded-lg bg-[#7C3AED]/8 border border-[#7C3AED]/20 px-3 py-2">
          <p className="text-[10.5px] leading-relaxed text-[#7C3AED]">
            Forward wave doesn’t return to baseline → switched to <strong>FOWA</strong> (Foot of the Wave Analysis). λ is extracted from the sigmoid fit and compared to the input.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">λ Input</div>
            <div className="mt-1 font-mono text-[17px] font-semibold text-[#0F172A] tabular-nums">{validation.lambda_input.toFixed(4)}</div>
          </div>
          <div className="rounded-lg border border-[#7C3AED]/25 bg-[#7C3AED]/5 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7C3AED]">λ Extracted (FOWA)</div>
            <div className="mt-1 font-mono text-[17px] font-semibold text-[#7C3AED] tabular-nums">{validation.lambda_fowa != null ? validation.lambda_fowa.toFixed(4) : "—"}</div>
          </div>
        </div>
        <ParamRow label="ψ_cat (plateau)" value={validation.psi_cat != null ? validation.psi_cat.toFixed(4) : "—"} />
        <ParamRow label="Deviation" value={dev != null ? `${dev.toFixed(2)}%` : "—"} tone={devTone} />
      </div>
    );
  }
  // randles_sevcik
  const dev = validation.deviation;
  const devTone = dev < 10 ? "teal" : dev < 30 ? "gold" : "error";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">Predicted I_pa</div>
          <div className="mt-1 font-mono text-[15px] font-semibold text-[#0F172A] tabular-nums">{validation.predicted_ipa.toFixed(2)} µA</div>
        </div>
        <div className="rounded-lg border border-[#0891A8]/25 bg-[#0891A8]/5 p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#0891A8]">Measured I_pa</div>
          <div className="mt-1 font-mono text-[15px] font-semibold text-[#0891A8] tabular-nums">{validation.measured_ipa.toFixed(2)} µA</div>
        </div>
      </div>
      <ParamRow label="Deviation" value={`${dev.toFixed(2)}%`} tone={devTone} />
      <p className="text-[10px] leading-relaxed text-[#94A3B8] pt-1">
        Randles-Ševčík predicted vs measured anodic peak current. Small deviation (under 10%) indicates a near-reversible system.
      </p>
    </div>
  );
}

/* ── Small building blocks ─────────────────────────────────────────────────── */
function Panel({ title, icon, children, noPad }: { title: string; icon: React.ReactNode; children: React.ReactNode; noPad?: boolean }) {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-sm">
      <div className="flex items-center gap-2 px-4 sm:px-5 py-3 border-b border-[#E2E8F0]">
        <span className="text-[#0891A8]">{icon}</span>
        <h3 className="text-[13.5px] font-semibold text-[#0F172A]">{title}</h3>
      </div>
      <div className={noPad ? "" : "p-4 sm:p-5"}>{children}</div>
    </div>
  );
}

function Slider({ label, unit, value, min, max, step, onChange, hint }: { label: string; unit: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <div className="py-2">
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[12.5px] font-medium text-[#475569]">{label}</label>
        <span className="font-mono text-[13px] font-semibold text-[#0F172A] tabular-nums">{value} <span className="text-[10px] text-[#94A3B8] font-sans font-normal">{unit}</span></span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 rounded-full appearance-none cursor-pointer bg-[#EEF2F7] accent-[#0891A8]"
      />
      {hint && <p className="mt-1 text-[10.5px] text-[#94A3B8]">{hint}</p>}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "cyan" | "teal" | "gold" | "muted" }) {
  const color = tone === "cyan" ? "text-[#0891A8]" : tone === "teal" ? "text-[#0D9F7C]" : tone === "gold" ? "text-[#C2780A]" : "text-[#475569]";
  return (
    <div className="px-3 py-2.5">
      <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">{label}</div>
      <div className={cn("font-mono text-[13px] font-semibold tabular-nums mt-0.5", color)}>{value}</div>
    </div>
  );
}

function ParamRow({ label, value, tone, muted }: { label: string; value: string; tone?: "teal" | "gold" | "error" | "muted"; muted?: boolean }) {
  const color = tone === "teal" ? "text-[#0D9F7C]" : tone === "gold" ? "text-[#C2780A]" : tone === "error" ? "text-[#DC2626]" : tone === "muted" ? "text-[#94A3B8]" : muted ? "text-[#94A3B8]" : "text-[#0F172A]";
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className={cn("text-[12px]", muted ? "text-[#94A3B8]" : "text-[#475569]")}>{label}</dt>
      <dd className={cn("font-mono text-[12.5px] font-semibold tabular-nums text-right", color)}>{value}</dd>
    </div>
  );
}
