"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Trophy,
  TrendingDown,
  TrendingUp,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Search,
  FilterX,
  Trophy as TrophyIcon,
  Info,
} from "lucide-react";
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { cn } from "@/lib/utils";

/* ══ Theme tokens - fully CSS-variable driven (AppShell injects
 *   --bg / --bg-subtle / --border / --text-primary / --text-secondary /
 *   --accent / --accent-contrast for both light & dark themes). ══════════ */
const T = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  surfaceAlt: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  accent: "var(--accent)",
  accentContrast: "var(--accent-contrast)",
};

const EASE = [0.25, 1, 0.5, 1] as const;

/* ══ Reduced-motion detection (shared pattern with other refined screens) ══ */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/* ══ Tier badge styling - muted taxonomy colors (theme-agnostic, muted
 *   enough for WCAG AA in both light & dark). Same pattern as the glossary
 *   screen's CATEGORY_META. Separate from the brand accent per the app-wide
 *   single-accent rule (these are categorical indicators, not accents). ══ */
const TIER_STYLES: Record<string, { fg: string; bg: string; border: string }> = {
  S:  { fg: "#B08B57", bg: "rgba(176, 139, 87, 0.14)",  border: "rgba(176, 139, 87, 0.35)" },
  A:  { fg: "#5FA8A0", bg: "rgba(95, 168, 160, 0.14)",  border: "rgba(95, 168, 160, 0.35)" },
  "B+": { fg: "#C97A4A", bg: "rgba(201, 122, 74, 0.14)", border: "rgba(201, 122, 74, 0.35)" },
  B:  { fg: "#7C86A8", bg: "rgba(124, 134, 168, 0.14)", border: "rgba(124, 134, 168, 0.35)" },
};

function TierBadge({ tier }: { tier: string }) {
  const s = TIER_STYLES[tier] ?? TIER_STYLES.B;
  return (
    <span
      className="inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none"
      style={{ color: s.fg, background: s.bg, border: `1px solid ${s.border}` }}
    >
      {tier}
    </span>
  );
}

/* ══ Catalyst type (mirrors Prisma model + API response shape) ══════════ */
type CatalystData = {
  id: string;
  name: string;
  formula: string;
  color: string;
  tier: string;
  active: boolean;
  tof: number;
  overpotential: number;
  tafel: number;
  stability: number;
  selectivity: number;
  costEfficiency: number;
  updatedAt: string;
};

/* ══ Metric definitions - single source of truth for tab UI, chart axis,
 *   table sort direction, and legend. "higher is better" sorts desc,
 *   "lower is better" sorts asc. ═══════════════════════════════════════ */
type MetricKey = "tof" | "overpotential" | "tafel" | "stability" | "selectivity" | "costEfficiency";

const METRICS: Record<MetricKey, {
  label: string;
  short: string;
  unit: string;
  higherIsBetter: boolean;
  format: (v: number) => string;
}> = {
  tof:           { label: "TOF",              short: "TOF",     unit: "s⁻¹",     higherIsBetter: true,  format: (v) => v.toLocaleString() },
  overpotential: { label: "Overpotential",   short: "η",       unit: "mV",      higherIsBetter: false, format: (v) => String(Math.round(v)) },
  tafel:         { label: "Tafel Slope",      short: "Tafel",   unit: "mV/dec",  higherIsBetter: false, format: (v) => String(Math.round(v)) },
  stability:     { label: "Stability",       short: "Stab.",   unit: "%",       higherIsBetter: true,  format: (v) => String(Math.round(v)) },
  selectivity:   { label: "Selectivity",     short: "Sel.",    unit: "%",       higherIsBetter: true,  format: (v) => String(Math.round(v)) },
  costEfficiency:{ label: "Cost Efficiency", short: "Cost",    unit: "/100",    higherIsBetter: true,  format: (v) => String(Math.round(v)) },
};

const TAB_METRICS: MetricKey[] = ["overpotential", "tafel", "tof"];

/* ══ Sort state ═════════════════════════════════════════════════════════ */
type SortKey = "name" | MetricKey;
type SortDir = "asc" | "desc";

/* ══ Helpers ═══════════════════════════════════════════════════════════ */
function normalise(value: number, min: number, max: number, invert = false) {
  if (max === min) return 100;
  const pct = ((value - min) / (max - min)) * 100;
  return invert ? 100 - pct : pct;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

/* ══ 2D Ranking Bar Chart - single accent color, leader highlighted.
 *   Replaces the former "3D Comparison Chart" (Fix 2): a clear 2D
 *   horizontal bar chart ranking catalysts by whichever single metric is
 *   currently selected via the η / Tafel / TOF tabs. Sorted in the correct
 *   "better" direction. This is more legible and matches the app's
 *   "publication-ready" positioning better than a 3D plot. ════════════════ */
function RankingBarChart({
  metric,
  catalysts,
  reduced,
}: {
  metric: MetricKey;
  catalysts: CatalystData[];
  reduced: boolean;
}) {
  const [visible, setVisible] = useState(false);

  const meta = METRICS[metric];
  const higherIsBetter = meta.higherIsBetter;

  // Sort by the selected metric in the correct direction (best first).
  const sorted = useMemo(() => {
    const arr = [...catalysts];
    arr.sort((a, b) =>
      higherIsBetter ? b[metric] - a[metric] : a[metric] - b[metric],
    );
    return arr;
  }, [catalysts, metric, higherIsBetter]);

  // Range for normalising bar widths.
  const { min, max } = useMemo(() => {
    const vals = catalysts.map((c) => c[metric]);
    return { min: Math.min(...vals), max: Math.max(...vals) };
  }, [catalysts, metric]);

  // Bar width: for "higher is better", longer bar = larger value.
  // For "lower is better", longer bar = closer to best (lower) value.
  const barWidth = (val: number) => {
    if (max === min) return 100;
    return higherIsBetter
      ? ((val - min) / (max - min)) * 100
      : ((max - val) / (max - min)) * 100;
  };

  // Trigger the grow-in animation on metric change. The reset is done via
  // the key prop on the chart container (see render) so we don't call
  // setState synchronously inside an effect - instead the visibility flag
  // flips to true after a short delay (skipped when reduced-motion is set).
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), reduced ? 0 : 80);
    return () => {
      clearTimeout(t);
      setVisible(false);
    };
  }, [metric, reduced]);

  return (
    <div className="space-y-2.5">
      <AnimatePresence mode="popLayout">
        {sorted.map((c, i) => {
          const isLeader = i === 0;
          const widthPct = barWidth(c[metric]);
          return (
            <motion.div
              key={c.id}
              layout={!reduced}
              layoutId={`rankbar-${c.id}`}
              transition={
                reduced
                  ? { duration: 0 }
                  : { layout: { duration: 0.5, ease: EASE } }
              }
              className="flex items-center gap-3 rounded-xl px-3 py-2.5"
              style={{
                background: isLeader
                  ? "color-mix(in srgb, var(--accent) 8%, transparent)"
                  : T.surface,
                border: `1px solid ${isLeader ? "color-mix(in srgb, var(--accent) 45%, transparent)" : T.border}`,
              }}
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            >
              {/* Rank number */}
              <div
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold tabular-nums"
                style={{
                  color: isLeader ? T.accentContrast : T.textSec,
                  background: isLeader ? T.accent : "transparent",
                  border: isLeader ? "none" : `1px solid ${T.border}`,
                  fontFamily: "system-ui, sans-serif",
                }}
              >
                {i + 1}
              </div>

              {/* Name + formula */}
              <div className="w-32 shrink-0 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="truncate text-[13px] font-semibold"
                    style={{ color: T.text, fontFamily: "system-ui, sans-serif" }}
                  >
                    {c.name}
                  </span>
                  {isLeader && <TrophyIcon className="h-3 w-3 shrink-0" style={{ color: T.accent }} />}
                </div>
                <div
                  className="truncate text-[10.5px]"
                  style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
                >
                  {c.formula}
                </div>
              </div>

              {/* Bar track */}
              <div
                className="relative h-6 flex-1 overflow-hidden rounded-md"
                style={{ background: T.surfaceAlt }}
              >
                <motion.div
                  className="flex h-full items-center justify-end rounded-md pr-2"
                  style={{
                    background: isLeader
                      ? T.accent
                      : "color-mix(in srgb, var(--accent) 38%, transparent)",
                    boxShadow: isLeader
                      ? "0 0 12px color-mix(in srgb, var(--accent) 40%, transparent)"
                      : "none",
                  }}
                  initial={{ width: reduced ? `${widthPct}%` : "0%" }}
                  animate={{ width: visible ? `${Math.max(widthPct, 4)}%` : "0%" }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.8, ease: EASE, delay: i * 0.08 }
                  }
                >
                  <span
                    className="text-[11px] font-bold tabular-nums"
                    style={{
                      color: isLeader ? T.accentContrast : T.text,
                      fontFamily: "system-ui, sans-serif",
                    }}
                  >
                    {meta.format(c[metric])}
                  </span>
                </motion.div>
              </div>

              {/* Unit */}
              <div
                className="w-14 shrink-0 text-right text-[10.5px]"
                style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
              >
                {meta.unit}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/* ══ Sortable table column header ═══════════════════════════════════════ */
function SortableHeader({
  label,
  align,
  active,
  dir,
  onClick,
  reduced,
}: {
  label: string;
  align: "left" | "right";
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  reduced: boolean;
}) {
  return (
    <th
      className={cn(
        "py-2 px-2 font-semibold select-none",
        align === "right" ? "text-right" : "text-left",
      )}
      style={{ color: active ? T.accent : T.textMuted }}
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors outline-none",
          align === "right" ? "flex-row-reverse" : "",
          "focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
        )}
        style={{
          fontFamily: "system-ui, sans-serif",
          background: active ? "color-mix(in srgb, var(--accent) 10%, transparent)" : "transparent",
        }}
      >
        <span className="text-[11.5px] font-semibold">{label}</span>
        {active ? (
          <motion.span
            key={dir}
            initial={reduced ? false : { scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
          >
            {dir === "asc" ? (
              <ArrowUp className="h-3 w-3" style={{ color: T.accent }} />
            ) : (
              <ArrowDown className="h-3 w-3" style={{ color: T.accent }} />
            )}
          </motion.span>
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-40" style={{ color: T.textMuted }} />
        )}
      </button>
    </th>
  );
}

/* ══ Main component ═════════════════════════════════════════════════════ */
export function CatalystBenchmark() {
  const reduced = usePrefersReducedMotion();

  const [metric, setMetric] = useState<MetricKey>("tof");
  const [catalysts, setCatalysts] = useState<CatalystData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Sort state for the table.
  const [sortKey, setSortKey] = useState<SortKey>("tof");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Search + tier filter (makes the empty state genuinely reachable).
  const [query, setQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<string | null>(null);

  // Fetch real catalyst data.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/catalysts")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: Record<string, unknown>[]) => {
        if (cancelled) return;
        const mapped: CatalystData[] = (data || []).map((c) => ({
          id: c.id as string,
          name: c.name as string,
          formula: c.formula as string,
          color: c.color as string,
          tier: c.tier as string,
          active: c.isActive as boolean,
          tof: c.tof as number,
          overpotential: c.overpotential as number,
          tafel: c.tafelSlope as number,
          stability: c.stability as number,
          selectivity: c.selectivity as number,
          costEfficiency: c.costEfficiency as number,
          updatedAt: c.updatedAt as string,
        }));
        setCatalysts(mapped);
        // Default sort: by TOF desc (higher is better) - matches the
        // default selected tab.
        setSortKey("tof");
        setSortDir("desc");
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setLoadError("Couldn't load catalyst data. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Apply search + tier filter.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalysts.filter((c) => {
      if (tierFilter && c.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.formula.toLowerCase().includes(q)
      );
    });
  }, [catalysts, query, tierFilter]);

  // Sort the filtered list.
  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      let cmp: number;
      if (sortKey === "name") {
        cmp = a.name.localeCompare(b.name);
      } else {
        cmp = a[sortKey] - b[sortKey];
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [filtered, sortKey, sortDir]);

  // Best value per metric (for highlighting in the table - using the FULL
  // catalyst set, not the filtered one, so highlights remain stable across
  // filter changes).
  const bestVal = useMemo(() => {
    const out: Partial<Record<MetricKey, number>> = {};
    if (!catalysts.length) return out;
    (Object.keys(METRICS) as MetricKey[]).forEach((k) => {
      const vals = catalysts.map((c) => c[k]);
      out[k] = METRICS[k].higherIsBetter ? Math.max(...vals) : Math.min(...vals);
    });
    return out;
  }, [catalysts]);

  // Most-recent updatedAt across the dataset (for the "Last updated" note -
  // replaces the former "community benchmark v2.4" version string).
  const lastUpdated = useMemo(() => {
    if (!catalysts.length) return "";
    const latest = catalysts
      .map((c) => c.updatedAt)
      .sort()
      .reverse()[0];
    return latest ? formatDate(latest) : "";
  }, [catalysts]);

  // Toggle sort: clicking an active column flips direction; clicking a new
  // column defaults to that metric's "better" direction.
  const handleSort = useCallback(
    (key: SortKey) => {
      if (key === sortKey) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      } else {
        setSortKey(key);
        // Default direction: for metrics, "better" first; for name, asc.
        if (key === "name") {
          setSortDir("asc");
        } else {
          setSortDir(METRICS[key].higherIsBetter ? "desc" : "asc");
        }
      }
    },
    [sortKey],
  );

  const resetFilters = useCallback(() => {
    setQuery("");
    setTierFilter(null);
  }, []);

  const availableTiers = useMemo(
    () => Array.from(new Set(catalysts.map((c) => c.tier))).sort(),
    [catalysts],
  );

  // ── Radar data (kept - multi-series overlay needs categorical colors) ──
  const radarData = useMemo(() => {
    if (!catalysts.length) return [];
    const tofs = catalysts.map((c) => c.tof);
    const ops = catalysts.map((c) => c.overpotential);
    const tafels = catalysts.map((c) => c.tafel);
    const axes = [
      "TOF",
      "Overpotential",
      "Tafel Slope",
      "Stability",
      "Selectivity",
      "Cost Eff.",
    ];
    return axes.map((axis) => {
      const row: Record<string, number | string> = { axis };
      catalysts.forEach((c) => {
        const key = c.name.replace(/[^a-zA-Z0-9]/g, "");
        if (axis === "TOF")
          row[key] = Math.round(normalise(c.tof, Math.min(...tofs), Math.max(...tofs)));
        else if (axis === "Overpotential")
          row[key] = Math.round(
            normalise(c.overpotential, Math.min(...ops), Math.max(...ops), true),
          );
        else if (axis === "Tafel Slope")
          row[key] = Math.round(
            normalise(c.tafel, Math.min(...tafels), Math.max(...tafels), true),
          );
        else if (axis === "Stability") row[key] = Math.round(c.stability);
        else if (axis === "Selectivity") row[key] = Math.round(c.selectivity);
        else if (axis === "Cost Eff.") row[key] = Math.round(c.costEfficiency);
      });
      return row;
    });
  }, [catalysts]);

  /* ══════════════════════════════════════════════════════════════════════ */
  /*  Loading state                                                         */
  /* ══════════════════════════════════════════════════════════════════════ */
  if (loading) {
    return (
      <div
        className="flex min-h-full items-center justify-center p-8"
        style={{ background: T.bg }}
      >
        <div className="w-full max-w-4xl animate-pulse space-y-4">
          <div className="h-7 w-56 rounded-lg" style={{ background: T.surface }} />
          <div className="h-72 rounded-2xl" style={{ background: T.surface }} />
          <div className="h-44 rounded-2xl" style={{ background: T.surface }} />
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════════ */
  /*  Load-error state                                                      */
  /* ══════════════════════════════════════════════════════════════════════ */
  if (loadError) {
    return (
      <div
        className="flex min-h-full items-center justify-center p-8"
        style={{ background: T.bg }}
      >
        <div
          className="max-w-md rounded-2xl p-6 text-center"
          style={{ background: T.surface, border: `1px solid ${T.border}` }}
        >
          <p
            className="text-[14px] font-semibold"
            style={{ color: T.text, fontFamily: "system-ui, sans-serif" }}
          >
            Couldn’t load catalyst data
          </p>
          <p
            className="mt-1.5 text-[12.5px]"
            style={{ color: T.textSec, fontFamily: "system-ui, sans-serif" }}
          >
            {loadError}
          </p>
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════════ */
  /*  Zero-catalysts state (data source genuinely empty)                    */
  /* ══════════════════════════════════════════════════════════════════════ */
  if (catalysts.length === 0) {
    return (
      <div
        className="flex min-h-full items-center justify-center p-8"
        style={{ background: T.bg }}
      >
        <div
          className="max-w-md rounded-2xl p-6 text-center"
          style={{ background: T.surface, border: `1px solid ${T.border}` }}
        >
          <div
            className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full"
            style={{ background: T.surfaceAlt, border: `1px solid ${T.border}` }}
          >
            <Trophy className="h-5 w-5" style={{ color: T.textMuted }} />
          </div>
          <p
            className="text-[14px] font-semibold"
            style={{ color: T.text, fontFamily: "system-ui, sans-serif" }}
          >
            No catalyst data available yet
          </p>
          <p
            className="mt-1.5 text-[12.5px]"
            style={{ color: T.textSec, fontFamily: "system-ui, sans-serif" }}
          >
            Benchmark entries are seeded on the server. If this persists, the
            catalyst database may need re-seeding.
          </p>
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════════ */
  /*  Main render                                                           */
  /* ══════════════════════════════════════════════════════════════════════ */
  return (
    <div
      className="flex min-h-full flex-col"
      style={{ background: T.bg, color: T.text, fontFamily: "system-ui, sans-serif" }}
    >
      <div className="mx-auto w-full max-w-[1300px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
        {/* ══ Header ══════════════════════════════════════════════════════ */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {/* Neutral breadcrumb pill (Fix 5): --bg-subtle bg, --text-secondary
                text, --border outline - only the icon differs per section.
                No orange / teal / purple variation. */}
            <div
              className="mb-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider"
              style={{
                background: T.surface,
                color: T.textSec,
                border: `1px solid ${T.border}`,
                fontFamily: "system-ui, sans-serif",
              }}
            >
              <Trophy className="h-3.5 w-3.5" style={{ color: T.textSec }} />
              Benchmarking
            </div>
            <h1
              className="text-[1.75rem] font-semibold tracking-tight sm:text-[2rem]"
              style={{ color: T.text, fontFamily: "system-ui, sans-serif" }}
            >
              Catalyst Benchmark
            </h1>
            {/* Fix 1: real count, not the unpopulated "0 seeded" template. */}
            <p
              className="mt-1 text-[14px]"
              style={{ color: T.textSec, fontFamily: "system-ui, sans-serif" }}
            >
              Compare {catalysts.length} seeded electrocatalysts by overpotential,
              Tafel slope, and turnover frequency.
            </p>
          </div>

          {/* "lower is better / higher is better" legend (kept as-is per audit) */}
          <div
            className="flex flex-wrap gap-3 text-[12px]"
            style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
          >
            <span className="inline-flex items-center gap-1.5">
              <TrendingDown className="h-3.5 w-3.5" style={{ color: T.textMuted }} />
              lower is better
            </span>
            <span className="inline-flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5" style={{ color: T.textMuted }} />
              higher is better
            </span>
          </div>
        </div>

        {/* ══ Search + tier filter (makes empty state reachable) ══════════ */}
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: T.textMuted }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search catalyst or formula…"
              className="w-full rounded-lg py-2 pl-9 pr-3 text-[13px] outline-none transition-colors focus:border-[var(--accent)]"
              style={{
                background: T.surface,
                color: T.text,
                border: `1px solid ${T.border}`,
                fontFamily: "system-ui, sans-serif",
              }}
              aria-label="Search catalysts"
            />
          </div>

          {availableTiers.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span
                className="text-[11px]"
                style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
              >
                Tier:
              </span>
              {availableTiers.map((t) => {
                const active = tierFilter === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTierFilter(active ? null : t)}
                    className="rounded-md px-2 py-1 text-[11px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    style={{
                      background: active
                        ? "color-mix(in srgb, var(--accent) 12%, transparent)"
                        : T.surface,
                      color: active ? T.accent : T.textMuted,
                      border: `1px solid ${active ? "color-mix(in srgb, var(--accent) 45%, transparent)" : T.border}`,
                      fontFamily: "system-ui, sans-serif",
                    }}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          )}

          {(query || tierFilter) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{
                color: T.textSec,
                background: "transparent",
                border: `1px solid ${T.border}`,
                fontFamily: "system-ui, sans-serif",
              }}
            >
              <FilterX className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        {/* ══ Empty state for filtered zero results (NEW) ════════════════ */}
        {filtered.length === 0 ? (
          <div
            className="rounded-2xl p-10 text-center"
            style={{ background: T.surface, border: `1px solid ${T.border}` }}
          >
            <div
              className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full"
              style={{ background: T.surfaceAlt, border: `1px solid ${T.border}` }}
            >
              <Search className="h-5 w-5" style={{ color: T.textMuted }} />
            </div>
            <p
              className="text-[14px] font-semibold"
              style={{ color: T.text, fontFamily: "system-ui, sans-serif" }}
            >
              No catalysts match your current filters
            </p>
            <p
              className="mx-auto mt-1.5 max-w-sm text-[12.5px]"
              style={{ color: T.textSec, fontFamily: "system-ui, sans-serif" }}
            >
              Try adjusting your search query or tier filter to see more entries.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{
                background: T.accent,
                color: T.accentContrast,
                fontFamily: "system-ui, sans-serif",
              }}
            >
              <FilterX className="h-3.5 w-3.5" />
              Clear filters
            </button>
          </div>
        ) : (
          <>
            {/* ══ Radar Chart (multi-series overlay - categorical colors kept) ══ */}
            {radarData.length > 0 && (
              <div
                className="mb-6 rounded-2xl p-6"
                style={{
                  background: T.surface,
                  border: `1px solid ${T.border}`,
                }}
              >
                <div className="mb-1 flex items-center gap-2">
                  <h2
                    className="text-[14px] font-semibold"
                    style={{ color: T.text, fontFamily: "system-ui, sans-serif" }}
                  >
                    Performance Radar
                  </h2>
                  <Info className="h-3.5 w-3.5" style={{ color: T.textMuted }} />
                </div>
                <p
                  className="mb-4 text-[11.5px]"
                  style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
                >
                  Normalised 0–100 across six metrics. Higher = better (lower-is-better
                  metrics inverted).
                </p>
                <ResponsiveContainer width="100%" height={340}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="var(--border)" />
                    <PolarAngleAxis
                      dataKey="axis"
                      tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    />
                    <PolarRadiusAxis
                      domain={[0, 100]}
                      tick={{ fill: "var(--text-secondary)", fontSize: 9 }}
                      stroke="var(--border)"
                    />
                    {catalysts.map((c) => (
                      <Radar
                        key={c.name}
                        name={c.name}
                        dataKey={c.name.replace(/[^a-zA-Z0-9]/g, "")}
                        stroke={c.color}
                        fill={c.color}
                        fillOpacity={0.15}
                        strokeWidth={2}
                      />
                    ))}
                    <Legend
                      wrapperStyle={{
                        fontSize: 11,
                        color: "var(--text-secondary)",
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* ══ Metric tab toggle (Fix 6: single --accent, no purple) ═══ */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div
                className="text-[13.5px] font-semibold"
                style={{ color: T.text, fontFamily: "system-ui, sans-serif" }}
              >
                {METRICS[metric].label} ({METRICS[metric].unit})
              </div>
              <div
                className="inline-flex overflow-hidden rounded-xl"
                style={{ background: T.surface, border: `1px solid ${T.border}` }}
                role="tablist"
                aria-label="Benchmark metric"
              >
                {TAB_METRICS.map((m) => {
                  const active = metric === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setMetric(m)}
                      className="relative px-4 py-2 text-[12.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-inset"
                      style={{
                        color: active ? T.accentContrast : T.textMuted,
                        fontFamily: "system-ui, sans-serif",
                      }}
                    >
                      {active && (
                        <motion.div
                          layoutId="metric-pill"
                          className="absolute inset-0"
                          style={{ background: T.accent }}
                          transition={
                            reduced
                              ? { duration: 0 }
                              : { type: "spring", stiffness: 320, damping: 28 }
                          }
                        />
                      )}
                      <span className="relative z-10">{METRICS[m].short}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ══ 2D Ranking Bar Chart (Fix 2: replaces the "3D Comparison Chart") ══ */}
            <div
              className="mb-6 rounded-2xl p-6"
              style={{
                background: T.surface,
                border: `1px solid ${T.border}`,
              }}
            >
              <div className="mb-1 flex items-center justify-between gap-3">
                <h2
                  className="text-[14px] font-semibold"
                  style={{ color: T.text, fontFamily: "system-ui, sans-serif" }}
                >
                  Ranking by {METRICS[metric].label}
                </h2>
                <span
                  className="inline-flex items-center gap-1 text-[11px]"
                  style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
                >
                  {METRICS[metric].higherIsBetter ? (
                    <>
                      <TrendingUp className="h-3 w-3" /> higher is better
                    </>
                  ) : (
                    <>
                      <TrendingDown className="h-3 w-3" /> lower is better
                    </>
                  )}
                </span>
              </div>
              <p
                className="mb-4 text-[11.5px]"
                style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
              >
                Best performer highlighted. Bars normalised to the visible range.
              </p>
              <RankingBarChart
                metric={metric}
                catalysts={filtered}
                reduced={reduced}
              />
            </div>

            {/* ══ Sortable Ranked Performance table (Fix 4) ════════════════ */}
            <div
              className="rounded-2xl p-6"
              style={{
                background: T.surface,
                border: `1px solid ${T.border}`,
              }}
            >
              <div className="mb-1 flex items-center gap-2">
                <h2
                  className="text-[14px] font-semibold"
                  style={{ color: T.text, fontFamily: "system-ui, sans-serif" }}
                >
                  Ranked Performance
                </h2>
                <Info className="h-3.5 w-3.5" style={{ color: T.textMuted }} />
              </div>
              <p
                className="mb-4 text-[11.5px]"
                style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
              >
                Click any column header to sort. Direction respects each metric’s
                “better” side.
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                      <SortableHeader
                        label="Catalyst"
                        align="left"
                        active={sortKey === "name"}
                        dir={sortDir}
                        onClick={() => handleSort("name")}
                        reduced={reduced}
                      />
                      {(Object.keys(METRICS) as MetricKey[]).map((k) => (
                        <SortableHeader
                          key={k}
                          label={`${METRICS[k].short}`}
                          align="right"
                          active={sortKey === k}
                          dir={sortDir}
                          onClick={() => handleSort(k)}
                          reduced={reduced}
                        />
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence mode="popLayout">
                      {sorted.map((c, i) => (
                        <motion.tr
                          key={c.id}
                          layout={!reduced}
                          transition={
                            reduced
                              ? { duration: 0 }
                              : { layout: { duration: 0.45, ease: EASE } }
                          }
                          initial={reduced ? false : { opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={reduced ? { opacity: 0 } : { opacity: 0 }}
                          style={{ borderBottom: `1px solid ${T.border}` }}
                        >
                          <td className="py-2.5 px-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[9px] font-bold"
                                style={{
                                  background: c.color,
                                  color: "#fff",
                                  fontFamily: "system-ui, sans-serif",
                                }}
                              >
                                {c.name.slice(0, 2)}
                              </span>
                              <span
                                className="font-semibold"
                                style={{
                                  color: T.text,
                                  fontFamily: "system-ui, sans-serif",
                                }}
                              >
                                {c.name}
                              </span>
                              <TierBadge tier={c.tier} />
                            </div>
                          </td>
                          {(Object.keys(METRICS) as MetricKey[]).map((k) => {
                            const val = c[k];
                            const isBest = bestVal[k] === val;
                            return (
                              <td
                                key={k}
                                className="py-2.5 px-2 text-right tabular-nums"
                                style={{
                                  color: isBest ? T.accent : T.text,
                                  background: isBest
                                    ? "color-mix(in srgb, var(--accent) 10%, transparent)"
                                    : "transparent",
                                  fontFamily: "system-ui, sans-serif",
                                }}
                              >
                                {isBest && (
                                  <TrophyIcon
                                    className="mr-0.5 inline h-3 w-3 align-text-bottom"
                                    style={{ color: T.accent }}
                                  />
                                )}
                                {METRICS[k].format(val)}
                              </td>
                            );
                          })}
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>

              {/* Footer: provenance + last-updated (replaces "community
                  benchmark v2.4" version string - Fix 3). */}
              <div
                className="mt-5 flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between"
                style={{ borderTop: `1px solid ${T.border}` }}
              >
                <span
                  className="text-[12px]"
                  style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
                >
                  Showing {filtered.length} of {catalysts.length} catalysts ·
                  normalised to 1 M, 25 °C
                </span>
                {lastUpdated && (
                  <span
                    className="text-[12px]"
                    style={{ color: T.textMuted, fontFamily: "system-ui, sans-serif" }}
                  >
                    Last updated {lastUpdated}
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
