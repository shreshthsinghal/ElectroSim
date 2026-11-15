"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { SolverId, SimulationResponse } from "@/lib/electrosim-types";
import { useElectrosimStore } from "@/lib/store";

/* ══ Theme tokens — single unified accent system ══════════════════════════ */
const T = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  accent: "var(--accent)",
  warning: "#F59E0B",
  danger: "#EF4444",
};

/* ══ Sans font stack (replaces font-mono everywhere) ═══════════════════════ */
const SANS = "system-ui, sans-serif";

/* ══ Chart curve palette — all derived from var(--accent) for unity ════════ */
const CURVE_COLORS = [
  "var(--accent)",
  "color-mix(in srgb, var(--accent) 78%, var(--text-secondary))",
  "color-mix(in srgb, var(--accent) 60%, var(--text-secondary))",
  "color-mix(in srgb, var(--accent) 88%, var(--bg-subtle))",
  "color-mix(in srgb, var(--accent) 70%, var(--bg-subtle))",
  "color-mix(in srgb, var(--accent) 52%, var(--bg-subtle))",
];

/* ══ Solver definitions — role-aware ══════════════════════════════════════ */
const SOLVER_TECHNICAL: Record<SolverId, { label: string; desc: string }> = {
  bdf: { label: "FIRM (BDF)", desc: "Non-uniform sinh grid · 50 nodes" },
  newton: { label: "Crank-Nicolson", desc: "Implicit · 200 nodes" },
  rk4: { label: "EFD (RK4)", desc: "Explicit · 200 nodes" },
  adam: { label: "FIRM (Adam)", desc: "Non-uniform · gamma=4" },
};

const SOLVER_PLAIN: Record<SolverId, { label: string; desc: string }> = {
  bdf: { label: "Fast (recommended)", desc: "Best for most simulations" },
  newton: { label: "Classic method", desc: "Gold standard for accuracy" },
  rk4: { label: "Simple method", desc: "Fast but less stable" },
  adam: { label: "Fast (wider range)", desc: "Handles a wider parameter range" },
};

const SOLVER_ORDER: SolverId[] = ["bdf", "newton", "rk4", "adam"];

const SCAN_RATES = [10, 25, 50, 100, 200, 500];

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
 * usePrefersReducedMotion — lazy initial read + live listener.
 * Returns true when the user has requested reduced motion.
 * ════════════════════════════════════════════════════════════════════════════ */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReduced(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return reduced;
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
      style={{ background: T.surface, borderColor: T.border }}
    >
      <div style={{ height }} className="w-full">
        {!layout ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px]" style={{ color: T.textSec }}>No data</div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-full">
            {xTicks.map((t, i) => (
              <line key={`xg-${i}`} x1={layout.x(t)} y1={PAD_T} x2={layout.x(t)} y2={H - PAD_B} stroke={T.border} strokeOpacity={0.5} strokeWidth={1} />
            ))}
            {yTicks.map((t, i) => (
              <line key={`yg-${i}`} x1={PAD_L} y1={layout.y(t)} x2={W - PAD_R} y2={layout.y(t)} stroke={T.border} strokeOpacity={0.5} strokeWidth={1} />
            ))}
            {zeroX >= PAD_L && zeroX <= W - PAD_R && (
              <line x1={zeroX} y1={PAD_T} x2={zeroX} y2={H - PAD_B} stroke={T.border} strokeWidth={1} strokeDasharray="3 3" />
            )}
            <line x1={PAD_L} y1={zeroY} x2={W - PAD_R} y2={zeroY} stroke={T.border} strokeWidth={1} strokeDasharray="3 3" />
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={T.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={T.border} strokeWidth={1.5} />
            {xTicks.map((t, i) => (
              <text key={`xt-${i}`} x={layout.x(t)} y={H - PAD_B + 16} fontSize={10} fill={T.textSec} textAnchor="middle" fontFamily={SANS}>{fmtShort(t)}</text>
            ))}
            {yTicks.map((t, i) => (
              <text key={`yt-${i}`} x={PAD_L - 8} y={layout.y(t) + 3} fontSize={10} fill={T.textSec} textAnchor="end" fontFamily={SANS}>{fmtShort(t)}</text>
            ))}
            <text x={(W + PAD_L - PAD_R) / 2} y={H - 8} fontSize={10.5} fill={T.text} textAnchor="middle" fontWeight={500} fontFamily={SANS}>Potential E (mV)</text>
            <text x={14} y={(H + PAD_T - PAD_B) / 2} fontSize={10.5} fill={T.text} textAnchor="middle" fontWeight={500} fontFamily={SANS} transform={`rotate(-90 14 ${(H + PAD_T - PAD_B) / 2})`}>Current i (µA)</text>
            {paths.map((p, i) => (
              <path key={`s-${i}`} d={p.path} fill="none" stroke={p.color} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" opacity={0.92} />
            ))}
          </svg>
        )}
      </div>
      {series.length > 0 && (
        <div className="flex items-center flex-wrap gap-3 px-4 py-2 border-t" style={{ borderColor: T.border }}>
          {series.map((s, i) => (
            <span key={i} className="flex items-center gap-1.5 text-[10.5px]" style={{ color: T.textSec, fontFamily: SANS }}>
              <span className="inline-block h-2 w-3 rounded-sm" style={{ background: s.color }} />
              {s.scanRate} mV/s
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ══ iₚ vs √v scatter + linear fit ═════════════════════════════════════════ */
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
      style={{ background: T.surface, borderColor: T.border }}
    >
      <div style={{ height: H }} className="w-full">
        {!layout ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px]" style={{ color: T.textSec }}>No data</div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-full">
            {xTicks.map((t, i) => (
              <line key={`xg-${i}`} x1={layout.x(t)} y1={PAD_T} x2={layout.x(t)} y2={H - PAD_B} stroke={T.border} strokeOpacity={0.5} strokeWidth={1} />
            ))}
            {yTicks.map((t, i) => (
              <line key={`yg-${i}`} x1={PAD_L} y1={layout.y(t)} x2={W - PAD_R} y2={layout.y(t)} stroke={T.border} strokeOpacity={0.5} strokeWidth={1} />
            ))}
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={T.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={T.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={layout.y(0)} x2={W - PAD_R} y2={layout.y(0)} stroke={T.border} strokeWidth={1} strokeDasharray="3 3" />
            {xTicks.map((t, i) => (
              <text key={`xt-${i}`} x={layout.x(t)} y={H - PAD_B + 16} fontSize={10} fill={T.textSec} textAnchor="middle" fontFamily={SANS}>{fmtShort(t)}</text>
            ))}
            {yTicks.map((t, i) => (
              <text key={`yt-${i}`} x={PAD_L - 8} y={layout.y(t) + 3} fontSize={10} fill={T.textSec} textAnchor="end" fontFamily={SANS}>{fmtShort(t)}</text>
            ))}
            <text x={(W + PAD_L - PAD_R) / 2} y={H - 8} fontSize={10.5} fill={T.text} textAnchor="middle" fontWeight={500} fontFamily={SANS}>√v (√(mV/s))</text>
            <text x={14} y={(H + PAD_T - PAD_B) / 2} fontSize={10.5} fill={T.text} textAnchor="middle" fontWeight={500} fontFamily={SANS} transform={`rotate(-90 14 ${(H + PAD_T - PAD_B) / 2})`}>i_p (µA)</text>
            {fitLine && (
              <line x1={fitLine.x1} y1={fitLine.y1} x2={fitLine.x2} y2={fitLine.y2} stroke={T.warning} strokeWidth={1.8} strokeDasharray="6 4" opacity={0.9} />
            )}
            {points.map((p, i) => (
              <g key={`pt-${i}`}>
                <circle cx={layout.x(p.sqrtV)} cy={layout.y(p.ipc)} r={5} fill={T.accent} stroke={T.bg} strokeWidth={1.5} />
                <circle cx={layout.x(p.sqrtV)} cy={layout.y(p.ipc)} r={9} fill="none" stroke={T.accent} strokeOpacity={0.25} strokeWidth={1} />
              </g>
            ))}
          </svg>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-t" style={{ borderColor: T.border }}>
        <div className="flex items-center gap-3">
          <span className="text-[10.5px]" style={{ color: T.textSec }}>Linear fit (Randles-Ševčík)</span>
          {fit && (
            <span className="text-[11px] tabular-nums" style={{ color: T.text, fontFamily: SANS }}>
              R² = <span style={{ color: fit.r2 > 0.95 ? T.accent : T.warning }}>{fit.r2.toFixed(4)}</span>
            </span>
          )}
        </div>
        {fit && (
          <span
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
            style={{
              color: isDiffusionControlled ? T.accent : T.warning,
              background: isDiffusionControlled
                ? "color-mix(in srgb, var(--accent) 8%, transparent)"
                : "color-mix(in srgb, #F59E0B 8%, transparent)",
              borderColor: isDiffusionControlled ? "var(--accent)" : "#F59E0B",
              borderWidth: 1,
              borderStyle: "solid",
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
  const role = useElectrosimStore((s) => s.role);
  const isResearcher = role === "researcher";
  const [showTechnical, setShowTechnical] = useState(isResearcher);

  // Fix 6: kcat=0 default — this exercise demonstrates Randles-Ševčík linearity,
  // a diffusion-controlled phenomenon; kcat=0 ensures clean reversible CVs.
  const [kcat, setKcat] = useState(0);
  const [solver, setSolver] = useState<SolverId>("bdf");
  const [nElectrons, setNElectrons] = useState<1 | 2 | 3>(1);
  const [selectedRates, setSelectedRates] = useState<number[]>([25, 50, 100, 200, 500]);

  const [data, setData] = useState<MultiScanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  // Fix 8: track which scan rate is currently being processed.
  const [progress, setProgress] = useState<{ current: number; total: number; rate: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  const reducedMotion = usePrefersReducedMotion();

  const toggleRate = useCallback((rate: number) => {
    setSelectedRates((prev) =>
      prev.includes(rate) ? prev.filter((r) => r !== rate) : [...prev, rate].sort((a, b) => a - b)
    );
  }, []);

  /* Fix 8: run one simulation per scan rate, updating progress between each.
   * Aggregate client-side so we can show "Running N of M…" alongside the
   * currently-processed scan rate. */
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
    setProgress({ current: 0, total: selectedRates.length, rate: selectedRates[0] });

    try {
      const results: MultiScanResult[] = [];
      for (let i = 0; i < selectedRates.length; i++) {
        const scanRate = selectedRates[i];
        if (id !== reqIdRef.current) return; // superseded — abort silently
        setProgress({ current: i + 1, total: selectedRates.length, rate: scanRate });

        const resp = await fetch("/api/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scanRate,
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
          throw new Error(`Simulation at ${scanRate} mV/s failed (${resp.status}): ${txt.slice(0, 200)}`);
        }
        const sim = (await resp.json()) as SimulationResponse;
        results.push({
          scanRate,
          curveData: sim.curveData?.map((c) => ({ potential: c.potential, current: c.current })) ?? [],
          ipc: sim.peakData?.ipc ?? 0,
          Epc: typeof sim.peakData?.Epc === "number" ? sim.peakData.Epc : 0,
          lambda: sim.lambda ?? 0,
          regime: sim.regime ?? "unknown",
        });
      }

      // Compute iₚ vs √v + linear fit client-side (mirrors server multi-scan route).
      const ipVsSqrtV = results
        .filter((r) => r.ipc > 0)
        .map((r) => ({ scanRate: r.scanRate, sqrtV: Math.sqrt(r.scanRate), ipc: r.ipc }));

      let linearFit: { slope: number; intercept: number; r2: number } | null = null;
      if (ipVsSqrtV.length >= 3) {
        const n = ipVsSqrtV.length;
        const sumX = ipVsSqrtV.reduce((s, p) => s + p.sqrtV, 0);
        const sumY = ipVsSqrtV.reduce((s, p) => s + p.ipc, 0);
        const sumXY = ipVsSqrtV.reduce((s, p) => s + p.sqrtV * p.ipc, 0);
        const sumX2 = ipVsSqrtV.reduce((s, p) => s + p.sqrtV * p.sqrtV, 0);
        const meanY = sumY / n;
        const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
        const intercept = meanY - slope * (sumX / n);
        const ssRes = ipVsSqrtV.reduce((s, p) => {
          const pred = intercept + slope * p.sqrtV;
          return s + (p.ipc - pred) ** 2;
        }, 0);
        const ssTot = ipVsSqrtV.reduce((s, p) => s + (p.ipc - meanY) ** 2, 0);
        const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
        linearFit = { slope, intercept, r2 };
      }

      const json: MultiScanResponse = {
        scanRates: selectedRates,
        results,
        ipVsSqrtV,
        linearFit,
        isDiffusionControlled: linearFit ? linearFit.r2 > 0.95 : false,
      };
      if (id === reqIdRef.current) setData(json);
    } catch (e) {
      if (id === reqIdRef.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === reqIdRef.current) {
        setLoading(false);
        setProgress(null);
      }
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

  const solverLabel = (isResearcher || showTechnical ? SOLVER_TECHNICAL : SOLVER_PLAIN)[solver].label;

  /* ══ Render ════════════════════════════════════════════════════════════════ */
  return (
    <div
      className="min-h-screen"
      style={{ background: T.bg, color: T.text, fontFamily: SANS }}
    >
      {/* Header */}
      <header
        className="border-b px-4 lg:px-8 py-5"
        style={{
          borderColor: T.border,
          background: "color-mix(in srgb, var(--accent) 5%, transparent)",
        }}
      >
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg border"
              style={{
                background: "color-mix(in srgb, var(--accent) 12%, transparent)",
                borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
              }}
            >
              <Layers className="h-4.5 w-4.5" style={{ color: T.accent }} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Scan Rate Overlay</h1>
          </div>
          <p className="text-[13px] ml-11" style={{ color: T.textSec }}>
            Overlay CV curves across 3–5 scan rates · verify Randles-Ševčík linearity (iₚ ∝ √v) · confirm diffusion control
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6">
        {/* Parameter panel */}
        <div
          className="rounded-2xl border p-5"
          style={{ borderColor: T.border, background: T.surface }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* kcat slider */}
            <div className="lg:col-span-5">
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: T.textSec }}>k_cat <span className="normal-case">(s⁻¹)</span></label>
                <span className="text-[13px] tabular-nums" style={{ color: T.text, fontFamily: SANS }}>{kcat}</span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                step={1}
                value={kcat}
                onChange={(e) => setKcat(Number(e.target.value))}
                className="w-full h-1.5 cursor-pointer appearance-none rounded-full focus:outline-none focus:ring-2 focus:ring-offset-1"
                style={{
                  accentColor: T.accent,
                  background: `linear-gradient(90deg, var(--accent) ${(kcat / 200) * 100}%, var(--border) ${(kcat / 200) * 100}%)`,
                }}
              />
              <div className="flex justify-between mt-1 text-[10px]" style={{ color: T.textSec, fontFamily: SANS }}>
                <span>0</span>
                <span>100</span>
                <span>200</span>
              </div>
              <p className="mt-1.5 text-[10.5px]" style={{ color: T.textSec }}>
                Higher k_cat → catalytic regime (EC&apos;); lower → reversible
              </p>
            </div>

            {/* Solver — role-aware with technical toggle */}
            <div className="lg:col-span-4">
              <div className="mb-2 flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5" style={{ color: T.accent }} />
                <label className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: T.textSec }}>Solver</label>
                {!isResearcher && (
                  <button
                    onClick={() => setShowTechnical(!showTechnical)}
                    className="ml-auto text-[10px] font-medium transition-colors hover:opacity-70"
                    style={{ color: T.accent }}
                  >
                    {showTechnical ? "Hide" : "Show"} technical details
                  </button>
                )}
              </div>
              <div
                className="grid grid-cols-2 gap-1.5 rounded-lg border p-1"
                style={{ borderColor: T.border, background: T.bg }}
              >
                {SOLVER_ORDER.map((sid) => {
                  const labels = (isResearcher || showTechnical ? SOLVER_TECHNICAL : SOLVER_PLAIN)[sid];
                  const active = solver === sid;
                  // Fix 5: simple border styling — no glow/shadow on selected items.
                  return (
                    <button
                      key={sid}
                      onClick={() => setSolver(sid)}
                      title={labels.label}
                      className="rounded-md px-2 py-1.5 text-left transition-all"
                      style={{
                        borderColor: active ? T.accent : "transparent",
                        background: active
                          ? "color-mix(in srgb, var(--accent) 6%, transparent)"
                          : "transparent",
                        borderWidth: 1,
                        borderStyle: "solid",
                      }}
                    >
                      <div className="text-[11px] font-semibold" style={{ color: active ? T.accent : T.textSec }}>
                        {labels.label}
                      </div>
                      <div className="text-[9.5px] mt-0.5" style={{ color: T.textSec }}>{labels.desc}</div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[10.5px]" style={{ color: T.textSec }}>
                <Cpu className="h-3 w-3" />
                {solverLabel}
              </div>
            </div>

            {/* nElectrons — same accent as solver (Fix 2) */}
            <div className="lg:col-span-3">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider mb-2 block" style={{ color: T.textSec }}>n Electrons</label>
              <div
                className="flex items-center gap-0.5 rounded-lg border p-0.5"
                style={{ borderColor: T.border, background: T.bg }}
              >
                {([1, 2, 3] as const).map((n) => {
                  const active = nElectrons === n;
                  return (
                    <button
                      key={n}
                      onClick={() => setNElectrons(n)}
                      className="flex-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-all"
                      style={{
                        borderColor: active ? T.accent : "transparent",
                        background: active
                          ? "color-mix(in srgb, var(--accent) 6%, transparent)"
                          : "transparent",
                        color: active ? T.accent : T.textSec,
                        borderWidth: 1,
                        borderStyle: "solid",
                      }}
                    >
                      {n}e⁻
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[10.5px]" style={{ color: T.textSec }}>
                <Zap className="h-3 w-3" /> Multi-electron transfer
              </div>
            </div>
          </div>

          {/* Scan rate checkboxes */}
          <div className="mt-5 pt-5 border-t" style={{ borderColor: T.border }}>
            <div className="flex items-center justify-between mb-3">
              <label className="text-[11.5px] font-semibold uppercase tracking-wider" style={{ color: T.textSec }}>Scan Rates <span className="normal-case">(select 3–5)</span></label>
              <div className="flex items-center gap-2">
                <span className="text-[11px]" style={{ color: T.textSec }}>{selectedRates.length} selected</span>
                <button
                  onClick={() => setSelectedRates(SCAN_RATES)}
                  className="text-[10.5px] font-medium transition-opacity hover:opacity-70"
                  style={{ color: T.accent }}
                >
                  All
                </button>
                <span style={{ color: T.textSec }}>·</span>
                <button
                  onClick={() => setSelectedRates([])}
                  className="text-[10.5px] font-medium transition-opacity hover:opacity-70"
                  style={{ color: T.textSec }}
                >
                  None
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {SCAN_RATES.map((rate) => {
                const checked = selectedRates.includes(rate);
                return (
                  <motion.button
                    key={rate}
                    type="button"
                    onClick={() => toggleRate(rate)}
                    aria-pressed={checked}
                    // Fix 9: brief scale animation on toggle (respects reduced motion).
                    whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                    animate={
                      reducedMotion
                        ? undefined
                        : { scale: checked ? [1, 1.04, 1] : 1 }
                    }
                    transition={{ duration: 0.18 }}
                    className="rounded-lg border px-3 py-2 text-[12.5px] tabular-nums transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      borderColor: checked ? T.accent : T.border,
                      background: checked
                        ? "color-mix(in srgb, var(--accent) 8%, transparent)"
                        : T.bg,
                      color: checked ? T.accent : T.textSec,
                      fontFamily: SANS,
                    }}
                  >
                    <span
                      className="flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border transition-colors"
                      style={{
                        background: checked ? T.accent : "transparent",
                        borderColor: checked ? T.accent : T.border,
                        color: T.bg,
                      }}
                    >
                      {checked && (
                        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="3">
                          <path d="M3 8.5 L6.5 12 L13 4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    {rate}
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Run button row — Fix 3: no API endpoint in copy. Fix 8: progress text. */}
          <div
            className="mt-5 pt-5 border-t flex flex-wrap items-center justify-between gap-3"
            style={{ borderColor: T.border }}
          >
            <div className="text-[11.5px]" style={{ color: T.textSec }}>
              This will run simulations, one for each scan rate you&apos;ve selected.
            </div>
            <Button
              onClick={runAnalysis}
              disabled={loading || selectedRates.length < 3}
              className="font-semibold gap-2"
              style={{
                background: T.accent,
                color: "var(--bg)",
              }}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {loading && progress
                ? `Running ${progress.current} of ${progress.total}…`
                : loading
                  ? "Running…"
                  : "Run Overlay"}
            </Button>
          </div>

          {error && (
            <div
              className="mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11.5px]"
              style={{ borderColor: "color-mix(in srgb, #EF4444 30%, transparent)", background: "color-mix(in srgb, #EF4444 10%, transparent)", color: T.danger }}
            >
              <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
            </div>
          )}
        </div>

        {/* Loading state — Fix 8: progress indicator with current scan rate. */}
        <AnimatePresence mode="wait">
          {loading && !data && (
            <motion.div
              key="loading"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="rounded-2xl border p-8 flex flex-col items-center justify-center gap-3"
              style={{ borderColor: T.border, background: T.surface }}
            >
              <Loader2 className="h-6 w-6 animate-spin" style={{ color: T.accent }} />
              <span className="text-[12px]" style={{ color: T.textSec }}>
                {progress
                  ? `Running ${progress.current} of ${progress.total} — solving at ${progress.rate} mV/s…`
                  : `Solving diffusion equations for ${selectedRates.length} scan rates…`}
              </span>
              {progress && (
                <div
                  className="w-48 h-1.5 rounded-full overflow-hidden"
                  style={{ background: T.border }}
                >
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: T.accent }}
                    initial={reducedMotion ? false : { width: `${((progress.current - 1) / progress.total) * 100}%` }}
                    animate={{ width: `${(progress.current / progress.total) * 100}%` }}
                    transition={{ duration: reducedMotion ? 0 : 0.3 }}
                  />
                </div>
              )}
            </motion.div>
          )}

          {/* Empty state */}
          {!loading && !data && (
            <motion.div
              key="empty"
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="rounded-2xl border border-dashed p-10 text-center"
              style={{ borderColor: T.border, background: "color-mix(in srgb, var(--bg-subtle) 50%, transparent)" }}
            >
              <Layers className="mx-auto h-7 w-7" style={{ color: T.textSec }} />
              <p className="mt-2 text-[13px]" style={{ color: T.textSec }}>
                Select 3–5 scan rates above and click{" "}
                <span className="font-semibold" style={{ color: T.accent }}>Run Overlay</span>{" "}
                to begin.
              </p>
              <p className="mt-1 text-[11.5px]" style={{ color: T.textSec }}>
                You&apos;ll see overlaid CV curves, an iₚ vs √v scatter plot with linear fit, and a Randles-Ševčík table.
              </p>
            </motion.div>
          )}

          {/* Results — Fix 9: cross-fade from empty state to results. */}
          {data && (
            <motion.div
              key="results"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              {/* Summary banner */}
              <div
                className="rounded-2xl border p-4 flex flex-wrap items-center gap-4"
                style={{
                  borderColor: T.border,
                  background: "color-mix(in srgb, var(--accent) 6%, transparent)",
                }}
              >
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" style={{ color: T.accent }} />
                  <span className="text-[12px]" style={{ color: T.textSec }}>Linear fit (Randles-Ševčík):</span>
                </div>
                <div className="flex items-center gap-2 text-[12px]" style={{ color: T.textSec, fontFamily: SANS }}>
                  <span>slope =</span>
                  <span className="tabular-nums" style={{ color: T.text }}>{fmt(data.linearFit?.slope)}</span>
                  <span style={{ color: T.textSec }}>·</span>
                  <span>intercept =</span>
                  <span className="tabular-nums" style={{ color: T.text }}>{fmt(data.linearFit?.intercept)}</span>
                  <span style={{ color: T.textSec }}>·</span>
                  <span>R² =</span>
                  <span
                    className="tabular-nums font-semibold"
                    style={{ color: (data.linearFit?.r2 ?? 0) > 0.95 ? T.accent : T.warning }}
                  >
                    {fmt(data.linearFit?.r2, 4)}
                  </span>
                </div>
                <div className="ml-auto">
                  {data.isDiffusionControlled ? (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold"
                      style={{
                        color: T.accent,
                        background: "color-mix(in srgb, var(--accent) 8%, transparent)",
                        borderColor: "var(--accent)",
                        borderWidth: 1,
                        borderStyle: "solid",
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Diffusion Controlled (R² &gt; 0.95)
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold"
                      style={{
                        color: T.warning,
                        background: "color-mix(in srgb, #F59E0B 8%, transparent)",
                        borderColor: "#F59E0B",
                        borderWidth: 1,
                        borderStyle: "solid",
                      }}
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
                    <Layers className="h-4 w-4" style={{ color: T.accent }} />
                    <h2 className="text-[13px] font-semibold" style={{ color: T.text }}>CV Overlay</h2>
                    <span className="text-[11px]" style={{ color: T.textSec }}>— {series.length} curves</span>
                  </div>
                  <MultiCvChart series={series} height={360} />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <ScatterChart className="h-4 w-4" style={{ color: T.accent }} />
                    <h2 className="text-[13px] font-semibold" style={{ color: T.text }}>iₚ vs √v</h2>
                  </div>
                  <IpVsSqrtVPlot
                    points={data.ipVsSqrtV}
                    fit={data.linearFit}
                    isDiffusionControlled={data.isDiffusionControlled}
                  />
                </div>
              </div>

              {/* Table */}
              <div
                className="rounded-2xl border overflow-hidden"
                style={{ borderColor: T.border, background: T.surface }}
              >
                <div className="flex items-center gap-2 px-5 py-3 border-b" style={{ borderColor: T.border }}>
                  <TableIcon className="h-4 w-4" style={{ color: T.accent }} />
                  <h2 className="text-[13px] font-semibold" style={{ color: T.text }}>Randles-Ševčík Analysis Table</h2>
                  <span className="ml-auto text-[11px]" style={{ color: T.textSec }}>
                    If iₚ/√v is constant, the process is diffusion-controlled.
                  </span>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent" style={{ borderColor: T.border }}>
                      <TableHead className="text-[11px] uppercase tracking-wider" style={{ color: T.textSec }}>Scan Rate <span className="normal-case">(mV/s)</span></TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider" style={{ color: T.textSec }}>iₚ <span className="normal-case">(µA)</span></TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider" style={{ color: T.textSec }}>√v <span className="normal-case">(√(mV/s))</span></TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider" style={{ color: T.textSec }}>iₚ / √v</TableHead>
                      <TableHead className="text-[11px] uppercase tracking-wider" style={{ color: T.textSec }}>Regime</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tableRows.map((row, i) => (
                      <TableRow key={i} style={{ borderColor: T.border }}>
                        <TableCell className="tabular-nums text-[12.5px]" style={{ color: T.text, fontFamily: SANS }}>{row.scanRate}</TableCell>
                        <TableCell className="tabular-nums text-[12.5px]" style={{ color: T.text, fontFamily: SANS }}>{fmt(row.ip)}</TableCell>
                        <TableCell className="tabular-nums text-[12.5px]" style={{ color: T.textSec, fontFamily: SANS }}>{fmt(row.sqrtV, 3)}</TableCell>
                        <TableCell className="tabular-nums text-[12.5px]" style={{ color: T.accent, fontFamily: SANS }}>{fmt(row.ipOverSqrtV, 4)}</TableCell>
                        <TableCell>
                          <span
                            className="inline-flex items-center rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
                            style={{
                              color: row.regime === "catalytic" ? T.warning : T.accent,
                              background: row.regime === "catalytic"
                                ? "color-mix(in srgb, #F59E0B 8%, transparent)"
                                : "color-mix(in srgb, var(--accent) 8%, transparent)",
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
                  <div className="px-5 py-2.5 border-t text-[11px]" style={{ borderColor: T.border, color: T.textSec }}>
                    Mean iₚ/√v ={" "}
                    <span className="tabular-nums" style={{ color: T.text, fontFamily: SANS }}>
                      {fmt(tableRows.reduce((s, r) => s + r.ipOverSqrtV, 0) / tableRows.length, 4)}
                    </span>
                    {" · "}σ ={" "}
                    <span className="tabular-nums" style={{ color: T.text, fontFamily: SANS }}>
                      {fmt(
                        Math.sqrt(
                          tableRows.reduce((s, r) => s + Math.pow(
                            r.ipOverSqrtV - tableRows.reduce((s2, r2) => s2 + r2.ipOverSqrtV, 0) / tableRows.length,
                            2,
                          ), 0) / tableRows.length,
                        ),
                        4,
                      )}
                    </span>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
