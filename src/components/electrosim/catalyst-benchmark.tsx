"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Trophy,
  TrendingDown,
  TrendingUp,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Medal,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

const EASE = [0.25, 1, 0.5, 1] as const;

type Catalyst = {
  name: string;
  formula: string;
  overpotential: number;
  tafel: number;
  tof: number;
  color: string;
  abbr: string;
};

const DATA: Catalyst[] = [
  { name: "Pt/C", formula: "Pt/C 20%", overpotential: 110, tafel: 30, tof: 912, color: "#06B6D4", abbr: "Pt" },
  { name: "RuO₂", formula: "RuO₂", overpotential: 180, tafel: 55, tof: 480, color: "#10B981", abbr: "Ru" },
  { name: "NiFe-LDH", formula: "NiFe-LDH", overpotential: 240, tafel: 42, tof: 1240, color: "#8B5CF6", abbr: "Ni" },
  { name: "CoP", formula: "CoP nano", overpotential: 210, tafel: 51, tof: 670, color: "#D946EF", abbr: "Co" },
  { name: "MoS₂", formula: "MoS₂ edge", overpotential: 320, tafel: 68, tof: 210, color: "#F59E0B", abbr: "Mo" },
  { name: "Fe-N-C", formula: "Fe–N₄/C", overpotential: 380, tafel: 75, tof: 1540, color: "#EF4444", abbr: "Fe" },
];

type Metric = "overpotential" | "tafel" | "tof";

/* ════════════════════════════════════════════════════════════════════════════
 * 3D BAR CHART - CSS 3D transforms + glassmorphism, animate from zero on mount,
 * FLIP re-sort on metric toggle, synchronized hover spotlight
 * ════════════════════════════════════════════════════════════════════════════ */
function BarChart3D({
  metric,
  hoveredIdx,
  onHover,
}: {
  metric: Metric;
  hoveredIdx: number | null;
  onHover: (idx: number | null) => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 200);
    return () => clearTimeout(t);
  }, []);

  // Sort by metric (higher = better for TOF, lower = better for others)
  const sorted = useMemo(() => {
    return [...DATA].sort((a, b) =>
      metric === "tof" ? b[metric] - a[metric] : a[metric] - b[metric]
    );
  }, [metric]);

  const maxVal = Math.max(...sorted.map((d) => d[metric]));

  return (
    <div className="chart-3d-container h-[340px] flex items-end justify-center gap-3 sm:gap-5 px-4 pb-4">
      {sorted.map((c, i) => {
        const heightPct = (c[metric] / maxVal) * 100;
        const isHovered = hoveredIdx === DATA.indexOf(c);
        const isDimmed = hoveredIdx !== null && !isHovered;
        return (
          <motion.div
            key={c.name}
            layout
            layoutId={`bar-${c.name}`}
            transition={{ layout: { duration: 0.6, ease: EASE } }}
            className={cn(
              "bar-3d flex flex-col items-center justify-end relative cursor-pointer",
              isHovered && "bench-spotlight",
              isDimmed && "bench-dimmed"
            )}
            onMouseEnter={() => onHover(DATA.indexOf(c))}
            onMouseLeave={() => onHover(null)}
            style={{ width: "14%", maxWidth: 80 }}
          >
            {/* Value label above bar */}
            <motion.div
              className="text-[12px] font-mono font-bold tabular-nums mb-1.5 whitespace-nowrap"
              style={{ color: c.color }}
              initial={{ opacity: 0 }}
              animate={{ opacity: mounted ? 1 : 0 }}
              transition={{ delay: 0.3 + i * 0.08 }}
            >
              {c[metric].toLocaleString()}
            </motion.div>

            {/* The 3D bar */}
            <div
              className="bar-3d-highlight w-full rounded-t-lg relative"
              style={{
                height: mounted ? `${heightPct * 2.6}px` : "0px",
                background: `linear-gradient(180deg, ${c.color}, ${c.color}cc 60%, ${c.color}88)`,
                boxShadow: isHovered
                  ? `0 0 24px ${c.color}66, 0 8px 32px ${c.color}33, inset 0 1px 0 rgba(255,255,255,0.3)`
                  : `0 4px 16px ${c.color}22, inset 0 1px 0 rgba(255,255,255,0.2)`,
                transition: "height 0.8s cubic-bezier(0.25,1,0.5,1), box-shadow 0.3s ease",
                transitionDelay: `${i * 0.08}s`,
              }}
            >
              {/* Glassmorphism overlay */}
              <div className="bar-3d-glass absolute inset-0 rounded-t-lg" />
              {/* Top face (3D) */}
              <div
                className="absolute -top-1 left-0 right-0 h-2 rounded-t-md"
                style={{ background: `${c.color}ff`, transform: "translateZ(4px)" }}
              />
            </div>

            {/* Catalyst label below bar */}
            <motion.div
              className="mt-2 flex flex-col items-center"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: mounted ? 1 : 0, y: mounted ? 0 : 10 }}
              transition={{ delay: 0.4 + i * 0.08 }}
            >
              <span
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[10px] font-bold font-mono text-white mb-1"
                style={{ background: c.color, boxShadow: `0 2px 8px ${c.color}44` }}
              >
                {c.abbr}
              </span>
              <span className="text-[11px] font-semibold text-[#E5E5E5]">{c.name}</span>
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * RACING PROGRESS BARS - staggered fill on scroll into view
 * ════════════════════════════════════════════════════════════════════════════ */
function RacingBars({
  metric,
  hoveredIdx,
  onHover,
}: {
  metric: Metric;
  hoveredIdx: number | null;
  onHover: (idx: number | null) => void;
}) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setVisible(true);
            obs.disconnect();
          }
        });
      },
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const sorted = useMemo(() => {
    return [...DATA].sort((a, b) =>
      metric === "tof" ? b[metric] - a[metric] : a[metric] - b[metric]
    );
  }, [metric]);

  const ranges = {
    overpotential: { min: Math.min(...DATA.map((d) => d.overpotential)), max: Math.max(...DATA.map((d) => d.overpotential)) },
    tafel: { min: Math.min(...DATA.map((d) => d.tafel)), max: Math.max(...DATA.map((d) => d.tafel)) },
    tof: { min: Math.min(...DATA.map((d) => d.tof)), max: Math.max(...DATA.map((d) => d.tof)) },
  };
  const barWidth = (key: Metric, val: number) => {
    const { min, max } = ranges[key];
    if (max === min) return 100;
    return key === "tof"
      ? ((val - min) / (max - min)) * 100
      : ((max - val) / (max - min)) * 100;
  };

  return (
    <div ref={ref} className="space-y-3">
      <AnimatePresence mode="popLayout">
        {sorted.map((c, i) => {
          const origIdx = DATA.indexOf(c);
          const isHovered = hoveredIdx === origIdx;
          const isDimmed = hoveredIdx !== null && !isHovered;
          return (
            <motion.div
              key={c.name}
              layout
              layoutId={`row-${c.name}`}
              transition={{ layout: { duration: 0.5, ease: EASE } }}
              onMouseEnter={() => onHover(origIdx)}
              onMouseLeave={() => onHover(null)}
              className={cn(
                "flex items-center gap-4 rounded-xl px-4 py-3 transition-all cursor-default",
                isHovered ? "bg-[#161616] shadow-lg scale-[1.02]" : "bg-[#0A0A0A]",
                isDimmed && "bench-dimmed"
              )}
              style={{
                border: isHovered ? `1px solid ${c.color}40` : "1px solid transparent",
                boxShadow: isHovered ? `0 8px 24px ${c.color}15` : undefined,
              }}
            >
              <div className="flex items-center gap-2.5 w-36 shrink-0">
                <span
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[11px] font-bold font-mono text-white shrink-0"
                  style={{ background: c.color, boxShadow: `0 2px 8px ${c.color}44` }}
                >
                  {c.abbr}
                </span>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#E5E5E5] truncate">{c.name}</div>
                  <div className="text-[10.5px] text-[#525252] font-mono truncate">{c.formula}</div>
                </div>
              </div>

              <div className="flex-1 h-7 rounded-md bg-[#262626] overflow-hidden relative">
                <motion.div
                  className="h-full rounded-md flex items-center justify-end pr-2.5"
                  style={{
                    background: `linear-gradient(90deg, ${c.color}88, ${c.color})`,
                    boxShadow: i === 0 ? `0 0 8px ${c.color}55` : undefined,
                  }}
                  initial={{ width: 0 }}
                  animate={{ width: visible ? `${barWidth(metric, c[metric])}%` : "0%" }}
                  transition={{ duration: 0.9, ease: EASE, delay: i * 0.1 }}
                >
                  <span className="font-mono text-[11px] font-bold text-white tabular-nums">
                    {c[metric].toLocaleString()}
                  </span>
                </motion.div>
              </div>

              {i === 0 && (
                <Trophy className="h-4 w-4 text-[#F59E0B] shrink-0" />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAIN CATALYST BENCHMARK
 * ════════════════════════════════════════════════════════════════════════════ */
export function CatalystBenchmark() {
  const [metric, setMetric] = useState<Metric>("tof");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Force light bg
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

  const metricLabel = metric === "overpotential" ? "Overpotential (mV)" : metric === "tafel" ? "Tafel Slope (mV/dec)" : "TOF (s⁻¹)";
  const metricDir = metric === "tof" ? "higher" : "lower";

  return (
    <div className="dark-bg min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="max-w-[1300px] mx-auto">
        {/* Header */}
        <div className="mb-7 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#161616]/80 backdrop-blur px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#D946EF] mb-3">
              <Trophy className="h-3.5 w-3.5" /> Benchmarking
            </div>
            <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#E5E5E5]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
              Catalyst Benchmark
            </h1>
            <p className="mt-1 text-[14px] text-[#737373]">
              Compare electrocatalysts by overpotential, Tafel slope, and turnover frequency. Hover any row or bar to spotlight it.
            </p>
          </div>
          <div className="flex gap-3 text-[12px] text-[#525252]">
            <span className="inline-flex items-center gap-1.5">
              <TrendingDown className="h-3.5 w-3.5 text-[#06B6D4]" /> lower is better
            </span>
            <span className="inline-flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-[#10B981]" /> higher is better
            </span>
          </div>
        </div>

        {/* Metric toggle - fluid FLIP */}
        <div className="flex items-center justify-between mb-5">
          <div className="text-[14px] font-semibold text-[#E5E5E5]">
            {metricLabel} <span className="text-[12px] font-normal text-[#525252]">· {metricDir} is better</span>
          </div>
          <div className="inline-flex rounded-xl border border-[#2A2A2A] bg-[#161616] overflow-hidden shadow-sm">
            {([
              { k: "overpotential" as Metric, label: "η (mV)" },
              { k: "tafel" as Metric, label: "Tafel" },
              { k: "tof" as Metric, label: "TOF" },
            ]).map((m) => (
              <button
                key={m.k}
                onClick={() => setMetric(m.k)}
                className={cn(
                  "px-4 py-2 text-[12.5px] font-semibold transition-all relative",
                  metric === m.k ? "text-white" : "text-[#525252] hover:text-[#E5E5E5]"
                )}
              >
                {metric === m.k && (
                  <motion.div
                    layoutId="metric-pill"
                    className="absolute inset-0 rounded-lg"
                    style={{ background: "linear-gradient(135deg, #8B5CF6, #D946EF)" }}
                    transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  />
                )}
                <span className="relative z-10">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 3D Bar Chart */}
        <div className="bench-card p-6 mb-6">
          <h2 className="text-[14px] font-semibold text-[#E5E5E5] mb-4">3D Comparison Chart</h2>
          <BarChart3D metric={metric} hoveredIdx={hoveredIdx} onHover={setHoveredIdx} />
        </div>

        {/* Racing progress bars table */}
        <div className="bench-card p-6">
          <h2 className="text-[14px] font-semibold text-[#E5E5E5] mb-4">Ranked Performance</h2>
          <RacingBars metric={metric} hoveredIdx={hoveredIdx} onHover={setHoveredIdx} />
          <div className="mt-5 flex justify-between items-center border-t border-[#262626] pt-4">
            <span className="text-[12px] text-[#525252]">
              Showing {DATA.length} catalysts · normalised to 1 M, 25 °C
            </span>
            <span className="text-[12px] font-mono text-[#525252]">data: community benchmark v2.4</span>
          </div>
        </div>
      </div>
    </div>
  );
}
