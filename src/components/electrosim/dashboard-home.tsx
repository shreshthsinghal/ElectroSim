"use client";

import { motion } from "framer-motion";
import {
  FlaskConical,
  Sparkles,
  Trophy,
  Zap,
  Activity,
  Clock,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

const RECENT_RUNS = [
  { id: 1, catalyst: "NiFe-LDH", kcat: 50, scanRate: 100, regime: "Catalytic", mode: "FOWA", deviation: 6.1, time: "2 min ago", color: "#22D3EE" },
  { id: 2, catalyst: "Fe-N-C", kcat: 0, scanRate: 50, regime: "Reversible", mode: "Randles-Ševčík", deviation: 41.7, time: "14 min ago", color: "#00FF94" },
  { id: 3, catalyst: "CoP", kcat: 200, scanRate: 100, regime: "Catalytic", mode: "FOWA", deviation: 12.4, time: "1 hr ago", color: "#A78BFA" },
  { id: 4, catalyst: "Pt/C", kcat: 10, scanRate: 200, regime: "Reversible", mode: "Randles-Ševčík", deviation: 8.2, time: "3 hr ago", color: "#F0F6FC" },
];

const STATS = [
  { label: "Total Simulations", value: "1,284", delta: "+12%", icon: FlaskConical, color: "#22D3EE" },
  { label: "Avg. Compute Time", value: "3.6 ms", delta: "-18%", icon: Zap, color: "#00FF94" },
  { label: "Catalytic Regime", value: "62%", delta: "+5%", icon: Activity, color: "#A78BFA" },
  { label: "Validation Pass Rate", value: "94.2%", delta: "+2%", icon: CheckCircle2, color: "#FBBF24" },
];

export function DashboardHome() {
  const setView = useElectrosimStore((s) => s.setView);
  const simResult = useElectrosimStore((s) => s.simResult);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      <div className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full glass px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#00FF94] mb-3">
          <Activity className="h-3.5 w-3.5" />Telemetry
        </div>
        <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#F0F6FC]" style={{ fontFamily: "var(--font-space-grotesk)" }}>Dashboard</h1>
        <p className="mt-1 text-[14px] text-[#94A3B8]">Overview of your simulation activity and validation outcomes.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {STATS.map((s, i) => {
          const Icon = s.icon;
          return (
            <motion.div key={s.label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease, delay: i * 0.06 }} className="rounded-2xl glass glass-hover p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border" style={{ backgroundColor: `${s.color}15`, borderColor: `${s.color}40`, color: s.color, boxShadow: `0 0 12px ${s.color}30` }}><Icon className="h-[18px] w-[18px]" /></div>
                <span className="text-[11px] font-semibold readout text-[#00FF94]">{s.delta}</span>
              </div>
              <div className="mt-3 readout text-[24px] font-semibold text-[#F0F6FC] tabular-nums">{s.value}</div>
              <div className="text-[11.5px] text-[#64748B] mt-0.5">{s.label}</div>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl glass overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1F2937] bg-[#05070D]/30">
            <h2 className="text-[14px] font-semibold text-[#F0F6FC]">Recent Simulations</h2>
            <button onClick={() => setView("studio")} className="inline-flex items-center gap-1 text-[12px] font-medium text-[#22D3EE] hover:underline">New simulation <ArrowRight className="h-3 w-3" /></button>
          </div>
          <div className="divide-y divide-[#0F1421]">
            {RECENT_RUNS.map((r) => (
              <div key={r.id} className="px-5 py-3.5 flex items-center gap-4 hover:bg-[#0F1421]/40 transition-colors">
                <span className="h-8 w-8 rounded-lg shrink-0 flex items-center justify-center text-[10px] font-bold readout text-white" style={{ backgroundColor: r.color, boxShadow: `0 0 12px ${r.color}40` }}>{r.catalyst.slice(0, 2)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-[#F0F6FC]">{r.catalyst}</span>
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold", r.regime === "Catalytic" ? "bg-[#FBBF24]/15 text-[#FBBF24]" : "bg-[#00FF94]/15 text-[#00FF94]")}>{r.regime}</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] readout mt-0.5">k_cat={r.kcat} s⁻¹ · {r.scanRate} mV/s · {r.mode}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className={cn("readout text-[13px] font-semibold tabular-nums", r.deviation < 10 ? "text-[#00FF94]" : r.deviation < 30 ? "text-[#FBBF24]" : "text-[#FF3366]")}>{r.deviation.toFixed(1)}%</div>
                  <div className="text-[10.5px] text-[#64748B] flex items-center gap-1 justify-end mt-0.5"><Clock className="h-2.5 w-2.5" />{r.time}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl glass p-5">
            <h2 className="text-[14px] font-semibold text-[#F0F6FC] mb-3">Quick Actions</h2>
            <div className="space-y-2">
              <ActionBtn icon={FlaskConical} label="Run Simulation" desc="CV solver + FOWA" onClick={() => setView("studio")} color="#22D3EE" />
              <ActionBtn icon={Sparkles} label="AI Analysis" desc="Upload CSV → mechanism ID" onClick={() => setView("ai")} color="#A78BFA" />
              <ActionBtn icon={Trophy} label="Benchmark" desc="Compare catalysts" onClick={() => setView("benchmark")} color="#FBBF24" />
            </div>
          </div>

          {simResult && (
            <div className="rounded-2xl glass p-5">
              <h2 className="text-[14px] font-semibold text-[#F0F6FC] mb-3">Last Result</h2>
              <dl className="space-y-2">
                <Row label="λ" value={simResult.lambda.toFixed(3)} />
                <Row label="Regime" value={simResult.regime === "catalytic" ? "Catalytic" : "Reversible"} color={simResult.regime === "catalytic" ? "#FBBF24" : "#00FF94"} />
                <Row label="Validation" value={simResult.validation.mode === "fowa" ? "FOWA" : "Randles-Ševčík"} color="#A78BFA" />
                <Row label="Deviation" value={`${simResult.validation.deviation?.toFixed(2) ?? "—"}%`} color={simResult.validation.deviation != null && simResult.validation.deviation < 10 ? "#00FF94" : "#FBBF24"} />
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ActionBtn({ icon: Icon, label, desc, onClick, color }: { icon: typeof FlaskConical; label: string; desc: string; onClick: () => void; color: string }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 rounded-lg border border-[#1F2937] bg-[#0A0E1A]/60 px-3 py-2.5 text-left hover:bg-[#0F1421] hover:border-[currentColor] transition-all group" style={{ color }}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ backgroundColor: `${color}15`, boxShadow: `0 0 10px ${color}30` }}><Icon className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold text-[#F0F6FC]">{label}</span><span className="block text-[11px] text-[#64748B]">{desc}</span></span>
      <ArrowRight className="h-3.5 w-3.5 text-[#64748B] group-hover:translate-x-0.5 transition-transform" style={{ color }} />
    </button>
  );
}

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-[12px] text-[#94A3B8]">{label}</dt>
      <dd className="readout text-[12.5px] font-semibold tabular-nums" style={{ color: color || "#F0F6FC" }}>{value}</dd>
    </div>
  );
}
