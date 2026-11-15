"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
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
import { cn } from "@/lib/utils";
import type { CvPoint } from "./cv-chart";

/* ══ Palette — fully theme-token driven (CSS custom properties
 *   injected by the AppShell root wrapper for both light & dark).
 *   Semantic warning / danger / success kept as hex literals per spec. ══ */
const C = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  surfaceAlt: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  accent: "var(--accent)",
  secondary: "var(--accent)",
  accent2: "var(--accent)",
  accent3: "var(--accent)",
  warning: "#F59E0B",
  danger: "#EF4444",
  success: "#10B981",
};

/* For SVG strokes/fills where we want a darker accent on hover or a tinted
 * background derived from the accent token (since var() can't be hex-mixed
 * with native operators, we lean on color-mix). */
const ACCENT_HOVER = "color-mix(in srgb, var(--accent) 85%, black)";
const ACCENT_TINT_06 = "color-mix(in srgb, var(--accent) 6%, transparent)";
const ACCENT_TINT_10 = "color-mix(in srgb, var(--accent) 10%, transparent)";
const ACCENT_TINT_15 = "color-mix(in srgb, var(--accent) 15%, transparent)";
const ACCENT_TINT_40 = "color-mix(in srgb, var(--accent) 40%, transparent)";
const HOVER_BG = "color-mix(in srgb, var(--accent) 6%, var(--bg-subtle))";
const GRID_LINE = "color-mix(in srgb, var(--border) 60%, transparent)";
const ACCENT_CONTRAST = "var(--accent-contrast)";

/* System sans for everywhere we previously used font-mono. */
const SANS = "system-ui, sans-serif";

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
  { id: 4, label: "Extract k_cat", icon: Target },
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
 * InteractiveCvChart — CV with click-to-select-potential support.
 *
 * Click handling: onClick reads SVG coords via getBoundingClientRect and
 * inverse-maps to potential using the chart layout. We expose onPick callback
 * with the clicked potential. Caller can decide how to interpret clicks
 * (e.g. start/end of foot region).
 *
 * Interaction polish:
 *   - While hovering (and still picking), a vertical guideline follows the
 *     cursor across the plot area.
 *   - Persistent vertical guides mark previously clicked potentials.
 *   - After both picks land, the region between them is shaded and the picks
 *     are auto-sorted by potential so start ≤ end.
 * ════════════════════════════════════════════════════════════════════════════ */
interface InteractiveCvChartProps {
  data: CvPoint[];
  loading?: boolean;
  height?: number;
  /** Click handler — receives the clicked potential (mV) and current (µA) */
  onPick?: (potential: number, current: number) => void;
  /** When true, render the hover guideline + crosshair cursor (picking mode). */
  picking?: boolean;
  /** Highlight a region of the curve by potential range */
  highlightRange?: { start: number; end: number; color?: string };
  /** Overlay an additional curve (e.g. sigmoid fit) */
  overlay?: { points: { potential: number; current: number }[]; color: string; label?: string };
  /** Persistent vertical guide lines for clicked potentials */
  verticalGuides?: { potential: number; color: string; label: string }[];
  /** Annotation pins (foot-of-wave markers) */
  markers?: { potential: number; current: number; color: string; label: string }[];
  caption?: string;
}

function InteractiveCvChart({
  data,
  loading = false,
  height = 360,
  onPick,
  picking = false,
  highlightRange,
  overlay,
  verticalGuides,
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
  const reduced = usePrefersReducedMotion();
  const [hoverX, setHoverX] = useState<number | null>(null);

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

  const handleMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!picking || !layout || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * W;
      if (px < PAD_L || px > W - PAD_R) {
        setHoverX(null);
        return;
      }
      setHoverX(px);
    },
    [picking, layout]
  );

  const handleLeave = useCallback(() => setHoverX(null), []);

  const handleClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!onPick || !layout || !svgRef.current) return;
      setHoverX(null);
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

  // Clamp hoverX to plot bounds for rendering the guideline.
  const guideX = hoverX !== null ? Math.max(PAD_L, Math.min(W - PAD_R, hoverX)) : null;

  return (
    <div
      className="relative w-full rounded-xl border overflow-hidden"
      style={{ background: C.surface, borderColor: C.border, boxShadow: "inset 0 1px 6px rgba(0,0,0,0.18)" }}
    >
      <div style={{ height }} className="w-full">
        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2" style={{ background: "color-mix(in srgb, var(--bg) 70%, transparent)", backdropFilter: "blur(2px)" }}>
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: C.accent }} />
            <span className="text-[11px]" style={{ color: C.textSec, fontFamily: SANS }}>solving diffusion equations…</span>
          </div>
        )}

        {!layout && !loading ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px]" style={{ color: C.textDim, fontFamily: SANS }}>No data</div>
        ) : null}

        {layout && (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className={cn("block w-full h-full", picking && "cursor-crosshair")}
            role="img"
            aria-label="Cyclic voltammetry chart"
            onClick={handleClick}
            onMouseMove={handleMove}
            onMouseLeave={handleLeave}
          >
            <defs>
              <linearGradient id="fowa-cv-stroke" x1="0" y1="0" x2={W} y2="0" gradientUnits="userSpaceOnUse">
                <stop stopColor={C.accent} />
                <stop offset="0.5" stopColor={C.secondary} />
                <stop offset="1" stopColor={C.accent} />
              </linearGradient>
            </defs>

            {/* Faint grid */}
            {xTicks.map((t, i) => (
              <line key={`xg-${i}`} x1={layout.x(t)} y1={PAD_T} x2={layout.x(t)} y2={H - PAD_B} stroke={GRID_LINE} strokeWidth={1} />
            ))}
            {yTicks.map((t, i) => (
              <line key={`yg-${i}`} x1={PAD_L} y1={layout.y(t)} x2={W - PAD_R} y2={layout.y(t)} stroke={GRID_LINE} strokeWidth={1} />
            ))}

            {/* Zero axes */}
            <line x1={PAD_L} y1={zeroY} x2={W - PAD_R} y2={zeroY} stroke={C.border} strokeWidth={1} strokeDasharray="3 3" />

            {/* Axes */}
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />

            {/* Tick labels */}
            {xTicks.map((t, i) => (
              <text key={`xt-${i}`} x={layout.x(t)} y={H - PAD_B + 16} fontSize={10} fill={C.textMuted} textAnchor="middle" fontFamily={SANS}>
                {fmtShort(t)}
              </text>
            ))}
            {yTicks.map((t, i) => (
              <text key={`yt-${i}`} x={PAD_L - 8} y={layout.y(t) + 3} fontSize={10} fill={C.textMuted} textAnchor="end" fontFamily={SANS}>
                {fmtShort(t)}
              </text>
            ))}

            {/* Axis labels */}
            <text x={(W + PAD_L - PAD_R) / 2} y={H - 8} fontSize={10.5} fill={C.textSec} textAnchor="middle" fontWeight={500} fontFamily={SANS}>
              Potential E (mV)
            </text>
            <text x={14} y={(H + PAD_T - PAD_B) / 2} fontSize={10.5} fill={C.textSec} textAnchor="middle" fontWeight={500} transform={`rotate(-90 14 ${(H + PAD_T - PAD_B) / 2})`} fontFamily={SANS}>
              Current i (µA)
            </text>

            {/* Highlighted foot region (fades in) */}
            {highlightRange && (
              <motion.rect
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
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: reduced ? 0 : 0.35, ease: "easeOut" }}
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

            {/* Persistent vertical guides (clicked potentials) */}
            {verticalGuides?.map((g, i) => (
              <g key={`vg-${i}`}>
                <line
                  x1={layout.x(g.potential)}
                  y1={PAD_T}
                  x2={layout.x(g.potential)}
                  y2={H - PAD_B}
                  stroke={g.color}
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  opacity={0.85}
                />
                <text
                  x={layout.x(g.potential)}
                  y={PAD_T - 6}
                  fontSize={10}
                  fill={g.color}
                  textAnchor="middle"
                  fontWeight={600}
                  fontFamily={SANS}
                >
                  {g.label}
                </text>
              </g>
            ))}

            {/* Hover guideline (cursor follower) */}
            {picking && guideX !== null && (
              <line
                x1={guideX}
                y1={PAD_T}
                x2={guideX}
                y2={H - PAD_B}
                stroke={C.accent}
                strokeWidth={1}
                strokeDasharray="2 3"
                opacity={0.55}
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
                <circle cx={layout.x(m.potential)} cy={layout.y(m.current)} r={4} fill={m.color} stroke={C.bg} strokeWidth={1.5} />
                <text x={layout.x(m.potential)} y={PAD_T - 6} fontSize={10} fill={m.color} textAnchor="middle" fontWeight={600} fontFamily={SANS}>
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
            <span className="flex items-center gap-1.5 text-[10.5px]" style={{ color: C.textSec, fontFamily: SANS }}>
              <span
                className="inline-block h-0.5 w-3"
                style={{ background: overlay.color, backgroundImage: `repeating-linear-gradient(90deg, ${overlay.color} 0 3px, transparent 3px 6px)` }}
              />
              {overlay.label}
            </span>
          )}
          {caption && <span className="text-[10.5px]" style={{ color: C.textDim, fontFamily: SANS }}>{caption}</span>}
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
  const reduced = usePrefersReducedMotion();

  // Foot region selection (Step 1)
  const [footStart, setFootStart] = useState<number | null>(null);
  const [footEnd, setFootEnd] = useState<number | null>(null);
  // Sigmoid fit (Step 2)
  const [psiCat, setPsiCat] = useState<number>(0); // dimensionless plateau ψ_cat
  const [iCatUa, setICatUa] = useState<number>(0); // the same plateau in µA (for the chart)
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
      // Plateau in µA for drawing; ψ_cat (dimensionless, = i / nFAC√(DnFv/RT))
      // for the maths. Squaring the µA value (as before) gave λ ≈ 10⁶.
      const psiMax = Math.max(...curve.map((p) => p.current), 0);
      setICatUa(psiMax);
      setPsiCat(typeof json.psiPeak === "number" && json.psiPeak > 0 ? json.psiPeak : 0);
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
      const psi = iCatUa / (1 + Math.exp(eps));
      points.push({ potential: p, current: psi });
    }
    return points;
  }, [data, psiCat, iCatUa, epsHalf]);

  /* Auto-sort foot selection so start ≤ end (numerically by potential). */
  useEffect(() => {
    if (footStart !== null && footEnd !== null && footStart > footEnd) {
      const a = footStart;
      setFootStart(footEnd);
      setFootEnd(a);
    }
  }, [footStart, footEnd]);

  /* Click handler for Step 1 — pick start and end of foot.
   * Selection cycle: first click → start, second click → end,
   * third click → restart with the new click as the new start. */
  const handlePick = useCallback(
    (pot: number) => {
      if (step !== 1) return;
      if (footStart === null) {
        setFootStart(pot);
      } else if (footEnd === null) {
        setFootEnd(pot);
      } else {
        setFootStart(pot);
        setFootEnd(null);
      }
    },
    [step, footStart, footEnd]
  );

  const highlightRange = useMemo(() => {
    if (step !== 1 && step !== 2) return undefined;
    if (footStart === null || footEnd === null) return undefined;
    const lo = Math.min(footStart, footEnd);
    const hi = Math.max(footStart, footEnd);
    return { start: lo, end: hi, color: C.warning };
  }, [step, footStart, footEnd]);

  /* Vertical guides for clicked potentials (Step 1). */
  const verticalGuides = useMemo(() => {
    if (step !== 1) return undefined;
    const out: { potential: number; color: string; label: string }[] = [];
    if (footStart !== null) {
      out.push({
        potential: Math.min(footStart, footEnd ?? footStart),
        color: C.warning,
        label: footEnd === null ? "Start" : "Foot A",
      });
    }
    if (footEnd !== null) {
      out.push({
        potential: Math.max(footStart ?? footEnd, footEnd),
        color: C.warning,
        label: "Foot B",
      });
    }
    return out.length ? out : undefined;
  }, [step, footStart, footEnd]);

  const markers = useMemo(() => {
    if (step >= 2 && data && psiCat > 0) {
      // Mark ε_½ on the chart (where sigmoid crosses half-max)
      return [
        {
          potential: epsHalf,
          current: iCatUa / 2,
          color: C.warning,
          label: "ε½",
        },
      ];
    }
    return undefined;
  }, [step, data, psiCat, iCatUa, epsHalf]);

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
    <div className="min-h-screen" style={{ background: C.bg, color: C.text }}>
      {/* Header */}
      <header
        className="border-b px-4 lg:px-8 py-5"
        style={{
          borderColor: C.border,
          background: `linear-gradient(to right, ${ACCENT_TINT_10}, transparent 50%, ${ACCENT_TINT_10})`,
        }}
      >
        <div className="mx-auto max-w-6xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg"
              style={{ background: ACCENT_TINT_15, border: `1px solid ${ACCENT_TINT_40}` }}
            >
              <Activity className="h-4.5 w-4.5" style={{ color: C.accent }} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Guided FOWA Exercise</h1>
          </div>
          <p className="text-[13px] ml-11" style={{ color: C.textSec }}>
            Extract k_cat from a catalytic CV using Foot-of-the-Wave Analysis ·{" "}
            <a
              href="https://doi.org/10.1126/science.1224581"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: C.accent, textDecoration: "underline" }}
            >
              Costentin, Drouet, Robert &amp; Savéant (2012)
            </a>
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 lg:px-8 py-6 space-y-6">
        {/* Step indicator (top stepper) */}
        <div className="rounded-2xl border p-4" style={{ borderColor: C.border, background: C.surface }}>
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
                      ? "border"
                      : done
                      ? "hover:bg-[var(--bg-subtle)] border border-transparent"
                      : "border border-transparent cursor-not-allowed"
                  )}
                  style={{
                    background: active ? ACCENT_TINT_15 : "transparent",
                    color: active ? C.accent : done ? C.textSec : C.textDim,
                    borderColor: active ? ACCENT_TINT_40 : "transparent",
                  }}
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[10px]"
                    style={{
                      background: active ? C.accent : done ? C.surface : C.bg,
                      color: active ? ACCENT_CONTRAST : done ? C.accent : C.textDim,
                      fontFamily: SANS,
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
          <div
            className="flex items-start gap-2 rounded-lg border px-3 py-2 text-[11.5px]"
            style={{ borderColor: `${C.danger}40`, background: `${C.danger}10`, color: C.danger }}
          >
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <div>
              {error}
              <button onClick={fetchCv} className="ml-2 underline">retry</button>
            </div>
          </div>
        )}

        {/* Step content (cross-fade) */}
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.25, ease: "easeOut" }}
            className="space-y-5"
          >
            {/* ────────── Step 0: Introduction ────────── */}
            {step === 0 && (
              <>
                <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
                  <h2 className="text-[15px] font-semibold flex items-center gap-2" style={{ color: C.text }}>
                    <Info className="h-4 w-4" style={{ color: C.accent }} /> What is FOWA?
                  </h2>
                  <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: C.textSec }}>
                    <strong style={{ color: C.text }}>Foot-of-the-Wave Analysis (FOWA)</strong> is a method to extract the
                    intrinsic catalytic rate constant (<span style={{ fontFamily: SANS, color: C.accent }}>k_cat</span>) from a cyclic
                    voltammogram, even when the wave doesn&apos;t reach a clean plateau. It was popularised by{" "}
                    <strong style={{ color: C.text }}>Costentin, Drouet, Robert &amp; Savéant</strong> (Science, 2012).
                  </p>
                  <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: C.textSec }}>
                    The key idea: instead of fitting the entire catalytic wave (which can be distorted by side reactions,
                    ohmic drop, or substrate depletion), FOWA fits only the <em style={{ color: C.warning }}>foot</em> — the
                    rising part of the wave near the onset, where the current is small enough that the response remains
                    kinetically pure. From the foot, one extracts a plateau current{" "}
                    <span style={{ fontFamily: SANS, color: C.accent }}>ψ_cat</span>, from which{" "}
                    <span style={{ fontFamily: SANS, color: C.accent }}>λ = ψ_cat²</span> and{" "}
                    <span style={{ fontFamily: SANS, color: C.accent }}>k_cat = λ · n · F · v / (RT)</span>.
                  </p>
                  <div className="mt-3 rounded-lg border p-3 text-[11.5px]" style={{ borderColor: C.border, background: C.bg, color: C.textSec }}>
                    <span className="font-semibold" style={{ color: C.textSec }}>This exercise:</span> A catalytic CV has been
                    pre-generated for you with <span style={{ fontFamily: SANS, color: C.text }}>kcat = 50 s⁻¹</span>,{" "}
                    <span style={{ fontFamily: SANS, color: C.text }}>scanRate = 100 mV/s</span>, and the{" "}
                    <span style={{ fontFamily: SANS, color: C.text }}>Crank-Nicolson</span> solver. You&apos;ll walk through the
                    FOWA procedure step-by-step and recover k_cat at the end.
                  </div>
                </div>
                <InteractiveCvChart data={data ?? []} loading={loading} height={360} caption={`λ = catalytic CV (kcat=${SIM_PARAMS.kcat}, v=${SIM_PARAMS.scanRate} mV/s)`} />
              </>
            )}

            {/* ────────── Step 1: Identify the Foot ────────── */}
            {step === 1 && (
              <>
                <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
                  <h2 className="text-[15px] font-semibold flex items-center gap-2" style={{ color: C.text }}>
                    <Target className="h-4 w-4" style={{ color: C.warning }} /> Identify the Foot of the Wave
                  </h2>
                  <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: C.textSec }}>
                    The <strong style={{ color: C.text }}>foot</strong> is the rising part of the catalytic wave, just
                    before the curve begins to bend toward the plateau. Click on the chart twice — first to mark the{" "}
                    <em>start</em> of the foot, then the <em>end</em>. The selected region will be highlighted.
                  </p>
                  <div className="mt-3 flex items-center gap-2 text-[11.5px]">
                    <MousePointerClick className="h-3.5 w-3.5" style={{ color: C.accent }} />
                    {footStart === null ? (
                      <span style={{ color: C.textSec }}>Click to set the <strong style={{ color: C.warning }}>start</strong> of the foot region…</span>
                    ) : footEnd === null ? (
                      <span style={{ color: C.textSec }}>Click to set the <strong style={{ color: C.warning }}>end</strong> of the foot region…</span>
                    ) : (
                      <span style={{ color: C.success }}>
                        <CheckCircle2 className="inline h-3.5 w-3.5 mr-1" />
                        Foot region selected: {fmt(Math.min(footStart, footEnd), 0)} mV → {fmt(Math.max(footStart, footEnd), 0)} mV
                      </span>
                    )}
                    {footStart !== null && (
                      <button onClick={() => { setFootStart(null); setFootEnd(null); }} className="ml-auto inline-flex items-center gap-1 text-[10.5px] hover:opacity-80" style={{ color: C.textSec }}>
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
                  picking={footEnd === null}
                  highlightRange={highlightRange}
                  verticalGuides={verticalGuides}
                  caption="Tip: a good foot region is where the curve rises linearly from baseline toward the plateau."
                />
                {/* Touch-device fallback: numeric inputs for the two potentials. */}
                <div className="rounded-2xl border p-4" style={{ borderColor: C.border, background: C.surface }}>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-[11.5px]" style={{ color: C.textSec }}>Or enter the potentials directly:</span>
                    <label className="flex items-center gap-2 text-[11.5px]" style={{ color: C.textSec }}>
                      <span>Start (mV):</span>
                      <input
                        type="number"
                        value={footStart ?? ""}
                        onChange={(e) => setFootStart(e.target.value === "" ? null : Number(e.target.value))}
                        placeholder="—"
                        className="w-28 rounded-md border px-2 py-1 text-[12px] tabular-nums outline-none focus:border-[var(--accent)]"
                        style={{ borderColor: C.border, background: C.bg, color: C.text, fontFamily: SANS }}
                      />
                    </label>
                    <label className="flex items-center gap-2 text-[11.5px]" style={{ color: C.textSec }}>
                      <span>End (mV):</span>
                      <input
                        type="number"
                        value={footEnd ?? ""}
                        onChange={(e) => setFootEnd(e.target.value === "" ? null : Number(e.target.value))}
                        placeholder="—"
                        className="w-28 rounded-md border px-2 py-1 text-[12px] tabular-nums outline-none focus:border-[var(--accent)]"
                        style={{ borderColor: C.border, background: C.bg, color: C.text, fontFamily: SANS }}
                      />
                    </label>
                    <span className="text-[10.5px]" style={{ color: C.textDim }}>
                      (Picks auto-sort by potential; the shaded band shows the analyzed foot.)
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* ────────── Step 2: Fit the Sigmoid ────────── */}
            {step === 2 && (
              <>
                <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
                  <h2 className="text-[15px] font-semibold flex items-center gap-2" style={{ color: C.text }}>
                    <TrendingUp className="h-4 w-4" style={{ color: C.success }} /> Fit the Sigmoid
                  </h2>
                  <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: C.textSec }}>
                    The catalytic wave is fit to a sigmoid:
                  </p>
                  <div className="mt-2 rounded-lg border p-3 text-[13px] text-center" style={{ borderColor: C.border, background: C.bg, color: C.accent, fontFamily: SANS }}>
                    ψ = ψ_cat / (1 + exp(ε − ε½))
                  </div>
                  <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: C.textSec }}>
                    In the pure-kinetic regime, the plateau current equals ψ_max — the maximum observed current. The
                    half-wave potential ε½ is the potential at which ψ = ψ_cat / 2.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div className="rounded-lg border p-3" style={{ borderColor: C.border, background: C.bg }}>
                      <div className="text-[10.5px] uppercase tracking-wider" style={{ color: C.textDim }}>Extracted ψ_cat</div>
                      <div className="mt-0.5 text-[18px] tabular-nums" style={{ color: C.success, fontFamily: SANS }}>{fmt(psiCat, 4)}</div>
                    </div>
                    <div className="rounded-lg border p-3" style={{ borderColor: C.border, background: C.bg }}>
                      <div className="text-[10.5px] uppercase tracking-wider" style={{ color: C.textDim }}>ε½ <span className="normal-case">(potential at half-max)</span></div>
                      <div className="mt-0.5 text-[18px] tabular-nums" style={{ color: C.warning, fontFamily: SANS }}>{fmt(epsHalf, 1)} mV</div>
                    </div>
                  </div>
                </div>
                <InteractiveCvChart
                  data={data ?? []}
                  loading={loading}
                  height={360}
                  overlay={sigmoidOverlay ? { points: sigmoidOverlay, color: C.warning, label: "Sigmoid fit (ψ_cat plateau)" } : undefined}
                  markers={markers}
                  caption="Dashed amber = sigmoid fit; amber marker = ε½ (half-max potential)."
                />
              </>
            )}

            {/* ────────── Step 3: Calculate λ ────────── */}
            {step === 3 && (
              <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
                <h2 className="text-[15px] font-semibold flex items-center gap-2" style={{ color: C.text }}>
                  <Calculator className="h-4 w-4" style={{ color: C.accent }} /> Calculate λ
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: C.textSec }}>
                  From the extracted plateau current ψ_cat, the dimensionless kinetic parameter λ is:
                </p>
                <div className="mt-2 rounded-lg border p-3 text-[13px] text-center" style={{ borderColor: C.border, background: C.bg, color: C.accent, fontFamily: SANS }}>
                  λ = ψ_cat²
                </div>
                <div className="mt-4 rounded-lg border p-4 space-y-2 text-[12.5px]" style={{ borderColor: C.border, background: C.bg, fontFamily: SANS }}>
                  <div className="flex items-center justify-between">
                    <span style={{ color: C.textSec }}>ψ_cat =</span>
                    <span className="tabular-nums" style={{ color: C.success }}>{fmt(psiCat, 4)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span style={{ color: C.textSec }}>ψ_cat² =</span>
                    <span className="tabular-nums" style={{ color: C.success }}>{fmt(psiCat * psiCat, 4)}</span>
                  </div>
                  <div className="border-t my-2" style={{ borderColor: C.border }} />
                  <div className="flex items-center justify-between">
                    <span className="font-semibold" style={{ color: C.textSec }}>λ =</span>
                    <span className="text-[16px] font-bold tabular-nums" style={{ color: C.accent }}>{fmt(lambdaCat, 4)}</span>
                  </div>
                </div>
                <p className="mt-3 text-[11.5px]" style={{ color: C.textDim }}>
                  λ ≫ 0.5 indicates the catalytic regime — the chemical step dominates over diffusion. For kcat=50 s⁻¹ at
                  100 mV/s, λ is well above the reversible/catalytic threshold.
                </p>
              </div>
            )}

            {/* ────────── Step 4: Extract k_cat ────────── */}
            {step === 4 && (
              <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
                <h2 className="text-[15px] font-semibold flex items-center gap-2" style={{ color: C.text }}>
                  <Target className="h-4 w-4" style={{ color: C.accent }} /> Extract k_cat
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: C.textSec }}>
                  With λ in hand, the catalytic rate constant k_cat is:
                </p>
                <div className="mt-2 rounded-lg border p-3 text-[13px] text-center" style={{ borderColor: C.border, background: C.bg, color: C.accent, fontFamily: SANS }}>
                  k_cat = λ · n · F · v / (R · T)
                </div>
                <div className="mt-4 rounded-lg border p-4 space-y-2 text-[12.5px]" style={{ borderColor: C.border, background: C.bg, fontFamily: SANS }}>
                  <div className="flex items-center justify-between">
                    <span style={{ color: C.textSec }}>λ =</span>
                    <span className="tabular-nums" style={{ color: C.accent }}>{fmt(lambdaCat, 4)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span style={{ color: C.textSec }}>n (electrons) =</span>
                    <span className="tabular-nums" style={{ color: C.text }}>{SIM_PARAMS.nElectrons}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span style={{ color: C.textSec }}>F (C/mol) =</span>
                    <span className="tabular-nums" style={{ color: C.text }}>{F.toFixed(0)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span style={{ color: C.textSec }}>v (V/s) =</span>
                    <span className="tabular-nums" style={{ color: C.text }}>{(SIM_PARAMS.scanRate / 1000).toFixed(3)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span style={{ color: C.textSec }}>R (J/mol·K) =</span>
                    <span className="tabular-nums" style={{ color: C.text }}>{R}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span style={{ color: C.textSec }}>T (K) =</span>
                    <span className="tabular-nums" style={{ color: C.text }}>{T.toFixed(2)}</span>
                  </div>
                  <div className="border-t my-2" style={{ borderColor: C.border }} />
                  <div className="flex items-center justify-between">
                    <span className="font-semibold" style={{ color: C.textSec }}>k_cat (extracted) =</span>
                    <span className="text-[18px] font-bold tabular-nums" style={{ color: C.success }}>{fmt(kCatExtracted, 2)} s⁻¹</span>
                  </div>
                </div>
              </div>
            )}

            {/* ────────── Step 5: Compare ────────── */}
            {step === 5 && (
              <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
                <h2 className="text-[15px] font-semibold flex items-center gap-2" style={{ color: C.text }}>
                  <GitCompare className="h-4 w-4" style={{ color: C.success }} /> Compare with the Input k_cat
                </h2>
                <p className="mt-2 text-[12.5px] leading-relaxed" style={{ color: C.textSec }}>
                  The simulation was generated with a known k_cat. Let&apos;s see how close your extracted value is.
                </p>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-lg border p-3" style={{ borderColor: C.border, background: C.bg }}>
                    <div className="text-[10.5px] uppercase tracking-wider" style={{ color: C.textDim }}>Input k_cat</div>
                    <div className="mt-0.5 text-[18px] tabular-nums" style={{ color: C.accent, fontFamily: SANS }}>{SIM_PARAMS.kcat} s⁻¹</div>
                  </div>
                  <div className="rounded-lg border p-3" style={{ borderColor: C.border, background: C.bg }}>
                    <div className="text-[10.5px] uppercase tracking-wider" style={{ color: C.textDim }}>Extracted k_cat</div>
                    <div className="mt-0.5 text-[18px] tabular-nums" style={{ color: C.success, fontFamily: SANS }}>{fmt(kCatExtracted, 2)} s⁻¹</div>
                  </div>
                  <div className="rounded-lg border p-3" style={{ borderColor: C.border, background: C.bg }}>
                    <div className="text-[10.5px] uppercase tracking-wider" style={{ color: C.textDim }}>Deviation</div>
                    <div
                      className="mt-0.5 text-[18px] tabular-nums font-bold"
                      style={{
                        color: Math.abs(deviationPct) < 5 ? C.success : Math.abs(deviationPct) < 20 ? C.warning : C.danger,
                        fontFamily: SANS,
                      }}
                    >
                      {deviationPct >= 0 ? "+" : ""}{fmt(deviationPct, 2)}%
                    </div>
                  </div>
                </div>

                {/* Deviation bar */}
                <div className="mt-5">
                  <div className="text-[10.5px] mb-1.5" style={{ color: C.textDim }}>Deviation from input k_cat</div>
                  <div className="relative h-3 rounded-full border overflow-hidden" style={{ background: C.bg, borderColor: C.border }}>
                    <div
                      className="absolute top-0 left-1/2 h-full transition-all duration-500 ease-out"
                      style={{
                        width: `${Math.min(50, Math.abs(deviationPct))}%`,
                        transform: deviationPct >= 0 ? "translateX(0)" : "translateX(-100%)",
                        background: Math.abs(deviationPct) < 5 ? C.success : Math.abs(deviationPct) < 20 ? C.warning : C.danger,
                      }}
                    />
                    <div className="absolute top-0 left-1/2 w-px h-full" style={{ background: C.textDim }} />
                  </div>
                  <div className="flex justify-between mt-1 text-[10px]" style={{ color: C.textDim, fontFamily: SANS }}>
                    <span>−50%</span>
                    <span>0%</span>
                    <span>+50%</span>
                  </div>
                </div>

                <div
                  className="mt-5 rounded-xl border p-4"
                  style={{
                    borderColor: Math.abs(deviationPct) < 5 ? `${C.success}40` : `${C.warning}40`,
                    background: Math.abs(deviationPct) < 5 ? `${C.success}10` : `${C.warning}10`,
                  }}
                >
                  <div className="flex items-start gap-2">
                    {Math.abs(deviationPct) < 5 ? (
                      <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" style={{ color: C.success }} />
                    ) : (
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" style={{ color: C.warning }} />
                    )}
                    <div className="text-[12.5px] leading-relaxed" style={{ color: C.textSec }}>
                      {Math.abs(deviationPct) < 5 ? (
                        <>
                          <strong style={{ color: C.success }}>Excellent!</strong> Your extracted k_cat is within 5% of the
                          input value. FOWA recovers the true catalytic rate constant reliably when the foot region is
                          clean and the pure-kinetic approximation holds.
                        </>
                      ) : Math.abs(deviationPct) < 20 ? (
                        <>
                          <strong style={{ color: C.warning }}>Close.</strong> Your extracted k_cat is within 20% of the
                          input. Small deviations arise from how ψ_cat is estimated (here we use ψ_max as a proxy for the
                          plateau). In practice you&apos;d refine the sigmoid fit over a narrower foot window.
                        </>
                      ) : (
                        <>
                          <strong style={{ color: C.danger }}>Significant deviation.</strong> The extracted value differs
                          by more than 20%. This typically happens when the wave is far from the pure-kinetic regime or
                          when the foot region is contaminated by side processes.
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    onClick={reset}
                    variant="outline"
                    className="gap-2 transition-all duration-200"
                    style={{ borderColor: C.border, background: "transparent", color: C.textSec }}
                  >
                    <RefreshCw className="h-4 w-4" /> Restart Exercise
                  </Button>
                  <Button
                    onClick={fetchCv}
                    variant="outline"
                    className="gap-2 transition-all duration-200"
                    style={{ borderColor: C.border, background: "transparent", color: C.textSec }}
                  >
                    <MousePointerClick className="h-4 w-4" /> Generate New CV
                  </Button>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Footer navigation — the ONLY place "Step N of 6" numbering appears. */}
        <div className="flex items-center justify-between pt-2">
          <Button
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            variant="outline"
            className="gap-2 transition-all duration-200 disabled:opacity-40"
            style={{ borderColor: C.border, background: "transparent", color: C.textSec }}
          >
            <ChevronLeft className="h-4 w-4" /> Previous
          </Button>
          <div className="text-[11px]" style={{ color: C.textDim }}>
            Step <span style={{ fontFamily: SANS, color: C.textSec }}>{step + 1}</span> of <span style={{ fontFamily: SANS, color: C.textSec }}>{STEPS.length}</span>
          </div>
          <Button
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            disabled={step === STEPS.length - 1 || !canAdvance(step)}
            className="gap-2 transition-all duration-300 disabled:opacity-40"
            style={{ background: C.accent, color: ACCENT_CONTRAST }}
            onMouseEnter={(e) => {
              if (!(step === STEPS.length - 1 || !canAdvance(step))) {
                e.currentTarget.style.background = ACCENT_HOVER;
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = C.accent;
            }}
          >
            Next <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
