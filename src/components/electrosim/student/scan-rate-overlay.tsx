"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Layers,
  Play,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Zap,
  TrendingUp,
  Table as TableIcon,
  ScatterChart,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { SolverId } from "@/lib/electrosim-types";

/* ══ Palette ══════════════════════════════════════════════════════════════════ */
const C = {
  bg: "#0A0E1A",
  surface: "#0F1421",
  surfaceAlt: "#161B2C",
  border: "#1F2937",
  borderAlt: "#2A3447",
  text: "#E5E5E5",
  textSec: "#A3A3A3",
  textMuted: "#737373",
  textDim: "#525252",
  accent: "#06B6D4",
  accent2: "#8B5CF6",
  accent3: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
};

const SOLVERS: { id: SolverId; short: string; label: string }[] = [
  { id: "newton", short: "CN", label: "Crank-Nicolson" },
  { id: "rk4", short: "EFD", label: "EFD (RK4)" },
  { id: "bdf", short: "FIRM-BDF", label: "FIRM (BDF)" },
  { id: "adam", short: "FIRM-Adam", label: "FIRM (Adam)" },
];

const SCAN_RATES = [10, 25, 50, 100, 200, 500];

const CURVE_COLORS = [
  "#06B6D4", // cyan
  "#8B5CF6", // violet
  "#10B981", // emerald
  "#F59E0B", // amber
  "#EC4899", // pink
  "#3B82F6", // blue
  "#A855F7", // purple
];

/* ══ API response shape (mirrors /api/simulate/multi-scan) ════════════════════ */
interface MultiScanResult {
  scanRate: number;
  curveData: { potential: number; current: number }[];
  ipc: number;
  Epc: number;
  lambda: number;
  regime: string;
}
interface MultiScanResponse {
  scanRates: number[];
  results: MultiScanResult[];
  ipVsSqrtV: { scanRate: number; sqrtV: number; ipc: number }[];
  linearFit: { slope: number; intercept: number; r2: number } | null;
  isDiffusionControlled: boolean;
}

/* ══ Formatting helpers ══════════════════════════════════════════════════════ */
function fmt(v: number | null | undefined, digits = 2): string {
  if (v == null || Number.isNaN(v)) return "—";
  if (Math.abs(v) >= 1000) return v.toExponential(digits);
  if (Math.abs(v) < 0.001 && v !== 0) return v.toExponential(digits);
  return v.toFixed(digits);
}

function fmtShort(v: number): string {
  if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1) + "k";
  if (Math.abs(v) >= 100) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(0);
  if (Math.abs(v) >= 1) return v.toFixed(1);
  return v.toFixed(2);
}

function niceTicks(min: number, max: number, count = 5): number[] {
  if (min === max) return [min];
  const range = max - min;
  const rawStep = range / count;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let step: number;
  if (norm < 1.5) step = 1 * mag;
  else if (norm < 3) step = 2 * mag;
  else if (norm < 7) step = 5 * mag;
  else step = 10 * mag;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

/* ════════════════════════════════════════════════════════════════════════════
 * MultiCvChart — overlays multiple CV curves on a single SVG canvas
 * ════════════════════════════════════════════════════════════════════════════ */
interface MultiCvChartProps {
  series: { scanRate: number; data: { potential: number; current: number }[]; color: string }[];
  height?: number;
}

function MultiCvChart({ series, height = 360 }: MultiCvChartProps) {
  const W = 760;
  const H = 360;
  const PAD_L = 56;
  const PAD_R = 24;
  const PAD_T = 24;
  const PAD_B = 44;

  const layout = useMemo(() => {
    const all = series.flatMap((s) => s.data);
    if (!all.length) return null;
    const pots = all.map((d) => d.potential);
    const curs = all.map((d) => d.current);
    const minP = Math.min(...pots);
    const maxP = Math.max(...pots);
    const minC = Math.min(...curs, 0);
    const maxC = Math.max(...curs, 0);
    const yPad = (maxC - minC) * 0.08 || 1;
    const yMin = minC - yPad;
    const yMax = maxC + yPad;
    const x = (p: number) => {
      const t = (p - minP) / (maxP - minP || 1);
      return PAD_L + (1 - t) * (W - PAD_L - PAD_R); // reversed x-axis
    };
    const y = (c: number) =>
      PAD_T + (1 - (c - yMin) / (yMax - yMin || 1)) * (H - PAD_T - PAD_B);
    return { minP, maxP, yMin, yMax, x, y };
  }, [series]);

  const paths = useMemo(() => {
    if (!layout) return [];
    return series.map((s) => {
      if (!s.data.length) return { ...s, path: "" };
      const path = s.data
        .map((d, i) => `${i === 0 ? "M" : "L"} ${layout.x(d.potential).toFixed(2)} ${layout.y(d.current).toFixed(2)}`)
        .join(" ");
      return { ...s, path };
    });
  }, [series, layout]);

  const xTicks = layout ? niceTicks(layout.minP, layout.maxP, 6) : [];
  const yTicks = layout ? niceTicks(layout.yMin, layout.yMax, 5) : [];
  const zeroY = layout ? layout.y(0) : 0;
  const zeroX = layout ? layout.x(0) : 0;

  return (
    <div
      className="relative w-full rounded-xl border overflow-hidden"
      style={{ background: C.surface, borderColor: C.border, boxShadow: "inset 0 1px 6px rgba(0,0,0,0.4)" }}
    >
      <div style={{ height }} className="w-full">
        {!layout ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px] text-[#525252]">No data</div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-full">
            {xTicks.map((t, i) => (
              <line key={`xg-${i}`} x1={layout.x(t)} y1={PAD_T} x2={layout.x(t)} y2={H - PAD_B} stroke="#141A28" strokeWidth={1} />
            ))}
            {yTicks.map((t, i) => (
              <line key={`yg-${i}`} x1={PAD_L} y1={layout.y(t)} x2={W - PAD_R} y2={layout.y(t)} stroke="#141A28" strokeWidth={1} />
            ))}
            {zeroX >= PAD_L && zeroX <= W - PAD_R && (
              <line x1={zeroX} y1={PAD_T} x2={zeroX} y2={H - PAD_B} stroke={C.border} strokeWidth={1} strokeDasharray="3 3" />
            )}
            <line x1={PAD_L} y1={zeroY} x2={W - PAD_R} y2={zeroY} stroke={C.border} strokeWidth={1} strokeDasharray="3 3" />
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
            {xTicks.map((t, i) => (
              <text key={`xt-${i}`} x={layout.x(t)} y={H - PAD_B + 16} fontSize={10} fill={C.textMuted} textAnchor="middle" fontFamily="ui-monospace, monospace">{fmtShort(t)}</text>
            ))}
            {yTicks.map((t, i) => (
              <text key={`yt-${i}`} x={PAD_L - 8} y={layout.y(t) + 3} fontSize={10} fill={C.textMuted} textAnchor="end" fontFamily="ui-monospace, monospace">{fmtShort(t)}</text>
            ))}
            <text x={(W + PAD_L - PAD_R) / 2} y={H - 8} fontSize={10.5} fill={C.textSec} textAnchor="middle" fontWeight={500}>Potential E (mV)</text>
            <text x={14} y={(H + PAD_T - PAD_B) / 2} fontSize={10.5} fill={C.textSec} textAnchor="middle" fontWeight={500} transform={`rotate(-90 14 ${(H + PAD_T - PAD_B) / 2})`}>Current i (µA)</text>
            {paths.map((p, i) => (
              <path key={`s-${i}`} d={p.path} fill="none" stroke={p.color} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" opacity={0.92} />
            ))}
          </svg>
        )}
      </div>
      {series.length > 0 && (
        <div className="flex items-center flex-wrap gap-3 px-4 py-2 border-t" style={{ borderColor: C.border }}>
          {series.map((s, i) => (
            <span key={i} className="flex items-center gap-1.5 text-[10.5px] text-[#A3A3A3]">
              <span className="inline-block h-2 w-3 rounded-sm" style={{ background: s.color }} />
              {s.scanRate} mV/s
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ══ iₚ vs √v scatter + linear fit ═══════════════════════════════════════════ */
function IpVsSqrtVPlot({
  points,
  fit,
  isDiffusionControlled,
}: {
  points: { scanRate: number; sqrtV: number; ipc: number }[];
  fit: { slope: number; intercept: number; r2: number } | null;
  isDiffusionControlled: boolean;
}) {
  const W = 480;
  const H = 300;
  const PAD_L = 56;
  const PAD_R = 24;
  const PAD_T = 24;
  const PAD_B = 44;

  const layout = useMemo(() => {
    if (!points.length) return null;
    const xs = points.map((p) => p.sqrtV);
    const ys = points.map((p) => p.ipc);
    const minX = 0;
    const maxX = Math.max(...xs) * 1.1;
    const minY = 0;
    const maxY = Math.max(...ys) * 1.1;
    const x = (v: number) => PAD_L + ((v - minX) / (maxX - minX || 1)) * (W - PAD_L - PAD_R);
    const y = (v: number) => PAD_T + (1 - (v - minY) / (maxY - minY || 1)) * (H - PAD_T - PAD_B);
    return { minX, maxX, minY, maxY, x, y };
  }, [points]);

  const fitLine = useMemo(() => {
    if (!layout || !fit) return null;
    const x1 = layout.minX;
    const x2 = layout.maxX;
    const y1 = fit.intercept + fit.slope * x1;
    const y2 = fit.intercept + fit.slope * x2;
    return { x1: layout.x(x1), y1: layout.y(y1), x2: layout.x(x2), y2: layout.y(y2) };
  }, [layout, fit]);

  const xTicks = layout ? niceTicks(layout.minX, layout.maxX, 5) : [];
  const yTicks = layout ? niceTicks(layout.minY, layout.maxY, 4) : [];

  return (
    <div
      className="relative w-full rounded-xl border overflow-hidden"
      style={{ background: C.surface, borderColor: C.border, boxShadow: "inset 0 1px 6px rgba(0,0,0,0.4)" }}
    >
      <div style={{ height: H }} className="w-full">
        {!layout ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px] text-[#525252]">No data</div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-full">
            {xTicks.map((t, i) => (
              <line key={`xg-${i}`} x1={layout.x(t)} y1={PAD_T} x2={layout.x(t)} y2={H - PAD_B} stroke="#141A28" strokeWidth={1} />
            ))}
            {yTicks.map((t, i) => (
              <line key={`yg-${i}`} x1={PAD_L} y1={layout.y(t)} x2={W - PAD_R} y2={layout.y(t)} stroke="#141A28" strokeWidth={1} />
            ))}
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={layout.y(0)} x2={W - PAD_R} y2={layout.y(0)} stroke={C.border} strokeWidth={1} strokeDasharray="3 3" />
            {xTicks.map((t, i) => (
              <text key={`xt-${i}`} x={layout.x(t)} y={H - PAD_B + 16} fontSize={10} fill={C.textMuted} textAnchor="middle" fontFamily="ui-monospace, monospace">{fmtShort(t)}</text>
            ))}
            {yTicks.map((t, i) => (
              <text key={`yt-${i}`} x={PAD_L - 8} y={layout.y(t) + 3} fontSize={10} fill={C.textMuted} textAnchor="end" fontFamily="ui-monospace, monospace">{fmtShort(t)}</text>
            ))}
            <text x={(W + PAD_L - PAD_R) / 2} y={H - 8} fontSize={10.5} fill={C.textSec} textAnchor="middle" fontWeight={500}>√v (√(mV/s))</text>
            <text x={14} y={(H + PAD_T - PAD_B) / 2} fontSize={10.5} fill={C.textSec} textAnchor="middle" fontWeight={500} transform={`rotate(-90 14 ${(H + PAD_T - PAD_B) / 2})`}>i_p (µA)</text>
            {fitLine && (
              <line x1={fitLine.x1} y1={fitLine.y1} x2={fitLine.x2} y2={fitLine.y2} stroke={C.warning} strokeWidth={1.8} strokeDasharray="6 4" opacity={0.9} />
            )}
            {points.map((p, i) => (
              <g key={`pt-${i}`}>
                <circle cx={layout.x(p.sqrtV)} cy={layout.y(p.ipc)} r={5} fill={C.accent} stroke={C.bg} strokeWidth={1.5} />
                <circle cx={layout.x(p.sqrtV)} cy={layout.y(p.ipc)} r={9} fill="none" stroke={C.accent} strokeOpacity={0.25} strokeWidth={1} />
              </g>
            ))}
          </svg>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-t" style={{ borderColor: C.border }}>
        <div className="flex items-center gap-3">
          <span className="text-[10.5px] text-[#A3A3A3]">Linear fit (Randles-Ševčík)</span>
          {fit && (
            <span className="text-[11px] font-mono tabular-nums text-[#E5E5E5]">
              R² = <span style={{ color: fit.r2 > 0.95 ? C.accent3 : C.warning }}>{fit.r2.toFixed(4)}</span>
            </span>
          )}
        </div>
        {fit && (
          <span
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
            style={{
              color: isDiffusionControlled ? C.accent3 : C.warning,
              background: `${isDiffusionControlled ? C.accent3 : C.warning}15`,
              boxShadow: `inset 0 0 0 1px ${isDiffusionControlled ? C.accent3 : C.warning}30`,
            }}
          >
            {isDiffusionControlled ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
            Diffusion Controlled: {isDiffusionControlled ? "YES" : "NO"}
          </span>
        )}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * ScanRateOverlay main component
 * ════════════════════════════════════════════════════════════════════════════ */
export function ScanRateOverlay() {
  const [kcat, setKcat] = useState(50);
  const [solver, setSolver] = useState<SolverId>("bdf");
  const [nElectrons, setNElectrons] = useState<1 | 2 | 3>(1);
  const [selectedRates, setSelectedRates] = useState<number[]>([25, 50, 100, 200, 500]);

  const [data, setData] = useState<MultiScanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  const toggleRate = useCallback((rate: number) => {
    setSelectedRates((prev) =>
      prev.includes(rate) ? prev.filter((r) => r !== rate) : [...prev, rate].sort((a, b) => a - b)
    );
  }, []);

  const runAnalysis = useCallback(async () => {
    if (selectedRates.length < 3) {
      setError("Select at least 3 scan rates for a meaningful overlay.");
      return;
    }
    if (selectedRates.length > 5) {
      setError("Select at most 5 scan rates to keep the overlay readable.");
      return;
    }
    const id = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/simulate/multi-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scanRates: selectedRates,
          kcat,
          alpha: 0.5,
          solver,
          nPoints: 150,
          nElectrons,
        }),
        cache: "no-store",
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => "");
        throw new Error(`Multi-scan failed (${resp.status}): ${txt.slice(0, 200)}`);
      }
      const json = (await resp.json()) as MultiScanResponse;
      if (id === reqIdRef.current) setData(json);
    } catch (e) {
      if (id === reqIdRef.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === reqIdRef.current) setLoading(false);
    }
  }, [selectedRates, kcat, solver, nElectrons]);

  /* Derived data for charts + table */
  const series = useMemo(() => {
    if (!data) return [];
    return data.results
      .filter((r) => r.curveData?.length > 0)
      .map((r, i) => ({
        scanRate: r.scanRate,
        data: r.curveData,
        color: CURVE_COLORS[i % CURVE_COLORS.length],
      }));
  }, [data]);

  const tableRows = useMemo(() => {
    if (!data) return [];
    return data.results
      .filter((r) => r.regime !== "error")
      .map((r) => {
        const sqrtV = Math.sqrt(r.scanRate);
        const ip = Math.abs(r.ipc);
        return {
          scanRate: r.scanRate,
          ip,
          sqrtV,
          ipOverSqrtV: sqrtV > 0 ? ip / sqrtV : 0,
          regime: r.regime,
        };
      })
      .sort((a, b) => a.scanRate - b.scanRate);
  }, [data]);

  /* ══ Render ════════════════════════════════════════════════════════════════ */
  return (
    <div className="min-h-screen bg-[#0A0E1A] text-[#E5E5E5]">
      {/* Header */}
      <header className="border-b border-[#1F2937] bg-gradient-to-r from-[#06B6D4]/10 via-transparent to-[#8B5CF6]/10 px-4 lg:px-8 py-5">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#06B6D4]/15 border border-[#06B6D4]/30">
              <Layers className="h-4.5 w-4.5 text-[#06B6D4]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Scan Rate Overlay</h1>
            <Badge variant="outline" className="ml-1 border-[#1F2937] bg-[#0F1421] text-[10.5px] font-mono text-[#737373]">
              Phase 2.6
            </Badge>
          </div>
          <p className="text-[13px] text-[#737373] ml-11">
            Overlay CV curves across 3–5 scan rates · verify Randles-Ševčík linearity (iₚ ∝ √v) · confirm diffusion control
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6">
        {/* Parameter panel */}
        <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* kcat slider */}
            <div className="lg:col-span-5">
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[#525252]">k_cat (s⁻¹)</label>
                <span className="text-[13px] font-mono tabular-nums text-[#E5E5E5]">{kcat}</span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                step={1}
                value={kcat}
                onChange={(e) => setKcat(Number(e.target.value))}
                className="liquid-slider w-full"
                style={{
                  ["--fill" as string]: `${(kcat / 200) * 100}%`,
                  accentColor: C.accent,
                  background: `linear-gradient(90deg, ${C.accent} ${(kcat / 200) * 100}%, ${C.border} ${(kcat / 200) * 100}%)`,
                }}
              />
              <div className="flex justify-between mt-1 text-[10px] text-[#525252] font-mono">
                <span>0</span>
                <span>100</span>
                <span>200</span>
              </div>
              <p className="mt-1.5 text-[10.5px] text-[#525252]">
                Higher k_cat → catalytic regime (EC&apos;); lower → reversible
              </p>
            </div>

            {/* Solver */}
            <div className="lg:col-span-4">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[#525252] mb-2 block">Solver</label>
              <div className="flex items-center gap-0.5 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-0.5">
                {SOLVERS.map((s) => {
                  const active = solver === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => setSolver(s.id)}
                      title={s.label}
                      className="flex-1 rounded-md px-2 py-1.5 text-[10.5px] font-semibold transition-all"
                      style={{
                        background: active ? `${C.accent}20` : "transparent",
                        color: active ? C.accent : C.textMuted,
                        boxShadow: active ? `inset 0 0 0 1px ${C.accent}50` : "none",
                      }}
                    >
                      {s.short}
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[10.5px] text-[#525252]">
                <Cpu className="h-3 w-3" />
                {SOLVERS.find((s) => s.id === solver)?.label}
              </div>
            </div>

            {/* nElectrons */}
            <div className="lg:col-span-3">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[#525252] mb-2 block">n Electrons</label>
              <div className="flex items-center gap-0.5 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-0.5">
                {([1, 2, 3] as const).map((n) => {
                  const active = nElectrons === n;
                  return (
                    <button
                      key={n}
                      onClick={() => setNElectrons(n)}
                      className="flex-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-all"
                      style={{
                        background: active ? `${C.accent2}20` : "transparent",
                        color: active ? C.accent2 : C.textMuted,
                        boxShadow: active ? `inset 0 0 0 1px ${C.accent2}50` : "none",
                      }}
                    >
                      {n}e⁻
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[10.5px] text-[#525252]">
                <Zap className="h-3 w-3" /> Multi-electron transfer
              </div>
            </div>
          </div>

          {/* Scan rate checkboxes */}
          <div className="mt-5 pt-5 border-t border-[#1F2937]">
            <div className="flex items-center justify-between mb-3">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[#525252]">Scan Rates (select 3–5)</label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#737373]">{selectedRates.length} selected</span>
                <button
                  onClick={() => setSelectedRates(SCAN_RATES)}
                  className="text-[10.5px] text-[#06B6D4] hover:text-[#22D3EE] font-medium transition-colors"
                >
                  All
                </button>
                <span className="text-[#525252]">·</span>
                <button
                  onClick={() => setSelectedRates([])}
                  className="text-[10.5px] text-[#737373] hover:text-[#A3A3A3] font-medium transition-colors"
                >
                  None
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {SCAN_RATES.map((rate) => {
                const checked = selectedRates.includes(rate);
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => toggleRate(rate)}
                    aria-pressed={checked}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-[12.5px] font-mono tabular-nums transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                      checked
                        ? "border-[#06B6D4] bg-[#06B6D4]/10 text-[#06B6D4]"
                        : "border-[#1F2937] bg-[#0A0E1A] text-[#737373] hover:border-[#2A3447] hover:text-[#A3A3A3]"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border transition-colors",
                        checked ? "bg-[#06B6D4] border-[#06B6D4] text-white" : "border-[#2A3447] bg-transparent"
                      )}
                    >
                      {checked && (
                        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="3">
                          <path d="M3 8.5 L6.5 12 L13 4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    {rate}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Run button */}
          <div className="mt-5 pt-5 border-t border-[#1F2937] flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11.5px] text-[#737373]">
              Runs {selectedRates.length} simulation{selectedRates.length === 1 ? "" : "s"} sequentially via{" "}
              <code className="text-[#06B6D4] font-mono">/api/simulate/multi-scan</code>
            </div>
            <Button
              onClick={runAnalysis}
              disabled={loading || selectedRates.length < 3}
              className="bg-[#06B6D4] hover:bg-[#22D3EE] text-[#0A0E1A] font-semibold gap-2"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {loading ? "Running…" : "Run Overlay"}
            </Button>
          </div>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[11.5px] text-[#EF4444]">
              <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
            </div>
          )}
        </div>

        {/* Loading skeleton */}
        {loading && !data && (
          <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-8 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin text-[#06B6D4]" />
            <span className="text-[12px] text-[#737373]">Solving diffusion equations for {selectedRates.length} scan rates…</span>
          </div>
        )}

        {/* Empty state */}
        {!loading && !data && (
          <div className="rounded-2xl border border-dashed border-[#1F2937] bg-[#0A0E1A]/50 p-10 text-center">
            <Layers className="mx-auto h-7 w-7 text-[#525252]" />
            <p className="mt-2 text-[13px] text-[#737373]">Select 3–5 scan rates above and click <span className="text-[#06B6D4] font-semibold">Run Overlay</span> to begin.</p>
            <p className="mt-1 text-[11.5px] text-[#525252]">You&apos;ll see overlaid CV curves, an iₚ vs √v scatter plot with linear fit, and a Randles-Ševčík table.</p>
          </div>
        )}

        {data && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            {/* Summary banner */}
            <div className="rounded-2xl border border-[#1F2937] bg-gradient-to-r from-[#06B6D4]/10 via-transparent to-[#10B981]/10 p-4 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#06B6D4]" />
                <span className="text-[12px] text-[#A3A3A3]">Linear fit (Randles-Ševčík):</span>
              </div>
              <div className="flex items-center gap-2 text-[12px]">
                <span className="text-[#737373]">slope =</span>
                <span className="font-mono tabular-nums text-[#E5E5E5]">{fmt(data.linearFit?.slope)}</span>
                <span className="text-[#525252]">·</span>
                <span className="text-[#737373]">intercept =</span>
                <span className="font-mono tabular-nums text-[#E5E5E5]">{fmt(data.linearFit?.intercept)}</span>
                <span className="text-[#525252]">·</span>
                <span className="text-[#737373]">R² =</span>
                <span className="font-mono tabular-nums font-semibold" style={{ color: (data.linearFit?.r2 ?? 0) > 0.95 ? C.accent3 : C.warning }}>
                  {fmt(data.linearFit?.r2, 4)}
                </span>
              </div>
              <div className="ml-auto">
                {data.isDiffusionControlled ? (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold"
                    style={{ color: C.accent3, background: `${C.accent3}15`, boxShadow: `inset 0 0 0 1px ${C.accent3}40` }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Diffusion Controlled (R² &gt; 0.95)
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold"
                    style={{ color: C.warning, background: `${C.warning}15`, boxShadow: `inset 0 0 0 1px ${C.warning}40` }}
                  >
                    <AlertCircle className="h-3.5 w-3.5" /> Not Diffusion Controlled (R² ≤ 0.95)
                  </span>
                )}
              </div>
            </div>

            {/* Charts */}
            <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Layers className="h-4 w-4 text-[#06B6D4]" />
                  <h2 className="text-[13px] font-semibold text-[#E5E5E5]">CV Overlay</h2>
                  <span className="text-[11px] text-[#525252]">— {series.length} curves</span>
                </div>
                <MultiCvChart series={series} height={360} />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <ScatterChart className="h-4 w-4 text-[#8B5CF6]" />
                  <h2 className="text-[13px] font-semibold text-[#E5E5E5]">iₚ vs √v</h2>
                </div>
                <IpVsSqrtVPlot
                  points={data.ipVsSqrtV}
                  fit={data.linearFit}
                  isDiffusionControlled={data.isDiffusionControlled}
                />
              </div>
            </div>

            {/* Table */}
            <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-3 border-b border-[#1F2937]">
                <TableIcon className="h-4 w-4 text-[#10B981]" />
                <h2 className="text-[13px] font-semibold text-[#E5E5E5]">Randles-Ševčík Analysis Table</h2>
                <span className="ml-auto text-[11px] text-[#525252]">
                  If iₚ/√v is constant, the process is diffusion-controlled.
                </span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="border-[#1F2937] hover:bg-transparent">
                    <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider">Scan Rate (mV/s)</TableHead>
                    <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider">iₚ (µA)</TableHead>
                    <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider">√v (√(mV/s))</TableHead>
                    <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider">iₚ / √v</TableHead>
                    <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider">Regime</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tableRows.map((row, i) => (
                    <TableRow key={i} className="border-[#1F2937]">
                      <TableCell className="font-mono tabular-nums text-[#E5E5E5] text-[12.5px]">{row.scanRate}</TableCell>
                      <TableCell className="font-mono tabular-nums text-[#E5E5E5] text-[12.5px]">{fmt(row.ip)}</TableCell>
                      <TableCell className="font-mono tabular-nums text-[#A3A3A3] text-[12.5px]">{fmt(row.sqrtV, 3)}</TableCell>
                      <TableCell className="font-mono tabular-nums text-[#06B6D4] text-[12.5px]">{fmt(row.ipOverSqrtV, 4)}</TableCell>
                      <TableCell>
                        <span
                          className="inline-flex items-center rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
                          style={{
                            color: row.regime === "catalytic" ? C.warning : C.accent3,
                            background: `${row.regime === "catalytic" ? C.warning : C.accent3}15`,
                          }}
                        >
                          {row.regime}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {tableRows.length > 0 && (
                <div className="px-5 py-2.5 border-t border-[#1F2937] text-[11px] text-[#525252]">
                  Mean iₚ/√v = <span className="font-mono tabular-nums text-[#A3A3A3]">{fmt(tableRows.reduce((s, r) => s + r.ipOverSqrtV, 0) / tableRows.length, 4)}</span>
                  {" · "}σ = <span className="font-mono tabular-nums text-[#A3A3A3]">{fmt(Math.sqrt(tableRows.reduce((s, r) => s + Math.pow(r.ipOverSqrtV - tableRows.reduce((s2, r2) => s2 + r2.ipOverSqrtV, 0) / tableRows.length, 2), 0) / tableRows.length), 4)}</span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
