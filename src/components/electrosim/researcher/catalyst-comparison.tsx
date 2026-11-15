"use client";

import { logReport } from "@/lib/log-report";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  GitCompare,
  Loader2,
  AlertCircle,
  Download,
  FileText,
  CheckCircle2,
  Upload,
  X,
  Trophy,
  BarChart3,
  Table as TableIcon,
  Layers,
  TrendingUp,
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
import { T, SYS_FONT, Breadcrumb, usePrefersReducedMotion } from "../professor/shared";

/* ══ Palette ══════════════════════════════════════════════════════════════════ */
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
  accent2: "var(--accent)",
  accent3: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
};

const CURVE_COLORS = ["var(--accent)", "var(--accent)", "#10B981", "#F59E0B", "#EC4899", "#3B82F6", "#A855F7", "#EF4444"];

/* ══ Types ═══════════════════════════════════════════════════════════════════ */
interface Catalyst {
  id: string;
  name: string;
  formula: string;
  color?: string;
  tier?: string;
  tof: number;
  overpotential: number;
  tafelSlope: number;
  stability?: number;
  selectivity?: number;
  costEfficiency?: number;
  ecsa?: number | null;
  massActivity?: number | null;
  onsetPotential?: number | null;
  faradaicEff?: number | null;
  turnoverNumber?: number | null;
}

interface UploadedCv {
  id: string;
  name: string;
  color: string;
  data: { potential: number; current: number }[];
}

interface CatalystWithCurve extends Catalyst {
  _curve?: { potential: number; current: number }[];
  _color: string;
  _source: "db" | "upload";
}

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

function parseCsvCv(text: string): { potential: number; current: number }[] {
  const lines = text.trim().split(/\r?\n/);
  const out: { potential: number; current: number }[] = [];
  for (const ln of lines) {
    const t = ln.trim();
    if (!t || t.startsWith("#") || t.startsWith("//")) continue;
    const parts = t.split(/[,;\s\t]+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const p = Number(parts[0]);
    const c = Number(parts[1]);
    if (Number.isNaN(p) || Number.isNaN(c)) continue;
    // Skip header rows
    if (out.length === 0 && Math.abs(p) > 1e6) continue;
    out.push({ potential: p, current: c });
  }
  return out;
}

/* ════════════════════════════════════════════════════════════════════════════
 * MultiCvChart — overlay multiple CV curves on one SVG canvas
 * ════════════════════════════════════════════════════════════════════════════ */
function MultiCvChart({
  series,
  height = 360,
}: {
  series: { name: string; data: { potential: number; current: number }[]; color: string }[];
  height?: number;
}) {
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
      return PAD_L + (1 - t) * (W - PAD_L - PAD_R);
    };
    const y = (c: number) => PAD_T + (1 - (c - yMin) / (yMax - yMin || 1)) * (H - PAD_T - PAD_B);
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

  return (
    <div className="relative w-full rounded-xl border overflow-hidden" style={{ background: C.surface, borderColor: C.border }}>
      <div style={{ height }} className="w-full">
        {!layout ? (
          <div className="absolute inset-0 flex items-center justify-center text-[12px] text-[var(--text-secondary)]">No data</div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-full">
            {xTicks.map((t, i) => (
              <line key={`xg-${i}`} x1={layout.x(t)} y1={PAD_T} x2={layout.x(t)} y2={H - PAD_B} stroke="var(--border)" strokeWidth={1} />
            ))}
            {yTicks.map((t, i) => (
              <line key={`yg-${i}`} x1={PAD_L} y1={layout.y(t)} x2={W - PAD_R} y2={layout.y(t)} stroke="var(--border)" strokeWidth={1} />
            ))}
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
            <span key={i} className="flex items-center gap-1.5 text-[10.5px] text-[var(--text-secondary)]">
              <span className="inline-block h-2 w-3 rounded-sm" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ══ MetricBarChart — side-by-side bar chart for one metric ══════════════════ */
function MetricBarChart({
  title,
  unit,
  values,
  // For "lower is better" metrics (overpotential, tafel), invert ranking
  lowerIsBetter,
}: {
  title: string;
  unit: string;
  values: { name: string; value: number; color: string }[];
  lowerIsBetter?: boolean;
}) {
  const W = 480;
  const H = 260;
  const PAD_L = 56;
  const PAD_R = 24;
  const PAD_T = 28;
  const PAD_B = 50;

  const maxVal = Math.max(...values.map((v) => Math.abs(v.value)), 0.001);
  const layout = useMemo(() => {
    const barWidth = (W - PAD_L - PAD_R) / Math.max(1, values.length);
    const innerW = barWidth * 0.6;
    const x = (i: number) => PAD_L + i * barWidth + (barWidth - innerW) / 2;
    const y = (v: number) => {
      const h = (Math.abs(v) / maxVal) * (H - PAD_T - PAD_B);
      return H - PAD_B - h;
    };
    const barH = (v: number) => (Math.abs(v) / maxVal) * (H - PAD_T - PAD_B);
    return { x, y, barH, innerW };
  }, [values, maxVal]);

  const yTicks = niceTicks(0, maxVal, 4);

  // Determine the best (winner) for highlighting
  const sorted = [...values].sort((a, b) => (lowerIsBetter ? a.value - b.value : b.value - a.value));
  const winner = sorted[0]?.name;

  return (
    <div className="rounded-xl border overflow-hidden" style={{ background: C.surface, borderColor: C.border }}>
      <div className="px-4 pt-3 pb-1 flex items-center justify-between">
        <div className="text-[12px] font-semibold text-[var(--text-primary)]">{title}</div>
        <div className="text-[10px] text-[var(--text-secondary)]">{unit}</div>
      </div>
      <div style={{ height: H }} className="w-full">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full h-full">
          {yTicks.map((t, i) => (
            <g key={`yg-${i}`}>
              <line x1={PAD_L} y1={H - PAD_B - (t / maxVal) * (H - PAD_T - PAD_B)} x2={W - PAD_R} y2={H - PAD_B - (t / maxVal) * (H - PAD_T - PAD_B)} stroke="var(--border)" strokeWidth={1} />
              <text x={PAD_L - 8} y={H - PAD_B - (t / maxVal) * (H - PAD_T - PAD_B) + 3} fontSize={10} fill={C.textMuted} textAnchor="end" fontFamily="ui-monospace, monospace">{fmtShort(t)}</text>
            </g>
          ))}
          <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
          <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} stroke={C.border} strokeWidth={1.5} />
          {values.map((v, i) => {
            const isWinner = v.name === winner;
            return (
              <g key={i}>
                <rect
                  x={layout.x(i)}
                  y={layout.y(v.value)}
                  width={layout.innerW}
                  height={layout.barH(v.value)}
                  fill={v.color}
                  opacity={isWinner ? 1 : 0.75}
                  rx={3}
                  style={isWinner ? { filter: `drop-shadow(0 0 8px ${v.color}80)` } : undefined}
                />
                <text x={layout.x(i) + layout.innerW / 2} y={layout.y(v.value) - 4} fontSize={10} fill={v.color} textAnchor="middle" fontWeight={600} fontFamily="ui-monospace, monospace">
                  {fmtShort(v.value)}
                </text>
                <text x={layout.x(i) + layout.innerW / 2} y={H - PAD_B + 14} fontSize={9.5} fill={C.textSec} textAnchor="middle">
                  {v.name.length > 10 ? v.name.slice(0, 9) + "…" : v.name}
                </text>
                {isWinner && (
                  <text x={layout.x(i) + layout.innerW / 2} y={H - PAD_B + 28} fontSize={8.5} fill={C.accent3} textAnchor="middle" fontWeight={700}>
                    ★ BEST
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * CatalystComparison main component
 * ════════════════════════════════════════════════════════════════════════════ */
export function CatalystComparison() {
  const [catalysts, setCatalysts] = useState<Catalyst[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [uploads, setUploads] = useState<UploadedCv[]>([]);
  const [loadingDb, setLoadingDb] = useState(true);
  const [loadingSims, setLoadingSims] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<CatalystWithCurve[] | null>(null);
  const reqIdRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  /* Fetch catalysts from /api/catalysts on mount */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingDb(true);
      setError(null);
      try {
        const resp = await fetch("/api/catalysts", { cache: "no-store" });
        if (!resp.ok) throw new Error(`Failed to fetch catalysts (${resp.status})`);
        const data = (await resp.json()) as Catalyst[];
        if (!cancelled) {
          setCatalysts(data);
          // Pre-select the first 3 to give the user a starting point
          if (data.length > 0) {
            setSelectedIds(new Set(data.slice(0, Math.min(3, data.length)).map((c) => c.id)));
          }
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoadingDb(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  /* Handle CSV uploads */
  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const newUploads: UploadedCv[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const text = await f.text();
      const data = parseCsvCv(text);
      if (data.length < 2) continue;
      newUploads.push({
        id: `upload-${Date.now()}-${i}`,
        name: f.name.replace(/\.(csv|txt)$/i, ""),
        color: CURVE_COLORS[(uploads.length + i) % CURVE_COLORS.length],
        data,
      });
    }
    setUploads((prev) => [...prev, ...newUploads]);
    if (e.target) e.target.value = ""; // reset for re-upload
  }, [uploads.length]);

  const removeUpload = useCallback((id: string) => {
    setUploads((prev) => prev.filter((u) => u.id !== id));
  }, []);

  /* Generate the comparative report */
  const generateReport = useCallback(async () => {
    const selectedDb = catalysts.filter((c) => selectedIds.has(c.id));
    if (selectedDb.length + uploads.length < 2) {
      setError("Select at least 2 catalysts (or upload 2+ CV datasets) to compare.");
      return;
    }
    const id = ++reqIdRef.current;
    setLoadingSims(true);
    setError(null);
    try {
      const enriched: CatalystWithCurve[] = [];
      let colorIdx = 0;

      // For DB catalysts, simulate a CV with kcat=tof to get a representative curve
      for (const c of selectedDb) {
        try {
          const simResp = await fetch("/api/simulate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              scanRate: 100,
              kcat: Math.max(1, c.tof || 10),
              alpha: 0.5,
              solver: "bdf",
              nPoints: 150,
            }),
            cache: "no-store",
          });
          let curve: { potential: number; current: number }[] = [];
          if (simResp.ok) {
            const json = await simResp.json();
            curve = (json.curveData ?? []).map((p: any) => ({ potential: p.potential, current: p.current }));
          }
          enriched.push({
            ...c,
            _curve: curve,
            _color: c.color || CURVE_COLORS[colorIdx++ % CURVE_COLORS.length],
            _source: "db",
          });
        } catch {
          enriched.push({
            ...c,
            _curve: [],
            _color: c.color || CURVE_COLORS[colorIdx++ % CURVE_COLORS.length],
            _source: "db",
          });
        }
      }

      // For uploaded CSVs, synthesize a minimal Catalyst record
      for (const u of uploads) {
        const currents = u.data.map((d) => d.current);
        const maxI = Math.max(...currents);
        const minI = Math.min(...currents);
        // Estimate overpotential as the potential at half-max current
        const halfMax = maxI / 2;
        let estOverpot = 0;
        for (const p of u.data) {
          if (p.current >= halfMax) { estOverpot = Math.abs(p.potential); break; }
        }
        enriched.push({
          id: u.id,
          name: u.name,
          formula: "(uploaded)",
          tof: maxI,
          overpotential: estOverpot,
          tafelSlope: 0,
          _curve: u.data,
          _color: u.color,
          _source: "upload",
        });
      }

      if (id === reqIdRef.current) setGenerated(enriched);
    } catch (e) {
      if (id === reqIdRef.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === reqIdRef.current) setLoadingSims(false);
    }
  }, [catalysts, selectedIds, uploads]);

  /* CSV export of the comparison table */
  const exportCsv = useCallback(() => {
    if (!generated || generated.length === 0) return;
    logReport(`Catalyst comparison (CSV, ${generated.length} catalysts)`);
    const headers = [
      "Name", "Formula", "Source", "Tier",
      "Overpotential (mV)", "Tafel Slope (mV/dec)", "TOF (s⁻¹)",
      "Stability", "Selectivity", "Cost Efficiency",
      "ECSA (cm²)", "Mass Activity (A/g)", "Onset Potential (mV)",
      "Faradaic Eff (%)", "Turnover Number",
    ];
    const rows = generated.map((c) => [
      c.name,
      c.formula || "",
      c._source,
      c.tier || "",
      c.overpotential,
      c.tafelSlope,
      c.tof,
      c.stability ?? "",
      c.selectivity ?? "",
      c.costEfficiency ?? "",
      c.ecsa ?? "",
      c.massActivity ?? "",
      c.onsetPotential ?? "",
      c.faradaicEff ?? "",
      c.turnoverNumber ?? "",
    ]);
    const esc = (v: unknown) => {
      const s = String(v);
      if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const csv = [headers, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `catalyst-comparison-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [generated]);

  /* PDF report via window.print with a print-only section */
  const exportPdf = useCallback(() => {
    if (!generated || generated.length === 0) return;
    logReport(`Catalyst comparison (PDF, ${generated.length} catalysts)`);
    // Set a body class so print CSS hides the app and shows only the report
    document.body.classList.add("printing-catalyst-report");
    window.print();
    // Cleanup after a short delay (in case print dialog is cancelled)
    setTimeout(() => document.body.classList.remove("printing-catalyst-report"), 2000);
  }, [generated]);

  /* Ranking computation */
  const rankings = useMemo(() => {
    if (!generated || generated.length === 0) return null;
    const metrics: { key: keyof Catalyst; label: string; lowerIsBetter: boolean }[] = [
      { key: "overpotential", label: "Overpotential", lowerIsBetter: true },
      { key: "tafelSlope", label: "Tafel Slope", lowerIsBetter: true },
      { key: "tof", label: "TOF", lowerIsBetter: false },
    ];
    const result: { metric: string; lowerIsBetter: boolean; sorted: { name: string; value: number; color: string }[] }[] = [];
    for (const m of metrics) {
      const sorted = [...generated]
        .map((c) => ({ name: c.name, value: c[m.key] as number, color: c._color }))
        .sort((a, b) => (m.lowerIsBetter ? a.value - b.value : b.value - a.value));
      result.push({ metric: m.label, lowerIsBetter: m.lowerIsBetter, sorted });
    }
    return result;
  }, [generated]);

  /* ══ Render ════════════════════════════════════════════════════════════════ */
  return (
    <div className="flex min-h-full flex-col" style={{ background: T.bg, color: T.text, fontFamily: SYS_FONT }}>
      <style>{`
        @media print {
          body.printing-catalyst-report > * { display: none !important; }
          body.printing-catalyst-report::after {
            content: "Use your browser's 'Save as PDF' option to export this report.";
            display: block; padding: 12px; color: #555; font-size: 11px;
          }
        }
        @media print {
          .print-report { display: block !important; }
        }
        .print-report { display: none; }
      `}</style>

      {/* Header */}
      <header className="shrink-0 border-b no-print" style={{ borderColor: T.border, background: T.surface }}>
        <div className="mx-auto max-w-7xl px-4 py-5 lg:px-8">
          <Breadcrumb icon={GitCompare} label="Research" />
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${T.accent} 15%, transparent)`, border: `1px solid color-mix(in srgb, ${T.accent} 30%, transparent)` }}>
              <GitCompare className="h-4.5 w-4.5" style={{ color: T.accent }} />
            </div>
            <h1 className="text-xl font-bold tracking-tight" style={{ color: T.text, fontFamily: SYS_FONT }}>Catalyst Comparison Report</h1>
          </div>
          <p className="mt-1 ml-11 text-[13px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
            Select 2+ catalysts (or upload CV datasets) · generate a comparative report with overlay, table, bar charts &amp; rankings · export to PDF or CSV
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 no-print lg:px-8">
        {/* Selection panel */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[13px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[var(--accent)]" /> Select Catalysts to Compare
            </h2>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-[var(--text-secondary)]">
                <span className="font-mono text-[var(--accent)]">{selectedIds.size}</span> selected ·{" "}
                <span className="font-mono text-[#10B981]">{uploads.length}</span> uploaded
              </span>
            </div>
          </div>

          {loadingDb ? (
            <div className="py-6 flex items-center justify-center gap-2 text-[12px] text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading catalysts…
            </div>
          ) : catalysts.length === 0 ? (
            <div className="py-6 text-center text-[12px] text-[var(--text-secondary)]">
              No catalysts found in the benchmark database. Upload CV datasets below to compare.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[280px] overflow-y-auto custom-scroll pr-1">
              {catalysts.map((c) => {
                const checked = selectedIds.has(c.id);
                const color = c.color || "var(--accent)";
                return (
                  <button
                    key={c.id}
                    onClick={() => toggleSelected(c.id)}
                    aria-pressed={checked}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-all",
                      checked ? "border-[var(--accent)]/60 bg-[var(--accent)]/10" : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border)]"
                    )}
                  >
                    <span className="h-7 w-7 rounded-md shrink-0 flex items-center justify-center text-[10px] font-bold font-mono text-white" style={{ background: color }}>
                      {c.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-[var(--text-primary)] truncate">{c.name}</div>
                      <div className="text-[10px] text-[var(--text-secondary)] truncate">{c.formula}</div>
                    </div>
                    {c.tier && (
                      <Badge variant="outline" className="text-[9.5px] font-mono border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]">
                        {c.tier}
                      </Badge>
                    )}
                    <span
                      className={cn(
                        "flex h-4 w-4 items-center justify-center rounded-[3px] border shrink-0",
                        checked ? "bg-[var(--accent)] border-[var(--accent)] text-white" : "border-[var(--border)]"
                      )}
                    >
                      {checked && (
                        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="3">
                          <path d="M3 8.5 L6.5 12 L13 4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Upload section */}
          <div className="mt-4 pt-4 border-t border-[var(--border)]">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                <Upload className="h-3 w-3" /> Upload CV Datasets (CSV)
              </h3>
              <Button
                onClick={() => fileInputRef.current?.click()}
                variant="outline"
                size="sm"
                className="h-7 gap-1.5 border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] text-[11px]"
              >
                <Upload className="h-3 w-3" /> Add Files
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                multiple
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
            {uploads.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)]/50 px-3 py-3 text-center text-[11px] text-[var(--text-secondary)]">
                Upload CSV files with <code className="font-mono text-[var(--text-secondary)]">potential,current</code> columns to compare custom datasets
              </div>
            ) : (
              <div className="space-y-1.5">
                {uploads.map((u) => (
                  <div key={u.id} className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5">
                    <span className="h-3 w-3 rounded-sm shrink-0" style={{ background: u.color }} />
                    <span className="text-[11.5px] text-[var(--text-primary)] truncate flex-1">{u.name}</span>
                    <span className="text-[10px] font-mono text-[var(--text-secondary)]">{u.data.length} pts</span>
                    <button onClick={() => removeUpload(u.id)} className="text-[var(--text-secondary)] hover:text-[#EF4444] transition-colors">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Action row */}
          <div className="mt-4 pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11.5px] text-[var(--text-secondary)]">
              {selectedIds.size + uploads.length < 2 ? (
                <span className="text-[var(--accent)]">Select at least 2 catalysts/datasets to compare.</span>
              ) : (
                <>
                  Ready to compare <span className="font-mono text-[var(--text-primary)]">{selectedIds.size + uploads.length}</span> items.
                </>
              )}
            </div>
            <Button
              onClick={generateReport}
              disabled={loadingSims || selectedIds.size + uploads.length < 2}
              className="bg-[var(--accent)] hover:bg-[color-mix(in_srgb,var(--accent)_85%,black)] text-[var(--bg)] font-semibold gap-2"
            >
              {loadingSims ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
              {loadingSims ? "Generating…" : "Generate Report"}
            </Button>
          </div>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[11.5px] text-[#EF4444]">
              <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
            </div>
          )}
        </div>

        {/* Loading skeleton */}
        {loadingSims && !generated && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-8 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
            <span className="text-[12px] text-[var(--text-secondary)]">Simulating CVs for selected catalysts…</span>
          </div>
        )}

        {/* Empty state */}
        {!loadingSims && !generated && (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg)]/50 p-10 text-center">
            <GitCompare className="mx-auto h-7 w-7 text-[var(--text-secondary)]" />
            <p className="mt-2 text-[13px] text-[var(--text-secondary)]">Pick catalysts above and click <span className="text-[var(--accent)] font-semibold">Generate Report</span>.</p>
            <p className="mt-1 text-[11.5px] text-[var(--text-secondary)]">You&apos;ll get a CV overlay, comparison table, bar charts, rankings, and PDF/CSV export options.</p>
          </div>
        )}

        {/* Report */}
        {generated && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            {/* Export bar */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)]">
                <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                Report ready · comparing <span className="font-mono text-[var(--text-primary)]">{generated.length}</span> catalysts
              </div>
              <div className="flex gap-2">
                <Button onClick={exportCsv} variant="outline" className="gap-2 border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]">
                  <Download className="h-4 w-4" /> Export CSV
                </Button>
                <Button onClick={exportPdf} className="gap-2 bg-[var(--accent)] hover:bg-[var(--accent)] text-white">
                  <FileText className="h-4 w-4" /> Export PDF
                </Button>
              </div>
            </div>

            {/* CV Overlay */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5">
              <div className="flex items-center gap-2 mb-3">
                <Layers className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">CV Overlay</h2>
                <span className="text-[11px] text-[var(--text-secondary)]">— simulated at 100 mV/s with k_cat = TOF</span>
              </div>
              <MultiCvChart
                series={generated
                  .filter((c) => c._curve && c._curve.length > 0)
                  .map((c) => ({ name: c.name, data: c._curve!, color: c._color }))}
                height={360}
              />
            </div>

            {/* Comparison Table */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-3 border-b border-[var(--border)]">
                <TableIcon className="h-4 w-4 text-[#10B981]" />
                <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">Comparison Table</h2>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="border-[var(--border)] hover:bg-transparent">
                    <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">Catalyst</TableHead>
                    <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">Source</TableHead>
                    <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">Overpotential <span className="normal-case">(mV)</span></TableHead>
                    <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">Tafel Slope <span className="normal-case">(mV/dec)</span></TableHead>
                    <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">TOF <span className="normal-case">(s⁻¹)</span></TableHead>
                    <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">D <span className="normal-case">(cm²/s)</span></TableHead>
                    <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">k₀ <span className="normal-case">(cm/s)</span></TableHead>
                    <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">Stability</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {generated.map((c) => (
                    <TableRow key={c.id} className="border-[var(--border)]">
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="h-5 w-5 rounded-md shrink-0 flex items-center justify-center text-[9px] font-bold font-mono text-white" style={{ background: c._color }}>
                            {c.name.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="text-[12px] font-semibold text-[var(--text-primary)]">{c.name}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span
                          className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold"
                          style={{
                            color: c._source === "db" ? C.accent3 : C.warning,
                            background: `${c._source === "db" ? C.accent3 : C.warning}15`,
                          }}
                        >
                          {c._source === "db" ? "Database" : "Uploaded"}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono tabular-nums text-[var(--accent)] text-[12px]">{fmt(c.overpotential, 1)}</TableCell>
                      <TableCell className="font-mono tabular-nums text-[var(--accent)] text-[12px]">{fmt(c.tafelSlope, 1)}</TableCell>
                      <TableCell className="font-mono tabular-nums text-[#10B981] text-[12px]">{fmt(c.tof, 2)}</TableCell>
                      <TableCell className="font-mono tabular-nums text-[var(--text-secondary)] text-[12px]">N/A</TableCell>
                      <TableCell className="font-mono tabular-nums text-[var(--text-secondary)] text-[12px]">N/A</TableCell>
                      <TableCell className="font-mono tabular-nums text-[var(--text-secondary)] text-[12px]">{fmt(c.stability, 0)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="px-5 py-2 border-t border-[var(--border)] text-[10.5px] text-[var(--text-secondary)]">
                <strong className="text-[var(--text-secondary)]">Note:</strong> D (diffusion coefficient) and k₀ (standard rate constant)
                require experimental extraction and aren&apos;t stored in the catalyst database — marked as N/A.
              </div>
            </div>

            {/* Bar charts */}
            <div className="grid gap-4 lg:grid-cols-3">
              <MetricBarChart title="Overpotential" unit="mV (lower is better)" lowerIsBetter values={generated.map((c) => ({ name: c.name, value: c.overpotential, color: c._color }))} />
              <MetricBarChart title="Tafel Slope" unit="mV/dec (lower is better)" lowerIsBetter values={generated.filter((c) => c.tafelSlope > 0).map((c) => ({ name: c.name, value: c.tafelSlope, color: c._color }))} />
              <MetricBarChart title="TOF" unit="s⁻¹ (higher is better)" values={generated.map((c) => ({ name: c.name, value: c.tof, color: c._color }))} />
            </div>

            {/* Rankings */}
            {rankings && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5">
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className="h-4 w-4 text-[var(--accent)]" />
                  <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">Rankings (best → worst)</h2>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {rankings.map((r) => (
                    <div key={r.metric} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
                      <div className="text-[11.5px] font-semibold text-[var(--text-primary)] mb-2 flex items-center justify-between">
                        <span>{r.metric}</span>
                        <span className="text-[9.5px] text-[var(--text-secondary)]">{r.lowerIsBetter ? "↓ lower = better" : "↑ higher = better"}</span>
                      </div>
                      <div className="space-y-1.5">
                        {r.sorted.map((s, i) => (
                          <div key={s.name} className="flex items-center gap-2">
                            <span
                              className="flex h-5 w-5 items-center justify-center rounded-full text-[9.5px] font-bold font-mono shrink-0"
                              style={{
                                background: i === 0 ? `${C.warning}20` : "var(--bg-subtle)",
                                color: i === 0 ? C.warning : C.textMuted,
                                boxShadow: `inset 0 0 0 1px ${i === 0 ? C.warning + "40" : "var(--border)"}`,
                              }}
                            >
                              {i + 1}
                            </span>
                            <span className="h-2 w-2 rounded-sm shrink-0" style={{ background: s.color }} />
                            <span className="text-[11px] text-[var(--text-primary)] truncate flex-1">{s.name}</span>
                            <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-secondary)]">{fmt(s.value, 2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </div>

      {/* Print-only report (rendered only when body has .printing-catalyst-report) */}
      {generated && (
        <div className="print-report" style={{ padding: "24px", color: "#000", background: "#fff", fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
          <h1 style={{ fontSize: "20px", marginBottom: "8px" }}>Catalyst Comparison Report</h1>
          <p style={{ fontSize: "11px", color: "#555", marginBottom: "16px" }}>
            Generated {new Date().toLocaleString()} · {generated.length} catalysts compared
          </p>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
            <thead>
              <tr>
                {["Catalyst", "Source", "Overpotential (mV)", "Tafel (mV/dec)", "TOF (s⁻¹)", "Stability"].map((h) => (
                  <th key={h} style={{ textAlign: "left", padding: "6px 8px", borderBottom: "2px solid #000" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {generated.map((c) => (
                <tr key={c.id}>
                  <td style={{ padding: "4px 8px", borderBottom: "1px solid #ccc" }}>{c.name}</td>
                  <td style={{ padding: "4px 8px", borderBottom: "1px solid #ccc" }}>{c._source}</td>
                  <td style={{ padding: "4px 8px", borderBottom: "1px solid #ccc" }}>{fmt(c.overpotential, 1)}</td>
                  <td style={{ padding: "4px 8px", borderBottom: "1px solid #ccc" }}>{fmt(c.tafelSlope, 1)}</td>
                  <td style={{ padding: "4px 8px", borderBottom: "1px solid #ccc" }}>{fmt(c.tof, 2)}</td>
                  <td style={{ padding: "4px 8px", borderBottom: "1px solid #ccc" }}>{fmt(c.stability, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rankings && (
            <div style={{ marginTop: "20px" }}>
              <h2 style={{ fontSize: "14px", marginBottom: "8px" }}>Rankings</h2>
              {rankings.map((r) => (
                <div key={r.metric} style={{ marginBottom: "10px" }}>
                  <div style={{ fontWeight: 600, fontSize: "12px" }}>{r.metric} ({r.lowerIsBetter ? "lower is better" : "higher is better"})</div>
                  <ol style={{ margin: "4px 0 0 16px", fontSize: "11px" }}>
                    {r.sorted.map((s) => (
                      <li key={s.name}>{s.name}: {fmt(s.value, 2)}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
