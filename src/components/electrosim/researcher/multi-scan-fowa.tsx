"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Play,
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Layers,
  Cpu,
  FlaskConical,
  Gauge,
  Zap,
  Sigma,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

/* ══ Solver definitions (matches lecture-mode) ═══════════════════════════════ */
const SOLVERS: { id: SolverId; short: string; label: string }[] = [
  { id: "newton", short: "CN", label: "Crank-Nicolson" },
  { id: "rk4", short: "EFD", label: "EFD (RK4)" },
  { id: "bdf", short: "FIRM-BDF", label: "FIRM (BDF)" },
  { id: "adam", short: "FIRM-Adam", label: "FIRM (Adam)" },
];

const SCAN_RATES = [10, 25, 50, 100, 200, 500, 1000];

/* ══ Curve color palette for multi-scan overlay ══════════════════════════════ */
const CURVE_COLORS = [
  "#06B6D4", // cyan
  "#8B5CF6", // violet
  "#10B981", // emerald
  "#F59E0B", // amber
  "#EC4899", // pink
  "#3B82F6", // blue
  "#A855F7", // purple
  "#EF4444", // red
];

/* ══ Types (mirror /api/simulate/multi-scan response) ════════════════════════ */
interface MultiScanResult {
  scanRate: number;
  curveData: { potential: number; current: number }[];
  ipc: number;
  Epc: number;
  lambda: number;
  regime: string;
  validation: any;
  psiPeak: number;
  tafelSlope: number | null;
  tof: number | null;
  kCatExtracted: number | null;
}

interface FowaConsistency {
  kCatValues: { scanRate: number; kCat: number; deviation: number }[];
  meanKCat: number;
  stdKCat: number;
  cvPercent: number;
}

interface TafelSummary {
  slopes: { scanRate: number; slope: number }[];
  meanSlope: number;
  stdSlope: number;
}

interface MultiScanResponse {
  engineVersion?: string;
  scanRates: number[];
  results: MultiScanResult[];
  ipVsSqrtV: { scanRate: number; sqrtV: number; ipc: number }[];
  linearFit: { slope: number; intercept: number; r2: number } | null;
  isDiffusionControlled: boolean;
  fowaConsistency: FowaConsistency | null;
  tafelSummary: TafelSummary | null;
  summary: {
    totalScans: number;
    successful: number;
    diffusionControlled: boolean;
    r2Value: number | null;
    meanKCat: number | null;
    kCatCV: number | null;
    meanTafelSlope: number | null;
    meanTOF: number | null;
  };
}

/* ══ Number formatting helpers ═══════════════════════════════════════════════ */
function fmt(v: number | null | undefined, digits = 2): string {
  if (v == null || Number.isNaN(v)) return "—";
  if (Math.abs(v) >= 1000) return v.toExponential(digits);
  if (Math.abs(v) < 0.001 && v !== 0) return v.toExponential(digits);
  return v.toFixed(digits);
}

function fmtSigned(v: number | null | undefined, digits = 2, suffix = "%"): string {
  if (v == null || Number.isNaN(v)) return "—";
  const s = v >= 0 ? "+" : "";
  return `${s}${v.toFixed(digits)}${suffix}`;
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
    // Reversed x-axis (positive on left)
    const x = (p: number) => {
      const t = (p - minP) / (maxP - minP || 1);
      return PAD_L + (1 - t) * (W - PAD_L - PAD_R);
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

  // Ticks
  const xTicks = layout ? niceTicks(layout.minP, layout.maxP, 6) : [];
  const yTicks = layout ? niceTicks(layout.yMin, layout.yMax, 5) : [];
  const zeroY = layout ? layout.y(0) : 0;
  const zeroX = layout ? layout.x(0) : 0;

  return (
    <div
      className="relative w-full rounded-xl border overflow-hidden"
      style={{
        background: C.surface,
        borderColor: C.border,
        boxShadow: "inset 0 1px 6px rgba(0,0,0,0.4)",
      }}
    >
      <div style={{ height }} className="w-full">
        {!layout ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px] text-[#525252]">
            No data
          </div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-full">
            {/* Faint grid */}
            {xTicks.map((t, i) => {
              const px = layout.x(t);
              return <line key={`xg-${i}`} x1={px} y1={PAD_T} x2={px} y2={H - PAD_B} stroke="#141A28" strokeWidth={1} />;
            })}
            {yTicks.map((t, i) => {
              const py = layout.y(t);
              return <line key={`yg-${i}`} x1={PAD_L} y1={py} x2={W - PAD_R} y2={py} stroke="#141A28" strokeWidth={1} />;
            })}

            {/* Zero axes (dashed) */}
            {zeroX >= PAD_L && zeroX <= W - PAD_R && (
              <line x1={zeroX} y1={PAD_T} x2={zeroX} y2={H - PAD_B} stroke={C.border} strokeWidth={1} strokeDasharray="3 3" />
            )}
            <line x1={PAD_L} y1={zeroY} x2={W - PAD_R} y2={zeroY} stroke={C.border} strokeWidth={1} strokeDasharray="3 3" />

            {/* Axes */}
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />

            {/* Tick labels */}
            {xTicks.map((t, i) => (
              <text
                key={`xt-${i}`}
                x={layout.x(t)}
                y={H - PAD_B + 16}
                fontSize={10}
                fill={C.textMuted}
                textAnchor="middle"
                fontFamily="ui-monospace, monospace"
              >
                {fmtShort(t)}
              </text>
            ))}
            {yTicks.map((t, i) => (
              <text
                key={`yt-${i}`}
                x={PAD_L - 8}
                y={layout.y(t) + 3}
                fontSize={10}
                fill={C.textMuted}
                textAnchor="end"
                fontFamily="ui-monospace, monospace"
              >
                {fmtShort(t)}
              </text>
            ))}

            {/* Axis labels */}
            <text
              x={(W + PAD_L - PAD_R) / 2}
              y={H - 8}
              fontSize={10.5}
              fill={C.textSec}
              textAnchor="middle"
              fontWeight={500}
            >
              Potential E (mV)
            </text>
            <text
              x={14}
              y={(H + PAD_T - PAD_B) / 2}
              fontSize={10.5}
              fill={C.textSec}
              textAnchor="middle"
              fontWeight={500}
              transform={`rotate(-90 14 ${(H + PAD_T - PAD_B) / 2})`}
            >
              Current i (µA)
            </text>

            {/* Series paths */}
            {paths.map((p, i) => (
              <path
                key={`s-${i}`}
                d={p.path}
                fill="none"
                stroke={p.color}
                strokeWidth={1.8}
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity={0.92}
              />
            ))}
          </svg>
        )}
      </div>

      {/* Legend */}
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
  const H = 280;
  const PAD_L = 56;
  const PAD_R = 24;
  const PAD_T = 24;
  const PAD_B = 44;

  const layout = useMemo(() => {
    if (!points.length) return null;
    const xs = points.map((p) => p.sqrtV);
    const ys = points.map((p) => p.ipc);
    const minX = Math.min(...xs, 0);
    const maxX = Math.max(...xs, fit ? (fit.slope > 0 ? maxXOf(fit, ys) : Math.max(...xs)) : Math.max(...xs)) * 1.1;
    const minY = Math.min(...ys, 0);
    const maxY = Math.max(...ys) * 1.1;
    const x = (v: number) => PAD_L + ((v - minX) / (maxX - minX || 1)) * (W - PAD_L - PAD_R);
    const y = (v: number) => PAD_T + (1 - (v - minY) / (maxY - minY || 1)) * (H - PAD_T - PAD_B);
    return { minX, maxX, minY, maxY, x, y };
  }, [points, fit]);

  // Fit line endpoints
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
            {/* grid */}
            {xTicks.map((t, i) => {
              const px = layout.x(t);
              return <line key={`xg-${i}`} x1={px} y1={PAD_T} x2={px} y2={H - PAD_B} stroke="#141A28" strokeWidth={1} />;
            })}
            {yTicks.map((t, i) => {
              const py = layout.y(t);
              return <line key={`yg-${i}`} x1={PAD_L} y1={py} x2={W - PAD_R} y2={py} stroke="#141A28" strokeWidth={1} />;
            })}
            {/* axes */}
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
            {/* zero */}
            {layout.minY <= 0 && layout.maxY >= 0 && (
              <line x1={PAD_L} y1={layout.y(0)} x2={W - PAD_R} y2={layout.y(0)} stroke={C.border} strokeWidth={1} strokeDasharray="3 3" />
            )}
            {/* tick labels */}
            {xTicks.map((t, i) => (
              <text key={`xt-${i}`} x={layout.x(t)} y={H - PAD_B + 16} fontSize={10} fill={C.textMuted} textAnchor="middle" fontFamily="ui-monospace, monospace">
                {fmtShort(t)}
              </text>
            ))}
            {yTicks.map((t, i) => (
              <text key={`yt-${i}`} x={PAD_L - 8} y={layout.y(t) + 3} fontSize={10} fill={C.textMuted} textAnchor="end" fontFamily="ui-monospace, monospace">
                {fmtShort(t)}
              </text>
            ))}
            {/* axis labels */}
            <text x={(W + PAD_L - PAD_R) / 2} y={H - 8} fontSize={10.5} fill={C.textSec} textAnchor="middle" fontWeight={500}>
              √v (√(mV/s))
            </text>
            <text
              x={14}
              y={(H + PAD_T - PAD_B) / 2}
              fontSize={10.5}
              fill={C.textSec}
              textAnchor="middle"
              fontWeight={500}
              transform={`rotate(-90 14 ${(H + PAD_T - PAD_B) / 2})`}
            >
              i_pc (µA)
            </text>
            {/* Fit line */}
            {fitLine && (
              <line
                x1={fitLine.x1}
                y1={fitLine.y1}
                x2={fitLine.x2}
                y2={fitLine.y2}
                stroke={C.warning}
                strokeWidth={1.8}
                strokeDasharray="6 4"
                opacity={0.9}
              />
            )}
            {/* Scatter points */}
            {points.map((p, i) => (
              <g key={`pt-${i}`}>
                <circle cx={layout.x(p.sqrtV)} cy={layout.y(p.ipc)} r={5} fill={C.accent} stroke={C.bg} strokeWidth={1.5} />
                <circle cx={layout.x(p.sqrtV)} cy={layout.y(p.ipc)} r={9} fill="none" stroke={C.accent} strokeOpacity={0.25} strokeWidth={1} />
              </g>
            ))}
          </svg>
        )}
      </div>

      {/* R² + diffusion badge */}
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

/* ══ Helpers ══════════════════════════════════════════════════════════════════ */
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
  for (let v = start; v <= max + step * 0.5; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return ticks;
}

function fmtShort(v: number): string {
  if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1) + "k";
  if (Math.abs(v) >= 100) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(0);
  if (Math.abs(v) >= 1) return v.toFixed(1);
  return v.toFixed(2);
}

function maxXOf(fit: { slope: number; intercept: number; r2: number }, ys: number[]): number {
  // heuristic: maximum x in fit range when y reaches max(y)
  const maxY = Math.max(...ys);
  if (fit.slope === 0) return Math.sqrt(maxY);
  return (maxY - fit.intercept) / fit.slope;
}

/* CV% color coding */
function cvColor(cv: number): string {
  if (cv < 10) return C.accent3;
  if (cv < 20) return C.warning;
  return C.danger;
}

/* ════════════════════════════════════════════════════════════════════════════
 * MultiScanFowa main component
 * ════════════════════════════════════════════════════════════════════════════ */
export function MultiScanFowa() {
  const [kcat, setKcat] = useState(50);
  const [solver, setSolver] = useState<SolverId>("bdf");
  const [nElectrons, setNElectrons] = useState<1 | 2 | 3>(1);
  const [catalystConc, setCatalystConc] = useState(1.0);
  const [selectedRates, setSelectedRates] = useState<number[]>([10, 25, 50, 100, 200, 500]);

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
      setError("Select at least 3 scan rates (the API requires ≥3 for meaningful analysis).");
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
          catalystConc,
        }),
        cache: "no-store",
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => "");
        throw new Error(`Multi-scan failed (${resp.status}): ${txt.slice(0, 200)}`);
      }
      const json = (await resp.json()) as MultiScanResponse;
      if (id === reqIdRef.current) {
        setData(json);
      }
    } catch (e) {
      if (id === reqIdRef.current) {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      if (id === reqIdRef.current) setLoading(false);
    }
  }, [selectedRates, kcat, solver, nElectrons, catalystConc]);

  /* Derived data */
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

  /* ══ Render ════════════════════════════════════════════════════════════════ */
  return (
    <div className="min-h-screen bg-[#0A0E1A] text-[#E5E5E5]">
      {/* Header */}
      <header className="border-b border-[#1F2937] bg-gradient-to-r from-[#06B6D4]/10 via-transparent to-[#8B5CF6]/10 px-4 lg:px-8 py-5">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#06B6D4]/15 border border-[#06B6D4]/30">
              <Activity className="h-4.5 w-4.5 text-[#06B6D4]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Multi-Scan FOWA Analysis</h1>
            <Badge variant="outline" className="ml-1 border-[#1F2937] bg-[#0F1421] text-[10.5px] font-mono text-[#737373]">
              Phase 4
            </Badge>
          </div>
          <p className="text-[13px] text-[#737373] ml-11">
            Run FOWA across multiple scan rates · verify k_cat scan-rate-independence · confirm diffusion control via Randles-Ševčík linearity
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6">
        {/* Parameter panel */}
        <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* kcat slider */}
            <div className="lg:col-span-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[#525252]">
                  k_cat (s⁻¹)
                </label>
                <span className="text-[13px] font-mono tabular-nums text-[#E5E5E5]">{kcat}</span>
              </div>
              <input
                type="range"
                min={0}
                max={500}
                step={1}
                value={kcat}
                onChange={(e) => setKcat(Number(e.target.value))}
                className="liquid-slider w-full"
                style={{
                  ["--fill" as string]: `${(kcat / 500) * 100}%`,
                  accentColor: C.accent,
                  background: `linear-gradient(90deg, ${C.accent} ${(kcat / 500) * 100}%, ${C.border} ${(kcat / 500) * 100}%)`,
                }}
              />
              <div className="flex justify-between mt-1 text-[10px] text-[#525252] font-mono">
                <span>0</span>
                <span>250</span>
                <span>500</span>
              </div>
              <p className="mt-1.5 text-[10.5px] text-[#525252]">
                Higher k_cat → catalytic regime (EC'); lower → reversible
              </p>
            </div>

            {/* Solver */}
            <div className="lg:col-span-3">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[#525252] mb-2 block">
                Solver
              </label>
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
            <div className="lg:col-span-2">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[#525252] mb-2 block">
                n Electrons
              </label>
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
              <div className="mt-1.5 flex items-center gap-1 text-[10.5px] text-[#525373]">
                <Zap className="h-3 w-3 text-[#525252]" />
                Multi-electron transfer
              </div>
            </div>

            {/* Catalyst conc */}
            <div className="lg:col-span-3">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[#525252] mb-2 block">
                [Catalyst] (mM)
              </label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  step={0.1}
                  value={catalystConc}
                  onChange={(e) => setCatalystConc(Math.max(0, Number(e.target.value) || 0))}
                  className="bg-[#0A0E1A] border-[#2A3447] text-[#E5E5E5] font-mono tabular-nums"
                />
                <FlaskConical className="h-4 w-4 text-[#525252] shrink-0" />
              </div>
              <p className="mt-1.5 text-[10.5px] text-[#525252]">
                Used for TOF calculation
              </p>
            </div>
          </div>

          {/* Scan rate checkboxes */}
          <div className="mt-5 pt-5 border-t border-[#1F2937]">
            <div className="flex items-center justify-between mb-3">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[#525252]">
                Scan Rates (select ≥3)
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#737373]">
                  {selectedRates.length} selected
                </span>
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
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-2">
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
                        checked
                          ? "bg-[#06B6D4] border-[#06B6D4] text-white"
                          : "border-[#2A3447] bg-transparent"
                      )}
                    >
                      {checked && (
                        <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M2 6.5 L5 9 L10 3" />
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
          <div className="mt-5 pt-5 border-t border-[#1F2937] flex items-center justify-between gap-3 flex-wrap">
            <div className="text-[11.5px] text-[#737373] flex items-center gap-2">
              <Sigma className="h-3.5 w-3.5 text-[#525252]" />
              {selectedRates.length < 3 ? (
                <span className="text-[#F59E0B]">Select at least 3 scan rates</span>
              ) : (
                <span>
                  Will run <span className="text-[#06B6D4] font-semibold">{selectedRates.length} simulations</span> at k_cat={kcat}, solver={solver}, n={nElectrons}e⁻
                </span>
              )}
            </div>
            <Button
              onClick={runAnalysis}
              disabled={loading || selectedRates.length < 3}
              className="bg-[#06B6D4] hover:bg-[#06B6D4]/90 text-white font-semibold"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Running {selectedRates.length} scans…
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Run Multi-Scan Analysis
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/8 px-4 py-3 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-[#EF4444] mt-0.5 shrink-0" />
            <div className="text-[12.5px] text-[#E5E5E5]">{error}</div>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-6">
            <div className="flex items-center gap-3 mb-4">
              <Loader2 className="h-5 w-5 animate-spin text-[#06B6D4]" />
              <span className="text-[13px] font-medium text-[#A3A3A3]">
                Running {selectedRates.length} simulations sequentially…
              </span>
            </div>
            <div className="space-y-2">
              {selectedRates.map((r) => (
                <div key={r} className="flex items-center gap-3">
                  <div className="h-2 w-2 rounded-full bg-[#06B6D4] animate-pulse" />
                  <span className="text-[11.5px] text-[#737373] font-mono">{r} mV/s</span>
                  <div className="flex-1 h-1 skeleton-shimmer rounded-full" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Results */}
        {data && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="space-y-6"
          >
            {/* Summary card */}
            <SummaryCard data={data} />

            {/* CV overlay chart */}
            <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#06B6D4]" />
                  <h3 className="text-[13px] font-semibold text-[#E5E5E5]">CV Overlay</h3>
                </div>
                <span className="text-[11px] text-[#737373]">{series.length} curves overlaid</span>
              </div>
              <MultiCvChart series={series} height={380} />
            </div>

            {/* iₚ vs √v plot + FOWA consistency table (2-col) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-4">
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className="h-4 w-4 text-[#F59E0B]" />
                  <h3 className="text-[13px] font-semibold text-[#E5E5E5]">i_pc vs √v (Randles-Ševčík)</h3>
                </div>
                <IpVsSqrtVPlot
                  points={data.ipVsSqrtV}
                  fit={data.linearFit}
                  isDiffusionControlled={data.isDiffusionControlled}
                />
                {data.linearFit && (
                  <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                    <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] px-3 py-2">
                      <div className="text-[#525252] uppercase text-[9.5px] tracking-wider mb-0.5">Slope</div>
                      <div className="font-mono tabular-nums text-[#E5E5E5]">{data.linearFit.slope.toFixed(4)}</div>
                    </div>
                    <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] px-3 py-2">
                      <div className="text-[#525252] uppercase text-[9.5px] tracking-wider mb-0.5">Intercept</div>
                      <div className="font-mono tabular-nums text-[#E5E5E5]">{data.linearFit.intercept.toFixed(4)}</div>
                    </div>
                    <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] px-3 py-2">
                      <div className="text-[#525252] uppercase text-[9.5px] tracking-wider mb-0.5">R²</div>
                      <div className="font-mono tabular-nums" style={{ color: data.linearFit.r2 > 0.95 ? C.accent3 : C.warning }}>
                        {data.linearFit.r2.toFixed(4)}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* FOWA consistency */}
              <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Gauge className="h-4 w-4 text-[#8B5CF6]" />
                    <h3 className="text-[13px] font-semibold text-[#E5E5E5]">FOWA Consistency</h3>
                  </div>
                  {data.fowaConsistency && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-bold"
                      style={{
                        color: cvColor(data.fowaConsistency.cvPercent),
                        background: `${cvColor(data.fowaConsistency.cvPercent)}15`,
                        boxShadow: `inset 0 0 0 1px ${cvColor(data.fowaConsistency.cvPercent)}30`,
                      }}
                    >
                      CV% = {data.fowaConsistency.cvPercent.toFixed(2)}%
                    </span>
                  )}
                </div>
                <FowaConsistencyView consistency={data.fowaConsistency} results={data.results} />
              </div>
            </div>

            {/* Tafel summary */}
            <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-4">
              <div className="flex items-center gap-2 mb-3">
                <Activity className="h-4 w-4 text-[#10B981]" />
                <h3 className="text-[13px] font-semibold text-[#E5E5E5]">Tafel Summary</h3>
              </div>
              {data.tafelSummary ? (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <StatBox label="Mean slope" value={`${data.tafelSummary.meanSlope.toFixed(1)} mV/dec`} color={C.accent3} />
                  <StatBox label="Std dev" value={`±${data.tafelSummary.stdSlope.toFixed(1)} mV/dec`} color={C.textSec} />
                  <StatBox label="n scans" value={`${data.tafelSummary.slopes.length}`} color={C.text} />
                  <StatBox
                    label="Consistency"
                    value={data.tafelSummary.stdSlope / data.tafelSummary.meanSlope < 0.1 ? "GOOD" : "VARIABLE"}
                    color={data.tafelSummary.stdSlope / data.tafelSummary.meanSlope < 0.1 ? C.accent3 : C.warning}
                  />
                  {/* Per-scan-rate slopes table */}
                  <div className="col-span-2 md:col-span-4 mt-2">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-[#1F2937] hover:bg-transparent">
                          <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[#525252]">Scan rate (mV/s)</TableHead>
                          <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[#525252]">Tafel slope (mV/dec)</TableHead>
                          <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[#525252]">Deviation</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.tafelSummary.slopes.map((s, i) => {
                          const dev = ((s.slope - data.tafelSummary!.meanSlope) / data.tafelSummary!.meanSlope) * 100;
                          return (
                            <TableRow key={i} className="border-[#1F2937]">
                              <TableCell className="text-[12px] font-mono tabular-nums text-[#E5E5E5]">{s.scanRate}</TableCell>
                              <TableCell className="text-[12px] font-mono tabular-nums text-[#A3A3A3]">{s.slope.toFixed(2)}</TableCell>
                              <TableCell className="text-[12px] font-mono tabular-nums" style={{ color: Math.abs(dev) < 10 ? C.accent3 : C.warning }}>
                                {fmtSigned(dev, 2)}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ) : (
                <div className="text-[12px] text-[#525252] py-6 text-center">
                  No Tafel data available (need catalytic regime with k_cat &gt; 0 at multiple scan rates).
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* Empty state */}
        {!data && !loading && !error && (
          <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-12 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-[#06B6D4]/10 border border-[#06B6D4]/30">
              <Activity className="h-7 w-7 text-[#06B6D4]" />
            </div>
            <h3 className="text-[14px] font-semibold text-[#E5E5E5] mb-1.5">Ready to analyze</h3>
            <p className="text-[12px] text-[#737373] max-w-md mx-auto">
              Pick your scan rates above and click <span className="text-[#06B6D4]">Run Multi-Scan Analysis</span> to overlay CV curves, test Randles-Ševčík linearity, and check k_cat consistency.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ══ Sub-components ═══════════════════════════════════════════════════════════ */
function SummaryCard({ data }: { data: MultiScanResponse }) {
  const s = data.summary;
  return (
    <div className="rounded-2xl border border-[#1F2937] bg-gradient-to-br from-[#0F1421] via-[#0F1421] to-[#0A0E1A] p-5">
      <div className="flex items-center gap-2 mb-4">
        <Sigma className="h-4 w-4 text-[#10B981]" />
        <h3 className="text-[13px] font-semibold text-[#E5E5E5]">Summary</h3>
        {data.engineVersion && (
          <Badge variant="outline" className="ml-auto border-[#1F2937] bg-[#0A0E1A] text-[10px] font-mono text-[#737373]">
            {data.engineVersion}
          </Badge>
        )}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <SummaryItem label="Total scans" value={String(s.totalScans)} color={C.text} />
        <SummaryItem label="Successful" value={String(s.successful)} color={C.accent3} icon={s.successful === s.totalScans ? CheckCircle2 : AlertCircle} />
        <SummaryItem
          label="Diffusion controlled"
          value={s.diffusionControlled ? "YES" : "NO"}
          color={s.diffusionControlled ? C.accent3 : C.warning}
          icon={s.diffusionControlled ? CheckCircle2 : XCircle}
        />
        <SummaryItem
          label="Mean k_cat"
          value={s.meanKCat != null ? `${fmt(s.meanKCat, 2)} s⁻¹` : "—"}
          color={C.accent2}
        />
        <SummaryItem
          label="k_cat CV%"
          value={s.kCatCV != null ? `${s.kCatCV.toFixed(2)}%` : "—"}
          color={s.kCatCV != null ? cvColor(s.kCatCV) : C.textMuted}
        />
        <SummaryItem
          label="Mean TOF"
          value={s.meanTOF != null ? `${fmt(s.meanTOF, 2)} s⁻¹` : "—"}
          color={C.accent}
        />
      </div>
    </div>
  );
}

function SummaryItem({ label, value, color, icon: Icon }: { label: string; value: string; color: string; icon?: typeof CheckCircle2 }) {
  return (
    <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] px-3 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#525252] mb-1">{label}</div>
      <div className="flex items-center gap-1.5">
        {Icon && <Icon className="h-3.5 w-3.5 shrink-0" style={{ color }} />}
        <span className="text-[14px] font-bold tabular-nums" style={{ color }}>
          {value}
        </span>
      </div>
    </div>
  );
}

function StatBox({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] px-3 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#525252] mb-0.5">{label}</div>
      <div className="text-[13px] font-mono tabular-nums font-bold" style={{ color }}>
        {value}
      </div>
    </div>
  );
}

function FowaConsistencyView({
  consistency,
  results,
}: {
  consistency: FowaConsistency | null;
  results: MultiScanResult[];
}) {
  if (!consistency) {
    return (
      <div className="text-[12px] text-[#525252] py-6 text-center">
        No FOWA consistency data — need ≥2 catalytic scans with extracted k_cat &gt; 0. Try a higher k_cat value.
      </div>
    );
  }
  // Build per-scan-rate row: combine lambda from results with kCat from consistency
  const rows = results.map((r) => {
    const kcv = consistency.kCatValues.find((k) => k.scanRate === r.scanRate);
    return {
      scanRate: r.scanRate,
      lambda: r.lambda,
      kCat: kcv?.kCat ?? null,
      deviation: kcv?.deviation ?? null,
    };
  });

  return (
    <div className="space-y-3">
      <Table>
        <TableHeader>
          <TableRow className="border-[#1F2937] hover:bg-transparent">
            <TableHead className="text-[10.5px] font-semibold uppercase tracking-wider text-[#525252]">v (mV/s)</TableHead>
            <TableHead className="text-[10.5px] font-semibold uppercase tracking-wider text-[#525252]">λ</TableHead>
            <TableHead className="text-[10.5px] font-semibold uppercase tracking-wider text-[#525252]">k_cat (s⁻¹)</TableHead>
            <TableHead className="text-[10.5px] font-semibold uppercase tracking-wider text-[#525252] text-right">Dev.</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={i} className="border-[#1F2937]">
              <TableCell className="text-[11.5px] font-mono tabular-nums text-[#E5E5E5]">{r.scanRate}</TableCell>
              <TableCell className="text-[11.5px] font-mono tabular-nums text-[#A3A3A3]">{fmt(r.lambda, 2)}</TableCell>
              <TableCell className="text-[11.5px] font-mono tabular-nums text-[#A3A3A3]">
                {r.kCat != null ? fmt(r.kCat, 2) : "—"}
              </TableCell>
              <TableCell className="text-[11.5px] font-mono tabular-nums text-right" style={{
                color: r.deviation == null ? C.textMuted : Math.abs(r.deviation) < 10 ? C.accent3 : Math.abs(r.deviation) < 20 ? C.warning : C.danger,
              }}>
                {r.deviation != null ? fmtSigned(r.deviation, 2) : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {/* Aggregate stats */}
      <div className="grid grid-cols-3 gap-2">
        <StatBox label="Mean k_cat" value={`${fmt(consistency.meanKCat, 2)} s⁻¹`} color={C.accent2} />
        <StatBox label="Std dev" value={`±${fmt(consistency.stdKCat, 2)} s⁻¹`} color={C.textSec} />
        <StatBox
          label="CV%"
          value={`${consistency.cvPercent.toFixed(2)}%`}
          color={cvColor(consistency.cvPercent)}
        />
      </div>
      <div className="text-[10.5px] text-[#525252] flex items-start gap-1.5">
        <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
        <span>
          <span className="text-[#10B981]">CV &lt; 10%</span> = strong scan-rate-independence (good FOWA).
          <span className="text-[#F59E0B]"> 10-20%</span> = acceptable.
          <span className="text-[#EF4444]"> &gt; 20%</span> = inconsistent — check for kinetic complications.
        </span>
      </div>
    </div>
  );
}
