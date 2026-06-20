"use client";

import { useEffect, useState, useRef, useCallback } from "react";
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

const EASE = [0.25, 1, 0.5, 1] as const;
const ELASTIC = [0.68, -0.3, 0.32, 1.0] as const; // approx elastic.out(1, 0.7)

/* ════════════════════════════════════════════════════════════════════════════
 * HOOKS
 * ════════════════════════════════════════════════════════════════════════════ */

// Count-up animation: increments from 0 to target with easeOut on mount
function useCountUp(target: number, duration = 1500) {
  const [val, setVal] = useState(0);
  useEffect(() => {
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
  }, [target, duration]);
  return val;
}

// Cybernetic decode: random chars flip for 400ms before locking to final string
function useDecode(value: string, trigger: unknown, duration = 400) {
  const [display, setDisplay] = useState(value);
  const firstRef = useRef(true);
  useEffect(() => {
    // skip decode on very first mount (values should count-up or appear directly)
    if (firstRef.current) {
      firstRef.current = false;
      setDisplay(value);
      return;
    }
    const target = value;
    const chars = "0123456789.ABCDEFabcdefλψμ-";
    let frame = 0;
    const totalFrames = Math.floor(duration / 25);
    const interval = setInterval(() => {
      frame++;
      if (frame >= totalFrames) {
        setDisplay(target);
        clearInterval(interval);
        return;
      }
      const revealCount = Math.floor((frame / totalFrames) * target.length);
      let scrambled = "";
      for (let i = 0; i < target.length; i++) {
        scrambled += i < revealCount ? target[i] : chars[Math.floor(Math.random() * chars.length)];
      }
      setDisplay(scrambled);
    }, 25);
    return () => clearInterval(interval);
  }, [trigger]);
  return display;
}

// Spotlight: tracks cursor X/Y within a button and sets CSS vars
function useSpotlight() {
  const onMouseMove = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--spot-x", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--spot-y", `${e.clientY - r.top}px`);
  }, []);
  return onMouseMove;
}

/* ════════════════════════════════════════════════════════════════════════════
 * STAT CARD - count-up + pastel SVG area chart + ripple on hover
 * ════════════════════════════════════════════════════════════════════════════ */
function StatCard({
  label,
  target,
  suffix,
  delta,
  deltaDir,
  icon: Icon,
  accent,
  chartColor,
  chartData,
}: {
  label: string;
  target: number;
  suffix?: string;
  delta: string;
  deltaDir: "up" | "down";
  icon: typeof FlaskConical;
  accent: string;
  chartColor: string;
  chartData: number[];
}) {
  const val = useCountUp(target);
  // Build a smooth SVG area path from the sparkline data
  const W = 200, H = 50;
  const max = Math.max(...chartData), min = Math.min(...chartData);
  const pts = chartData.map((d, i) => ({
    x: (i / (chartData.length - 1)) * W,
    y: H - ((d - min) / (max - min || 1)) * (H - 6) - 3,
  }));
  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${W} ${H} L 0 ${H} Z`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: EASE }}
      className="chart-ripple-hover dash-card rounded-2xl p-5 relative overflow-hidden"
    >
      {/* Background SVG area chart (pastel) */}
      <svg className="stat-chart-bg absolute bottom-0 left-0 right-0 w-full opacity-30 pointer-events-none" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: "60px" }}>
        <defs>
          <linearGradient id={`stat-grad-${label.replace(/\s/g, "")}`} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={chartColor} stopOpacity="0.4" />
            <stop offset="1" stopColor={chartColor} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#stat-grad-${label.replace(/\s/g, "")})`} />
        <path d={linePath} fill="none" stroke={chartColor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="relative z-10">
        <div className="flex items-center justify-between mb-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: `${accent}15`, border: `1px solid ${accent}30`, color: accent }}>
            <Icon className="h-[18px] w-[18px]" />
          </div>
          <span className={cn("text-[11px] font-semibold font-mono", deltaDir === "up" ? "text-[#10B981]" : "text-[#10B981]")}>{delta}</span>
        </div>
        <div className="font-mono text-[28px] font-bold text-[#E5E5E5] tabular-nums leading-none">
          {val.toLocaleString()}
          {suffix && <span className="text-[16px] font-semibold ml-0.5">{suffix}</span>}
        </div>
        <div className="text-[12px] text-[#737373] mt-1.5">{label}</div>
      </div>
    </motion.div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * RECENT SIM ROW - staggered spring + hover expand + convex glass lens icon
 * ════════════════════════════════════════════════════════════════════════════ */
function RecentSimRow({ run, index }: { run: typeof RECENT_RUNS[0]; index: number }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, x: -30, scale: 0.95 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      transition={{ delay: index * 0.1, type: "spring", stiffness: 300, damping: 18 }}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      className={cn("sim-row rounded-xl px-5 flex items-center gap-4 cursor-default bg-[#161616] border border-transparent", expanded ? "py-6" : "py-4")}
      style={expanded ? { boxShadow: "0 8px 24px rgba(0,0,0,0.06)", borderColor: "rgba(6,182,212,0.15)" } : undefined}
    >
      {/* Convex glass lens icon */}
      <div className="relative shrink-0">
        <div
          className="h-10 w-10 rounded-full flex items-center justify-center text-[12px] font-bold font-mono text-white glass-lens"
          style={{ background: `radial-gradient(circle at 35% 30%, ${run.color}cc, ${run.color} 60%, ${run.color}99 100%)` }}
        >
          {run.abbr}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-semibold text-[#E5E5E5]">{run.catalyst}</span>
          <span
            className="rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold"
            style={{
              background: run.regime === "Catalytic" ? "rgba(245,158,11,0.12)" : "rgba(16,185,129,0.12)",
              color: run.regime === "Catalytic" ? "#F59E0B" : "#10B981",
            }}
          >
            {run.regime}
          </span>
        </div>
        <div className="text-[11px] text-[#525252] font-mono mt-0.5">
          k_cat={run.kcat} s⁻¹ · {run.scanRate} mV/s · {run.mode}
        </div>
      </div>

      <div className="text-right shrink-0">
        <div
          className="font-mono text-[14px] font-semibold tabular-nums"
          style={{ color: run.deviation < 10 ? "#10B981" : run.deviation < 30 ? "#F59E0B" : "#EF4444" }}
        >
          {run.deviation.toFixed(1)}%
        </div>
        <div className="text-[10.5px] text-[#525252] flex items-center gap-1 justify-end mt-0.5">
          <Clock className="h-2.5 w-2.5" /> {run.time}
        </div>
      </div>
    </motion.div>
  );
}

const RECENT_RUNS = [
  { id: 1, catalyst: "NiFe-LDH", abbr: "Ni", kcat: 50, scanRate: 100, regime: "Catalytic", mode: "FOWA", deviation: 6.1, time: "2 min ago", color: "#06B6D4" },
  { id: 2, catalyst: "Fe-N-C", abbr: "Fe", kcat: 0, scanRate: 50, regime: "Reversible", mode: "Randles-Ševčík", deviation: 2.6, time: "14 min ago", color: "#10B981" },
  { id: 3, catalyst: "CoP", abbr: "Co", kcat: 200, scanRate: 100, regime: "Catalytic", mode: "FOWA", deviation: 12.4, time: "1 hr ago", color: "#8B5CF6" },
  { id: 4, catalyst: "Pt/C", abbr: "Pt", kcat: 10, scanRate: 200, regime: "Reversible", mode: "Randles-Ševčík", deviation: 8.2, time: "3 hr ago", color: "#F59E0B" },
];

/* ════════════════════════════════════════════════════════════════════════════
 * QUICK ACTION BUTTON - spotlight + click depress + border glow
 * ════════════════════════════════════════════════════════════════════════════ */
function QuickAction({
  icon: Icon,
  label,
  desc,
  onClick,
  color,
}: {
  icon: typeof FlaskConical;
  label: string;
  desc: string;
  onClick: () => void;
  color: string;
}) {
  const onSpotMove = useSpotlight();
  return (
    <button
      onMouseMove={onSpotMove}
      onClick={onClick}
      className="spotlight-btn btn-click-glow w-full flex items-center gap-3 rounded-xl border border-[#2A2A2A] bg-[#161616] px-4 py-3 text-left hover:border-[currentColor] transition-colors group"
      style={{ color }}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0" style={{ background: `${color}12`, border: `1px solid ${color}25` }}>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-semibold text-[#E5E5E5]">{label}</span>
        <span className="block text-[11px] text-[#525252]">{desc}</span>
      </span>
      <ArrowRight className="h-3.5 w-3.5 text-[#525252] group-hover:translate-x-0.5 transition-transform" style={{ color }} />
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * LAST RESULT READOUT - cybernetic decode text reveal
 * ════════════════════════════════════════════════════════════════════════════ */
function DecodeValue({ value, trigger, suffix, color }: { value: string; trigger: unknown; suffix?: string; color?: string }) {
  const display = useDecode(value, trigger);
  return (
    <dd className="scramble-decode text-[13px] font-semibold tabular-nums" style={{ color: color || "#E5E5E5" }}>
      {display}
      {suffix && <span className="text-[11px] text-[#525252] ml-0.5">{suffix}</span>}
    </dd>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAIN DASHBOARD
 * ════════════════════════════════════════════════════════════════════════════ */
export function DashboardHome() {
  const setView = useElectrosimStore((s) => s.setView);
  const simResult = useElectrosimStore((s) => s.simResult);

  // Force light bg on the dashboard
  useEffect(() => {
    const prevHtml = document.documentElement.style.backgroundColor;
    const prevBody = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = "#0A0A0A";
    document.body.style.backgroundColor = "#0A0A0A";
    return () => {
      document.documentElement.style.backgroundColor = prevHtml;
      document.body.style.backgroundColor = prevBody;
    };
  }, []);

  // Decode trigger: changes whenever simResult changes
  const decodeTrigger = simResult?.lambda ?? 0;

  const stats = [
    { label: "Total Simulations", target: 1284, suffix: "", delta: "+12%", deltaDir: "up" as const, icon: FlaskConical, accent: "#06B6D4", chartColor: "#06B6D4", chartData: [12, 18, 15, 22, 28, 25, 32, 38] },
    { label: "Avg. Compute Time", target: 3, suffix: ".6 ms", delta: "-18%", deltaDir: "down" as const, icon: Zap, accent: "#10B981", chartColor: "#10B981", chartData: [8, 6, 7, 5, 4, 4, 3, 3] },
    { label: "Catalytic Regime", target: 62, suffix: "%", delta: "+5%", deltaDir: "up" as const, icon: Activity, accent: "#8B5CF6", chartColor: "#8B5CF6", chartData: [40, 45, 48, 52, 55, 58, 60, 62] },
    { label: "Validation Pass Rate", target: 94, suffix: ".2%", delta: "+2%", deltaDir: "up" as const, icon: CheckCircle2, accent: "#F59E0B", chartColor: "#F59E0B", chartData: [88, 89, 90, 91, 92, 93, 94, 94] },
  ];

  return (
    <div className="dark-bg min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="mb-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#161616]/80 backdrop-blur px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#06B6D4] mb-3">
            <Activity className="h-3.5 w-3.5" /> Telemetry
          </div>
          <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#E5E5E5]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            Dashboard
          </h1>
          <p className="mt-1 text-[14px] text-[#737373]">
            Overview of your simulation activity and validation outcomes.
          </p>
        </div>

        {/* Stat cards - 4 with count-up + pastel SVG charts */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {stats.map((s) => (
            <StatCard key={s.label} {...s} />
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Recent Simulations - staggered spring cascade + hover expand */}
          <div className="lg:col-span-2 dash-card rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#262626]">
              <h2 className="text-[15px] font-semibold text-[#E5E5E5]">Recent Simulations</h2>
              <button onClick={() => setView("studio")} className="inline-flex items-center gap-1 text-[12px] font-medium text-[#06B6D4] hover:underline">
                New simulation <ArrowRight className="h-3 w-3" />
              </button>
            </div>
            <div className="p-4 space-y-2">
              {RECENT_RUNS.map((run, i) => (
                <RecentSimRow key={run.id} run={run} index={i} />
              ))}
            </div>
          </div>

          {/* Right panel: Quick Actions + Last Result */}
          <div className="space-y-5">
            {/* Quick Actions - spotlight + click glow */}
            <div className="dash-card rounded-2xl p-5">
              <h2 className="text-[15px] font-semibold text-[#E5E5E5] mb-4">Quick Actions</h2>
              <div className="space-y-2.5">
                <QuickAction icon={FlaskConical} label="Run Simulation" desc="CV solver + FOWA" onClick={() => setView("studio")} color="#06B6D4" />
                <QuickAction icon={Sparkles} label="AI Analysis" desc="Upload CSV → mechanism ID" onClick={() => setView("ai")} color="#8B5CF6" />
                <QuickAction icon={Trophy} label="Benchmark" desc="Compare catalysts" onClick={() => setView("benchmark")} color="#F59E0B" />
              </div>
            </div>

            {/* Last Result - cybernetic decode */}
            {simResult ? (
              <div className="dash-card rounded-2xl p-5">
                <h2 className="text-[15px] font-semibold text-[#E5E5E5] mb-4">Last Result</h2>
                <dl className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <dt className="text-[12px] text-[#737373]">λ (dimensionless)</dt>
                    <DecodeValue value={simResult.lambda.toFixed(4)} trigger={decodeTrigger} color="#06B6D4" />
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[12px] text-[#737373]">Regime</dt>
                    <DecodeValue
                      value={simResult.regime === "catalytic" ? "Catalytic" : "Reversible"}
                      trigger={decodeTrigger}
                      color={simResult.regime === "catalytic" ? "#F59E0B" : "#10B981"}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[12px] text-[#737373]">Validation</dt>
                    <DecodeValue
                      value={simResult.validation.mode === "fowa" ? "FOWA" : "Randles-Ševčík"}
                      trigger={decodeTrigger}
                      color="#8B5CF6"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[12px] text-[#737373]">Deviation</dt>
                    <DecodeValue
                      value={`${simResult.validation.deviation?.toFixed(2) ?? "0.00"}%`}
                      trigger={decodeTrigger}
                      color={simResult.validation.deviation != null && simResult.validation.deviation < 10 ? "#10B981" : "#F59E0B"}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[12px] text-[#737373]">ψ peak</dt>
                    <DecodeValue value={simResult.psiPeak.toFixed(4)} trigger={decodeTrigger} color="#3B82F6" />
                  </div>
                </dl>
                <button
                  onClick={() => setView("studio")}
                  className="spotlight-btn btn-click-glow mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#E5E5E5] text-white px-4 py-2.5 text-[13px] font-semibold hover:bg-[#1E293B] transition-colors"
                >
                  Open in Studio <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="dash-card rounded-2xl p-5 text-center">
                <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-xl bg-[#06B6D4]/10 border border-[#06B6D4]/20 mb-3">
                  <FlaskConical className="h-6 w-6 text-[#06B6D4]" />
                </div>
                <div className="text-[13px] font-semibold text-[#E5E5E5]">No simulations yet</div>
                <div className="text-[11.5px] text-[#525252] mt-1">Run a simulation in the Studio to see results here.</div>
                <button onClick={() => setView("studio")} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#06B6D4] text-white px-4 py-2 text-[12.5px] font-semibold hover:bg-[#0891A8] transition-colors">
                  Go to Studio <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
