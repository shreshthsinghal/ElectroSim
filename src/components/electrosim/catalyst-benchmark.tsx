"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Trophy, TrendingDown, TrendingUp, ArrowUpDown, ArrowUp, ArrowDown, Medal, Zap, Star,
} from "lucide-react";
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Legend,
} from "recharts";
import { cn } from "@/lib/utils";

const EASE = [0.25, 1, 0.5, 1] as const;
const C = { bg:"#0A0A0A", surface:"#161616", surfaceAlt:"#1E1E1E", border:"#2A2A2A", text:"#E5E5E5", textSec:"#A3A3A3", textMuted:"#737373", accent:"#06B6D4", accent2:"#3B82F6", accent3:"#10B981", warning:"#F59E0B", danger:"#EF4444", purple:"#8B5CF6" };

type CatalystData = {
  name: string; formula: string; color: string; tier: string; active: boolean;
  tof: number; overpotential: number; tafel: number; stability: number; selectivity: number; costEfficiency: number;
  esa: number; massActivity: number; onsetPotential: number; faradaicEff: number; turnover: number;
};

const tierStyles: Record<string, string> = {
  "S": "bg-yellow-400/20 text-yellow-400 border border-yellow-400/40",
  "A": "bg-slate-300/20 text-slate-300 border border-slate-300/40",
  "B+": "bg-orange-400/20 text-orange-400 border border-orange-400/40",
  "B": "bg-stone-400/20 text-stone-400 border border-stone-400/40",
};

function normalise(value: number, min: number, max: number, invert = false) {
  const pct = ((value - min) / (max - min || 1)) * 100;
  return invert ? 100 - pct : pct;
}

type Metric = "overpotential" | "tafel" | "tof";

function BarChart3D({ metric, hoveredIdx, onHover, catalysts }: { metric: Metric; hoveredIdx: number | null; onHover: (i: number | null) => void; catalysts: CatalystData[] }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { const t = setTimeout(() => setMounted(true), 200); return () => clearTimeout(t); }, []);
  const sorted = useMemo(() => [...catalysts].sort((a, b) => metric === "tof" ? b[metric] - a[metric] : a[metric] - b[metric]), [metric, catalysts]);
  const maxVal = Math.max(...sorted.map((d) => d[metric]));
  return (
    <div className="chart-3d-container h-[340px] flex items-end justify-center gap-3 sm:gap-5 px-4 pb-4">
      {sorted.map((c, i) => {
        const heightPct = (c[metric] / maxVal) * 100;
        const origIdx = catalysts.indexOf(c);
        const isHovered = hoveredIdx === origIdx;
        const isDimmed = hoveredIdx !== null && !isHovered;
        return (
          <motion.div key={c.name} layout layoutId={`bar-${c.name}`} transition={{ layout: { duration: 0.6, ease: EASE } }} className={cn("bar-3d flex flex-col items-center justify-end relative cursor-pointer", isHovered && "bench-spotlight", isDimmed && "bench-dimmed")} onMouseEnter={() => onHover(origIdx)} onMouseLeave={() => onHover(null)} style={{ width: "14%", maxWidth: 80 }}>
            <motion.div className="text-[12px] font-mono font-bold tabular-nums mb-1.5 whitespace-nowrap" style={{ color: c.color }} initial={{ opacity: 0 }} animate={{ opacity: mounted ? 1 : 0 }} transition={{ delay: 0.3 + i * 0.08 }}>{c[metric].toLocaleString()}</motion.div>
            <div className="bar-3d-highlight w-full rounded-t-lg relative" style={{ height: mounted ? `${heightPct * 2.6}px` : "0px", background: `linear-gradient(180deg, ${c.color}, ${c.color}cc 60%, ${c.color}88)`, boxShadow: isHovered ? `0 0 24px ${c.color}66, 0 8px 32px ${c.color}33, inset 0 1px 0 rgba(255,255,255,0.3)` : `0 4px 16px ${c.color}22, inset 0 1px 0 rgba(255,255,255,0.2)`, transition: "height 0.8s cubic-bezier(0.25,1,0.5,1), box-shadow 0.3s ease", transitionDelay: `${i * 0.08}s` }}>
              <div className="bar-3d-glass absolute inset-0 rounded-t-lg" />
              <div className="absolute -top-1 left-0 right-0 h-2 rounded-t-md" style={{ background: `${c.color}ff`, transform: "translateZ(4px)" }} />
            </div>
            <motion.div className="mt-2 flex flex-col items-center" initial={{ opacity: 0, y: 10 }} animate={{ opacity: mounted ? 1 : 0, y: mounted ? 0 : 10 }} transition={{ delay: 0.4 + i * 0.08 }}>
              <span className="h-8 w-8 rounded-lg flex items-center justify-center text-[10px] font-bold font-mono text-white mb-1" style={{ background: c.color, boxShadow: `0 2px 8px ${c.color}44` }}>{c.name.slice(0, 2)}</span>
              <span className="text-[11px] font-semibold" style={{ color: C.text }}>{c.name}</span>
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
}

function RacingBars({ metric, hoveredIdx, onHover, catalysts }: { metric: Metric; hoveredIdx: number | null; onHover: (i: number | null) => void; catalysts: CatalystData[] }) {
  const [visible, setVisible] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current; if (!el) return; const obs = new IntersectionObserver((entries) => { entries.forEach((e) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } }); }, { threshold: 0.15 }); obs.observe(el); return () => obs.disconnect(); }, []);
  const sorted = useMemo(() => [...catalysts].sort((a, b) => metric === "tof" ? b[metric] - a[metric] : a[metric] - b[metric]), [metric, catalysts]);
  const ranges = { overpotential: { min: Math.min(...catalysts.map((d) => d.overpotential)), max: Math.max(...catalysts.map((d) => d.overpotential)) }, tafel: { min: Math.min(...catalysts.map((d) => d.tafel)), max: Math.max(...catalysts.map((d) => d.tafel)) }, tof: { min: Math.min(...catalysts.map((d) => d.tof)), max: Math.max(...catalysts.map((d) => d.tof)) } };
  const barWidth = (key: Metric, val: number) => { const { min, max } = ranges[key]; if (max === min) return 100; return key === "tof" ? ((val - min) / (max - min)) * 100 : ((max - val) / (max - min)) * 100; };
  return (
    <div ref={ref} className="space-y-3">
      <AnimatePresence mode="popLayout">
        {sorted.map((c, i) => {
          const origIdx = catalysts.indexOf(c); const isHovered = hoveredIdx === origIdx; const isDimmed = hoveredIdx !== null && !isHovered;
          return (
            <motion.div key={c.name} layout layoutId={`row-${c.name}`} transition={{ layout: { duration: 0.5, ease: EASE } }} onMouseEnter={() => onHover(origIdx)} onMouseLeave={() => onHover(null)} className={cn("flex items-center gap-4 rounded-xl px-4 py-3 transition-all cursor-default", isHovered ? "shadow-lg scale-[1.02]" : "")} style={{ background: isHovered ? C.surfaceAlt : C.surface, border: isHovered ? `1px solid ${c.color}40` : `1px solid ${C.border}`, boxShadow: isHovered ? `0 8px 24px ${c.color}15` : undefined, opacity: isDimmed ? 0.4 : 1 }}>
              <div className="flex items-center gap-2.5 w-36 shrink-0">
                <span className="h-8 w-8 rounded-lg flex items-center justify-center text-[11px] font-bold font-mono text-white shrink-0" style={{ background: c.color, boxShadow: `0 2px 8px ${c.color}44` }}>{c.name.slice(0, 2)}</span>
                <div className="min-w-0"><div className="flex items-center gap-1.5"><span className="text-[13px] font-semibold truncate" style={{ color: C.text }}>{c.name}</span><span className={cn("text-xs font-bold px-2 py-0.5 rounded-full", tierStyles[c.tier] ?? "")}>{c.tier}</span></div><div className="text-[10.5px] font-mono truncate" style={{ color: C.textMuted }}>{c.formula}</div></div>
              </div>
              <div className="flex-1 h-7 rounded-md overflow-hidden relative" style={{ background: C.surfaceAlt }}>
                <motion.div className="h-full rounded-md flex items-center justify-end pr-2.5" style={{ background: `linear-gradient(90deg, ${c.color}88, ${c.color})`, boxShadow: i === 0 ? `0 0 8px ${c.color}55` : undefined }} initial={{ width: 0 }} animate={{ width: visible ? `${barWidth(metric, c[metric])}%` : "0%" }} transition={{ duration: 0.9, ease: EASE, delay: i * 0.1 }}>
                  <span className="font-mono text-[11px] font-bold text-white tabular-nums">{c[metric].toLocaleString()}</span>
                </motion.div>
              </div>
              {i === 0 && <Trophy className="h-4 w-4 shrink-0" style={{ color: C.warning }} />}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function CatalystBenchmark() {
  const [metric, setMetric] = useState<Metric>("tof");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [catalysts, setCatalysts] = useState<CatalystData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/catalysts").then((r) => r.json()).then((data) => {
      setCatalysts(data.map((c: Record<string, unknown>) => ({
        name: c.name as string, formula: c.formula as string, color: c.color as string, tier: c.tier as string, active: c.isActive as boolean,
        tof: c.tof as number, overpotential: c.overpotential as number, tafel: c.tafelSlope as number,
        stability: c.stability as number, selectivity: c.selectivity as number, costEfficiency: c.costEfficiency as number,
        esa: (c.ecsa as number) ?? 0, massActivity: (c.massActivity as number) ?? 0, onsetPotential: (c.onsetPotential as number) ?? 0,
        faradaicEff: (c.faradaicEff as number) ?? 0, turnover: (c.turnoverNumber as number) ?? 0,
      })));
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const prev = document.documentElement.style.backgroundColor; const prevBody = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = C.bg; document.body.style.backgroundColor = C.bg;
    return () => { document.documentElement.style.backgroundColor = prev; document.body.style.backgroundColor = prevBody; };
  }, []);

  // Build radar data
  const radarData = useMemo(() => {
    if (!catalysts.length) return [];
    const tofs = catalysts.map((c) => c.tof); const ops = catalysts.map((c) => c.overpotential); const tafels = catalysts.map((c) => c.tafel);
    const axes = ["TOF", "Overpotential", "Tafel Slope", "Stability", "Selectivity", "Cost Eff."];
    return axes.map((axis) => {
      const row: Record<string, number | string> = { axis };
      catalysts.forEach((c) => {
        const key = c.name.replace(/[^a-zA-Z0-9]/g, "");
        if (axis === "TOF") row[key] = Math.round(normalise(c.tof, Math.min(...tofs), Math.max(...tofs)));
        else if (axis === "Overpotential") row[key] = Math.round(normalise(c.overpotential, Math.min(...ops), Math.max(...ops), true));
        else if (axis === "Tafel Slope") row[key] = Math.round(normalise(c.tafel, Math.min(...tafels), Math.max(...tafels), true));
        else if (axis === "Stability") row[key] = Math.round(c.stability);
        else if (axis === "Selectivity") row[key] = Math.round(c.selectivity);
        else if (axis === "Cost Eff.") row[key] = Math.round(c.costEfficiency);
      });
      return row;
    });
  }, [catalysts]);

  // Find best value per metric for highlighting
  const bestVal = useMemo(() => {
    if (!catalysts.length) return {} as Record<string, number>;
    return {
      tof: Math.max(...catalysts.map((c) => c.tof)),
      overpotential: Math.min(...catalysts.map((c) => c.overpotential)),
      tafel: Math.min(...catalysts.map((c) => c.tafel)),
      stability: Math.max(...catalysts.map((c) => c.stability)),
      selectivity: Math.max(...catalysts.map((c) => c.selectivity)),
      costEfficiency: Math.max(...catalysts.map((c) => c.costEfficiency)),
    };
  }, [catalysts]);

  const metricLabel = metric === "overpotential" ? "Overpotential (mV)" : metric === "tafel" ? "Tafel Slope (mV/dec)" : "TOF (s-1)";

  if (loading) {
    return (
      <div className="min-h-screen p-8 flex items-center justify-center" style={{ background: C.bg }}>
        <div className="animate-pulse space-y-4 w-full max-w-4xl">
          <div className="h-8 w-64 rounded-lg skeleton-shimmer" />
          <div className="h-80 rounded-2xl skeleton-shimmer" />
          <div className="h-40 rounded-2xl skeleton-shimmer" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8" style={{ background: C.bg }}>
      <div className="max-w-[1300px] mx-auto">
        <div className="mb-7 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider mb-3" style={{ border: `1px solid ${C.border}`, background: C.surface, color: C.warning }}><Trophy className="h-3.5 w-3.5" /> Benchmarking</div>
            <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight" style={{ color: C.text, fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>Catalyst Benchmark</h1>
            <p className="mt-1 text-[14px]" style={{ color: C.textSec }}>Compare {catalysts.length} seeded electrocatalysts by overpotential, Tafel slope, and turnover frequency.</p>
          </div>
          <div className="flex gap-3 text-[12px]" style={{ color: C.textMuted }}>
            <span className="inline-flex items-center gap-1.5"><TrendingDown className="h-3.5 w-3.5" style={{ color: C.accent }} /> lower is better</span>
            <span className="inline-flex items-center gap-1.5"><TrendingUp className="h-3.5 w-3.5" style={{ color: C.accent3 }} /> higher is better</span>
          </div>
        </div>

        {/* Radar Chart */}
        {radarData.length > 0 && (
          <div className="bench-card rounded-2xl p-6 mb-6" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 20px 50px rgba(255,255,255,0.04)" }}>
            <h2 className="text-[14px] font-semibold mb-4" style={{ color: C.text }}>Performance Radar</h2>
            <ResponsiveContainer width="100%" height={350}>
              <RadarChart data={radarData}>
                <PolarGrid stroke={C.border} />
                <PolarAngleAxis dataKey="axis" tick={{ fill: C.textSec, fontSize: 11 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fill: C.textMuted, fontSize: 9 }} stroke={C.border} />
                {catalysts.map((c) => (
                  <Radar key={c.name} name={c.name} dataKey={c.name.replace(/[^a-zA-Z0-9]/g, "")} stroke={c.color} fill={c.color} fillOpacity={0.15} strokeWidth={2} />
                ))}
                <Legend wrapperStyle={{ fontSize: 11, color: C.textSec }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Metric toggle */}
        <div className="flex items-center justify-between mb-5">
          <div className="text-[14px] font-semibold" style={{ color: C.text }}>{metricLabel}</div>
          <div className="inline-flex rounded-xl overflow-hidden" style={{ border: `1px solid ${C.border}`, background: C.surface }}>
            {[{ k: "overpotential" as Metric, label: "eta (mV)" }, { k: "tafel" as Metric, label: "Tafel" }, { k: "tof" as Metric, label: "TOF" }].map((m) => (
              <button key={m.k} onClick={() => setMetric(m.k)} className={cn("px-4 py-2 text-[12.5px] font-semibold transition-all relative", metric === m.k ? "text-white" : "")} style={{ color: metric === m.k ? "#fff" : C.textMuted }}>
                {metric === m.k && <motion.div layoutId="metric-pill" className="absolute inset-0" style={{ background: "linear-gradient(135deg, #8B5CF6, #D946EF)" }} transition={{ type: "spring", stiffness: 300, damping: 25 }} />}
                <span className="relative z-10">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 3D Bar Chart */}
        <div className="bench-card rounded-2xl p-6 mb-6" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 20px 50px rgba(255,255,255,0.04)" }}>
          <h2 className="text-[14px] font-semibold mb-4" style={{ color: C.text }}>3D Comparison Chart</h2>
          <BarChart3D metric={metric} hoveredIdx={hoveredIdx} onHover={setHoveredIdx} catalysts={catalysts} />
        </div>

        {/* Comparison Table */}
        <div className="bench-card rounded-2xl p-6" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 20px 50px rgba(255,255,255,0.04)" }}>
          <h2 className="text-[14px] font-semibold mb-4" style={{ color: C.text }}>Ranked Performance</h2>
          <RacingBars metric={metric} hoveredIdx={hoveredIdx} onHover={setHoveredIdx} catalysts={catalysts} />
          {/* Detailed comparison table */}
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                  <th className="text-left py-2 px-2 font-semibold" style={{ color: C.textMuted }}>Catalyst</th>
                  <th className="text-right py-2 px-2 font-semibold" style={{ color: C.textMuted }}>TOF (s-1)</th>
                  <th className="text-right py-2 px-2 font-semibold" style={{ color: C.textMuted }}>Overpotential (mV)</th>
                  <th className="text-right py-2 px-2 font-semibold" style={{ color: C.textMuted }}>Tafel (mV/dec)</th>
                  <th className="text-right py-2 px-2 font-semibold" style={{ color: C.textMuted }}>Stability</th>
                  <th className="text-right py-2 px-2 font-semibold" style={{ color: C.textMuted }}>Selectivity</th>
                  <th className="text-right py-2 px-2 font-semibold" style={{ color: C.textMuted }}>Cost Eff.</th>
                </tr>
              </thead>
              <tbody>
                {catalysts.map((c) => (
                  <tr key={c.name} style={{ borderBottom: `1px solid ${C.border}`, transition: "transform 0.2s" }} onMouseEnter={() => setHoveredIdx(catalysts.indexOf(c))} onMouseLeave={() => setHoveredIdx(null)} className={cn(hoveredIdx === catalysts.indexOf(c) && "scale-[1.01]")}>
                    <td className="py-2 px-2"><div className="flex items-center gap-2"><span className="h-6 w-6 rounded flex items-center justify-center text-[9px] font-bold text-white" style={{ background: c.color }}>{c.name.slice(0, 2)}</span><span className="font-semibold" style={{ color: C.text }}>{c.name}</span><span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded-full", tierStyles[c.tier] ?? "")}>{c.tier}</span></div></td>
                    <td className="text-right py-2 px-2 font-mono tabular-nums" style={{ color: c.tof === bestVal.tof ? C.accent : C.text, background: c.tof === bestVal.tof ? `${C.accent}10` : undefined }}>{c.tof === bestVal.tof && <Star className="inline h-3 w-3 mr-0.5" style={{ color: C.accent }} />}{c.tof.toLocaleString()}</td>
                    <td className="text-right py-2 px-2 font-mono tabular-nums" style={{ color: c.overpotential === bestVal.overpotential ? C.accent : C.text, background: c.overpotential === bestVal.overpotential ? `${C.accent}10` : undefined }}>{c.overpotential === bestVal.overpotential && <Star className="inline h-3 w-3 mr-0.5" style={{ color: C.accent }} />}{c.overpotential}</td>
                    <td className="text-right py-2 px-2 font-mono tabular-nums" style={{ color: c.tafel === bestVal.tafel ? C.accent : C.text, background: c.tafel === bestVal.tafel ? `${C.accent}10` : undefined }}>{c.tafel === bestVal.tafel && <Star className="inline h-3 w-3 mr-0.5" style={{ color: C.accent }} />}{c.tafel}</td>
                    <td className="text-right py-2 px-2 font-mono tabular-nums" style={{ color: c.stability === bestVal.stability ? C.accent : C.text, background: c.stability === bestVal.stability ? `${C.accent}10` : undefined }}>{c.stability === bestVal.stability && <Star className="inline h-3 w-3 mr-0.5" />}{c.stability}</td>
                    <td className="text-right py-2 px-2 font-mono tabular-nums" style={{ color: c.selectivity === bestVal.selectivity ? C.accent : C.text, background: c.selectivity === bestVal.selectivity ? `${C.accent}10` : undefined }}>{c.selectivity === bestVal.selectivity && <Star className="inline h-3 w-3 mr-0.5" />}{c.selectivity}</td>
                    <td className="text-right py-2 px-2 font-mono tabular-nums" style={{ color: c.costEfficiency === bestVal.costEfficiency ? C.accent : C.text, background: c.costEfficiency === bestVal.costEfficiency ? `${C.accent}10` : undefined }}>{c.costEfficiency === bestVal.costEfficiency && <Star className="inline h-3 w-3 mr-0.5" />}{c.costEfficiency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-5 flex justify-between items-center pt-4" style={{ borderTop: `1px solid ${C.border}` }}>
            <span className="text-[12px]" style={{ color: C.textMuted }}>Showing {catalysts.length} catalysts - normalised to 1 M, 25 C</span>
            <span className="text-[12px] font-mono" style={{ color: C.textMuted }}>data: community benchmark v2.4</span>
          </div>
        </div>
      </div>
    </div>
  );
}
