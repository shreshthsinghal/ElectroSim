"use client";

import { useEffect, useState } from "react";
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

// Dark palette
const C = {
  bg: "#0A0A0A",
  surface: "#161616",
  surfaceAlt: "#1E1E1E",
  border: "#2A2A2A",
  text: "#E5E5E5",
  textSec: "#A3A3A3",
  textMuted: "#737373",
  accent: "#06B6D4",
  accent2: "#3B82F6",
  accent3: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
  purple: "#8B5CF6",
};

type Stats = { simulations: number; catalysts: number; reports: number; papers: number };
type ActivityItem = { id: string; name: string; status: string; time: string };
type SimChartItem = { day: string; simulations: number };
type CatChartItem = { catalyst: string; value: number };

const DEFAULT_STATS: Stats = { simulations: 0, catalysts: 0, reports: 0, papers: 24 };
const DEFAULT_ACTIVITY: ActivityItem[] = [
  { id: "1", name: "NiFe-LDH CV simulation", status: "completed", time: "2 min ago" },
  { id: "2", name: "Fe-N-C reversible analysis", status: "completed", time: "14 min ago" },
  { id: "3", name: "CoP catalytic FOWA", status: "completed", time: "1 hr ago" },
  { id: "4", name: "Pt/C scan rate study", status: "completed", time: "3 hr ago" },
];
const DEFAULT_SIM_CHART: SimChartItem[] = [
  { day: "Mon", simulations: 2 }, { day: "Tue", simulations: 5 }, { day: "Wed", simulations: 3 },
  { day: "Thu", simulations: 8 }, { day: "Fri", simulations: 6 }, { day: "Sat", simulations: 4 }, { day: "Sun", simulations: 3 },
];
const DEFAULT_CAT_CHART: CatChartItem[] = [
  { catalyst: "Pt/C", value: 95 }, { catalyst: "RuO2", value: 72 }, { catalyst: "Fe-N-C", value: 18 }, { catalyst: "MoS2", value: 38 },
];

function useCountUp(target: number, duration = 1200) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (target === 0) return;
    let raf = 0; const start = performance.now();
    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (now: number) => { const p = Math.min((now - start) / duration, 1); setVal(Math.floor(easeOut(p) * target)); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

function StatCard({ label, target, suffix, delta, icon: Icon, accent, chartColor, chartData }: {
  label: string; target: number; suffix?: string; delta: string; icon: typeof FlaskConical; accent: string; chartColor: string; chartData: number[];
}) {
  const val = useCountUp(target);
  const W = 200, H = 50; const max = Math.max(...chartData), min = Math.min(...chartData);
  const pts = chartData.map((d, i) => ({ x: (i / (chartData.length - 1)) * W, y: H - ((d - min) / (max - min || 1)) * (H - 6) - 3 }));
  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${W} ${H} L 0 ${H} Z`;
  return (
    <motion.div initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.5, ease: EASE }} className="chart-ripple-hover rounded-2xl p-5 relative overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
      <svg className="stat-chart-bg absolute bottom-0 left-0 right-0 w-full opacity-25 pointer-events-none" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: "60px" }}>
        <defs><linearGradient id={`sg-${label.replace(/\s/g, "")}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={chartColor} stopOpacity="0.4" /><stop offset="1" stopColor={chartColor} stopOpacity="0" /></linearGradient></defs>
        <path d={areaPath} fill={`url(#sg-${label.replace(/\s/g, "")})`} /><path d={linePath} fill="none" stroke={chartColor} strokeWidth="1.5" />
      </svg>
      <div className="relative z-10">
        <div className="flex items-center justify-between mb-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: `${accent}15`, border: `1px solid ${accent}30`, color: accent }}><Icon className="h-[18px] w-[18px]" /></div>
          <span className="text-[11px] font-semibold font-mono" style={{ color: C.accent3 }}>{delta}</span>
        </div>
        <div className="font-mono text-[28px] font-bold tabular-nums leading-none" style={{ color: C.text }}>{val.toLocaleString()}{suffix && <span className="text-[16px] font-semibold ml-0.5">{suffix}</span>}</div>
        <div className="text-[12px] mt-1.5" style={{ color: C.textMuted }}>{label}</div>
      </div>
    </motion.div>
  );
}

function RecentSimRow({ run, index }: { run: ActivityItem; index: number }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <motion.div initial={{ opacity: 0, x: -30, scale: 0.95 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ delay: index * 0.1, type: "spring", stiffness: 300, damping: 18 }} onMouseEnter={() => setExpanded(true)} onMouseLeave={() => setExpanded(false)} className={cn("sim-row rounded-xl px-5 flex items-center gap-4 cursor-default", expanded ? "py-6" : "py-4")} style={{ background: expanded ? C.surfaceAlt : C.surface, border: expanded ? `1px solid ${C.accent}30` : `1px solid ${C.border}`, boxShadow: expanded ? `0 8px 24px rgba(255,255,255,0.06)` : undefined }}>
      <div className="h-8 w-8 rounded-lg flex items-center justify-center text-[11px] font-bold font-mono text-white shrink-0 glass-lens" style={{ background: `linear-gradient(135deg, ${C.accent}, ${C.accent2})` }}>#{index + 1}</div>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold" style={{ color: C.text }}>{run.name}</div>
        <div className="text-[11px] font-mono mt-0.5" style={{ color: C.textMuted }}>{run.status}</div>
      </div>
      <div className="text-right shrink-0"><div className="font-mono text-[12px] flex items-center gap-1 justify-end" style={{ color: C.accent3 }}><CheckCircle2 className="h-3 w-3" /> {run.status}</div><div className="text-[10.5px] flex items-center gap-1 justify-end mt-0.5" style={{ color: C.textMuted }}><Clock className="h-2.5 w-2.5" /> {run.time}</div></div>
    </motion.div>
  );
}

function QuickAction({ icon: Icon, label, desc, onClick, color }: { icon: typeof FlaskConical; label: string; desc: string; onClick: () => void; color: string }) {
  const onMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty("--spot-x", `${e.clientX - r.left}px`); e.currentTarget.style.setProperty("--spot-y", `${e.clientY - r.top}px`); };
  return (
    <button onMouseMove={onMouseMove} onClick={onClick} className="spotlight-btn btn-click-glow w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors group" style={{ border: `1px solid ${C.border}`, background: C.surface, color }}>
      <span className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0" style={{ background: `${color}12`, border: `1px solid ${color}25` }}><Icon className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold" style={{ color: C.text }}>{label}</span><span className="block text-[11px]" style={{ color: C.textMuted }}>{desc}</span></span>
      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" style={{ color: C.textMuted }} />
    </button>
  );
}

export function DashboardHome() {
  const setView = useElectrosimStore((s) => s.setView);
  const simResult = useElectrosimStore((s) => s.simResult);
  const [stats, setStats] = useState<Stats>(DEFAULT_STATS);
  const [liveActivity, setLiveActivity] = useState<ActivityItem[]>(DEFAULT_ACTIVITY);
  const [simChartData, setSimChartData] = useState<SimChartItem[]>(DEFAULT_SIM_CHART);
  const [catChartData, setCatChartData] = useState<CatChartItem[]>(DEFAULT_CAT_CHART);

  useEffect(() => {
    Promise.all([
      fetch("/api/dashboard/stats").then((r) => r.json()).catch(() => DEFAULT_STATS),
      fetch("/api/dashboard/activity").then((r) => r.json()).catch(() => []),
      fetch("/api/dashboard/charts").then((r) => r.json()).catch(() => ({ simActivity: [], catalystPerf: [] })),
    ]).then(([s, a, c]) => {
      if (s && typeof s.catalysts === "number") setStats(s);
      if (Array.isArray(a) && a.length) {
        setLiveActivity(a.map((log: { id?: string; name: string; status: string; createdAt: string }, i: number) => ({
          id: log.id ?? String(i), name: log.name, status: log.status, time: new Date(log.createdAt).toLocaleString(),
        })));
      }
      if (c?.simActivity?.length) setSimChartData(c.simActivity.map((d: { name: string; simulations: number }) => ({ day: d.name, simulations: d.simulations })));
      if (c?.catalystPerf?.length) setCatChartData(c.catalystPerf.map((d: { name: string; tof: number }) => ({ catalyst: d.name, value: Math.round(d.tof / 10) })));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const prev = document.documentElement.style.backgroundColor; const prevBody = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = C.bg; document.body.style.backgroundColor = C.bg;
    return () => { document.documentElement.style.backgroundColor = prev; document.body.style.backgroundColor = prevBody; };
  }, []);

  const decodeTrigger = simResult?.lambda ?? 0;
  const liveStatCards = [
    { label: "Simulations Run", target: stats.simulations, suffix: "", delta: "+12%", icon: FlaskConical, accent: C.accent, chartColor: C.accent, chartData: simChartData.map((d) => d.simulations) },
    { label: "Active Catalysts", target: stats.catalysts, suffix: "", delta: "+2", icon: Zap, accent: C.accent3, chartColor: C.accent3, chartData: [2, 3, 3, 4, 4, 4, 4] },
    { label: "Reports Generated", target: stats.reports, suffix: "", delta: "+5", icon: Activity, accent: C.purple, chartColor: C.purple, chartData: [1, 2, 2, 3, 3, 4, 4] },
    { label: "Publications", target: stats.papers, suffix: "", delta: "+1", icon: CheckCircle2, accent: C.warning, chartColor: C.warning, chartData: [18, 19, 20, 21, 22, 23, 24] },
  ];

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8" style={{ background: C.bg }}>
      <div className="max-w-[1400px] mx-auto">
        <div className="mb-7">
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider mb-3" style={{ border: `1px solid ${C.border}`, background: C.surface, color: C.accent }}><Activity className="h-3.5 w-3.5" /> Telemetry</div>
          <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight" style={{ color: C.text, fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>Dashboard</h1>
          <p className="mt-1 text-[14px]" style={{ color: C.textSec }}>Overview of your simulation activity and validation outcomes.</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">{liveStatCards.map((s) => <StatCard key={s.label} {...s} />)}</div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
            <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: `1px solid ${C.border}` }}>
              <h2 className="text-[15px] font-semibold" style={{ color: C.text }}>Recent Simulations</h2>
              <button onClick={() => setView("studio")} className="inline-flex items-center gap-1 text-[12px] font-medium" style={{ color: C.accent }}>New simulation <ArrowRight className="h-3 w-3" /></button>
            </div>
            <div className="p-4 space-y-2">{liveActivity.map((run, i) => <RecentSimRow key={run.id} run={run} index={i} />)}</div>
          </div>

          <div className="space-y-5">
            <div className="rounded-2xl p-5" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
              <h2 className="text-[15px] font-semibold mb-4" style={{ color: C.text }}>Quick Actions</h2>
              <div className="space-y-2.5">
                <QuickAction icon={FlaskConical} label="Run Simulation" desc="CV solver + FOWA" onClick={() => setView("studio")} color={C.accent} />
                <QuickAction icon={Sparkles} label="AI Analysis" desc="Upload CSV to mechanism ID" onClick={() => setView("ai")} color={C.purple} />
                <QuickAction icon={Trophy} label="Benchmark" desc="Compare catalysts" onClick={() => setView("benchmark")} color={C.warning} />
              </div>
            </div>

            {simResult ? (
              <div className="rounded-2xl p-5" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
                <h2 className="text-[15px] font-semibold mb-4" style={{ color: C.text }}>Last Result</h2>
                <dl className="space-y-2.5">
                  <div className="flex items-center justify-between"><dt className="text-[12px]" style={{ color: C.textMuted }}>lambda</dt><dd className="scramble-decode text-[13px] font-semibold tabular-nums" style={{ color: C.accent }}>{simResult.lambda.toFixed(4)}</dd></div>
                  <div className="flex items-center justify-between"><dt className="text-[12px]" style={{ color: C.textMuted }}>Regime</dt><dd className="scramble-decode text-[13px] font-semibold" style={{ color: simResult.regime === "catalytic" ? C.warning : C.accent3 }}>{simResult.regime === "catalytic" ? "Catalytic" : "Reversible"}</dd></div>
                  <div className="flex items-center justify-between"><dt className="text-[12px]" style={{ color: C.textMuted }}>Validation</dt><dd className="scramble-decode text-[13px] font-semibold" style={{ color: C.purple }}>{simResult.validation.mode === "fowa" ? "FOWA" : "Randles-Sevcik"}</dd></div>
                  <div className="flex items-center justify-between"><dt className="text-[12px]" style={{ color: C.textMuted }}>Deviation</dt><dd className="scramble-decode text-[13px] font-semibold tabular-nums" style={{ color: (simResult.validation.deviation ?? 0) < 10 ? C.accent3 : C.warning }}>{(simResult.validation.deviation ?? 0).toFixed(2)}%</dd></div>
                </dl>
                <button onClick={() => setView("studio")} className="spotlight-btn btn-click-glow mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-semibold" style={{ background: C.surfaceAlt, color: C.text, border: `1px solid ${C.border}` }}>Open in Studio <ArrowRight className="h-3.5 w-3.5" /></button>
              </div>
            ) : (
              <div className="rounded-2xl p-5 text-center" style={{ background: C.surface, border: `1px solid ${C.border}` }}>
                <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-xl mb-3" style={{ background: `${C.accent}15`, border: `1px solid ${C.accent}20` }}><FlaskConical className="h-6 w-6" style={{ color: C.accent }} /></div>
                <div className="text-[13px] font-semibold" style={{ color: C.text }}>No simulations yet</div>
                <div className="text-[11.5px] mt-1" style={{ color: C.textMuted }}>Run a simulation in the Studio to see results here.</div>
                <button onClick={() => setView("studio")} className="mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[12.5px] font-semibold" style={{ background: C.accent, color: "#fff" }}>Go to Studio <ArrowRight className="h-3.5 w-3.5" /></button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
