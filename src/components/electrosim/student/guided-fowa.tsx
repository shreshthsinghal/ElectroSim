"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Target,
  TrendingUp,
  Calculator,
  GitCompare,
  Info,
  RefreshCw,
  MousePointerClick,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { CvPoint } from "./cv-chart";

/* ══ Palette (extends CV_CHART_COLORS with accent3 for deviation coding) ═════ */
const C = {
  bg: "#0A0E1A",
  surface: "#0F1421",
  border: "#1F2937",
  text: "#E5E5E5",
  textSec: "#A3A3A3",
  textMuted: "#737373",
  textDim: "#525252",
  primary: "#06B6D4",     // cyan (matches CV_CHART_COLORS.primary)
  secondary: "#8B5CF6",  // violet
  ref: "#10B981",         // emerald
  accent: "#06B6D4",
  accent2: "#8B5CF6",
  accent3: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
};

/* ══ Physical constants ══════════════════════════════════════════════════════ */
const R = 8.314;
const F = 96485.0;
const T = 298.15;

/* ══ Pre-set simulation parameters (kcat=50, scanRate=100, solver=newton) ════ */
const SIM_PARAMS = {
  scanRate: 100, // mV/s
  kcat: 50,     // s⁻¹ — the "true" value the student is trying to recover
  solver: "newton" as const,
  nElectrons: 1,
};

/* ══ Step list ═══════════════════════════════════════════════════════════════ */
const STEPS = [
  { id: 0, label: "Introduction", icon: Info },
  { id: 1, label: "Identify the Foot", icon: Target },
  { id: 2, label: "Fit the Sigmoid", icon: TrendingUp },
  { id: 3, label: "Calculate λ", icon: Calculator },
  { id: 4, label: "Extract k_cat", icon: Sparkles },
  { id: 5, label: "Compare", icon: GitCompare },
] as const;

/* ══ Helpers ═════════════════════════════════════════════════════════════════ */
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
 * InteractiveCvChart — CV with click-to-select-potential support.
 *
 * Click handling: onClick reads SVG coords via getBoundingClientRect and
 * inverse-maps to potential using the chart layout. We expose onPick callback
 * with the clicked potential. Caller can decide how to interpret clicks
 * (e.g. start/end of foot region).
 * ════════════════════════════════════════════════════════════════════════════ */
interface InteractiveCvChartProps {
  data: CvPoint[];
  loading?: boolean;
  height?: number;
  /** Click handler — receives the clicked potential (mV) and current (µA) */
  onPick?: (potential: number, current: number) => void;
  /** Highlight a region of the curve by potential range */
  highlightRange?: { start: number; end: number; color?: string };
  /** Overlay an additional curve (e.g. sigmoid fit) */
  overlay?: { points: { potential: number; current: number }[]; color: string; label?: string };
  /** Annotation pins (foot-of-wave markers) */
  markers?: { potential: number; current: number; color: string; label: string }[];
  caption?: string;
}

function InteractiveCvChart({
  data,
  loading = false,
  height = 360,
  onPick,
  highlightRange,
  overlay,
  markers,
  caption,
}: InteractiveCvChartProps) {
  const W = 720;
  const H = 360;
  const PAD_L = 56;
  const PAD_R = 24;
  const PAD_T = 24;
  const PAD_B = 44;
  const svgRef = useRef<SVGSVGElement | null>(null);

  const layout = useMemo(() => {
    const all = [...data, ...(overlay?.points ?? [])];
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
    // Reversed x-axis (positive on left, standard CV convention)
    const x = (p: number) => {
      const t = (p - minP) / (maxP - minP || 1);
      return PAD_L + (1 - t) * (W - PAD_L - PAD_R);
    };
    const y = (c: number) =>
      PAD_T + (1 - (c - yMin) / (yMax - yMin || 1)) * (H - PAD_T - PAD_B);
    // Inverse: from pixel x → potential
    const xInv = (px: number) => {
      const t = 1 - (px - PAD_L) / (W - PAD_L - PAD_R);
      return minP + t * (maxP - minP);
    };
    const yInv = (py: number) => {
      const t = 1 - (py - PAD_T) / (H - PAD_T - PAD_B);
      return yMin + t * (yMax - yMin);
    };
    return { minP, maxP, yMin, yMax, x, y, xInv, yInv };
  }, [data, overlay]);

  const primaryPath = useMemo(() => {
    if (!layout || !data.length) return "";
    return data
      .map((d, i) => `${i === 0 ? "M" : "L"} ${layout.x(d.potential).toFixed(2)} ${layout.y(d.current).toFixed(2)}`)
      .join(" ");
  }, [data, layout]);

  const overlayPath = useMemo(() => {
    if (!layout || !overlay?.points?.length) return "";
    return overlay.points
      .map((d, i) => `${i === 0 ? "M" : "L"} ${layout.x(d.potential).toFixed(2)} ${layout.y(d.current).toFixed(2)}`)
      .join(" ");
  }, [overlay, layout]);

  const xTicks = layout ? niceTicks(layout.minP, layout.maxP, 6) : [];
  const yTicks = layout ? niceTicks(layout.yMin, layout.yMax, 5) : [];
  const zeroY = layout ? layout.y(0) : 0;

  const handleClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!onPick || !layout || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      // SVG viewBox is 720x360 with preserveAspectRatio="none", so we scale linearly
      const px = ((e.clientX - rect.left) / rect.width) * W;
      const py = ((e.clientY - rect.top) / rect.height) * H;
      // Only register clicks inside the plot area
      if (px < PAD_L || px > W - PAD_R || py < PAD_T || py > H - PAD_B) return;
      const pot = layout.xInv(px);
      const cur = layout.yInv(py);
      onPick(pot, cur);
    },
    [onPick, layout]
  );

  return (
    <div
      className="relative w-full rounded-xl border overflow-hidden"
      style={{ background: C.surface, borderColor: C.border, boxShadow: "inset 0 1px 6px rgba(0,0,0,0.4)" }}
    >
      <div style={{ height }} className="w-full">
        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0A0E1A]/60 backdrop-blur-[2px]">
            <Loader2 className="h-5 w-5 animate-spin text-[#06B6D4]" />
            <span className="text-[11px] text-[#737373]">solving diffusion equations…</span>
          </div>
        )}

        {!layout && !loading ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px] text-[#525252]">No data</div>
        ) : null}

        {layout && (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className={cn("block w-full h-full", onPick && "cursor-crosshair")}
            role="img"
            aria-label="Cyclic voltammetry chart"
            onClick={handleClick}
          >
            <defs>
              <linearGradient id="fowa-cv-stroke" x1="0" y1="0" x2={W} y2="0" gradientUnits="userSpaceOnUse">
                <stop stopColor={C.primary} />
                <stop offset="0.5" stopColor={C.secondary} />
                <stop offset="1" stopColor={C.primary} />
              </linearGradient>
            </defs>

            {/* Faint grid */}
            {xTicks.map((t, i) => (
              <line key={`xg-${i}`} x1={layout.x(t)} y1={PAD_T} x2={layout.x(t)} y2={H - PAD_B} stroke="#141A28" strokeWidth={1} />
            ))}
            {yTicks.map((t, i) => (
              <line key={`yg-${i}`} x1={PAD_L} y1={layout.y(t)} x2={W - PAD_R} y2={layout.y(t)} stroke="#141A28" strokeWidth={1} />
            ))}

            {/* Zero axes */}
            <line x1={PAD_L} y1={zeroY} x2={W - PAD_R} y2={zeroY} stroke={C.border} strokeWidth={1} strokeDasharray="3 3" />

            {/* Axes */}
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />

            {/* Tick labels */}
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

            {/* Axis labels */}
            <text x={(W + PAD_L - PAD_R) / 2} y={H - 8} fontSize={10.5} fill={C.textSec} textAnchor="middle" fontWeight={500}>
              Potential E (mV)
            </text>
            <text x={14} y={(H + PAD_T - PAD_B) / 2} fontSize={10.5} fill={C.textSec} textAnchor="middle" fontWeight={500} transform={`rotate(-90 14 ${(H + PAD_T - PAD_B) / 2})`}>
              Current i (µA)
            </text>

            {/* Highlighted foot region */}
            {highlightRange && (
              <rect
                x={Math.min(layout.x(highlightRange.start), layout.x(highlightRange.end))}
                y={PAD_T}
                width={Math.abs(layout.x(highlightRange.end) - layout.x(highlightRange.start))}
                height={H - PAD_T - PAD_B}
                fill={highlightRange.color ?? C.warning}
                fillOpacity={0.12}
                stroke={highlightRange.color ?? C.warning}
                strokeOpacity={0.4}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )}

            {/* Primary curve */}
            {primaryPath && (
              <path d={primaryPath} fill="none" stroke="url(#fowa-cv-stroke)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            )}

            {/* Overlay (sigmoid fit) */}
            {overlayPath && (
              <path
                d={overlayPath}
                fill="none"
                stroke={overlay?.color ?? C.warning}
                strokeWidth={1.6}
                strokeDasharray="6 4"
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity={0.95}
              />
            )}

            {/* Markers */}
            {markers?.map((m, i) => (
              <g key={`m-${i}`}>
                <line
                  x1={layout.x(m.potential)}
                  y1={layout.y(m.current)}
                  x2={layout.x(m.potential)}
                  y2={PAD_T}
                  stroke={m.color}
                  strokeWidth={1}
                  strokeDasharray="2 2"
                  opacity={0.7}
                />
                <circle cx={layout.x(m.potential)} cy={layout.y(m.current)} r={4} fill={m.color} stroke="#0A0E1A" strokeWidth={1.5} />
                <text x={layout.x(m.potential)} y={PAD_T - 6} fontSize={10} fill={m.color} textAnchor="middle" fontWeight={600}>
                  {m.label}
                </text>
              </g>
            ))}
          </svg>
        )}
      </div>

      {(overlay?.label || caption) && (
        <div className="flex items-center justify-between gap-2 px-4 py-2 border-t" style={{ borderColor: C.border }}>
          {overlay?.label && (
            <span className="flex items-center gap-1.5 text-[10.5px] text-[#A3A3A3]">
              <span
                className="inline-block h-0.5 w-3"
                style={{ background: overlay.color, backgroundImage: `repeating-linear-gradient(90deg, ${overlay.color} 0 3px, transparent 3px 6px)` }}
              />
              {overlay.label}
            </span>
          )}
          {caption && <span className="text-[10.5px] text-[#525252]">{caption}</span>}
        </div>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * GuidedFowa main component
 * ════════════════════════════════════════════════════════════════════════════ */
export function GuidedFowa() {
  const [step, setStep] = useState<number>(0);
  const [data, setData] = useState<CvPoint[] | null>(null);
  const [psiPeak, setPsiPeak] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  // Foot region selection (Step 1)
  const [footStart, setFootStart] = useState<number | null>(null);
  const [footEnd, setFootEnd] = useState<number | null>(null);
  // Sigmoid fit (Step 2)
  const [psiCat, setPsiCat] = useState<number>(0); // ψ_cat from the fit (= ψ_max)
  const [epsHalf, setEpsHalf] = useState<number>(0); // ε_½

  /* Fetch the catalytic CV once on mount */
  const fetchCv = useCallback(async () => {
    const id = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scanRate: SIM_PARAMS.scanRate,
          kcat: SIM_PARAMS.kcat,
          alpha: 0.5,
          solver: SIM_PARAMS.solver,
          nPoints: 200,
          nElectrons: SIM_PARAMS.nElectrons,
        }),
        cache: "no-store",
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => "");
        throw new Error(`Simulation failed (${resp.status}): ${txt.slice(0, 200)}`);
      }
      const json = await resp.json();
      if (id !== reqIdRef.current) return;
      const curve: CvPoint[] = (json.curveData ?? []).map((p: any) => ({
        potential: p.potential,
        current: p.current,
      }));
      setData(curve);
      setPsiPeak(json.psiPeak ?? 0);
      // The foot-of-wave sigmoid uses ψ_max (= ψPeak from engine) as ψ_cat.
      // ε_½ is approximated as the potential where current = ψ_cat / 2.
      const psiMax = Math.max(...curve.map((p) => p.current), 0);
      setPsiCat(psiMax);
      // Find ε_½ = potential at half-max current
      const half = psiMax / 2;
      let best: number | null = null;
      let bestDiff = Infinity;
      for (const p of curve) {
        const diff = Math.abs(p.current - half);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = p.potential;
        }
      }
      setEpsHalf(best ?? 0);
    } catch (e) {
      if (id === reqIdRef.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === reqIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCv();
  }, [fetchCv]);

  /* Compute derived quantities */
  const lambdaCat = useMemo(() => (psiCat > 0 ? psiCat * psiCat : 0), [psiCat]);
  const kCatExtracted = useMemo(() => {
    // k_cat = λ · n · F · v / (R · T)
    // scanRate is in mV/s → convert to V/s
    const vV = SIM_PARAMS.scanRate / 1000;
    return (lambdaCat * SIM_PARAMS.nElectrons * F * vV) / (R * T);
  }, [lambdaCat]);

  const deviationPct = useMemo(() => {
    if (SIM_PARAMS.kcat === 0) return 0;
    return ((kCatExtracted - SIM_PARAMS.kcat) / SIM_PARAMS.kcat) * 100;
  }, [kCatExtracted]);

  /* Build the sigmoid overlay for Step 2 */
  const sigmoidOverlay = useMemo(() => {
    if (!data || psiCat <= 0) return null;
    // ψ = ψ_cat / (1 + exp(ε - ε_½))
    // We use potential in mV directly (since ε dimensionless ≈ E/E° for display purposes).
    // For visualization we render a smooth sigmoid spanning the data range.
    const pots = data.map((d) => d.potential);
    const minP = Math.min(...pots);
    const maxP = Math.max(...pots);
    const span = maxP - minP;
    const points: { potential: number; current: number }[] = [];
    const N = 100;
    for (let i = 0; i <= N; i++) {
      const p = minP + (i / N) * span;
      // ε = (E - E_½) scaled; use 1/(nF/RT) ≈ 25.7 mV at 298K for 1e⁻
      // Here we use the actual potential (mV) directly as ε for visualization simplicity.
      const eps = (p - epsHalf) / 25.7; // ~RT/F in mV
      const psi = psiCat / (1 + Math.exp(eps));
      points.push({ potential: p, current: psi });
    }
    return points;
  }, [data, psiCat, epsHalf]);

  /* Click handler for Step 1 — pick start and end of foot */
  const handlePick = useCallback(
    (pot: number) => {
      if (step !== 1) return;
      if (footStart === null) {
        setFootStart(pot);
      } else if (footEnd === null) {
        // Order them so start < end numerically
        setFootEnd(pot);
        if (pot < footStart) {
          setFootStart(pot);
          setFootEnd(footStart);
        }
      } else {
        // Reset and start over
        setFootStart(pot);
        setFootEnd(null);
      }
    },
    [step, footStart, footEnd]
  );

  const highlightRange = useMemo(() => {
    if (step !== 1 && step !== 2) return undefined;
    if (footStart === null || footEnd === null) return undefined;
    return { start: footStart, end: footEnd, color: C.warning };
  }, [step, footStart, footEnd]);

  const markers = useMemo(() => {
    if (step >= 2 && data && psiCat > 0) {
      // Mark ε_½ on the chart (where sigmoid crosses half-max)
      return [
        {
          potential: epsHalf,
          current: psiCat / 2,
          color: C.warning,
          label: "ε½",
        },
      ];
    }
    return undefined;
  }, [step, data, psiCat, epsHalf]);

  const canAdvance = (s: number): boolean => {
    if (s === 1) return footStart !== null && footEnd !== null;
    return true;
  };

  const reset = () => {
    setFootStart(null);
    setFootEnd(null);
    setStep(0);
  };

  /* ══ Render ════════════════════════════════════════════════════════════════ */
  return (
    <div className="min-h-screen bg-[#0A0E1A] text-[#E5E5E5]">
      {/* Header */}
      <header className="border-b border-[#1F2937] bg-gradient-to-r from-[#8B5CF6]/10 via-transparent to-[#06B6D4]/10 px-4 lg:px-8 py-5">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#8B5CF6]/15 border border-[#8B5CF6]/30">
              <Sparkles className="h-4.5 w-4.5 text-[#8B5CF6]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Guided FOWA Exercise</h1>
            <Badge variant="outline" className="ml-1 border-[#1F2937] bg-[#0F1421] text-[10.5px] font-mono text-[#737373]">
              Phase 2.7
            </Badge>
          </div>
          <p className="text-[13px] text-[#737373] ml-11">
            Extract k_cat from a catalytic CV using Foot-of-the-Wave Analysis · Costentin, Drouet, Robert &amp; Savéant (2012)
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 lg:px-8 py-6 space-y-6">
        {/* Step indicator */}
        <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-4">
          <div className="flex items-center gap-2 overflow-x-auto custom-scroll">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const active = step === s.id;
              const done = step > s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => i <= step && setStep(s.id)}
                  disabled={i > step}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-all whitespace-nowrap",
                    active
                      ? "bg-[#8B5CF6]/15 text-[#8B5CF6] border border-[#8B5CF6]/40"
                      : done
                      ? "text-[#A3A3A3] hover:bg-[#161B2C] border border-transparent"
                      : "text-[#525252] border border-transparent cursor-not-allowed"
                  )}
                  style={{ boxShadow: active ? `inset 0 0 0 1px ${C.secondary}40` : "none" }}
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-mono"
                    style={{
                      background: active ? C.secondary : done ? "#1F2937" : "#0A0E1A",
                      color: active ? "#0A0E1A" : done ? C.accent3 : C.textDim,
                    }}
                  >
                    {done ? <CheckCircle2 className="h-3 w-3" /> : s.id + 1}
                  </span>
                  <Icon className="h-3.5 w-3.5" />
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[11.5px] text-[#EF4444]">
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <div>
              {error}
              <button onClick={fetchCv} className="ml-2 underline">retry</button>
            </div>
          </div>
        )}

        {/* Step content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.25 }}
            className="space-y-5"
          >
            {/* ────────── Step 0: Introduction ────────── */}
            {step === 0 && (
              <>
                <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
                  <h2 className="text-[15px] font-semibold text-[#E5E5E5] flex items-center gap-2">
                    <Info className="h-4 w-4 text-[#06B6D4]" /> What is FOWA?
                  </h2>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-[#A3A3A3]">
                    <strong className="text-[#E5E5E5]">Foot-of-the-Wave Analysis (FOWA)</strong> is a method to extract the
                    intrinsic catalytic rate constant (<span className="font-mono text-[#06B6D4]">k_cat</span>) from a cyclic
                    voltammogram, even when the wave doesn&apos;t reach a clean plateau. It was popularised by{" "}
                    <strong className="text-[#E5E5E5]">Costentin, Drouet, Robert &amp; Savéant</strong> (Science, 2012).
                  </p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-[#A3A3A3]">
                    The key idea: instead of fitting the entire catalytic wave (which can be distorted by side reactions,
                    ohmic drop, or substrate depletion), FOWA fits only the <em className="text-[#F59E0B]">foot</em> — the
                    rising part of the wave near the onset, where the current is small enough that the response remains
                    kinetically pure. From the foot, one extracts a plateau current{" "}
                    <span className="font-mono text-[#06B6D4]">ψ_cat</span>, from which{" "}
                    <span className="font-mono text-[#06B6D4]">λ = ψ_cat²</span> and{" "}
                    <span className="font-mono text-[#06B6D4]">k_cat = λ · n · F · v / (RT)</span>.
                  </p>
                  <div className="mt-3 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3 text-[11.5px] text-[#737373]">
                    <span className="font-semibold text-[#A3A3A3]">This exercise:</span> A catalytic CV has been
                    pre-generated for you with <span className="font-mono text-[#E5E5E5]">kcat = 50 s⁻¹</span>,{" "}
                    <span className="font-mono text-[#E5E5E5]">scanRate = 100 mV/s</span>, and the{" "}
                    <span className="font-mono text-[#E5E5E5]">Crank-Nicolson</span> solver. You&apos;ll walk through the
                    FOWA procedure step-by-step and recover k_cat at the end.
                  </div>
                </div>
                <InteractiveCvChart data={data ?? []} loading={loading} height={360} caption={`λ = catalytic CV (kcat=${SIM_PARAMS.kcat}, v=${SIM_PARAMS.scanRate} mV/s)`} />
              </>
            )}

            {/* ────────── Step 1: Identify the Foot ────────── */}
            {step === 1 && (
              <>
                <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
                  <h2 className="text-[15px] font-semibold text-[#E5E5E5] flex items-center gap-2">
                    <Target className="h-4 w-4 text-[#F59E0B]" /> Step 1 — Identify the Foot of the Wave
                  </h2>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-[#A3A3A3]">
                    The <strong className="text-[#E5E5E5]">foot</strong> is the rising part of the catalytic wave, just
                    before the curve begins to bend toward the plateau. Click on the chart twice — first to mark the{" "}
                    <em>start</em> of the foot, then the <em>end</em>. The selected region will be highlighted.
                  </p>
                  <div className="mt-3 flex items-center gap-2 text-[11.5px]">
                    <MousePointerClick className="h-3.5 w-3.5 text-[#06B6D4]" />
                    {footStart === null ? (
                      <span className="text-[#737373]">Click to set the <strong className="text-[#F59E0B]">start</strong> of the foot region…</span>
                    ) : footEnd === null ? (
                      <span className="text-[#737373]">Click to set the <strong className="text-[#F59E0B]">end</strong> of the foot region…</span>
                    ) : (
                      <span className="text-[#10B981]">
                        <CheckCircle2 className="inline h-3.5 w-3.5 mr-1" />
                        Foot region selected: {fmt(footStart, 0)} mV → {fmt(footEnd, 0)} mV
                      </span>
                    )}
                    {footStart !== null && (
                      <button onClick={() => { setFootStart(null); setFootEnd(null); }} className="ml-auto inline-flex items-center gap-1 text-[10.5px] text-[#737373] hover:text-[#A3A3A3]">
                        <RefreshCw className="h-3 w-3" /> Reset
                      </button>
                    )}
                  </div>
                </div>
                <InteractiveCvChart
                  data={data ?? []}
                  loading={loading}
                  height={360}
                  onPick={handlePick}
                  highlightRange={highlightRange}
                  caption="Tip: a good foot region is where the curve rises linearly from baseline toward the plateau."
                />
              </>
            )}

            {/* ────────── Step 2: Fit the Sigmoid ────────── */}
            {step === 2 && (
              <>
                <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
                  <h2 className="text-[15px] font-semibold text-[#E5E5E5] flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-[#10B981]" /> Step 2 — Fit the Sigmoid
                  </h2>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-[#A3A3A3]">
                    The catalytic wave is fit to a sigmoid:
                  </p>
                  <div className="mt-2 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3 font-mono text-[13px] text-[#06B6D4] text-center">
                    ψ = ψ_cat / (1 + exp(ε − ε½))
                  </div>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-[#A3A3A3]">
                    In the pure-kinetic regime, the plateau current equals ψ_max — the maximum observed current. The
                    half-wave potential ε½ is the potential at which ψ = ψ_cat / 2.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
                      <div className="text-[10.5px] uppercase tracking-wider text-[#525252]">Extracted ψ_cat</div>
                      <div className="mt-0.5 text-[18px] font-mono tabular-nums text-[#10B981]">{fmt(psiCat, 4)}</div>
                    </div>
                    <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
                      <div className="text-[10.5px] uppercase tracking-wider text-[#525252]">ε½ (potential at half-max)</div>
                      <div className="mt-0.5 text-[18px] font-mono tabular-nums text-[#F59E0B]">{fmt(epsHalf, 1)} mV</div>
                    </div>
                  </div>
                </div>
                <InteractiveCvChart
                  data={data ?? []}
                  loading={loading}
                  height={360}
                  overlay={sigmoidOverlay ? { points: sigmoidOverlay, color: C.warning, label: "Sigmoid fit (ψ_cat plateau)" } : undefined}
                  markers={markers}
                  caption="Dashed amber = sigmoid fit; cyan marker = ε½ (half-max potential)."
                />
              </>
            )}

            {/* ────────── Step 3: Calculate λ ────────── */}
            {step === 3 && (
              <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
                <h2 className="text-[15px] font-semibold text-[#E5E5E5] flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-[#8B5CF6]" /> Step 3 — Calculate λ
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#A3A3A3]">
                  From the extracted plateau current ψ_cat, the dimensionless kinetic parameter λ is:
                </p>
                <div className="mt-2 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3 font-mono text-[13px] text-[#06B6D4] text-center">
                  λ = ψ_cat²
                </div>
                <div className="mt-4 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-4 space-y-2 text-[12.5px] font-mono">
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373]">ψ_cat =</span>
                    <span className="text-[#10B981] tabular-nums">{fmt(psiCat, 4)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373]">ψ_cat² =</span>
                    <span className="text-[#10B981] tabular-nums">{fmt(psiCat * psiCat, 4)}</span>
                  </div>
                  <div className="border-t border-[#1F2937] my-2" />
                  <div className="flex items-center justify-between">
                    <span className="text-[#A3A3A3] font-semibold">λ =</span>
                    <span className="text-[#8B5CF6] text-[16px] font-bold tabular-nums">{fmt(lambdaCat, 4)}</span>
                  </div>
                </div>
                <p className="mt-3 text-[11.5px] text-[#525252]">
                  λ ≫ 0.5 indicates the catalytic regime — the chemical step dominates over diffusion. For kcat=50 s⁻¹ at
                  100 mV/s, λ is well above the reversible/catalytic threshold.
                </p>
              </div>
            )}

            {/* ────────── Step 4: Extract k_cat ────────── */}
            {step === 4 && (
              <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
                <h2 className="text-[15px] font-semibold text-[#E5E5E5] flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#06B6D4]" /> Step 4 — Extract k_cat
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#A3A3A3]">
                  With λ in hand, the catalytic rate constant k_cat is:
                </p>
                <div className="mt-2 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3 font-mono text-[13px] text-[#06B6D4] text-center">
                  k_cat = λ · n · F · v / (R · T)
                </div>
                <div className="mt-4 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-4 space-y-2 text-[12.5px] font-mono">
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373]">λ =</span>
                    <span className="text-[#8B5CF6] tabular-nums">{fmt(lambdaCat, 4)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373]">n (electrons) =</span>
                    <span className="text-[#E5E5E5] tabular-nums">{SIM_PARAMS.nElectrons}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373]">F (C/mol) =</span>
                    <span className="text-[#E5E5E5] tabular-nums">{F.toFixed(0)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373]">v (V/s) =</span>
                    <span className="text-[#E5E5E5] tabular-nums">{(SIM_PARAMS.scanRate / 1000).toFixed(3)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373]">R (J/mol·K) =</span>
                    <span className="text-[#E5E5E5] tabular-nums">{R}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#737373]">T (K) =</span>
                    <span className="text-[#E5E5E5] tabular-nums">{T.toFixed(2)}</span>
                  </div>
                  <div className="border-t border-[#1F2937] my-2" />
                  <div className="flex items-center justify-between">
                    <span className="text-[#A3A3A3] font-semibold">k_cat (extracted) =</span>
                    <span className="text-[#10B981] text-[18px] font-bold tabular-nums">{fmt(kCatExtracted, 2)} s⁻¹</span>
                  </div>
                </div>
              </div>
            )}

            {/* ────────── Step 5: Compare ────────── */}
            {step === 5 && (
              <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
                <h2 className="text-[15px] font-semibold text-[#E5E5E5] flex items-center gap-2">
                  <GitCompare className="h-4 w-4 text-[#10B981]" /> Step 5 — Compare with the Input k_cat
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#A3A3A3]">
                  The simulation was generated with a known k_cat. Let&apos;s see how close your extracted value is.
                </p>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
                    <div className="text-[10.5px] uppercase tracking-wider text-[#525252]">Input k_cat</div>
                    <div className="mt-0.5 text-[18px] font-mono tabular-nums text-[#06B6D4]">{SIM_PARAMS.kcat} s⁻¹</div>
                  </div>
                  <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
                    <div className="text-[10.5px] uppercase tracking-wider text-[#525252]">Extracted k_cat</div>
                    <div className="mt-0.5 text-[18px] font-mono tabular-nums text-[#10B981]">{fmt(kCatExtracted, 2)} s⁻¹</div>
                  </div>
                  <div className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
                    <div className="text-[10.5px] uppercase tracking-wider text-[#525252]">Deviation</div>
                    <div
                      className="mt-0.5 text-[18px] font-mono tabular-nums font-bold"
                      style={{ color: Math.abs(deviationPct) < 5 ? C.accent3 : Math.abs(deviationPct) < 20 ? C.warning : C.danger }}
                    >
                      {deviationPct >= 0 ? "+" : ""}{fmt(deviationPct, 2)}%
                    </div>
                  </div>
                </div>

                {/* Deviation bar */}
                <div className="mt-5">
                  <div className="text-[10.5px] text-[#525252] mb-1.5">Deviation from input k_cat</div>
                  <div className="relative h-3 rounded-full bg-[#0A0E1A] border border-[#1F2937] overflow-hidden">
                    <div
                      className="absolute top-0 left-1/2 h-full"
                      style={{
                        width: `${Math.min(50, Math.abs(deviationPct))}%`,
                        transform: deviationPct >= 0 ? "translateX(0)" : "translateX(-100%)",
                        background: Math.abs(deviationPct) < 5 ? C.accent3 : Math.abs(deviationPct) < 20 ? C.warning : C.danger,
                      }}
                    />
                    <div className="absolute top-0 left-1/2 w-px h-full bg-[#525252]" />
                  </div>
                  <div className="flex justify-between mt-1 text-[10px] font-mono text-[#525252]">
                    <span>−50%</span>
                    <span>0%</span>
                    <span>+50%</span>
                  </div>
                </div>

                <div
                  className="mt-5 rounded-xl border p-4"
                  style={{
                    borderColor: Math.abs(deviationPct) < 5 ? `${C.accent3}40` : `${C.warning}40`,
                    background: Math.abs(deviationPct) < 5 ? `${C.accent3}10` : `${C.warning}10`,
                  }}
                >
                  <div className="flex items-start gap-2">
                    {Math.abs(deviationPct) < 5 ? (
                      <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" style={{ color: C.accent3 }} />
                    ) : (
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" style={{ color: C.warning }} />
                    )}
                    <div className="text-[12.5px] text-[#A3A3A3] leading-relaxed">
                      {Math.abs(deviationPct) < 5 ? (
                        <>
                          <strong className="text-[#10B981]">Excellent!</strong> Your extracted k_cat is within 5% of the
                          input value. FOWA recovers the true catalytic rate constant reliably when the foot region is
                          clean and the pure-kinetic approximation holds.
                        </>
                      ) : Math.abs(deviationPct) < 20 ? (
                        <>
                          <strong className="text-[#F59E0B]">Close.</strong> Your extracted k_cat is within 20% of the
                          input. Small deviations arise from how ψ_cat is estimated (here we use ψ_max as a proxy for the
                          plateau). In practice you&apos;d refine the sigmoid fit over a narrower foot window.
                        </>
                      ) : (
                        <>
                          <strong className="text-[#EF4444]">Significant deviation.</strong> The extracted value differs
                          by more than 20%. This typically happens when the wave is far from the pure-kinetic regime or
                          when the foot region is contaminated by side processes.
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button onClick={reset} variant="outline" className="gap-2 border-[#1F2937] bg-transparent text-[#A3A3A3] hover:text-[#E5E5E5] hover:bg-[#161B2C]">
                    <RefreshCw className="h-4 w-4" /> Restart Exercise
                  </Button>
                  <Button onClick={fetchCv} variant="outline" className="gap-2 border-[#1F2937] bg-transparent text-[#A3A3A3] hover:text-[#E5E5E5] hover:bg-[#161B2C]">
                    <Sparkles className="h-4 w-4" /> Generate New CV
                  </Button>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Footer navigation */}
        <div className="flex items-center justify-between pt-2">
          <Button
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            variant="outline"
            className="gap-2 border-[#1F2937] bg-transparent text-[#A3A3A3] hover:text-[#E5E5E5] hover:bg-[#161B2C] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </Button>
          <div className="text-[11px] text-[#525252]">
            Step <span className="font-mono text-[#A3A3A3]">{step + 1}</span> of <span className="font-mono text-[#A3A3A3]">{STEPS.length}</span>
          </div>
          <Button
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            disabled={step === STEPS.length - 1 || !canAdvance(step)}
            className="gap-2 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white disabled:opacity-40"
          >
            Next <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
