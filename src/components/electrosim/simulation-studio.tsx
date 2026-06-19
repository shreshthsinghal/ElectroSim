"use client";

import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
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
  Download,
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

const SOLVERS: { id: SolverId; label: string; desc: string; color: string }[] = [
  { id: "bdf", label: "FIRM (BDF)", desc: "Non-uniform sinh grid · 50 nodes", color: "#22D3EE" },
  { id: "newton", label: "Crank-Nicolson", desc: "Implicit · 200 nodes", color: "#00FF94" },
  { id: "rk4", label: "EFD (RK4)", desc: "Explicit · 200 nodes", color: "#A78BFA" },
  { id: "adam", label: "FIRM (Adam)", desc: "Non-uniform · gamma=4", color: "#FBBF24" },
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

  useEffect(() => {
    if (!simResult && !simLoading) run();
    // run is a useCallback; intentionally only run once on mount.
  }, []);

  const validation = simResult?.validation;
  const isFowa = validation?.mode === "fowa";

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full glass px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#22D3EE] mb-3">
            <Activity className="h-3.5 w-3.5" />Lab Console
          </div>
          <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#F0F6FC]" style={{ fontFamily: "var(--font-space-grotesk)" }}>
            Simulation Studio
          </h1>
          <p className="mt-1 text-[14px] text-[#94A3B8]">
            Run EC′ cyclic voltammetry simulations. The validator auto-switches between Randles-Ševčík (reversible) and FOWA self-consistency (catalytic).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={run} disabled={simLoading} className="btn-shimmer btn-neon group relative inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#22D3EE] to-[#06B6D4] px-5 py-2.5 text-[14px] font-semibold text-[#05070D] hover:from-[#67E8F9] hover:to-[#22D3EE] transition-all overflow-hidden disabled:opacity-60 disabled:hover:translate-y-0">
            {simLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-[#05070D]" />}
            {simLoading ? "Simulating…" : "Run Simulation"}
          </button>
          {simResult && (
            <button
              onClick={() => {
                const svg = document.querySelector(".recharts-surface") as SVGElement;
                if (!svg) return;
                const svgData = new XMLSerializer().serializeToString(svg);
                const canvas = document.createElement("canvas");
                const rect = svg.getBoundingClientRect();
                canvas.width = rect.width * 2;
                canvas.height = rect.height * 2;
                const ctx = canvas.getContext("2d");
                if (!ctx) return;
                ctx.fillStyle = "#0A0E1A";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                const img = new Image();
                img.onload = () => {
                  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                  const a = document.createElement("a");
                  a.href = canvas.toDataURL("image/png");
                  a.download = `electrosim_cv_kcat${simResult.kineticParams.kcat}_${simResult.performance.solver}.png`;
                  a.click();
                };
                img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F2937] bg-[#0F1421] px-4 py-2.5 text-[13px] font-semibold text-[#94A3B8] hover:text-[#F0F6FC] hover:border-[#22D3EE]/40 transition-all"
            >
              <Download className="h-4 w-4" /> Export PNG
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT: controls */}
        <div className="lg:col-span-3 space-y-5">
          <Panel title="Scan Parameters" icon={<Gauge className="h-4 w-4" />} color="#22D3EE">
            <Slider label="Scan Rate" unit="mV/s" value={simRequest.scanRate} min={10} max={1000} step={10} onChange={(v) => setSimRequest({ scanRate: v })} hint="Potential sweep speed" color="#22D3EE" />
            <Slider label="k_cat" unit="s⁻¹" value={simRequest.kcat} min={0} max={500} step={1} onChange={(v) => setSimRequest({ kcat: v })} hint="Catalytic rate constant" color="#00FF94" />

            {/* Bug 4: α disabled */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-1.5">
                <label className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#94A3B8]"><Lock className="h-3 w-3 text-[#64748B]" />Transfer Coefficient (α)</label>
                <span className="readout text-[13px] font-semibold text-[#64748B] tabular-nums">{simRequest.alpha.toFixed(2)}</span>
              </div>
              <div className="relative">
                <input type="range" min={0.1} max={0.9} step={0.05} value={simRequest.alpha} onChange={() => {}} disabled className="w-full h-2 rounded-full appearance-none cursor-not-allowed bg-[#1F2937] opacity-60" />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none"><span className="text-[9px] font-semibold uppercase tracking-wider text-[#64748B] bg-[#0A0E1A]/80 px-1.5 py-0.5 rounded">disabled</span></div>
              </div>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-[#64748B] flex items-start gap-1"><Info className="h-3 w-3 mt-0.5 shrink-0" />Assumes reversible (Nernstian) electron transfer.<br />Quasi-reversible kinetics coming in v0.2.</p>
            </div>
          </Panel>

          <Panel title="Solver" icon={<Cpu className="h-4 w-4" />} color="#A78BFA">
            <div className="space-y-2">
              {SOLVERS.map((s) => (
                <button key={s.id} onClick={() => setSimRequest({ solver: s.id })} className={cn("w-full text-left rounded-lg border px-3 py-2.5 transition-all", simRequest.solver === s.id ? "bg-[#0F1421] shadow-lg" : "border-[#1F2937] bg-[#0A0E1A]/60 hover:bg-[#0F1421]")} style={simRequest.solver === s.id ? { borderColor: s.color, boxShadow: `0 0 16px ${s.color}30, inset 0 0 16px ${s.color}10` } : undefined}>
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[#F0F6FC]">{s.label}</span>
                    {simRequest.solver === s.id && <span className="h-2 w-2 rounded-full animate-glow-pulse" style={{ backgroundColor: s.color, color: s.color }} />}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5 readout">{s.desc}</div>
                </button>
              ))}
            </div>
          </Panel>
        </div>

        {/* CENTER: chart */}
        <div className="lg:col-span-6">
          <Panel title="Cyclic Voltammogram" icon={<Activity className="h-4 w-4" />} color="#22D3EE" noPad>
            <div className="h-[420px] sm:h-[460px] p-3 relative scanlines">
              {simLoading && !simResult ? (
                <div className="h-full flex flex-col items-center justify-center gap-3">
                  <div className="flex items-end gap-1 h-10">{[0.4, 0.7, 1, 0.7, 0.4].map((h, i) => <span key={i} className="w-1.5 rounded-full bg-[#22D3EE] animate-waveform" style={{ height: `${h * 100}%`, animationDelay: `${i * 0.12}s`, boxShadow: "0 0 8px #22D3EE" }} />)}</div>
                  <span className="text-[12px] text-[#64748B] readout">solving diffusion equations…</span>
                </div>
              ) : simResult ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={simResult.curveData} margin={{ top: 10, right: 16, bottom: 28, left: 8 }}>
                    <CartesianGrid stroke="#0F1421" strokeDasharray="3 3" />
                    <XAxis dataKey="potential" type="number" domain={["dataMin", "dataMax"]} tick={{ fill: "#64748B", fontSize: 11, fontFamily: "ui-monospace, monospace" }} tickFormatter={(v) => `${Math.round(v)}`} label={{ value: "Potential (mV vs Ag/AgCl)", position: "bottom", offset: 14, fill: "#64748B", fontSize: 11 }} />
                    <YAxis tick={{ fill: "#64748B", fontSize: 11, fontFamily: "ui-monospace, monospace" }} tickFormatter={(v) => `${v}`} label={{ value: "Current (µA)", angle: -90, position: "insideLeft", offset: 16, fill: "#64748B", fontSize: 11, style: { textAnchor: "middle" } }} />
                    <Tooltip contentStyle={{ background: "#0F1421", border: "1px solid #1F2937", borderRadius: 10, boxShadow: "0 0 20px rgba(34,211,238,0.15)", fontSize: 12, fontFamily: "ui-monospace, monospace" }} labelStyle={{ color: "#22D3EE" }} itemStyle={{ color: "#F0F6FC" }} formatter={(value: number, name: string) => { const label = name === "current" ? "Simulated" : "Reference (λ=0)"; return [`${Number(value).toFixed(2)} µA`, label]; }} labelFormatter={(v) => `E = ${Number(v).toFixed(1)} mV`} />
                    <ReferenceLine y={0} stroke="#1F2937" strokeDasharray="4 4" />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} formatter={(v) => v === "current" ? "Simulated" : "Reference (λ=0)"} />
                    <Line type="monotone" dataKey="currentRef" stroke="#64748B" strokeWidth={1.5} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                    <Line type="monotone" dataKey="current" stroke="#22D3EE" strokeWidth={2.5} dot={false} isAnimationActive={true} animationDuration={900} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-[13px] text-[#64748B]">No simulation yet — press “Run Simulation”.</div>
              )}
            </div>
            {simResult && (
              <div className="grid grid-cols-3 divide-x divide-[#1F2937] border-t border-[#1F2937]">
                <Stat label="λ (dimensionless)" value={simResult.lambda.toFixed(3)} color="#22D3EE" />
                <Stat label="ψ peak" value={simResult.psiPeak.toFixed(4)} color="#00FF94" />
                <Stat label="Regime" value={simResult.regime === "catalytic" ? "Catalytic" : "Reversible"} color={simResult.regime === "catalytic" ? "#FBBF24" : "#00FF94"} />
              </div>
            )}
          </Panel>

          {simError && (
            <div className="mt-4 rounded-xl border border-[#FF3366]/30 bg-[#FF3366]/5 p-4 flex items-start gap-3 glow-magenta">
              <AlertTriangle className="h-5 w-5 text-[#FF3366] shrink-0 mt-0.5" />
              <div><div className="text-[13px] font-semibold text-[#FF3366]">Simulation failed</div><div className="text-[12px] text-[#94A3B8] mt-0.5 readout">{simError}</div></div>
            </div>
          )}
        </div>

        {/* RIGHT: peak + validation + kinetics */}
        <div className="lg:col-span-3 space-y-5">
          <Panel title="Peak Analysis" icon={<TrendingUp className="h-4 w-4" />} color="#22D3EE">
            {simResult ? <PeakAnalysisBlock result={simResult} isFowa={!!isFowa} /> : <p className="text-[12px] text-[#64748B] py-2">Run a simulation to see peak data.</p>}
          </Panel>

          <Panel title={isFowa ? "Validation (FOWA Self-Consistency)" : "Validation (Randles-Ševčík)"} icon={<FlaskConical className="h-4 w-4" />} color={isFowa ? "#A78BFA" : "#00FF94"}>
            {validation ? <ValidationBlock validation={validation} /> : <p className="text-[12px] text-[#64748B] py-2">Run a simulation to see validation.</p>}
          </Panel>

          {simResult && (
            <Panel title="Kinetic Parameters" icon={<Zap className="h-4 w-4" />} color="#FBBF24">
              <dl className="space-y-2">
                <ParamRow label="k_cat" value={`${simResult.kineticParams.kcat} s⁻¹`} />
                <ParamRow label="α" value={simResult.kineticParams.alpha.toFixed(2)} muted />
                <ParamRow label="k₀ (not yet active)" value={`${simResult.kineticParams.k0}`} muted />
                <ParamRow label="D" value={`${simResult.kineticParams.D.toExponential(2)} cm²/s`} />
              </dl>
            </Panel>
          )}

          {simResult && (
            <Panel title="Solver Performance" icon={<Clock className="h-4 w-4" />} color="#22D3EE">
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

function PeakAnalysisBlock({ result, isFowa }: { result: SimulationResponse; isFowa: boolean }) {
  const p = result.peakData;
  if (isFowa) {
    return (
      <div className="space-y-2.5">
        <div className="rounded-lg bg-[#FBBF24]/8 border border-[#FBBF24]/25 px-3 py-2 flex items-start gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-[#FBBF24] shrink-0 mt-0.5" />
          <p className="text-[10.5px] leading-relaxed text-[#FBBF24]">No return peak — fully catalytic plateau regime (λ &gt; 0.5). The forward wave plateaus before the scan reverses, so E_pa/ΔEp are boundary artifacts.</p>
        </div>
        <ParamRow label="Plateau current (I_pc)" value={`${p.ipc} µA`} color="#FBBF24" />
        <ParamRow label="E_pc" value="N/A — plateau" muted />
        <ParamRow label="E_pa" value="N/A — plateau" muted />
        <ParamRow label="ΔE_p" value="N/A" muted />
        <ParamRow label="I_pa / I_pc" value="N/A" muted />
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      <ParamRow label="E_pc" value={`${p.Epc} mV`} color="#22D3EE" />
      <ParamRow label="I_pc" value={`${p.ipc} µA`} color="#22D3EE" />
      <ParamRow label="E_pa" value={`${p.Epa} mV`} color="#00FF94" />
      <ParamRow label="I_pa" value={p.ipa != null ? `${p.ipa} µA` : "—"} color="#00FF94" />
      <ParamRow label="ΔE_p" value={`${p.deltaEp} mV`} />
      <ParamRow label="I_pa / I_pc" value={String(p.ipRatio)} />
      <div className="mt-1 pt-2 border-t border-[#0F1421]">
        <p className="text-[10px] leading-relaxed text-[#64748B] flex items-start gap-1" title="I_pa and I_pc are measured from the zero-current axis. Baseline-corrected values (per Nicholson, 1966) may differ.">
          <HelpCircle className="h-3 w-3 mt-0.5 shrink-0" />I_pa and I_pc are measured from the zero-current axis. Baseline-corrected values (per Nicholson, 1966) may differ.
        </p>
      </div>
    </div>
  );
}

function ValidationBlock({ validation }: { validation: Validation }) {
  if (validation.mode === "fowa") {
    const dev = validation.deviation;
    // Traffic light: green <10%, amber 10-30%, red >30%
    const devColor = dev == null ? "#64748B" : dev < 10 ? "#00FF94" : dev < 30 ? "#FBBF24" : "#FF3366";
    return (
      <div className="space-y-3">
        <div className="rounded-lg bg-[#A78BFA]/8 border border-[#A78BFA]/25 px-3 py-2 glow-ai">
          <p className="text-[10.5px] leading-relaxed text-[#A78BFA]">Forward wave doesn't return to baseline → switched to <strong>FOWA</strong> (Foot of the Wave Analysis). λ is extracted from the sigmoid fit and compared to the input.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">λ Input</div>
            <div className="mt-1 readout text-[17px] font-semibold text-[#F0F6FC] tabular-nums">{validation.lambda_input.toFixed(4)}</div>
          </div>
          <div className="rounded-lg border border-[#A78BFA]/30 bg-[#A78BFA]/8 p-3 glow-ai">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A78BFA]">λ Extracted (FOWA)</div>
            <div className="mt-1 readout text-[17px] font-semibold text-[#A78BFA] tabular-nums">{validation.lambda_fowa != null ? validation.lambda_fowa.toFixed(4) : "—"}</div>
          </div>
        </div>
        <ParamRow label="ψ_cat (plateau)" value={validation.psi_cat != null ? validation.psi_cat.toFixed(4) : "—"} />
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[12px] text-[#94A3B8]">Deviation</dt>
          <dd className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: devColor, boxShadow: `0 0 8px ${devColor}` }} />
            <span className="readout text-[12.5px] font-semibold tabular-nums" style={{ color: devColor }}>{dev != null ? `${dev.toFixed(2)}%` : "—"}</span>
          </dd>
        </div>
      </div>
    );
  }
  const dev = validation.deviation;
  // Traffic light: green <10%, amber 10-30%, red >30%
  const devColor = dev < 10 ? "#00FF94" : dev < 30 ? "#FBBF24" : "#FF3366";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Predicted I_pa</div>
          <div className="mt-1 readout text-[15px] font-semibold text-[#F0F6FC] tabular-nums">{validation.predicted_ipa.toFixed(2)} µA</div>
        </div>
        <div className="rounded-lg border border-[#00FF94]/30 bg-[#00FF94]/8 p-3 glow-plasma">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#00FF94]">Measured I_pa</div>
          <div className="mt-1 readout text-[15px] font-semibold text-[#00FF94] tabular-nums">{validation.measured_ipa.toFixed(2)} µA</div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <dt className="text-[12px] text-[#94A3B8]">Deviation</dt>
        <dd className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: devColor, boxShadow: `0 0 8px ${devColor}` }} />
          <span className="readout text-[12.5px] font-semibold tabular-nums" style={{ color: devColor }}>{dev.toFixed(2)}%</span>
        </dd>
      </div>
      <p className="text-[10px] leading-relaxed text-[#64748B] pt-1">Randles-Ševčík predicted vs measured peak current. Green &lt;10%, amber 10–30%, red &gt;30%.</p>
    </div>
  );
}

function Panel({ title, icon, children, noPad, color }: { title: string; icon: React.ReactNode; children: React.ReactNode; noPad?: boolean; color?: string }) {
  return (
    <div className="rounded-2xl glass glass-hover overflow-hidden">
      <div className="flex items-center gap-2 px-4 sm:px-5 py-3 border-b border-[#1F2937] bg-[#05070D]/30">
        <span style={{ color }}>{icon}</span>
        <h3 className="text-[13.5px] font-semibold text-[#F0F6FC]">{title}</h3>
      </div>
      <div className={noPad ? "" : "p-4 sm:p-5"}>{children}</div>
    </div>
  );
}

function Slider({ label, unit, value, min, max, step, onChange, hint, color }: { label: string; unit: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; hint?: string; color?: string }) {
  return (
    <div className="py-2">
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-[12.5px] font-medium text-[#94A3B8]">{label}</label>
        <span className="readout text-[13px] font-semibold tabular-nums" style={{ color: color || "#F0F6FC" }}>{value} <span className="text-[10px] text-[#64748B] font-sans font-normal">{unit}</span></span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full h-2 rounded-full appearance-none cursor-pointer bg-[#1F2937]" style={{ accentColor: color || "#22D3EE" }} />
      {hint && <p className="mt-1 text-[10.5px] text-[#64748B]">{hint}</p>}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="px-3 py-2.5">
      <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#64748B]">{label}</div>
      <div className="readout text-[13px] font-semibold tabular-nums mt-0.5" style={{ color }}>{value}</div>
    </div>
  );
}

function ParamRow({ label, value, color, muted }: { label: string; value: string; color?: string; muted?: boolean }) {
  const c = color || (muted ? "#64748B" : "#F0F6FC");
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className={cn("text-[12px]", muted ? "text-[#64748B]" : "text-[#94A3B8]")}>{label}</dt>
      <dd className="readout text-[12.5px] font-semibold tabular-nums text-right" style={{ color: c }}>{value}</dd>
    </div>
  );
}
