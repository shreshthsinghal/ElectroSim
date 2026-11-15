"use client";

import { UnitText } from "@/lib/unit-text";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Monitor,
  Activity,
  Gauge,
  Zap,
  TrendingUp,
  AlertCircle,
  RotateCcw,
  Keyboard,
  Cpu,
  Eye,
  EyeOff,
} from "lucide-react";
import { CvChart, CV_CHART_COLORS as C, type CvPoint, type CvAnnotation } from "../student/cv-chart";
import type { SimulationRequest, SimulationResponse, SolverId } from "@/lib/electrosim-types";

/* ════════════════════════════════════════════════════════════════════════════
 * Solver definitions — labels match parameter-explorer.tsx
 * ════════════════════════════════════════════════════════════════════════════ */
const SOLVERS: { id: SolverId; short: string; label: string }[] = [
  { id: "newton", short: "CN",       label: "Crank-Nicolson" },
  { id: "rk4",    short: "EFD",      label: "EFD (RK4)" },
  { id: "bdf",    short: "FIRM-BDF", label: "FIRM (BDF)" },
  { id: "adam",   short: "FIRM-Adam",label: "FIRM (Adam)" },
];

const DEFAULTS = {
  scanRate: 100,
  kcat: 50,
  nElectrons: 1 as 1 | 2 | 3,
  solver: "bdf" as SolverId,
};

/* ════════════════════════════════════════════════════════════════════════════
 * Annotation toggle definitions
 * ════════════════════════════════════════════════════════════════════════════ */
type AnnKey = "cathodic" | "anodic" | "switching" | "deltaEp" | "halfWave" | "fowa";

interface AnnToggle {
  key: AnnKey;
  label: string;
  desc: string;
  color: string;
  defaultOn: boolean;
}

const ANN_TOGGLES: AnnToggle[] = [
  { key: "cathodic",  label: "Cathodic peak",  desc: "E_pc, i_pc",        color: C.primary,   defaultOn: true },
  { key: "anodic",    label: "Anodic peak",    desc: "E_pa, i_pa",        color: C.secondary, defaultOn: true },
  { key: "switching", label: "Switching pot.", desc: "E_switch",          color: C.warning,   defaultOn: false },
  { key: "deltaEp",   label: "Peak separation",desc: "ΔE_p = E_pa − E_pc",color: C.ref,       defaultOn: true },
  { key: "halfWave",  label: "Half-wave pot.", desc: "E_½ = (E_pa+E_pc)/2",color: "#A855F7",  defaultOn: false },
  { key: "fowa",      label: "FOWA region",    desc: "Foot of the wave",  color: "#EC4899",   defaultOn: false },
];

/* ════════════════════════════════════════════════════════════════════════════
 * Lecture Mode — full-screen presentation
 * ════════════════════════════════════════════════════════════════════════════ */
export function LectureMode() {
  const [scanRate, setScanRate] = useState(DEFAULTS.scanRate);
  const [kcat, setKcat] = useState(DEFAULTS.kcat);
  const [nElectrons, setNElectrons] = useState<1 | 2 | 3>(DEFAULTS.nElectrons);
  const [solver, setSolver] = useState<SolverId>(DEFAULTS.solver);

  const [data, setData] = useState<SimulationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isStale, setIsStale] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // Annotation toggles (initialised from defaults)
  const [annState, setAnnState] = useState<Record<AnnKey, boolean>>(() =>
    ANN_TOGGLES.reduce((acc, t) => {
      acc[t.key] = t.defaultOn;
      return acc;
    }, {} as Record<AnnKey, boolean>)
  );

  const reqIdRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const run = useCallback(
    async (params: { scanRate: number; kcat: number; nElectrons: number; solver: SolverId }) => {
      const id = ++reqIdRef.current;
      setLoading(true);
      setError(null);
      try {
        const body: SimulationRequest = {
          scanRate: params.scanRate,
          kcat: params.kcat,
          alpha: 0.5,
          solver: params.solver,
          nPoints: 200,
          nElectrons: params.nElectrons,
        };
        const resp = await fetch("/api/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        });
        if (!resp.ok) {
          const t = await resp.text().catch(() => "");
          throw new Error(`Simulation failed (${resp.status}): ${t.slice(0, 160)}`);
        }
        const json = (await resp.json()) as SimulationResponse;
        if (id === reqIdRef.current) {
          setData(json);
          setIsStale(false);
        }
      } catch (e) {
        if (id === reqIdRef.current) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (id === reqIdRef.current) setLoading(false);
      }
    },
    []
  );

  // Debounced fetch on parameter change (300ms)
  useEffect(() => {
    setIsStale(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      run({ scanRate, kcat, nElectrons, solver });
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [scanRate, kcat, nElectrons, solver, run]);

  // Initial fetch
  useEffect(() => {
    run({ scanRate, kcat, nElectrons, solver });
  }, []);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────
  // Left/Right: scanRate ± 10  (clamp 1..1000)
  // Up/Down: kcat ± 5          (clamp 0..500)
  // (avoid hijacking when user is typing in an input)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
      }
      switch (e.key) {
        case "ArrowLeft":
          e.preventDefault();
          setScanRate((v) => Math.max(1, Math.round((v - 10) / 5) * 5));
          break;
        case "ArrowRight":
          e.preventDefault();
          setScanRate((v) => Math.min(1000, Math.round((v + 10) / 5) * 5));
          break;
        case "ArrowUp":
          e.preventDefault();
          setKcat((v) => Math.min(500, Math.round((v + 5) * 10) / 10));
          break;
        case "ArrowDown":
          e.preventDefault();
          setKcat((v) => Math.max(0, Math.round((v - 5) * 10) / 10));
          break;
        case "?":
          e.preventDefault();
          setShowHelp((s) => !s);
          break;
        case "Escape":
          setShowHelp(false);
          break;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const reset = () => {
    setScanRate(DEFAULTS.scanRate);
    setKcat(DEFAULTS.kcat);
    setNElectrons(DEFAULTS.nElectrons);
    setSolver(DEFAULTS.solver);
  };

  // Reversible reference overlay
  const refData: CvPoint[] | undefined = data?.curveData?.length
    ? data.curveData.map((d) => ({ potential: d.potential, current: d.currentRef }))
    : undefined;

  // ── Readouts ──────────────────────────────────────────────────────────────
  const lambda = data?.lambda ?? null;
  const regime = data?.regime ?? null;
  const isCat = regime === "catalytic";

  const ipc = typeof data?.peakData.ipc === "number" ? data.peakData.ipc : null;
  const ipa = typeof data?.peakData.ipa === "number" ? data.peakData.ipa : null;
  const Epc = typeof data?.peakData.Epc === "number" ? data.peakData.Epc : null;
  const Epa = typeof data?.peakData.Epa === "number" ? data.peakData.Epa : null;
  const deltaEp = typeof data?.peakData.deltaEp === "number" ? data.peakData.deltaEp : null;

  // FOWA deviation + Tafel + TOF
  const fowaDeviation =
    data?.validation?.mode === "fowa" && typeof data.validation.deviation === "number"
      ? data.validation.deviation
      : null;
  const tafelSlope =
    data?.tafelSlope != null
      ? data.tafelSlope
      : data?.validation?.mode === "fowa" && "tafel_slope" in data.validation
      ? (data.validation as { tafel_slope?: number | null }).tafel_slope
      : null;
  const tof =
    data?.tof != null
      ? data.tof
      : data?.validation?.mode === "fowa" && "tof" in data.validation
      ? (data.validation as { tof?: number | null }).tof
      : null;
  const kCatExtracted =
    data?.kCatExtracted != null
      ? data.kCatExtracted
      : data?.validation?.mode === "fowa" && "k_cat_extracted" in data.validation
      ? (data.validation as { k_cat_extracted?: number | null }).k_cat_extracted
      : null;

  // ── Annotations (computed from curveData + peakData) ──────────────────────
  const annotations = useMemo<CvAnnotation[]>(() => {
    if (!data?.curveData?.length) return [];
    const curve: CvPoint[] = data.curveData.map((d) => ({ potential: d.potential, current: d.current }));
    const out: CvAnnotation[] = [];

    // Sign convention of the simulator: reduction (cathodic) current is
    // positive, oxidation (anodic) current negative. Sweep runs + → − → +.
    let catIdx = 0, anIdx = 0, swIdx = 0;
    for (let i = 1; i < curve.length; i++) {
      if (curve[i].current > curve[catIdx].current) catIdx = i;
      if (curve[i].current < curve[anIdx].current) anIdx = i;
      if (curve[i].potential < curve[swIdx].potential) swIdx = i;
    }
    const cat = curve[catIdx];
    const an = curve[anIdx];
    const sw = curve[swIdx];
    const plateau = cat?.current ?? 0;
    // Half-wave point on the forward sweep: current = ½ of the peak/plateau.
    let halfIdx = -1;
    for (let i = 0; i <= swIdx; i++) {
      if (curve[i].current >= plateau / 2) { halfIdx = i; break; }
    }
    const half = halfIdx >= 0 ? curve[halfIdx] : null;

    if (annState.cathodic && cat) {
      out.push({
        x: cat.potential, y: cat.current, color: C.primary, dir: isCat ? "left" : "down",
        label: isCat
          ? `i_cat (plateau)\n${fmt(cat.current, 1)} µA`
          : `E_pc = ${fmt(Epc ?? cat.potential, 0)} mV\ni_pc = ${fmt(cat.current, 2)} µA`,
      });
    }
    // A pure catalytic wave has no return peak — nothing to mark.
    if (annState.anodic && an && !isCat && an.current < 0) {
      out.push({
        x: an.potential, y: an.current, color: C.secondary, dir: "up",
        label: `E_pa = ${fmt(Epa ?? an.potential, 0)} mV\ni_pa = ${fmt(Math.abs(an.current), 2)} µA`,
      });
    }
    if (annState.switching && sw) {
      out.push({ x: sw.potential, y: sw.current, color: C.warning, dir: "left", label: `E_switch\n${fmt(sw.potential, 0)} mV` });
    }
    if (annState.deltaEp && !isCat && cat && an && an.current < 0) {
      const dEp = (Epa != null && Epc != null) ? (Epa - Epc) : (an.potential - cat.potential);
      out.push({
        x: (cat.potential + an.potential) / 2, y: (cat.current + an.current) / 2,
        color: C.ref, dir: "right", label: `ΔE_p\n${fmt(Math.abs(dEp), 1)} mV`,
      });
    }
    if (annState.halfWave) {
      if (isCat && half) {
        out.push({ x: half.potential, y: half.current, color: "#A855F7", dir: "up", label: `E_cat/2\n${fmt(half.potential, 0)} mV` });
      } else if (!isCat && Epa != null && Epc != null) {
        const e12 = (Epa + Epc) / 2;
        out.push({ x: e12, y: 0, color: "#A855F7", dir: "up", label: `E_½\n${fmt(e12, 0)} mV` });
      }
    }
    // FOWA region: foot of the catalytic wave (~30% of the plateau)
    if (annState.fowa && isCat && plateau > 0) {
      const target = plateau * 0.3;
      let bestIdx = -1, bestDiff = Infinity;
      for (let i = 0; i <= swIdx; i++) {
        const diff = Math.abs(curve[i].current - target);
        if (diff < bestDiff) { bestDiff = diff; bestIdx = i; }
      }
      if (bestIdx >= 0) {
        out.push({ x: curve[bestIdx].potential, y: curve[bestIdx].current, color: "#EC4899", dir: "up", label: `FOWA region\nfoot of the wave` });
      }
    }
    return out;
  }, [data, annState, isCat, Epa, Epc]);

  return (
    <div className="h-screen flex flex-col bg-[var(--bg)] overflow-hidden">
      {/* Top control bar */}
      <header className="shrink-0 border-b border-[var(--border)] bg-[var(--bg-subtle)]/80 backdrop-blur-xl">
        <div className="px-4 lg:px-6 py-2.5 flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Monitor className="h-4 w-4 text-[var(--accent)]" />
            <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">Lecture Mode</span>
            {isStale && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 1, repeat: Infinity }}
                className="ml-1 text-[9.5px] font-semibold uppercase tracking-wider text-[var(--warning)]"
              >
                updating…
              </motion.span>
            )}
          </div>

          {/* Compact parameter controls */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <CompactSlider
              label="v"
              value={scanRate}
              min={1}
              max={1000}
              step={5}
              unit=" mV/s"
              onChange={setScanRate}
              color={C.primary}
              hint="← / →"
            />
            <CompactSlider
              label="k_cat"
              value={kcat}
              min={0}
              max={500}
              step={1}
              unit=" s⁻¹"
              onChange={setKcat}
              color={C.secondary}
              hint="↑ / ↓"
            />

            {/* Solver selector */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Cpu className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                {SOLVERS.map((s) => {
                  const active = solver === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => setSolver(s.id)}
                      title={s.label}
                      className="rounded-md px-2 py-1 text-[10.5px] font-semibold transition-all"
                      style={{
                        background: active ? `${C.secondary}20` : "transparent",
                        color: active ? C.secondary : C.textMuted,
                        boxShadow: active ? `inset 0 0 0 1px ${C.secondary}50` : "none",
                      }}
                    >
                      {s.short}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* nElectrons */}
            <div className="flex items-center gap-1.5 shrink-0">
              <Zap className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5">
                {([1, 2, 3] as const).map((n) => {
                  const active = nElectrons === n;
                  return (
                    <button
                      key={n}
                      onClick={() => setNElectrons(n)}
                      className="rounded-md px-2 py-1 text-[10.5px] font-semibold transition-all"
                      style={{
                        background: active ? `${C.warning}20` : "transparent",
                        color: active ? C.warning : C.textMuted,
                        boxShadow: active ? `inset 0 0 0 1px ${C.warning}50` : "none",
                      }}
                    >
                      {n}e⁻
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Regime badge (large) */}
          <div
            className="flex items-center gap-2 rounded-lg border px-3 py-1.5"
            style={{
              borderColor: isCat ? `${C.warning}50` : `${C.ref}50`,
              background: isCat ? `${C.warning}10` : `${C.ref}10`,
            }}
          >
            <div
              className="h-2 w-2 rounded-full animate-pulse"
              style={{ background: isCat ? C.warning : C.ref }}
            />
            <span
              className="text-[12px] font-bold uppercase tracking-wider"
              style={{ color: isCat ? C.warning : C.ref }}
            >
              {regime ?? "—"}
            </span>
            <span className="text-[10.5px] text-[var(--text-secondary)]">
              λ = {lambda != null ? lambda.toFixed(3) : "—"}
            </span>
          </div>

          <button
            onClick={reset}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/40 transition-colors"
            title="Reset parameters"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
          <button
            onClick={() => setShowHelp((s) => !s)}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/40 transition-colors"
            title="Keyboard shortcuts (?)"
          >
            <Keyboard className="h-3 w-3" />
          </button>
        </div>
      </header>

      {/* Main: chart + annotation sidebar */}
      <div className="flex-1 flex min-h-0">
        {/* Chart fills available space */}
        <div className="flex-1 min-w-0 p-4 lg:p-6">
          <div className="h-full flex flex-col gap-3">
            <div className="flex-1 min-h-0">
              <CvChart
                data={data?.curveData ?? []}
                refData={refData}
                annotations={annotations}
                loading={loading && !data}
                height={560}
                caption={`${SOLVERS.find((s) => s.id === solver)?.label} · n=${nElectrons} e⁻ · v=${scanRate} mV/s · k_cat=${kcat} s⁻¹`}
              />
            </div>

            {error && (
              <div className="shrink-0 flex items-start gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-3 py-2 text-[11.5px] text-[var(--danger)]">
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
              </div>
            )}
          </div>
        </div>

        {/* Right sidebar: annotation toggles + quick readouts */}
        <aside className="hidden lg:flex w-[260px] shrink-0 flex-col border-l border-[var(--border)] bg-[var(--bg-subtle)]/60 backdrop-blur-sm">
          <div className="border-b border-[var(--border)] px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-[var(--accent)]" />
              <h3 className="text-[12px] font-semibold text-[var(--text-primary)]">Annotations</h3>
            </div>
            <p className="text-[10.5px] text-[var(--text-secondary)] mt-0.5">Toggle peak pins on the chart</p>
          </div>

          <div className="flex-1 overflow-y-auto custom-scroll p-2 space-y-1">
            {ANN_TOGGLES.map((t) => {
              const on = annState[t.key];
              return (
                <button
                  key={t.key}
                  onClick={() => setAnnState((s) => ({ ...s, [t.key]: !s[t.key] }))}
                  className="w-full flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-all"
                  style={{
                    borderColor: on ? `${t.color}50` : C.border,
                    background: on ? `${t.color}10` : "var(--bg)",
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ background: on ? t.color : C.textDim, boxShadow: on ? `0 0 6px ${t.color}` : "none" }}
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[11.5px] font-semibold" style={{ color: on ? t.color : C.textSec }}>
                      {t.label}
                    </span>
                    <span className="block text-[10px] text-[var(--text-secondary)]">{t.desc}</span>
                  </span>
                  {on ? (
                    <Eye className="h-3.5 w-3.5" style={{ color: t.color }} />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Quick readouts */}
          <div className="border-t border-[var(--border)] p-3 space-y-1.5">
            <ReadoutRow label={isCat ? "i_cat" : "i_pc"} value={ipc != null ? `${ipc.toFixed(2)} µA` : "—"} color={C.primary} />
            <ReadoutRow label="i_pa" value={ipa != null ? `${ipa.toFixed(2)} µA` : "—"} color={C.secondary} />
            <ReadoutRow label="E_pc" value={!isCat && Epc != null ? `${Epc.toFixed(0)} mV` : "—"} color={C.primary} />
            <ReadoutRow label="E_pa" value={Epa != null ? `${Epa.toFixed(0)} mV` : "—"} color={C.secondary} />
            <ReadoutRow label="ΔE_p" value={deltaEp != null ? `${deltaEp.toFixed(1)} mV` : "—"} color={C.ref} />
          </div>
        </aside>
      </div>

      {/* Bottom validation panel */}
      <footer className="shrink-0 border-t border-[var(--border)] bg-[var(--bg-subtle)]/80 backdrop-blur-xl">
        <div className="px-4 lg:px-6 py-2.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
            <ValidationChip
              icon={Activity}
              label="Deviation"
              value={fowaDeviation != null ? `${fowaDeviation.toFixed(2)}%` : (isCat ? "—" : "n/a")}
              color={fowaDeviation != null ? (fowaDeviation < 15 ? C.ref : C.warning) : C.textDim}
              hint={isCat ? "FOWA self-consistency" : "reversible regime"}
            />
            <ValidationChip
              icon={TrendingUp}
              label="Tafel slope"
              value={tafelSlope != null ? `${tafelSlope.toFixed(1)} mV/dec` : "n/a"}
              color={tafelSlope != null ? C.secondary : C.textDim}
              hint={isCat ? undefined : "catalytic only"}
            />
            <ValidationChip
              icon={Gauge}
              label="TOF"
              value={tof != null ? `${tof.toFixed(2)} s⁻¹` : "n/a"}
              color={tof != null ? C.warning : C.textDim}
              hint={isCat ? undefined : "catalytic only"}
            />
            <ValidationChip
              icon={Zap}
              label="k_cat (extracted)"
              value={kCatExtracted != null ? `${kCatExtracted.toFixed(2)} s⁻¹` : "n/a"}
              color={kCatExtracted != null ? C.primary : C.textDim}
              hint={isCat ? "from FOWA" : "catalytic only"}
            />
          </div>
        </div>
      </footer>

      {/* Keyboard shortcut help overlay */}
      {showHelp && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowHelp(false)}
        >
          <motion.div
            initial={{ scale: 0.95, y: 8 }}
            animate={{ scale: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5 shadow-2xl"
          >
            <div className="flex items-center gap-2 mb-3">
              <Keyboard className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">Keyboard Shortcuts</h3>
            </div>
            <div className="space-y-2 text-[12.5px]">
              <ShortcutRow keys={["←", "→"]} desc="Adjust scan rate (±10 mV/s, snapped to 5)" />
              <ShortcutRow keys={["↑", "↓"]} desc="Adjust k_cat (±5 s⁻¹)" />
              <ShortcutRow keys={["?"]} desc="Toggle this help overlay" />
              <ShortcutRow keys={["Esc"]} desc="Close this overlay" />
            </div>
            <div className="mt-4 text-[10.5px] text-[var(--text-secondary)] border-t border-[var(--border)] pt-3">
              Shortcuts are disabled while typing in form inputs. Simulations are debounced 300 ms.
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Sub-components
 * ────────────────────────────────────────────────────────────────────────── */
function CompactSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  color,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
  color: string;
  hint?: string;
}) {
  const fillPct = ((value - min) / (max - min)) * 100;
  return (
    <div className="flex items-center gap-2 min-w-[180px] flex-1 max-w-[280px]">
      <label className="text-[11px] font-medium text-[var(--text-secondary)] whitespace-nowrap font-mono">
        {label}
        {hint && (
          <span className="ml-1 text-[9px] text-[var(--text-secondary)]" title={`Keyboard: ${hint}`}>
            {hint}
          </span>
        )}
      </label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1 h-1.5 cursor-pointer appearance-none rounded-full focus:outline-none"
        style={{
          background: `linear-gradient(90deg, ${color} ${fillPct}%, ${C.border} ${fillPct}%)`,
          accentColor: color,
        }}
      />
      <span className="text-[11.5px] font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap min-w-[64px] text-right">
        {value}
        {unit && <span className="ml-0.5 text-[9.5px] text-[var(--text-secondary)]">{unit}</span>}
      </span>
    </div>
  );
}

function ReadoutRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[11px] font-mono text-[var(--text-secondary)]">{label}</span>
      <span className="text-[11.5px] font-semibold tabular-nums" style={{ color }}>{value}</span>
    </div>
  );
}

function ValidationChip({
  icon: Icon,
  label,
  value,
  color,
  hint,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  color: string;
  hint?: string;
}) {
  return (
    <div
      className="rounded-lg border px-2.5 py-2"
      style={{ borderColor: `${color}25`, background: `${color}08` }}
    >
      <div className="flex items-center gap-1.5">
        <Icon className="h-3 w-3" style={{ color }} />
        <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"><UnitText text={label} /></span>
      </div>
      <div className="mt-0.5 text-[13px] font-bold tabular-nums truncate" style={{ color }}>
        {value}
      </div>
      {hint && <div className="text-[9.5px] text-[var(--text-secondary)] truncate">{hint}</div>}
    </div>
  );
}

function ShortcutRow({ keys, desc }: { keys: string[]; desc: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-1">
        {keys.map((k) => (
          <kbd
            key={k}
            className="inline-flex h-6 min-w-6 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] shadow-[0_2px_0_var(--border)]"
          >
            {k}
          </kbd>
        ))}
      </div>
      <span className="text-[var(--text-secondary)]">{desc}</span>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Helpers
 * ────────────────────────────────────────────────────────────────────────── */
function fmt(v: number, decimals: number): string {
  if (!Number.isFinite(v)) return "—";
  return v.toFixed(decimals);
}
