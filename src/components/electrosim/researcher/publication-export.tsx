"use client";

import { logReport } from "@/lib/log-report";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Download,
  Image as ImageIcon,
  FileCode,
  FileText,
  Play,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Sliders,
  FlaskConical,
  Palette,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useElectrosimStore } from "@/lib/store";
import type { SimulationResponse, SolverId } from "@/lib/electrosim-types";
import { T, SYS_FONT, Breadcrumb, usePrefersReducedMotion } from "../professor/shared";
import { resolveCssVars } from "@/lib/svg-export";

/* ══ Palette ══════════════════════════════════════════════════════════════════ */
const C = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  surfaceAlt: "var(--bg-subtle)",
  border: "var(--border)",
  borderAlt: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  accent: "var(--accent)",
  accent2: "var(--accent)",
  accent3: "var(--accent)",
  warning: "var(--warning)",
  danger: "var(--danger)",
};

/* ══ Journal presets ═════════════════════════════════════════════════════════ */
type GridMode = "none" | "minor" | "major";

interface JournalPreset {
  id: string;
  name: string;
  short: string;
  widthIn: number;      // figure width in inches
  fontSize: number;     // pt
  curveColor: string;
  grid: GridMode;
  bg: string;           // typically white for print
  textColor: string;
  axisColor: string;
}

const JOURNAL_PRESETS: JournalPreset[] = [
  {
    id: "jacs",
    name: "JACS",
    short: "JACS",
    widthIn: 3.5,
    fontSize: 8,
    curveColor: "#000000",
    grid: "none",
    bg: "#FFFFFF",
    textColor: "#000000",
    axisColor: "#000000",
  },
  {
    id: "acs-cat",
    name: "ACS Catalysis",
    short: "ACS Cat.",
    widthIn: 3.25,
    fontSize: 7,
    curveColor: "#000000",
    grid: "minor",
    bg: "#FFFFFF",
    textColor: "#000000",
    axisColor: "#000000",
  },
  {
    id: "angew",
    name: "Angewandte Chemie",
    short: "Angew.",
    widthIn: 3.0,
    fontSize: 8,
    curveColor: "#0065BD",
    grid: "none",
    bg: "#FFFFFF",
    textColor: "#000000",
    axisColor: "#000000",
  },
  {
    id: "el-acta",
    name: "Electrochimica Acta",
    short: "El. Acta",
    widthIn: 3.5,
    fontSize: 9,
    curveColor: "#000000",
    grid: "major",
    bg: "#FFFFFF",
    textColor: "#000000",
    axisColor: "#000000",
  },
];

/* ══ Solvers (subset matching other components) ══════════════════════════════ */
const SOLVERS: { id: SolverId; short: string; label: string }[] = [
  { id: "newton", short: "CN", label: "Crank-Nicolson" },
  { id: "rk4", short: "EFD", label: "EFD (RK4)" },
  { id: "bdf", short: "FIRM-BDF", label: "FIRM (BDF)" },
  { id: "adam", short: "FIRM-Adam", label: "FIRM (Adam)" },
];

/* ══ Types ═══════════════════════════════════════════════════════════════════ */
interface FigureOptions {
  xLabel: string;
  yLabel: string;
  showLegend: boolean;
  showReference: boolean;
  curveColor: string;
  widthIn: number;
  fontSize: number;
}

/* ══ CSV parse helper ════════════════════════════════════════════════════════ */
function parseCsvCv(text: string): { potential: number; current: number }[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) throw new Error("Need at least a header + 1 data row");
  const rows: { potential: number; current: number }[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = line.split(/[,;\t\s]+/);
    if (cols.length < 2) continue;
    const p = Number(cols[0]);
    const c = Number(cols[1]);
    if (Number.isNaN(p) || Number.isNaN(c)) continue;
    rows.push({ potential: p, current: c });
  }
  if (rows.length < 10) throw new Error(`Only ${rows.length} valid rows (need ≥10)`);
  return rows;
}

/* ══ Number formatting helpers ═══════════════════════════════════════════════ */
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

function fmtTick(v: number): string {
  if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1) + "k";
  if (Math.abs(v) >= 100) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(0);
  if (Math.abs(v) >= 1) return v.toFixed(1);
  return v.toFixed(2);
}

/* ════════════════════════════════════════════════════════════════════════════
 * PublicationFigure — the actual SVG figure renderer
 * ════════════════════════════════════════════════════════════════════════════ */
interface PublicationFigureProps {
  data: { potential: number; current: number }[];
  refData?: { potential: number; current: number }[];
  options: FigureOptions;
  preset: JournalPreset;
  /** Render width in CSS pixels (preview uses 100% via viewBox) */
  heightPx?: number;
  /** When true, render with the journal preset background (white). When false, render in app dark surface. */
  forExport?: boolean;
  /** Tafel mode: render log|i| vs η instead of CV */
  tafel?: boolean;
  tafelData?: { eta_mV: number; logI: number }[];
}

function PublicationFigure({
  data,
  refData,
  options,
  preset,
  heightPx = 360,
  forExport = false,
  tafel = false,
  tafelData,
}: PublicationFigureProps) {
  // Render at 100 DPI for preview, but viewBox is in inches × 100
  const DPI = 100;
  const W = options.widthIn * DPI;
  const H = (options.widthIn * 0.75) * DPI; // 4:3 aspect ratio
  // Margins based on font size
  const fontScale = options.fontSize / 8;
  const PAD_L = 50 * fontScale;
  const PAD_R = 12 * fontScale;
  const PAD_T = 12 * fontScale;
  const PAD_B = 38 * fontScale;

  // Compute layout based on tafel or CV mode
  const points = tafel && tafelData?.length
    ? tafelData.map((d) => ({ potential: d.eta_mV, current: d.logI }))
    : data;
  const refPoints = !tafel && refData?.length ? refData : [];

  const layout = useMemo(() => {
    const all = [...points, ...refPoints];
    if (!all.length) return null;
    const xs = all.map((d) => d.potential);
    const ys = all.map((d) => d.current);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys, ...(tafel ? [] : [0]));
    const maxY = Math.max(...ys, ...(tafel ? [] : [0]));
    const yPad = (maxY - minY) * 0.06 || 1;
    const yMin = minY - yPad;
    const yMax = maxY + yPad;
    // Reversed x-axis for CV (positive on left); normal for tafel
    const x = (p: number) => {
      const t = (p - minX) / (maxX - minX || 1);
      const tt = tafel ? t : 1 - t;
      return PAD_L + tt * (W - PAD_L - PAD_R);
    };
    const y = (c: number) =>
      PAD_T + (1 - (c - yMin) / (yMax - yMin || 1)) * (H - PAD_T - PAD_B);
    return { minX, maxX, yMin, yMax, x, y };
  }, [points, refPoints, tafel, W, H, PAD_L, PAD_R, PAD_T, PAD_B]);

  const primaryPath = useMemo(() => {
    if (!layout || !points.length) return "";
    return points.map((d, i) => `${i === 0 ? "M" : "L"} ${layout.x(d.potential).toFixed(2)} ${layout.y(d.current).toFixed(2)}`).join(" ");
  }, [points, layout]);

  const refPath = useMemo(() => {
    if (!layout || !refPoints.length) return "";
    return refPoints.map((d, i) => `${i === 0 ? "M" : "L"} ${layout.x(d.potential).toFixed(2)} ${layout.y(d.current).toFixed(2)}`).join(" ");
  }, [refPoints, layout]);

  const xTicks = layout ? niceTicks(layout.minX, layout.maxX, 5) : [];
  const yTicks = layout ? niceTicks(layout.yMin, layout.yMax, 4) : [];
  const zeroY = layout ? layout.y(0) : 0;
  const zeroX = layout ? layout.x(0) : 0;

  const bg = forExport ? preset.bg : C.surface;
  const textColor = forExport ? preset.textColor : C.textSec;
  const axisColor = forExport ? preset.axisColor : C.border;
  const gridColor = forExport ? "#CCCCCC" : "var(--border)";

  return (
    <div
      className="relative w-full rounded-xl border overflow-hidden"
      style={{
        background: bg,
        borderColor: forExport ? preset.axisColor + "30" : C.border,
      }}
    >
      <div style={{ height: heightPx }} className="w-full">
        {!layout ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px]" style={{ color: textColor }}>
            No data
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="xMidYMid meet"
            className="block w-full h-full"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Grid */}
            {preset.grid !== "none" && (
              <>
                {xTicks.map((t, i) => {
                  const px = layout.x(t);
                  return (
                    <line
                      key={`xg-${i}`}
                      x1={px} y1={PAD_T} x2={px} y2={H - PAD_B}
                      stroke={gridColor}
                      strokeWidth={preset.grid === "minor" ? 0.5 : 1}
                      strokeOpacity={preset.grid === "minor" ? 0.5 : 0.9}
                    />
                  );
                })}
                {yTicks.map((t, i) => {
                  const py = layout.y(t);
                  return (
                    <line
                      key={`yg-${i}`}
                      x1={PAD_L} y1={py} x2={W - PAD_R} y2={py}
                      stroke={gridColor}
                      strokeWidth={preset.grid === "minor" ? 0.5 : 1}
                      strokeOpacity={preset.grid === "minor" ? 0.5 : 0.9}
                    />
                  );
                })}
              </>
            )}

            {/* Zero axes (dashed, only when crossing interior) */}
            {zeroX >= PAD_L && zeroX <= W - PAD_R && (
              <line x1={zeroX} y1={PAD_T} x2={zeroX} y2={H - PAD_B} stroke={axisColor} strokeWidth={0.6} strokeOpacity={0.6} strokeDasharray="2 2" />
            )}
            {zeroY >= PAD_T && zeroY <= H - PAD_B && (
              <line x1={PAD_L} y1={zeroY} x2={W - PAD_R} y2={zeroY} stroke={axisColor} strokeWidth={0.6} strokeOpacity={0.6} strokeDasharray="2 2" />
            )}

            {/* Axes */}
            <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={axisColor} strokeWidth={1.2} />
            <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={axisColor} strokeWidth={1.2} />

            {/* Tick marks */}
            {xTicks.map((t, i) => {
              const px = layout.x(t);
              return <line key={`xtm-${i}`} x1={px} y1={H - PAD_B} x2={px} y2={H - PAD_B + 4} stroke={axisColor} strokeWidth={1} />;
            })}
            {yTicks.map((t, i) => {
              const py = layout.y(t);
              return <line key={`ytm-${i}`} x1={PAD_L - 4} y1={py} x2={PAD_L} y2={py} stroke={axisColor} strokeWidth={1} />;
            })}

            {/* Tick labels */}
            {xTicks.map((t, i) => (
              <text
                key={`xt-${i}`}
                x={layout.x(t)}
                y={H - PAD_B + 4 + options.fontSize}
                fontSize={options.fontSize}
                fill={textColor}
                textAnchor="middle"
                fontFamily="Arial, Helvetica, sans-serif"
              >
                {fmtTick(t)}
              </text>
            ))}
            {yTicks.map((t, i) => (
              <text
                key={`yt-${i}`}
                x={PAD_L - 6}
                y={layout.y(t) + options.fontSize * 0.35}
                fontSize={options.fontSize}
                fill={textColor}
                textAnchor="end"
                fontFamily="Arial, Helvetica, sans-serif"
              >
                {fmtTick(t)}
              </text>
            ))}

            {/* Axis labels */}
            <text
              x={(W + PAD_L - PAD_R) / 2}
              y={H - 6}
              fontSize={options.fontSize + 1}
              fill={textColor}
              textAnchor="middle"
              fontWeight={600}
              fontFamily="Arial, Helvetica, sans-serif"
            >
              {tafel ? "Overpotential η (mV)" : options.xLabel}
            </text>
            <text
              x={options.fontSize + 4}
              y={(H + PAD_T - PAD_B) / 2}
              fontSize={options.fontSize + 1}
              fill={textColor}
              textAnchor="middle"
              fontWeight={600}
              fontFamily="Arial, Helvetica, sans-serif"
              transform={`rotate(-90 ${options.fontSize + 4} ${(H + PAD_T - PAD_B) / 2})`}
            >
              {tafel ? "log |i| (log µA)" : options.yLabel}
            </text>

            {/* Reference curve */}
            {refPath && options.showReference && (
              <path
                d={refPath}
                fill="none"
                stroke="#888888"
                strokeWidth={1}
                strokeDasharray="4 3"
                opacity={0.7}
              />
            )}

            {/* Primary curve */}
            {primaryPath && (
              <path
                d={primaryPath}
                fill="none"
                stroke={options.curveColor}
                strokeWidth={1.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Legend */}
            {options.showLegend && (
              <g transform={`translate(${W - PAD_R - 80}, ${PAD_T + 4})`}>
                <rect x={-4} y={-2} width={84} height={options.showReference ? 26 : 14} fill={bg} stroke={axisColor} strokeWidth={0.5} strokeOpacity={0.4} />
                <line x1={0} y1={4} x2={16} y2={4} stroke={options.curveColor} strokeWidth={1.5} />
                <text x={20} y={7} fontSize={options.fontSize - 1} fill={textColor} fontFamily="Arial, Helvetica, sans-serif">
                  {tafel ? "Tafel" : "CV"}
                </text>
                {options.showReference && refPath && (
                  <>
                    <line x1={0} y1={18} x2={16} y2={18} stroke="#888888" strokeWidth={1} strokeDasharray="3 2" />
                    <text x={20} y={21} fontSize={options.fontSize - 1} fill={textColor} fontFamily="Arial, Helvetica, sans-serif">
                      Ref
                    </text>
                  </>
                )}
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * PublicationExport main component
 * ════════════════════════════════════════════════════════════════════════════ */
export function PublicationExport() {
  const store = useElectrosimStore();
  const [presetId, setPresetId] = useState<string>("jacs");
  const preset = useMemo(() => JOURNAL_PRESETS.find((p) => p.id === presetId)!, [presetId]);

  // Data source
  const [dataSource, setDataSource] = useState<"last-sim" | "new-sim" | "csv">("last-sim");
  // For new sim
  const [simScanRate, setSimScanRate] = useState(100);
  const [simKcat, setSimKcat] = useState(50);
  const [simSolver, setSimSolver] = useState<SolverId>("bdf");
  const [simNElectrons, setSimNElectrons] = useState<1 | 2 | 3>(1);
  // For CSV paste
  const [csvText, setCsvText] = useState("");
  const [csvData, setCsvData] = useState<{ potential: number; current: number }[] | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);

  // Figure options
  const [options, setOptions] = useState<FigureOptions>({
    xLabel: "E − E°′ / mV",
    yLabel: "Current / µA",
    showLegend: false,
    showReference: true,
    curveColor: "#000000",
    widthIn: 3.5,
    fontSize: 8,
  });

  // Sync curveColor + width + fontSize when preset changes
  useEffect(() => {
    setOptions((prev) => ({
      ...prev,
      curveColor: preset.curveColor,
      widthIn: preset.widthIn,
      fontSize: preset.fontSize,
    }));
  }, [preset]);

  // Active data
  const [simResult, setSimResult] = useState<SimulationResponse | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  const runNewSim = useCallback(async () => {
    const id = ++reqIdRef.current;
    setSimLoading(true);
    setSimError(null);
    try {
      const resp = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scanRate: simScanRate,
          kcat: simKcat,
          alpha: 0.5,
          solver: simSolver,
          nPoints: 200,
          nElectrons: simNElectrons,
        }),
        cache: "no-store",
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => "");
        throw new Error(`Simulation failed (${resp.status}): ${txt.slice(0, 200)}`);
      }
      const json = (await resp.json()) as SimulationResponse;
      if (id === reqIdRef.current) setSimResult(json);
    } catch (e) {
      if (id === reqIdRef.current) setSimError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === reqIdRef.current) setSimLoading(false);
    }
  }, [simScanRate, simKcat, simSolver, simNElectrons]);

  // Auto-run when entering "new-sim" mode for the first time. Only re-fires when
  // dataSource changes (deliberately not depending on simResult/simLoading/simError
  // to avoid an infinite re-run loop).
  useEffect(() => {
    if (dataSource === "new-sim" && !simResult && !simLoading && !simError) {
      runNewSim();
    }
  }, [dataSource]);

  // CSV parse
  useEffect(() => {
    if (dataSource !== "csv") return;
    if (!csvText.trim()) {
      setCsvData(null);
      setCsvError(null);
      return;
    }
    try {
      const d = parseCsvCv(csvText);
      setCsvData(d);
      setCsvError(null);
    } catch (e) {
      setCsvData(null);
      setCsvError(e instanceof Error ? e.message : String(e));
    }
  }, [csvText, dataSource]);

  // Active curve data
  const activeData = useMemo<{ potential: number; current: number }[] | null>(() => {
    if (dataSource === "last-sim") {
      const r = store.simResult;
      if (!r?.curveData?.length) return null;
      return r.curveData.map((d) => ({ potential: d.potential, current: d.current }));
    }
    if (dataSource === "new-sim") {
      if (!simResult?.curveData?.length) return null;
      return simResult.curveData.map((d) => ({ potential: d.potential, current: d.current }));
    }
    return csvData;
  }, [dataSource, store.simResult, simResult, csvData]);

  // Reference data
  const refData = useMemo<{ potential: number; current: number }[] | undefined>(() => {
    if (!options.showReference) return undefined;
    if (dataSource === "last-sim" && store.simResult?.curveData?.length) {
      return store.simResult.curveData.map((d) => ({ potential: d.potential, current: d.currentRef }));
    }
    if (dataSource === "new-sim" && simResult?.curveData?.length) {
      return simResult.curveData.map((d) => ({ potential: d.potential, current: d.currentRef }));
    }
    return undefined;
  }, [options.showReference, dataSource, store.simResult, simResult]);

  // Tafel data
  const tafelData = useMemo(() => {
    if (dataSource === "last-sim") return store.simResult?.tafelData ?? null;
    if (dataSource === "new-sim") return simResult?.tafelData ?? null;
    return null;
  }, [dataSource, store.simResult, simResult]);

  const isCatalytic = useMemo(() => {
    if (dataSource === "last-sim") return store.simResult?.regime === "catalytic";
    if (dataSource === "new-sim") return simResult?.regime === "catalytic";
    return false;
  }, [dataSource, store.simResult, simResult]);

  /* ── Export functions ────────────────────────────────────────────────────── */
  const buildSvgString = useCallback(
    (tafel = false): string => {
      const data = activeData ?? [];
      const ref = refData;
      // Re-render with forExport=true by constructing an off-DOM SVG matching PublicationFigure
      // Simpler approach: query the live preview SVG element and serialize it.
      const selector = tafel ? "#tafel-preview svg" : "#cv-preview svg";
      const svgEl = document.querySelector(selector) as SVGSVGElement | null;
      if (!svgEl) throw new Error("No SVG element found");
      // Clone to avoid mutating
      const clone = svgEl.cloneNode(true) as SVGSVGElement;
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
      // Remove the dark-mode background classes (the SVG itself uses style attributes)
      const serializer = new XMLSerializer();
      const str = resolveCssVars(serializer.serializeToString(clone), svgEl);
      return `<?xml version="1.0" encoding="UTF-8"?>\n${str}`;
    },
    [activeData, refData]
  );

  const downloadFile = useCallback((filename: string, content: string | Blob, mime: string) => {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  const exportSvg = useCallback(
    (tafel = false) => {
      try {
        const svgStr = buildSvgString(tafel);
        const base = `electrosim-${tafel ? "tafel" : "cv"}-${preset.id}`;
        downloadFile(`${base}.svg`, svgStr, "image/svg+xml;charset=utf-8");
        logReport(`${tafel ? "Tafel" : "CV"} figure (SVG, ${preset.id})`);
      } catch (e) {
        alert(e instanceof Error ? e.message : String(e));
      }
    },
    [buildSvgString, preset.id, downloadFile]
  );

  const exportPng = useCallback(
    async (tafel = false) => {
      try {
        const svgStr = buildSvgString(tafel);
        logReport(`${tafel ? "Tafel" : "CV"} figure (PNG, ${preset.id})`);
        const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(svgBlob);
        const img = new Image();
        img.crossOrigin = "anonymous";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = (e) => reject(new Error("Failed to load SVG into image"));
          img.src = url;
        });
        // 300 DPI: viewBox is widthIn * 100 × heightIn * 100; multiply by 3 to get 300 DPI
        const DPI = 100;
        const W = options.widthIn * DPI * 3;
        const H = options.widthIn * 0.75 * DPI * 3;
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas 2D context unavailable");
        ctx.fillStyle = preset.bg;
        ctx.fillRect(0, 0, W, H);
        ctx.drawImage(img, 0, 0, W, H);
        URL.revokeObjectURL(url);
        const dataUrl = canvas.toDataURL("image/png");
        const base64 = dataUrl.split(",")[1];
        const binStr = atob(base64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const pngBlob = new Blob([bytes], { type: "image/png" });
        const base = `electrosim-${tafel ? "tafel" : "cv"}-${preset.id}`;
        downloadFile(`${base}.png`, pngBlob, "image/png");
      } catch (e) {
        alert(e instanceof Error ? e.message : String(e));
      }
    },
    [buildSvgString, options.widthIn, preset.bg, preset.id, downloadFile]
  );

  const exportCsv = useCallback(
    (tafel = false) => {
      if (tafel) {
        if (!tafelData?.length) {
          alert("No Tafel data available for export.");
          return;
        }
        const header = "eta_mV,logI\r\n";
        const rows = tafelData.map((d) => `${d.eta_mV},${d.logI}`).join("\r\n");
        downloadFile(
          `electrosim-tafel-${preset.id}.csv`,
          header + rows,
          "text/csv;charset=utf-8;"
        );
        return;
      }
      if (!activeData?.length) {
        alert("No CV data to export.");
        return;
      }
      const header = "potential,current\r\n";
      const rows = activeData.map((d) => `${d.potential},${d.current}`).join("\r\n");
      const refHeader = refData?.length ? "\r\n\r\npotential,current_ref\r\n" : "";
      const refRows = refData?.length ? refData.map((d) => `${d.potential},${d.current}`).join("\r\n") : "";
      downloadFile(
        `electrosim-cv-${preset.id}.csv`,
        header + rows + refHeader + refRows,
        "text/csv;charset=utf-8;"
      );
    },
    [activeData, refData, tafelData, preset.id, downloadFile]
  );

  /* ══ Render ════════════════════════════════════════════════════════════════ */
  return (
    <div className="flex min-h-full flex-col" style={{ background: T.bg, color: T.text, fontFamily: SYS_FONT }}>
      {/* Header */}
      <header className="shrink-0 border-b" style={{ borderColor: T.border, background: T.surface }}>
        <div className="mx-auto max-w-7xl px-4 py-5 lg:px-8">
          <Breadcrumb icon={Download} label="Research" />
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${T.accent} 15%, transparent)`, border: `1px solid color-mix(in srgb, ${T.accent} 30%, transparent)` }}>
              <Download className="h-4.5 w-4.5" style={{ color: T.accent }} />
            </div>
            <h1 className="text-xl font-bold tracking-tight" style={{ color: T.text, fontFamily: SYS_FONT }}>Publication Export</h1>
          </div>
          <p className="mt-1 ml-11 text-[13px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
            Render publication-ready CV + Tafel figures with journal-specific presets · export as PNG (300 DPI), SVG, or CSV
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:px-8">
        {/* Left: controls */}
        <div className="lg:col-span-5 space-y-5">
          {/* Data source */}
          <Section title="CV Data Source" icon={FlaskConical}>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                { id: "last-sim", label: "Last sim", desc: "From studio" },
                { id: "new-sim", label: "New sim", desc: "Run fresh" },
                { id: "csv", label: "Paste CSV", desc: "potential,current" },
              ].map((s) => {
                const active = dataSource === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => setDataSource(s.id as typeof dataSource)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left transition-all",
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)]/10"
                        : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border)]"
                    )}
                  >
                    <div className={cn("text-[12px] font-semibold", active ? "text-[var(--accent)]" : "text-[var(--text-secondary)]")}>
                      {s.label}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">{s.desc}</div>
                  </button>
                );
              })}
            </div>

            {dataSource === "last-sim" && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5">
                {store.simResult ? (
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[var(--accent)] shrink-0" />
                    <div className="text-[11.5px]">
                      <div className="text-[var(--text-primary)] font-medium">
                        {store.simResult.curveData.length} points · {store.simResult.regime}
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        λ = {store.simResult.lambda?.toFixed(2) ?? "—"}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-[11.5px] text-[var(--warning)]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    No simulation in store yet. Run one in the Simulation Studio, or pick "New sim" / "Paste CSV".
                  </div>
                )}
              </div>
            )}

            {dataSource === "new-sim" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 block">Scan rate <span className="normal-case">(mV/s)</span></Label>
                    <Input
                      type="number"
                      min={1}
                      max={10000}
                      value={simScanRate}
                      onChange={(e) => setSimScanRate(Math.max(1, Number(e.target.value) || 0))}
                      className="bg-[var(--bg)] border-[var(--border)] text-[var(--text-primary)] font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <Label className="text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 block">k_cat <span className="normal-case">(s⁻¹)</span></Label>
                    <Input
                      type="number"
                      min={0}
                      max={500}
                      value={simKcat}
                      onChange={(e) => setSimKcat(Math.max(0, Number(e.target.value) || 0))}
                      className="bg-[var(--bg)] border-[var(--border)] text-[var(--text-primary)] font-mono tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 block">Solver</Label>
                    <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                      {SOLVERS.map((s) => {
                        const active = simSolver === s.id;
                        return (
                          <button
                            key={s.id}
                            onClick={() => setSimSolver(s.id)}
                            title={s.label}
                            className="flex-1 rounded-md px-1.5 py-1 text-[10px] font-semibold transition-all"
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
                  </div>
                  <div>
                    <Label className="text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 block">n e⁻</Label>
                    <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                      {([1, 2, 3] as const).map((n) => {
                        const active = simNElectrons === n;
                        return (
                          <button
                            key={n}
                            onClick={() => setSimNElectrons(n)}
                            className="flex-1 rounded-md px-1.5 py-1 text-[11px] font-semibold transition-all"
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
                  </div>
                </div>
                <Button
                  onClick={runNewSim}
                  disabled={simLoading}
                  size="sm"
                  className="bg-[var(--accent)] hover:bg-[var(--accent)]/90 text-white font-semibold w-full"
                >
                  {simLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Running simulation…
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      Run Simulation
                    </>
                  )}
                </Button>
                {simError && (
                  <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/8 px-3 py-2 text-[11.5px] text-[var(--text-primary)] flex items-start gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 text-[var(--danger)] mt-0.5 shrink-0" />
                    {simError}
                  </div>
                )}
              </div>
            )}

            {dataSource === "csv" && (
              <div>
                <textarea
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={`potential,current
0.5,0.001
0.4,-0.012
0.3,-0.085
...`}
                  rows={6}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[11.5px] font-mono text-[var(--text-primary)] placeholder:text-[var(--border)] resize-y custom-scroll"
                  style={{ tabSize: 4 }}
                />
                {csvError && (
                  <div className="mt-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/8 px-3 py-2 text-[11px] text-[var(--text-primary)] flex items-start gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 text-[var(--danger)] mt-0.5 shrink-0" />
                    {csvError}
                  </div>
                )}
                {csvData && (
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--accent)]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Parsed {csvData.length} data points
                  </div>
                )}
              </div>
            )}
          </Section>

          {/* Journal preset */}
          <Section title="Journal Preset" icon={Palette}>
            <div className="grid grid-cols-2 gap-2">
              {JOURNAL_PRESETS.map((p) => {
                const active = presetId === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setPresetId(p.id)}
                    className={cn(
                      "rounded-lg border px-3 py-2.5 text-left transition-all",
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)]/10"
                        : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border)]"
                    )}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className={cn("text-[12px] font-semibold", active ? "text-[var(--accent)]" : "text-[var(--text-primary)]")}>
                        {p.name}
                      </span>
                      <span
                        className="h-3 w-6 rounded-sm border"
                        style={{ background: p.curveColor, borderColor: p.curveColor === "#FFFFFF" ? "#888" : "transparent" }}
                      />
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)] font-mono">
                      {p.widthIn}" · {p.fontSize}pt · {p.grid === "none" ? "no grid" : `${p.grid} grid`}
                    </div>
                  </button>
                );
              })}
            </div>
          </Section>

          {/* Figure options */}
          <Section title="Figure Options" icon={Sliders}>
            <div className="space-y-3">
              <div>
                <Label className="text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 block">X-axis label</Label>
                <Input
                  value={options.xLabel}
                  onChange={(e) => setOptions((o) => ({ ...o, xLabel: e.target.value }))}
                  className="bg-[var(--bg)] border-[var(--border)] text-[var(--text-primary)]"
                />
              </div>
              <div>
                <Label className="text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 block">Y-axis label</Label>
                <Input
                  value={options.yLabel}
                  onChange={(e) => setOptions((o) => ({ ...o, yLabel: e.target.value }))}
                  className="bg-[var(--bg)] border-[var(--border)] text-[var(--text-primary)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 block">Width <span className="normal-case">(in)</span></Label>
                  <Input
                    type="number"
                    min={3}
                    max={7}
                    step={0.05}
                    value={options.widthIn}
                    onChange={(e) => setOptions((o) => ({ ...o, widthIn: Math.min(7, Math.max(3, Number(e.target.value) || 3)) }))}
                    className="bg-[var(--bg)] border-[var(--border)] text-[var(--text-primary)] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <Label className="text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 block">Font <span className="normal-case">(pt)</span></Label>
                  <Input
                    type="number"
                    min={7}
                    max={12}
                    step={0.5}
                    value={options.fontSize}
                    onChange={(e) => setOptions((o) => ({ ...o, fontSize: Math.min(12, Math.max(7, Number(e.target.value) || 7)) }))}
                    className="bg-[var(--bg)] border-[var(--border)] text-[var(--text-primary)] font-mono tabular-nums"
                  />
                </div>
              </div>
              <div>
                <Label className="text-[10.5px] uppercase tracking-wider text-[var(--text-secondary)] mb-1 block">Curve color</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={options.curveColor}
                    onChange={(e) => setOptions((o) => ({ ...o, curveColor: e.target.value }))}
                    className="h-9 w-12 rounded-md border border-[var(--border)] bg-[var(--bg)] cursor-pointer"
                  />
                  <Input
                    value={options.curveColor}
                    onChange={(e) => setOptions((o) => ({ ...o, curveColor: e.target.value }))}
                    className="bg-[var(--bg)] border-[var(--border)] text-[var(--text-primary)] font-mono"
                  />
                </div>
              </div>
              <div className="flex items-center gap-4 pt-1">
                <Toggle
                  checked={options.showLegend}
                  onChange={(v) => setOptions((o) => ({ ...o, showLegend: v }))}
                  label="Show legend"
                />
                <Toggle
                  checked={options.showReference}
                  onChange={(v) => setOptions((o) => ({ ...o, showReference: v }))}
                  label="Show reference"
                  disabled={dataSource === "csv"}
                />
              </div>
            </div>
          </Section>
        </div>

        {/* Right: live preview + export */}
        <div className="lg:col-span-7 space-y-5">
          <Section title="Live Preview" icon={ImageIcon}>
            {!activeData?.length ? (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-12 text-center">
                <ImageIcon className="h-8 w-8 text-[var(--text-secondary)] mx-auto mb-2" />
                <div className="text-[12.5px] text-[var(--text-secondary)]">No CV data to preview</div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-1">
                  {dataSource === "last-sim" && "Run a simulation in the Studio first."}
                  {dataSource === "new-sim" && "Click Run Simulation above."}
                  {dataSource === "csv" && "Paste CSV data on the left."}
                </div>
              </div>
            ) : (
              <>
                <div id="cv-preview" className="rounded-xl border border-[var(--border)] p-4 bg-[var(--bg-subtle)]">
                  <PublicationFigure
                    data={activeData}
                    refData={refData}
                    options={options}
                    preset={preset}
                    heightPx={360}
                  />
                </div>
                <div className="mt-3 flex items-center justify-between text-[10.5px] text-[var(--text-secondary)]">
                  <span>
                    Exported files use the journal&apos;s white background.
                  </span>
                  <span className="font-mono">
                    {options.widthIn}" × {(options.widthIn * 0.75).toFixed(2)}" · {options.fontSize}pt
                  </span>
                </div>
              </>
            )}
          </Section>

          {/* Export buttons */}
          <Section title="Export" icon={Download}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Button
                onClick={() => exportPng(false)}
                disabled={!activeData?.length}
                className="bg-[var(--accent)] hover:bg-[var(--accent)]/90 text-white font-semibold"
              >
                <ImageIcon className="h-4 w-4" />
                Export PNG
                <span className="ml-1 text-[10px] opacity-80 font-mono">300 DPI</span>
              </Button>
              <Button
                onClick={() => exportSvg(false)}
                disabled={!activeData?.length}
                variant="outline"
                className="border-[var(--border)] bg-[var(--bg)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <FileCode className="h-4 w-4" />
                Export SVG
              </Button>
              <Button
                onClick={() => exportCsv(false)}
                disabled={!activeData?.length}
                variant="outline"
                className="border-[var(--border)] bg-[var(--bg)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <FileText className="h-4 w-4" />
                Export CSV
              </Button>
            </div>
          </Section>

          {/* Tafel plot export (catalytic only) */}
          <Section title="Tafel Plot Export" icon={TrendingUp}>
            {isCatalytic && tafelData?.length ? (
              <>
                <div id="tafel-preview" className="rounded-xl border border-[var(--border)] p-4 bg-[var(--bg-subtle)]">
                  <PublicationFigure
                    data={[]}
                    options={options}
                    preset={preset}
                    heightPx={300}
                    tafel
                    tafelData={tafelData}
                  />
                </div>
                <div className="mt-3 text-[10.5px] text-[var(--text-secondary)]">
                  log|i| vs η from the catalytic regime. {tafelData.length} data points.
                </div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Button
                    onClick={() => exportPng(true)}
                    className="bg-[var(--accent)] hover:bg-[var(--accent)]/90 text-white font-semibold"
                  >
                    <ImageIcon className="h-4 w-4" />
                    Tafel PNG
                  </Button>
                  <Button
                    onClick={() => exportSvg(true)}
                    variant="outline"
                    className="border-[var(--border)] bg-[var(--bg)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <FileCode className="h-4 w-4" />
                    Tafel SVG
                  </Button>
                  <Button
                    onClick={() => exportCsv(true)}
                    variant="outline"
                    className="border-[var(--border)] bg-[var(--bg)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <FileText className="h-4 w-4" />
                    Tafel CSV
                  </Button>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-8 text-center">
                <TrendingUp className="h-7 w-7 text-[var(--text-secondary)] mx-auto mb-2" />
                <div className="text-[12.5px] text-[var(--text-secondary)] mb-1">Tafel plot not available</div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {dataSource === "csv"
                    ? "Tafel data only available from simulation results. Switch to Last sim or New sim."
                    : "Run a catalytic simulation (k_cat &gt; 0) to generate Tafel data."}
                </div>
              </div>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

/* ══ Sub-components ═══════════════════════════════════════════════════════════ */
function Section({ title, icon: Icon, children }: { title: string; icon: typeof Download; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5">
      <div className="flex items-center gap-2 mb-4">
        <Icon className="h-4 w-4 text-[var(--accent)]" />
        <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "flex items-center gap-2 text-[11.5px] transition-colors",
        disabled ? "opacity-40 cursor-not-allowed" : "cursor-pointer hover:text-[var(--text-primary)]"
      )}
      style={{ color: checked ? C.text : C.textMuted }}
    >
      <span
        className={cn(
          "relative inline-flex h-4 w-7 items-center rounded-full transition-colors",
          checked ? "bg-[var(--accent)]" : "bg-[var(--border)]"
        )}
      >
        <span
          className={cn(
            "inline-block h-3 w-3 transform rounded-full bg-white transition-transform",
            checked ? "translate-x-3.5" : "translate-x-0.5"
          )}
        />
      </span>
      {label}
    </button>
  );
}
