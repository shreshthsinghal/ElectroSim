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

type Catalyst = { name: string; formula: string; overpotential: number; tafel: number; tof: number; color: string; class: string };

const DATA: Catalyst[] = [
  { name: "Pt/C", formula: "Pt/C 20%", overpotential: 110, tafel: 30, tof: 912, color: "#F0F6FC", class: "Noble metal" },
  { name: "RuO₂", formula: "RuO₂", overpotential: 180, tafel: 55, tof: 480, color: "#00FF94", class: "Metal oxide" },
  { name: "NiFe-LDH", formula: "NiFe-LDH", overpotential: 240, tafel: 42, tof: 1240, color: "#22D3EE", class: "Layered DH" },
  { name: "CoP", formula: "CoP nano", overpotential: 210, tafel: 51, tof: 670, color: "#A78BFA", class: "Phosphide" },
  { name: "MoS₂", formula: "MoS₂ edge", overpotential: 320, tafel: 68, tof: 210, color: "#FBBF24", class: "Chalcogenide" },
  { name: "Fe-N-C", formula: "Fe–N₄/C", overpotential: 380, tafel: 75, tof: 1540, color: "#FF0080", class: "Single-atom" },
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

  const barWidth = (key: SortKey, val: number) => { const { min, max } = ranges[key]; if (max === min) return 100; return key === "tof" ? ((val - min) / (max - min)) * 100 : ((max - val) / (max - min)) * 100; };
  const sorted = useMemo(() => [...DATA].sort((a, b) => { const diff = a[sortKey] - b[sortKey]; return sortDir === "asc" ? diff : -diff; }), [sortKey, sortDir]);
  const toggleSort = (key: SortKey) => { if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc"); else { setSortKey(key); setSortDir(key === "tof" ? "desc" : "asc"); } };
  const chartData = useMemo(() => [...DATA].sort((a, b) => chartMetric === "tof" ? b[chartMetric] - a[chartMetric] : a[chartMetric] - b[chartMetric]), [chartMetric]);
  const SortIcon = ({ k }: { k: SortKey }) => sortKey !== k ? <ArrowUpDown className="h-3 w-3 text-[#64748B] opacity-60" /> : sortDir === "asc" ? <ArrowUp className="h-3 w-3 text-[#22D3EE]" /> : <ArrowDown className="h-3 w-3 text-[#22D3EE]" />;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full glass px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#FBBF24] mb-3">
            <Trophy className="h-3.5 w-3.5" style={{ color: "#FBBF24" }} />Benchmarking
          </div>
          <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#F0F6FC]" style={{ fontFamily: "var(--font-space-grotesk)" }}>Catalyst Benchmark</h1>
          <p className="mt-1 text-[14px] text-[#94A3B8]">Compare electrocatalysts by overpotential, Tafel slope, and turnover frequency. Lower overpotential/Tafel and higher TOF = better.</p>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-[#64748B]">
          <span className="inline-flex items-center gap-1.5"><TrendingDown className="h-3.5 w-3.5 text-[#22D3EE]" />lower is better</span>
          <span className="inline-flex items-center gap-1.5"><TrendingUp className="h-3.5 w-3.5 text-[#00FF94]" />higher is better</span>
        </div>
      </div>

      <div className="rounded-2xl glass p-5 mb-6 scanlines relative">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[14px] font-semibold text-[#F0F6FC]">Comparison Chart</h2>
          <div className="flex gap-1 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-0.5">
            {(["overpotential", "tafel", "tof"] as const).map((m) => (
              <button key={m} onClick={() => setChartMetric(m)} className={cn("rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors", chartMetric === m ? "bg-[#22D3EE] text-[#05070D]" : "text-[#94A3B8] hover:bg-[#0F1421]")}>
                {m === "overpotential" ? "η (mV)" : m === "tafel" ? "Tafel" : "TOF"}
              </button>
            ))}
          </div>
        </div>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, bottom: 8, left: 8 }}>
              <CartesianGrid stroke="#0F1421" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: "#64748B", fontSize: 11, fontFamily: "ui-monospace, monospace" }} axisLine={{ stroke: "#1F2937" }} tickLine={false} />
              <YAxis tick={{ fill: "#64748B", fontSize: 11, fontFamily: "ui-monospace, monospace" }} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: "#0F1421" }} contentStyle={{ background: "#0F1421", border: "1px solid #1F2937", borderRadius: 10, boxShadow: "0 0 20px rgba(34,211,238,0.15)", fontSize: 12 }} />
              <Bar dataKey={chartMetric} radius={[6, 6, 0, 0]} maxBarSize={48}>
                {chartData.map((d, i) => <Cell key={i} fill={d.color} style={{ filter: `drop-shadow(0 0 6px ${d.color}80)` }} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl glass overflow-hidden glow-cyan-sm">
        <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3.5 border-b border-[#1F2937] bg-[#05070D]/30">
          <div className="col-span-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Catalyst</div>
          {(["overpotential", "tafel", "tof"] as const).map((k) => (
            <button key={k} onClick={() => toggleSort(k)} className="col-span-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] hover:text-[#22D3EE] transition-colors text-left">
              {k === "overpotential" ? "Overpotential" : k === "tafel" ? "Tafel Slope" : "TOF"}
              <SortIcon k={k} />
              <span className="font-normal normal-case tracking-normal text-[10px] text-[#64748B]">({k === "overpotential" ? "mV" : k === "tafel" ? "mV/dec" : "s⁻¹"})</span>
            </button>
          ))}
        </div>
        <div className="divide-y divide-[#0F1421]">
          {sorted.map((c, i) => {
            const isTop = i === 0;
            return (
              <motion.div key={c.name} layout transition={{ type: "spring", stiffness: 380, damping: 32 }} className={cn("group grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 px-5 py-4 hover:bg-[#0F1421]/40 transition-colors", isTop && "bg-[#FBBF24]/[0.04]")}>
                <div className="col-span-3 flex items-center gap-3">
                  <span className="readout text-[11px] text-[#64748B] w-5 tabular-nums flex items-center gap-1">{isTop ? <Medal className="h-3.5 w-3.5 text-[#FBBF24]" style={{ color: "#FBBF24" }} /> : i + 1}</span>
                  <span className="h-9 w-9 rounded-lg shrink-0 border border-[#1F2937] flex items-center justify-center text-[10px] font-bold readout text-white" style={{ backgroundColor: c.color, boxShadow: `0 0 12px ${c.color}40` }}>{c.name.slice(0, 2)}</span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#F0F6FC] truncate">{c.name}</div>
                    <div className="text-[11px] text-[#64748B] readout truncate">{c.formula} · {c.class}</div>
                  </div>
                </div>
                {(["overpotential", "tafel", "tof"] as const).map((k) => (
                  <div key={k} className="col-span-3 flex md:flex-col gap-2 md:gap-1 items-center md:items-stretch">
                    <div className="flex items-baseline gap-1.5">
                      <span className="readout text-[15px] font-semibold text-[#F0F6FC] tabular-nums">{k === "tof" ? c[k].toLocaleString() : c[k]}</span>
                      {k === "tof" ? <TrendingUp className="h-3 w-3 text-[#00FF94]" /> : <TrendingDown className="h-3 w-3 text-[#22D3EE]" />}
                    </div>
                    <div className="flex-1 h-1.5 w-full rounded-full bg-[#0F1421] overflow-hidden">
                      <motion.div className="h-full rounded-full" style={{ background: k === "tof" ? "linear-gradient(to right, #00FF94, #22D3EE)" : "linear-gradient(to right, #22D3EE, #00FF94)", boxShadow: k === "tof" ? "0 0 8px rgba(0,255,148,0.5)" : "0 0 8px rgba(34,211,238,0.5)" }} initial={{ width: 0 }} animate={{ width: `${barWidth(k, c[k])}%` }} transition={{ duration: 0.7, ease: "easeOut" }} />
                    </div>
                  </div>
                ))}
              </motion.div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-[#1F2937] bg-[#05070D]/30">
          <span className="text-[11.5px] text-[#64748B] flex items-center gap-1.5"><Zap className="h-3 w-3" />Showing <span className="readout font-semibold text-[#F0F6FC]">{DATA.length}</span> catalysts · normalised to 1 M, 25 °C</span>
          <span className="readout text-[11px] text-[#64748B]">data: community benchmark v2.4</span>
        </div>
      </div>
    </div>
  );
}
