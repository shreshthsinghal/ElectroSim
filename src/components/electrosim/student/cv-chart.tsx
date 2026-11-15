"use client";

import { useMemo } from "react";

/**
 * Lightweight SVG-based Cyclic Voltammetry chart.
 *
 * Why SVG-only (no recharts/chart.js):
 *  • Tiny footprint — <2KB component
 *  • Full control over scientific axis convention (reversed x-axis)
 *  • Easy to embed annotations (peak pins, switching potential)
 *
 * Convention: potential (mV) on x-axis with POSITIVE on the LEFT and
 * NEGATIVE on the RIGHT, which is the standard CV plotting orientation.
 * Current (µA) on y-axis with positive (anodic) UP.
 */

export interface CvPoint {
  potential: number; // mV
  current: number;   // µA
}

export interface CvSeries {
  /** Primary curve (simulated) */
  data: CvPoint[];
  /** Optional reversible-reference overlay (λ=0) */
  ref?: CvPoint[];
}

export interface CvAnnotation {
  x: number;       // potential (mV)
  y: number;       // current (µA)
  label: string;
  color?: string;
  /** Pin direction: "up" | "down" | "left" | "right" */
  dir?: "up" | "down" | "left" | "right";
}

export interface CvChartProps {
  data: CvPoint[];
  refData?: CvPoint[];
  annotations?: CvAnnotation[];
  loading?: boolean;
  height?: number;
  /** Render reversed x-axis (true = positive-left). Default true. */
  reversedX?: boolean;
  /** Chart caption shown below */
  caption?: string;
  /** Override the primary curve color (defaults to COLORS.primary). Pass a
   *  CSS var or hex to render the curve in a single accent (e.g. "var(--accent)"). */
  accentColor?: string;
  /** When true, split the data at its midpoint: render the first half (forward
   *  sweep) as a solid line and the second half (reverse sweep) as a dashed
   *  line — both in `accentColor` (or COLORS.primary). Used by the Quiz screen
   *  to distinguish sweep direction without introducing a second hue. */
  splitForwardReverse?: boolean;
  /** When true, animate the curve drawing in via stroke-dashoffset on mount. */
  animateDraw?: boolean;
}

// Theme variables (set by the app shell), so the chart follows light/dark.
const COLORS = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  border: "var(--border)",
  grid: "var(--border)",
  gridFaint: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  primary: "var(--accent)",
  secondary: "#8B5CF6",   // violet
  ref: "#10B981",         // emerald
  warning: "#F59E0B",
  danger: "#EF4444",
};

const W = 720;
const H = 360;
const PAD_L = 56;
const PAD_R = 24;
const PAD_T = 24;
const PAD_B = 44;

function buildPath(
  data: CvPoint[],
  x: (p: number) => number,
  y: (c: number) => number
): string {
  if (!data.length) return "";
  return data
    .map((d, i) => `${i === 0 ? "M" : "L"} ${x(d.potential).toFixed(2)} ${y(d.current).toFixed(2)}`)
    .join(" ");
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
  for (let v = start; v <= max + step * 0.5; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return ticks;
}

function fmt(v: number): string {
  if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1) + "k";
  if (Math.abs(v) >= 100) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(0);
  if (Math.abs(v) >= 1) return v.toFixed(1);
  return v.toFixed(2);
}

export function CvChart({
  data,
  refData,
  annotations = [],
  loading = false,
  height = 360,
  reversedX = true,
  caption,
  accentColor,
  splitForwardReverse = false,
  animateDraw = false,
}: CvChartProps) {
  const layout = useMemo(() => {
    const all = [...data, ...(refData ?? [])];
    if (!all.length) return null;
    const pots = all.map((d) => d.potential);
    const curs = all.map((d) => d.current);
    const minP = Math.min(...pots);
    const maxP = Math.max(...pots);
    const minC = Math.min(...curs, 0);
    const maxC = Math.max(...curs, 0);
    // Pad y-range a touch so the curve isn't flush against the top/bottom
    const yPad = (maxC - minC) * 0.08 || 1;
    const yMin = minC - yPad;
    const yMax = maxC + yPad;
    // x-axis: reversed => positive on LEFT (high potential first)
    const x = (p: number) => {
      const t = (p - minP) / (maxP - minP || 1);
      const tt = reversedX ? 1 - t : t;
      return PAD_L + tt * (W - PAD_L - PAD_R);
    };
    const y = (c: number) =>
      PAD_T + (1 - (c - yMin) / (yMax - yMin || 1)) * (H - PAD_T - PAD_B);
    return { minP, maxP, yMin, yMax, x, y };
  }, [data, refData, reversedX]);

  const primaryPath = useMemo(
    () => (layout ? buildPath(data, layout.x, layout.y) : ""),
    [data, layout]
  );
  const refPath = useMemo(
    () => (layout && refData?.length ? buildPath(refData, layout.x, layout.y) : ""),
    [refData, layout]
  );

  // Split forward / reverse paths (for single-accent + dashed-reverse mode).
  const splitPaths = useMemo(() => {
    if (!layout || !splitForwardReverse || data.length < 4) return null;
    const mid = Math.floor(data.length / 2);
    return {
      forward: buildPath(data.slice(0, mid + 1), layout.x, layout.y),
      reverse: buildPath(data.slice(mid), layout.x, layout.y),
    };
  }, [data, layout, splitForwardReverse]);

  // Effective curve color: override or default.
  const curveColor = accentColor ?? COLORS.primary;

  // Tick generation
  const xTicks = layout ? niceTicks(layout.minP, layout.maxP, 6) : [];
  const yTicks = layout ? niceTicks(layout.yMin, layout.yMax, 5) : [];

  const zeroY = layout ? layout.y(0) : 0;
  const zeroX = layout ? layout.x(0) : 0;

  return (
    <div
      className="relative w-full rounded-xl border overflow-hidden"
      style={{
        background: COLORS.surface,
        borderColor: COLORS.border,
        boxShadow: "inset 0 1px 6px rgba(0,0,0,0.4)",
      }}
    >
      <div style={{ height }} className="w-full">
        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 backdrop-blur-[2px]" style={{ background: "color-mix(in srgb, var(--bg) 60%, transparent)" }}>
            <div className="flex items-end gap-1 h-8">
              {[0.4, 0.7, 1, 0.7, 0.4].map((h, i) => (
                <span
                  key={i}
                  className="w-1.5 rounded-full"
                  style={{
                    height: `${h * 100}%`,
                    background: COLORS.primary,
                    animation: "waveform 1.1s ease-in-out infinite",
                    animationDelay: `${i * 0.12}s`,
                  }}
                />
              ))}
            </div>
            <span className="text-[11px] text-[#737373]">solving diffusion equations…</span>
          </div>
        )}

        {!layout && !loading ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px] text-[#525252]">
            No data
          </div>
        ) : null}

        {layout && (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="block w-full h-full"
            role="img"
            aria-label="Cyclic voltammetry chart"
          >
            <defs>
              <linearGradient id="cv-stroke" x1="0" y1="0" x2={W} y2="0" gradientUnits="userSpaceOnUse">
                <stop stopColor={curveColor} />
                <stop offset="0.5" stopColor={accentColor ? curveColor : COLORS.secondary} />
                <stop offset="1" stopColor={curveColor} />
              </linearGradient>
              <linearGradient id="cv-fill" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor={curveColor} stopOpacity="0.18" />
                <stop offset="1" stopColor={curveColor} stopOpacity="0" />
              </linearGradient>
              {/* Draw-in animation for the curve. Path length is ~2000px for a
                  typical CV; we set dasharray large enough then animate offset. */}
              {animateDraw && (
                <style>{`
                  @keyframes cv-draw-in {
                    from { stroke-dashoffset: 2400; }
                    to   { stroke-dashoffset: 0; }
                  }
                  .cv-curve-draw {
                    stroke-dasharray: 2400;
                    stroke-dashoffset: 2400;
                    animation: cv-draw-in 0.9s cubic-bezier(0.25,1,0.5,1) forwards;
                  }
                  @media (prefers-reduced-motion: reduce) {
                    .cv-curve-draw { animation: none; stroke-dasharray: none; stroke-dashoffset: 0; }
                  }
                `}</style>
              )}
            </defs>

            {/* Faint grid */}
            {xTicks.map((t, i) => {
              const px = layout.x(t);
              return (
                <line
                  key={`xg-${i}`}
                  x1={px}
                  y1={PAD_T}
                  x2={px}
                  y2={H - PAD_B}
                  stroke={COLORS.gridFaint}
                  strokeWidth={1}
                />
              );
            })}
            {yTicks.map((t, i) => {
              const py = layout.y(t);
              return (
                <line
                  key={`yg-${i}`}
                  x1={PAD_L}
                  y1={py}
                  x2={W - PAD_R}
                  y2={py}
                  stroke={COLORS.gridFaint}
                  strokeWidth={1}
                />
              );
            })}

            {/* Zero axes (dashed) */}
            {zeroX >= PAD_L && zeroX <= W - PAD_R && (
              <line
                x1={zeroX}
                y1={PAD_T}
                x2={zeroX}
                y2={H - PAD_B}
                stroke={COLORS.border}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )}
            <line
              x1={PAD_L}
              y1={zeroY}
              x2={W - PAD_R}
              y2={zeroY}
              stroke={COLORS.border}
              strokeWidth={1}
              strokeDasharray="3 3"
            />

            {/* Axes */}
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={COLORS.border} strokeWidth={1.5} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={COLORS.border} strokeWidth={1.5} />

            {/* Tick labels */}
            {xTicks.map((t, i) => {
              const px = layout.x(t);
              return (
                <text
                  key={`xt-${i}`}
                  x={px}
                  y={H - PAD_B + 16}
                  fontSize={10}
                  fill={COLORS.textMuted}
                  textAnchor="middle"
                  fontFamily="ui-monospace, monospace"
                >
                  {fmt(t)}
                </text>
              );
            })}
            {yTicks.map((t, i) => {
              const py = layout.y(t);
              return (
                <text
                  key={`yt-${i}`}
                  x={PAD_L - 8}
                  y={py + 3}
                  fontSize={10}
                  fill={COLORS.textMuted}
                  textAnchor="end"
                  fontFamily="ui-monospace, monospace"
                >
                  {fmt(t)}
                </text>
              );
            })}

            {/* Axis labels */}
            <text
              x={(W + PAD_L - PAD_R) / 2}
              y={H - 8}
              fontSize={10.5}
              fill={COLORS.textSec}
              textAnchor="middle"
              fontWeight={500}
            >
              Potential E (mV)
            </text>
            <text
              x={14}
              y={(H + PAD_T - PAD_B) / 2}
              fontSize={10.5}
              fill={COLORS.textSec}
              textAnchor="middle"
              fontWeight={500}
              transform={`rotate(-90 14 ${(H + PAD_T - PAD_B) / 2})`}
            >
              Current i (µA)
            </text>

            {/* Reference (reversible) overlay */}
            {refPath && (
              <path
                d={refPath}
                fill="none"
                stroke={COLORS.ref}
                strokeWidth={1.4}
                strokeOpacity={0.7}
                strokeDasharray="5 4"
              />
            )}

            {/* Primary curve fill */}
            {primaryPath && (
              <path
                d={`${primaryPath} L ${layout.x(data[data.length - 1]?.potential ?? 0).toFixed(2)} ${zeroY.toFixed(2)} L ${layout.x(data[0]?.potential ?? 0).toFixed(2)} ${zeroY.toFixed(2)} Z`}
                fill="url(#cv-fill)"
                stroke="none"
              />
            )}

            {/* Primary curve stroke */}
            {splitPaths ? (
              <>
                {/* Forward sweep — solid */}
                <path
                  d={splitPaths.forward}
                  fill="none"
                  stroke={curveColor}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className={animateDraw ? "cv-curve-draw" : undefined}
                />
                {/* Reverse sweep — dashed (same single color) */}
                <path
                  d={splitPaths.reverse}
                  fill="none"
                  stroke={curveColor}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray="6 4"
                  opacity={0.85}
                />
              </>
            ) : (
              primaryPath && (
                <path
                  d={primaryPath}
                  fill="none"
                  stroke={accentColor ? curveColor : "url(#cv-stroke)"}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className={animateDraw ? "cv-curve-draw" : undefined}
                />
              )
            )}

            {/* Annotations (peak pins) */}
            {annotations.map((a, i) => {
              const ax = layout.x(a.x);
              const ay = layout.y(a.y);
              const color = a.color ?? COLORS.warning;
              const dir = a.dir ?? "up";
              const labelOffset = 24;
              let lx = ax;
              let ly = ay;
              if (dir === "up") ly = ay - labelOffset;
              else if (dir === "down") ly = ay + labelOffset;
              else if (dir === "left") { lx = ax - labelOffset; }
              else { lx = ax + labelOffset; }
              const anchor = dir === "left" ? "end" : dir === "right" ? "start" : "middle";
              // Support multi-line labels (split on \n)
              const lines = a.label.split("\n");
              const lineH = 11;
              const startDy = dir === "down" ? 4 : -((lines.length - 1) * lineH) / 2 - 2;
              return (
                <g key={`ann-${i}`}>
                  <line
                    x1={ax}
                    y1={ay}
                    x2={lx}
                    y2={ly}
                    stroke={color}
                    strokeWidth={1}
                    strokeDasharray="2 2"
                  />
                  <circle cx={ax} cy={ay} r={3.5} fill={color} stroke="var(--bg)" strokeWidth={1.5} />
                  <circle cx={ax} cy={ay} r={6} fill="none" stroke={color} strokeOpacity={0.4} strokeWidth={1} />
                  {lines.map((ln, li) => (
                    <text
                      key={li}
                      x={lx}
                      y={ly + startDy + li * lineH}
                      fontSize={10}
                      fill={color}
                      textAnchor={anchor}
                      fontWeight={600}
                      fontFamily="ui-sans-serif, system-ui"
                    >
                      {ln}
                    </text>
                  ))}
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Legend + caption */}
      {(splitForwardReverse || refData?.length || caption) && (
        <div className="flex items-center justify-between gap-2 px-4 py-2 border-t" style={{ borderColor: COLORS.border }}>
          <div className="flex items-center gap-3">
            {splitForwardReverse ? (
              <>
                <span className="flex items-center gap-1.5 text-[10.5px] text-[#A3A3A3]">
                  <span className="inline-block h-0.5 w-3 rounded-sm" style={{ background: curveColor }} />
                  Forward sweep
                </span>
                <span className="flex items-center gap-1.5 text-[10.5px] text-[#A3A3A3]">
                  <span
                    className="inline-block h-0.5 w-3"
                    style={{ background: `repeating-linear-gradient(90deg, ${curveColor} 0 3px, transparent 3px 6px)` }}
                  />
                  Reverse sweep
                </span>
              </>
            ) : (
              <span className="flex items-center gap-1.5 text-[10.5px] text-[#A3A3A3]">
                <span className="inline-block h-2 w-3 rounded-sm" style={{ background: curveColor }} />
                Simulated
              </span>
            )}
            {refData?.length ? (
              <span className="flex items-center gap-1.5 text-[10.5px] text-[#A3A3A3]">
                <span
                  className="inline-block h-0.5 w-3"
                  style={{ background: COLORS.ref, backgroundImage: `repeating-linear-gradient(90deg, ${COLORS.ref} 0 3px, transparent 3px 6px)` }}
                />
                Reversible ref (λ=0)
              </span>
            ) : null}
          </div>
          {caption && <span className="text-[10.5px] text-[#525252]">{caption}</span>}
        </div>
      )}
    </div>
  );
}

export { COLORS as CV_CHART_COLORS };
