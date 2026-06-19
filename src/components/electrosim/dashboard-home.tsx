"use client";

import { motion } from "framer-motion";
import {
  FlaskConical,
  Sparkles,
  Trophy,
  TrendingUp,
  Clock,
  CheckCircle2,
  ArrowRight,
  Zap,
  Activity,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

const RECENT_RUNS = [
  { id: 1, catalyst: "NiFe-LDH", kcat: 50, scanRate: 100, regime: "Catalytic", mode: "FOWA", deviation: 6.1, time: "2 min ago", color: "#0891A8" },
  { id: 2, catalyst: "Fe-N-C", kcat: 0, scanRate: 50, regime: "Reversible", mode: "Randles-Ševčík", deviation: 41.7, time: "14 min ago", color: "#0D9F7C" },
  { id: 3, catalyst: "CoP", kcat: 200, scanRate: 100, regime: "Catalytic", mode: "FOWA", deviation: 12.4, time: "1 hr ago", color: "#7C3AED" },
  { id: 4, catalyst: "Pt/C", kcat: 10, scanRate: 200, regime: "Reversible", mode: "Randles-Ševčík", deviation: 8.2, time: "3 hr ago", color: "#0F172A" },
];

const STATS = [
  { label: "Total Simulations", value: "1,284", delta: "+12%", icon: FlaskConical, tone: "cyan" },
  { label: "Avg. Compute Time", value: "3.6 ms", delta: "-18%", icon: Zap, tone: "teal" },
  { label: "Catalytic Regime", value: "62%", delta: "+5%", icon: Activity, tone: "purple" },
  { label: "Validation Pass Rate", value: "94.2%", delta: "+2%", icon: CheckCircle2, tone: "gold" },
];

export function DashboardHome() {
  const setView = useElectrosimStore((s) => s.setView);
  const simResult = useElectrosimStore((s) => s.simResult);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      <div className="mb-6">
        <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk)" }}>
          Dashboard
        </h1>
        <p className="mt-1 text-[14px] text-[#475569]">
          Overview of your simulation activity and validation outcomes.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {STATS.map((s, i) => {
          const Icon = s.icon;
          const toneColor = s.tone === "cyan" ? "#0891A8" : s.tone === "teal" ? "#0D9F7C" : s.tone === "purple" ? "#7C3AED" : "#C2780A";
          return (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease, delay: i * 0.06 }}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-elev-sm lift-hover"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: `${toneColor}15`, color: toneColor }}>
                  <Icon className="h-[18px] w-[18px]" />
                </div>
                <span className={cn("text-[11px] font-semibold font-mono", s.delta.startsWith("+") ? "text-[#0D9F7C]" : "text-[#0D9F7C]")}>{s.delta}</span>
              </div>
              <div className="mt-3 font-mono text-[24px] font-semibold text-[#0F172A] tabular-nums">{s.value}</div>
              <div className="text-[11.5px] text-[#94A3B8] mt-0.5">{s.label}</div>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recent runs */}
        <div className="lg:col-span-2 rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-sm">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0]">
            <h2 className="text-[14px] font-semibold text-[#0F172A]">Recent Simulations</h2>
            <button onClick={() => setView("studio")} className="inline-flex items-center gap-1 text-[12px] font-medium text-[#0891A8] hover:underline">
              New simulation <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {RECENT_RUNS.map((r) => (
              <div key={r.id} className="px-5 py-3.5 flex items-center gap-4 hover:bg-[#FAFBFC] transition-colors">
                <span className="h-8 w-8 rounded-lg shrink-0 flex items-center justify-center text-[10px] font-bold font-mono text-white" style={{ backgroundColor: r.color }}>{r.catalyst.slice(0, 2)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-[#0F172A]">{r.catalyst}</span>
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold", r.regime === "Catalytic" ? "bg-[#C2780A]/15 text-[#C2780A]" : "bg-[#0D9F7C]/15 text-[#0D9F7C]")}>{r.regime}</span>
                  </div>
                  <div className="text-[11px] text-[#94A3B8] font-mono mt-0.5">k_cat={r.kcat} s⁻¹ · {r.scanRate} mV/s · {r.mode}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className={cn("font-mono text-[13px] font-semibold tabular-nums", r.deviation < 10 ? "text-[#0D9F7C]" : r.deviation < 30 ? "text-[#C2780A]" : "text-[#DC2626]")}>{r.deviation.toFixed(1)}%</div>
                  <div className="text-[10.5px] text-[#94A3B8] flex items-center gap-1 justify-end mt-0.5"><Clock className="h-2.5 w-2.5" />{r.time}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick actions + last result */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-sm p-5">
            <h2 className="text-[14px] font-semibold text-[#0F172A] mb-3">Quick Actions</h2>
            <div className="space-y-2">
              <ActionBtn icon={FlaskConical} label="Run Simulation" desc="CV solver + FOWA" onClick={() => setView("studio")} tone="cyan" />
              <ActionBtn icon={Sparkles} label="AI Analysis" desc="Upload CSV → mechanism ID" onClick={() => setView("ai")} tone="purple" />
              <ActionBtn icon={Trophy} label="Benchmark" desc="Compare catalysts" onClick={() => setView("benchmark")} tone="gold" />
            </div>
          </div>

          {simResult && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-sm p-5">
              <h2 className="text-[14px] font-semibold text-[#0F172A] mb-3">Last Result</h2>
              <dl className="space-y-2">
                <Row label="λ" value={simResult.lambda.toFixed(3)} />
                <Row label="Regime" value={simResult.regime === "catalytic" ? "Catalytic" : "Reversible"} />
                <Row label="Validation" value={simResult.validation.mode === "fowa" ? "FOWA" : "Randles-Ševčík"} />
                <Row label="Deviation" value={`${simResult.validation.deviation?.toFixed(2) ?? "—"}%`} tone={simResult.validation.deviation != null && simResult.validation.deviation < 10 ? "teal" : "gold"} />
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ActionBtn({ icon: Icon, label, desc, onClick, tone }: { icon: typeof FlaskConical; label: string; desc: string; onClick: () => void; tone: "cyan" | "purple" | "gold" }) {
  const c = tone === "cyan" ? "#0891A8" : tone === "purple" ? "#7C3AED" : "#C2780A";
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-left hover:border-[currentColor] hover:shadow-elev-sm transition-all group" style={{ color: c }}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ backgroundColor: `${c}15` }}><Icon className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold text-[#0F172A]">{label}</span>
        <span className="block text-[11px] text-[#94A3B8]">{desc}</span>
      </span>
      <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8] group-hover:translate-x-0.5 transition-transform" />
    </button>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: "teal" | "gold" }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-[12px] text-[#475569]">{label}</dt>
      <dd className={cn("font-mono text-[12.5px] font-semibold tabular-nums", tone === "teal" ? "text-[#0D9F7C]" : tone === "gold" ? "text-[#C2780A]" : "text-[#0F172A]")}>{value}</dd>
    </div>
  );
}
