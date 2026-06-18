"use client";

import { useState, useMemo } from "react";
import { motion } from "framer-motion";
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
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import { cn } from "@/lib/utils";

type Catalyst = {
  name: string; formula: string; overpotential: number; tafel: number; tof: number;
  color: string; class: string;
};

const DATA: Catalyst[] = [
  { name: "Pt/C", formula: "Pt/C 20%", overpotential: 110, tafel: 30, tof: 912, color: "#0F172A", class: "Noble metal" },
  { name: "RuO₂", formula: "RuO₂", overpotential: 180, tafel: 55, tof: 480, color: "#15803D", class: "Metal oxide" },
  { name: "NiFe-LDH", formula: "NiFe-LDH", overpotential: 240, tafel: 42, tof: 1240, color: "#0891A8", class: "Layered DH" },
  { name: "CoP", formula: "CoP nano", overpotential: 210, tafel: 51, tof: 670, color: "#7C3AED", class: "Phosphide" },
  { name: "MoS₂", formula: "MoS₂ edge", overpotential: 320, tafel: 68, tof: 210, color: "#C2780A", class: "Chalcogenide" },
  { name: "Fe-N-C", formula: "Fe–N₄/C", overpotential: 380, tafel: 75, tof: 1540, color: "#0D9F7C", class: "Single-atom" },
];

type SortKey = "overpotential" | "tafel" | "tof";

export function CatalystBenchmark() {
  const [sortKey, setSortKey] = useState<SortKey>("tof");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [chartMetric, setChartMetric] = useState<SortKey>("tof");

  const ranges = useMemo(() => ({
    overpotential: { min: Math.min(...DATA.map(d => d.overpotential)), max: Math.max(...DATA.map(d => d.overpotential)) },
    tafel: { min: Math.min(...DATA.map(d => d.tafel)), max: Math.max(...DATA.map(d => d.tafel)) },
    tof: { min: Math.min(...DATA.map(d => d.tof)), max: Math.max(...DATA.map(d => d.tof)) },
  }), []);

  const barWidth = (key: SortKey, val: number) => {
    const { min, max } = ranges[key];
    if (max === min) return 100;
    return key === "tof" ? ((val - min) / (max - min)) * 100 : ((max - val) / (max - min)) * 100;
  };

  const sorted = useMemo(() => {
    const arr = [...DATA];
    arr.sort((a, b) => { const diff = a[sortKey] - b[sortKey]; return sortDir === "asc" ? diff : -diff; });
    return arr;
  }, [sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir(key === "tof" ? "desc" : "asc"); }
  };

  const chartData = useMemo(() => {
    return [...DATA].sort((a, b) => chartMetric === "tof" ? b[chartMetric] - a[chartMetric] : a[chartMetric] - b[chartMetric]);
  }, [chartMetric]);

  const SortIcon = ({ k }: { k: SortKey }) => sortKey !== k ? <ArrowUpDown className="h-3 w-3 text-[#94A3B8] opacity-60" /> : sortDir === "asc" ? <ArrowUp className="h-3 w-3 text-[#0891A8]" /> : <ArrowDown className="h-3 w-3 text-[#0891A8]" />;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C2780A]/25 bg-[#C2780A]/8 px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#C2780A] mb-3">
            <Trophy className="h-3.5 w-3.5" /> Benchmarking
          </div>
          <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk)" }}>
            Catalyst Benchmark
          </h1>
          <p className="mt-1 text-[14px] text-[#475569]">
            Compare electrocatalysts by overpotential, Tafel slope, and turnover frequency. Lower overpotential/Tafel and higher TOF = better.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5"><TrendingDown className="h-3.5 w-3.5 text-[#0891A8]" />lower is better</span>
          <span className="inline-flex items-center gap-1.5"><TrendingUp className="h-3.5 w-3.5 text-[#0D9F7C]" />higher is better</span>
        </div>
      </div>

      {/* Chart */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-sm p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[14px] font-semibold text-[#0F172A]">Comparison Chart</h2>
          <div className="flex gap-1 rounded-lg border border-[#E2E8F0] p-0.5">
            {(["overpotential", "tafel", "tof"] as const).map((m) => (
              <button key={m} onClick={() => setChartMetric(m)} className={cn("rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors", chartMetric === m ? "bg-[#0891A8] text-white" : "text-[#475569] hover:bg-[#EEF2F7]")}>
                {m === "overpotential" ? "η (mV)" : m === "tafel" ? "Tafel" : "TOF"}
              </button>
            ))}
          </div>
        </div>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, bottom: 8, left: 8 }}>
              <CartesianGrid stroke="#F1F5F9" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: "#475569", fontSize: 11, fontFamily: "ui-monospace, monospace" }} axisLine={{ stroke: "#E2E8F0" }} tickLine={false} />
              <YAxis tick={{ fill: "#475569", fontSize: 11, fontFamily: "ui-monospace, monospace" }} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: "#F7F9FC" }} contentStyle={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 10, boxShadow: "0 4px 12px rgba(15,23,42,0.08)", fontSize: 12 }} />
              <Bar dataKey={chartMetric} radius={[6, 6, 0, 0]} maxBarSize={48}>
                {chartData.map((d, i) => <Cell key={i} fill={d.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-md overflow-hidden">
        <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3.5 border-b border-[#E2E8F0] bg-[#FAFBFC]">
          <div className="col-span-3 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Catalyst</div>
          {(["overpotential", "tafel", "tof"] as const).map((k) => (
            <button key={k} onClick={() => toggleSort(k)} className="col-span-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] hover:text-[#0F172A] transition-colors text-left">
              {k === "overpotential" ? "Overpotential" : k === "tafel" ? "Tafel Slope" : "TOF"}
              <SortIcon k={k} />
              <span className="font-normal normal-case tracking-normal text-[10px] text-[#CBD5E1]">({k === "overpotential" ? "mV" : k === "tafel" ? "mV/dec" : "s⁻¹"})</span>
            </button>
          ))}
        </div>
        <div className="divide-y divide-[#F1F5F9]">
          {sorted.map((c, i) => {
            const isTop = i === 0;
            return (
              <motion.div key={c.name} layout transition={{ type: "spring", stiffness: 380, damping: 32 }} className={cn("group grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 px-5 py-4 hover:bg-[#FAFBFC] transition-colors", isTop && "bg-[#C2780A]/[0.04]")}>
                <div className="col-span-3 flex items-center gap-3">
                  <span className="font-mono text-[11px] text-[#94A3B8] w-5 tabular-nums flex items-center gap-1">{isTop ? <Medal className="h-3.5 w-3.5 text-[#C2780A]" /> : i + 1}</span>
                  <span className="h-9 w-9 rounded-lg shrink-0 border border-[#E2E8F0] flex items-center justify-center text-[10px] font-bold font-mono text-white" style={{ backgroundColor: c.color }}>{c.name.slice(0, 2)}</span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#0F172A] truncate">{c.name}</div>
                    <div className="text-[11px] text-[#94A3B8] font-mono truncate">{c.formula} · {c.class}</div>
                  </div>
                </div>
                {(["overpotential", "tafel", "tof"] as const).map((k) => (
                  <div key={k} className="col-span-3 flex md:flex-col gap-2 md:gap-1 items-center md:items-stretch">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-[15px] font-semibold text-[#0F172A] tabular-nums">{k === "tof" ? c[k].toLocaleString() : c[k]}</span>
                      {k === "tof" ? <TrendingUp className="h-3 w-3 text-[#0D9F7C]" /> : <TrendingDown className="h-3 w-3 text-[#0891A8]" />}
                    </div>
                    <div className="flex-1 h-1.5 w-full rounded-full bg-[#EEF2F7] overflow-hidden">
                      <motion.div className={cn("h-full rounded-full", k === "tof" ? "bg-gradient-to-r from-[#0D9F7C] to-[#15803D]" : "bg-gradient-to-r from-[#0891A8] to-[#0B7E92]")} initial={{ width: 0 }} animate={{ width: `${barWidth(k, c[k])}%` }} transition={{ duration: 0.7, ease: "easeOut" }} />
                    </div>
                  </div>
                ))}
              </motion.div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-[#E2E8F0] bg-[#FAFBFC]">
          <span className="text-[11.5px] text-[#94A3B8] flex items-center gap-1.5"><Zap className="h-3 w-3" /> Showing <span className="font-mono font-semibold text-[#0F172A]">{DATA.length}</span> catalysts · normalised to 1 M, 25 °C</span>
          <span className="font-mono text-[11px] text-[#CBD5E1]">data: community benchmark v2.4</span>
        </div>
      </div>
    </div>
  );
}
