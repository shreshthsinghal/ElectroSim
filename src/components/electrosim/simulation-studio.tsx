"use client";

import { UnitText } from "@/lib/unit-text";
import { logReport } from "@/lib/log-report";
import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Play,
  Loader2,
  Zap,
  Info,
  AlertTriangle,
  TrendingUp,
  Activity,
  Gauge,
  Cpu,
  Clock,
  FlaskConical,
  Lock,
  HelpCircle,
  Download,
  Check,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";
import { runSimulation } from "@/lib/api";
import type { SimulationResponse, SolverId, Validation } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";
import { resolveCssVars, themeBackground } from "@/lib/svg-export";

const EASE = [0.25, 1, 0.5, 1] as const;

/* ══ Unified accent palette ════════════════════════════════════════════════
 * All colors resolve to the same accent (#3B82F6) set by the AppShell wrapper
 * via the `--accent` CSS custom property. Semantic colors (warning/danger/
 * success) remain for deviation coding and catalytic regime indicators.
 * ════════════════════════════════════════════════════════════════════════ */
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
  accentSolid: "#3B82F6",
  accentSoft: "#60A5FA",
  warning: "#F59E0B",
  danger: "#EF4444",
  success: "#10B981",
  purple: "#8B5CF6",
};

/* ════════════════════════════════════════════════════════════════════════════
 * SOLVERS — technical vs. plain-language labels (role-aware disclosure)
 * ════════════════════════════════════════════════════════════════════════════ */
const SOLVER_TECHNICAL: Record<SolverId, { label: string; desc: string }> = {
  bdf: { label: "FIRM (BDF)", desc: "Non-uniform sinh grid · 50 nodes" },
  newton: { label: "Crank-Nicolson", desc: "Implicit · 200 nodes" },
  rk4: { label: "EFD (RK4)", desc: "Explicit · 200 nodes" },
  adam: { label: "FIRM (Adam)", desc: "Non-uniform · gamma=4" },
};

const SOLVER_PLAIN: Record<SolverId, { label: string; desc: string }> = {
  bdf: { label: "Fast (recommended)", desc: "Best for most simulations — accurate and quick" },
  newton: { label: "Classic method", desc: "Gold standard for accuracy, slower" },
  rk4: { label: "Simple method", desc: "Fast but less stable for high catalytic rates" },
  adam: { label: "Fast (wider range)", desc: "Alternative fast solver — handles a wider parameter range" },
};

const SOLVER_ORDER: SolverId[] = ["bdf", "newton", "rk4", "adam"];

/* ════════════════════════════════════════════════════════════════════════════
 * HOOKS
 * ════════════════════════════════════════════════════════════════════════════ */
function usePrefersReducedMotion() {
  // Lazy initial state — read once on mount, avoid synchronous setState in effect.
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

function TickerNumber({ value, suffix, color, disabled }: { value: number | string; suffix?: string; color?: string; disabled?: boolean }) {
  return (
    <span
      key={String(value)}
      className="text-[14px] font-semibold tabular-nums ticker-bounce"
      style={{ color: disabled ? C.textMuted : color || C.text }}
    >
      {value}
      {suffix && <span className="text-[10px] font-sans font-normal ml-1" style={{ color: C.textDim }}>{suffix}</span>}
    </span>
  );
}

function useScramble(value: number | null | undefined, active: boolean, duration = 500) {
  const [display, setDisplay] = useState<string>(value != null ? String(value) : "-");
  const prevRef = useRef<number | null | undefined>(value);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (value === prevRef.current) return;
    prevRef.current = value;
    if (!active || value == null || reduced) { setDisplay(value != null ? String(value) : "-"); return; }
    const target = String(value);
    const chars = "0123456789.";
    let frame = 0;
    const totalFrames = Math.floor(duration / 30);
    const interval = setInterval(() => {
      frame++;
      if (frame >= totalFrames) { setDisplay(target); clearInterval(interval); return; }
      const revealCount = Math.floor((frame / totalFrames) * target.length);
      let s = "";
      for (let i = 0; i < target.length; i++) s += i < revealCount ? target[i] : chars[Math.floor(Math.random() * chars.length)];
      setDisplay(s);
    }, 30);
    return () => clearInterval(interval);
  }, [value, active, duration, reduced]);
  return display;
}

function useMagneticOffset(strength = 0.25, threshold = 70) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const onMouseMove = useCallback((e: React.MouseEvent, el: HTMLElement | null) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < threshold) setOffset({ x: dx * strength, y: dy * strength });
    else setOffset({ x: 0, y: 0 });
  }, [strength, threshold]);
  const onMouseLeave = useCallback(() => setOffset({ x: 0, y: 0 }), []);
  return { offset, onMouseMove, onMouseLeave };
}

/* ════════════════════════════════════════════════════════════════════════════
 * LIQUID SLIDER
 * ════════════════════════════════════════════════════════════════════════════ */
function LiquidSlider({ label, unit, value, min, max, step, onChange, hint, color = C.accent, disabled, disabledNote, info }: {
  label: string; unit: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; hint?: string; color?: string; disabled?: boolean; disabledNote?: string; info?: string;
}) {
  const fillPct = ((value - min) / (max - min)) * 100;
  const [editing, setEditing] = useState(false);
  const [inputValue, setInputValue] = useState(String(value));

  useEffect(() => { setInputValue(String(value)); }, [value]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
  };

  const handleInputCommit = () => {
    const num = Number(inputValue);
    if (!isNaN(num)) {
      const clamped = Math.max(min, Math.min(max, num));
      onChange(clamped);
      setInputValue(String(clamped));
    } else {
      setInputValue(String(value));
    }
    setEditing(false);
  };

  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between mb-2">
        <label className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: C.textSec, fontFamily: "system-ui, sans-serif" }}>
          {disabled && <Lock className="h-3 w-3" style={{ color: C.textMuted }} />}
          {label}
          {info && <InfoButton text={info} />}
        </label>
        <div className="flex items-center gap-1.5">
          {editing && !disabled ? (
            <input
              type="number"
              value={inputValue}
              onChange={handleInputChange}
              onBlur={handleInputCommit}
              onKeyDown={(e) => { if (e.key === "Enter") handleInputCommit(); if (e.key === "Escape") { setInputValue(String(value)); setEditing(false); } }}
              className="w-20 px-2 py-0.5 text-[13px] text-right rounded border outline-none"
              style={{
                color: C.text,
                background: C.bg,
                borderColor: C.accent,
                fontFamily: "system-ui, sans-serif",
              }}
              autoFocus
              min={min}
              max={max}
              step={step}
            />
          ) : (
            <button
              onClick={() => !disabled && setEditing(true)}
              className="text-[14px] font-semibold tabular-nums px-1 py-0.5 rounded hover:bg-[var(--bg-subtle)] transition-colors"
              style={{ color: disabled ? C.textMuted : C.text, fontFamily: "system-ui, sans-serif", cursor: disabled ? "default" : "text" }}
            >
              {value}{unit && <span className="text-[11px] ml-0.5" style={{ color: C.textMuted }}>{unit}</span>}
            </button>
          )}
        </div>
      </div>
      <div className="relative">
        <input
          type="range" min={min} max={max} step={step} value={value}
          onChange={(e) => onChange(Number(e.target.value))} disabled={disabled}
          className="liquid-slider"
          style={{
            ["--fill" as string]: `${fillPct}%`,
            accentColor: color,
            background: `linear-gradient(90deg, ${color} var(--fill, 50%), ${C.border} var(--fill, 50%))`,
          } as React.CSSProperties}
        />
        {disabled && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded" style={{ color: C.textMuted, background: C.surfaceAlt }}>
              disabled
            </span>
          </div>
        )}
      </div>
      {disabledNote ? (
        <p className="mt-1.5 text-[10.5px] leading-relaxed flex items-start gap-1" style={{ color: C.textMuted, fontFamily: "system-ui, sans-serif" }}>
          <Info className="h-3 w-3 mt-0.5 shrink-0" />{disabledNote}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[10.5px]" style={{ color: C.textMuted, fontFamily: "system-ui, sans-serif" }}>{hint}</p>
      ) : null}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * SOLVER CARD — unified accent border + bg tint (no glow), animated
 * ════════════════════════════════════════════════════════════════════════════ */
interface SolverCardProps {
  id: SolverId;
  /** Primary label (plain-language for student/professor, technical for researcher). */
  label: string;
  /** Description shown under the label. */
  desc: string;
  /** Optional technical name to reveal inline when "Show technical details" is on. */
  technicalLabel?: string;
  technicalDesc?: string;
  showTechnical?: boolean;
  selected: boolean;
  onSelect: () => void;
  reducedMotion: boolean;
}

function SolverCard({ id, label, desc, technicalLabel, technicalDesc, showTechnical, selected, onSelect, reducedMotion }: SolverCardProps) {
  void id; // id unused inside card; selection handled by parent
  const cardRef = useRef<HTMLButtonElement>(null);
  const { offset, onMouseMove, onMouseLeave } = useMagneticOffset(0.2, 70);
  const [ripples, setRipples] = useState<{ x: number; y: number; id: number }[]>([]);

  const handleClick = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rid = Date.now();
    if (!reducedMotion) {
      setRipples((r) => [...r, { x: e.clientX - rect.left, y: e.clientY - rect.top, id: rid }]);
      setTimeout(() => setRipples((r) => r.filter((rp) => rp.id !== rid)), 600);
    }
    onSelect();
  };

  return (
    <button
      ref={cardRef}
      onMouseMove={(e) => onMouseMove(e, cardRef.current)}
      onMouseLeave={onMouseLeave}
      onClick={handleClick}
      style={{
        transform: reducedMotion ? undefined : `translate(${offset.x}px, ${offset.y}px)`,
        background: selected
          ? "color-mix(in srgb, var(--accent) 7%, var(--bg-subtle))"
          : "var(--bg-subtle)",
        borderColor: selected ? "var(--accent)" : "var(--border)",
        borderWidth: "2px",
        transition: reducedMotion
          ? "border-color 150ms linear, background 150ms linear"
          : "border-color 150ms cubic-bezier(0.25, 1, 0.5, 1), background 150ms ease, transform 0.3s cubic-bezier(0.25, 1, 0.5, 1)",
      }}
      className="solver-card relative w-full text-left rounded-xl border px-3.5 py-3 overflow-hidden"
      aria-pressed={selected}
    >
      {ripples.map((r) => (
        <span key={r.id} className="ripple-span" style={{ left: r.x - 10, top: r.y - 10, width: 20, height: 20 }} />
      ))}
      <div className="relative flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold truncate" style={{ color: C.text }}>{label}</div>
          {showTechnical && technicalLabel ? (
            <>
              <div className="text-[10.5px] mt-0.5" style={{ color: C.accent }}>
                {technicalLabel}
              </div>
              <div className="text-[10.5px]" style={{ color: C.textDim }}>{technicalDesc}</div>
            </>
          ) : (
            <div className="text-[11px] mt-0.5" style={{ color: C.textMuted }}>{desc}</div>
          )}
        </div>
        {selected && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 400, damping: 20 }}
            className="h-2.5 w-2.5 rounded-full shrink-0"
            style={{ background: "var(--accent)" }}
          />
        )}
      </div>
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * CV GRAPH — empty state, animated curve draw-in (stroke-dashoffset)
 * ════════════════════════════════════════════════════════════════════════════ */
function RetinaGraph({ result, loading, reducedMotion }: { result: SimulationResponse | null; loading: boolean; reducedMotion: boolean }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const particleRef = useRef<SVGCircleElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number; pot: number; cur: number } | null>(null);

  const displayPath = useMemo(() => {
    if (!result?.curveData.length) return "";
    const data = result.curveData;
    const W = 760, H = 400, PAD_L = 60, PAD_R = 30, PAD_T = 30, PAD_B = 50;
    const pots = data.map((d) => d.potential);
    const curs = data.map((d) => d.current);
    const minP = Math.min(...pots), maxP = Math.max(...pots);
    const minC = Math.min(...curs, 0), maxC = Math.max(...curs, 0);
    // REVERSED x-axis: positive potential on LEFT, negative on RIGHT (standard CV convention)
    const x = (p: number) => PAD_L + (1 - (p - minP) / (maxP - minP || 1)) * (W - PAD_L - PAD_R);
    const y = (c: number) => PAD_T + (1 - (c - minC) / (maxC - minC || 1)) * (H - PAD_T - PAD_B);
    return data.map((d, i) => `${i === 0 ? "M" : "L"} ${x(d.potential).toFixed(1)} ${y(d.current).toFixed(1)}`).join(" ");
  }, [result]);

  // Animated particle tracer along the curve (skipped when reduced motion is on)
  useEffect(() => {
    if (!displayPath || !pathRef.current || !particleRef.current || reducedMotion) return;
    const path = pathRef.current;
    const particle = particleRef.current;
    const len = path.getTotalLength();
    if (!len) return;
    let raf = 0;
    let start: number | null = null;
    const speed = 8000;
    const tick = (now: number) => {
      if (start === null) start = now;
      const t = ((now - start) % speed) / speed;
      const pt = path.getPointAtLength(t * len);
      particle.setAttribute("cx", String(pt.x));
      particle.setAttribute("cy", String(pt.y));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [displayPath, reducedMotion]);

  // Curve draw-in: stroke-dashoffset animates from full length to 0 over ~1s
  useEffect(() => {
    if (!pathRef.current || !displayPath) return;
    const path = pathRef.current;
    const len = path.getTotalLength();
    if (!len) return;
    if (reducedMotion) {
      path.style.strokeDasharray = "";
      path.style.strokeDashoffset = "";
      path.style.transition = "";
      return;
    }
    // Reset to fully hidden
    path.style.transition = "none";
    path.style.strokeDasharray = String(len);
    path.style.strokeDashoffset = String(len);
    // Force reflow so the browser commits the starting state
    void path.getBoundingClientRect();
    // Animate to fully drawn
    path.style.transition = "stroke-dashoffset 1s cubic-bezier(0.25, 1, 0.5, 1)";
    path.style.strokeDashoffset = "0";
  }, [displayPath, reducedMotion]);

  const onMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!result?.curveData.length || !svgRef.current) return;
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();
    const scaleX = 760 / rect.width;
    const mx = (e.clientX - rect.left) * scaleX;
    const W = 760, PAD_L = 60, PAD_R = 30;
    const pots = result.curveData.map((d) => d.potential);
    const minP = Math.min(...pots), maxP = Math.max(...pots);
    const targetPot = maxP - ((mx - PAD_L) / (W - PAD_L - PAD_R)) * (maxP - minP);
    let nearest = result.curveData[0];
    let minDist = Infinity;
    for (const d of result.curveData) {
      const dist = Math.abs(d.potential - targetPot);
      if (dist < minDist) { minDist = dist; nearest = d; }
    }
    const curs = result.curveData.map((d) => d.current);
    const minC = Math.min(...curs, 0), maxC = Math.max(...curs, 0);
    const H = 400, PAD_T = 30, PAD_B = 50;
    const px = PAD_L + (1 - (nearest.potential - minP) / (maxP - minP || 1)) * (W - PAD_L - PAD_R);
    const py = PAD_T + (1 - (nearest.current - minC) / (maxC - minC || 1)) * (H - PAD_T - PAD_B);
    setHover({ x: px, y: py, pot: nearest.potential, cur: nearest.current });
  };

  // Loading state — solving diffusion equations
  if (loading && !result) {
    return (
      <div className="graph-retina h-[440px] flex flex-col items-center justify-center gap-3" style={{ background: C.surface, borderRadius: 16, boxShadow: "inset 0 2px 8px rgba(0,0,0,0.3)" }}>
        <div className="flex items-end gap-1 h-10">
          {[0.4, 0.7, 1, 0.7, 0.4].map((h, i) => (
            <span
              key={i}
              className="w-1.5 rounded-full"
              style={{
                height: `${h * 100}%`,
                background: "var(--accent)",
                animation: reducedMotion ? "none" : "waveform 1.1s ease-in-out infinite",
                animationDelay: `${i * 0.12}s`,
              }}
            />
          ))}
        </div>
        <span className="text-[12px]" style={{ color: C.textMuted }}>solving diffusion equations…</span>
      </div>
    );
  }

  // Empty state — before first simulation
  if (!result) {
    return (
      <div
        className="graph-retina h-[440px] flex flex-col items-center justify-center gap-3"
        style={{ background: C.surface, borderRadius: 16, boxShadow: "inset 0 2px 8px rgba(0,0,0,0.3)" }}
      >
        <FlaskConical className="h-12 w-12" style={{ color: "var(--accent)", opacity: 0.3 }} strokeWidth={1.5} />
        <p className="text-[13px]" style={{ color: C.textSec }}>Run a simulation to see your voltammogram here</p>
      </div>
    );
  }

  // Graph dimensions
  const W = 760, H = 400, PAD_L = 60, PAD_R = 30, PAD_T = 30, PAD_B = 50;
  const pots = result.curveData.map((d) => d.potential);
  const curs = result.curveData.map((d) => d.current);
  const minP = Math.min(...pots), maxP = Math.max(...pots);
  const minC = Math.min(...curs, 0), maxC = Math.max(...curs, 0);
  const x = (p: number) => PAD_L + (1 - (p - minP) / (maxP - minP || 1)) * (W - PAD_L - PAD_R);
  const y = (c: number) => PAD_T + (1 - (c - minC) / (maxC - minC || 1)) * (H - PAD_T - PAD_B);
  const zeroY = y(0);

  // Generate numerical ticks (reversed: maxP first on left, minP on right)
  // Round tick values (1, 2, 2.5, 5 x 10^n) inside the data range.
  const niceTicks = (lo: number, hi: number, target: number) => {
    const span = hi - lo || 1;
    const raw = span / target;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((st) => span / st <= target) ?? 10 * mag;
    const out: number[] = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(Math.abs(t) < 1e-9 ? 0 : t);
    return out;
  };
  const xTicks = niceTicks(minP, maxP, 6).reverse();
  const yTicks = niceTicks(minC, maxC, 5);
  const fmtNum = (v: number) => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + "k" : Number(v.toFixed(1)).toString());

  // Find peak data for pinning
  const pd = result.peakData;
  const isCat = pd.regime === "catalytic";
  const ipcVal = pd.ipc;
  const epcVal = typeof pd.Epc === "number" ? pd.Epc : null;
  // Anodic current is negative in this sign convention; the API reports |i_pa|.
  const ipaVal = typeof pd.ipa === "number" ? -Math.abs(pd.ipa) : null;
  const epaVal = typeof pd.Epa === "number" ? pd.Epa : null;

  return (
    <div className="graph-retina h-[440px] p-3 relative overflow-hidden" style={{ background: C.surface, borderRadius: 16, boxShadow: "inset 0 2px 8px rgba(0,0,0,0.3)" }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-full block"
        onMouseMove={onMouseMove}
        onMouseLeave={() => setHover(null)}
        style={{ cursor: "crosshair" }}
      >
        <defs>
          {/* Unified accent gradient — primary curve */}
          <linearGradient id="curve-stroke" x1="0" y1="0" x2={W} y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor={C.accentSolid} />
            <stop offset="1" stopColor={C.accentSoft} />
          </linearGradient>
          <linearGradient id="curve-fill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={C.accentSolid} stopOpacity="0.15" />
            <stop offset="1" stopColor={C.accentSolid} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        <g stroke="var(--border)" strokeWidth="0.5" opacity="0.6">
          {yTicks.map((tv, i) => <line key={`gy-${i}`} x1={PAD_L} y1={y(tv)} x2={W - PAD_R} y2={y(tv)} />)}
          {xTicks.map((tv, i) => <line key={`gx-${i}`} x1={x(tv)} y1={PAD_T} x2={x(tv)} y2={H - PAD_B} />)}
        </g>

        {/* Axes */}
        <g stroke="var(--text-secondary)" strokeWidth="1" opacity="0.5">
          <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} />
          <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} />
        </g>
        <line x1={PAD_L} y1={zeroY} x2={W - PAD_R} y2={zeroY} stroke="var(--text-secondary)" strokeWidth="0.5" strokeDasharray="4 4" opacity="0.3" />

        {/* X-axis ticks + labels */}
        {xTicks.map((tv, i) => (
          <g key={`xt-${i}`}>
            <line x1={x(tv)} y1={H - PAD_B} x2={x(tv)} y2={H - PAD_B + 5} stroke="var(--text-secondary)" strokeWidth="1" opacity="0.5" />
            <text x={x(tv)} y={H - PAD_B + 18} textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontFamily="system-ui, sans-serif">{fmtNum(tv)}</text>
          </g>
        ))}
        {/* Y-axis ticks + labels */}
        {yTicks.map((tv, i) => (
          <g key={`yt-${i}`}>
            <line x1={PAD_L - 5} y1={y(tv)} x2={PAD_L} y2={y(tv)} stroke="var(--text-secondary)" strokeWidth="1" opacity="0.5" />
            <text x={PAD_L - 10} y={y(tv) + 4} textAnchor="end" fill="var(--text-secondary)" fontSize="11" fontFamily="system-ui, sans-serif">{fmtNum(tv)}</text>
          </g>
        ))}

        {/* Axis labels */}
        <text x={W / 2} y={H - 6} textAnchor="middle" fill="var(--text-primary)" fontSize="12" fontFamily="system-ui, sans-serif" fontWeight="500">E − E°′ (mV)</text>
        <text x={14} y={H / 2} textAnchor="middle" fill="var(--text-primary)" fontSize="12" fontFamily="system-ui, sans-serif" fontWeight="500" transform={`rotate(-90 14 ${H / 2})`}>Current (µA)</text>

        {/* Fill under curve */}
        {displayPath && <path d={`${displayPath} L ${x(maxP).toFixed(1)} ${zeroY} L ${x(minP).toFixed(1)} ${zeroY} Z`} fill="url(#curve-fill)" />}

        {/* Primary curve — accent color, animated draw-in */}
        <path
          ref={pathRef}
          d={displayPath}
          fill="none"
          stroke="url(#curve-stroke)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ filter: "drop-shadow(0 0 4px rgba(59, 130, 246, 0.4))" }}
        />

        {/* Particle tracer (hidden when reduced motion) */}
        {!reducedMotion && (
          <circle ref={particleRef} r="4" fill={C.accentSolid} style={{ filter: "drop-shadow(0 0 6px #3B82F6) drop-shadow(0 0 12px #3B82F6)" }} />
        )}

        {/* Pinned peak annotations — cathodic (accent), anodic (softer accent) */}
        {epcVal != null && ipcVal != null && !isCat && (
          <g>
            <line x1={x(epcVal)} y1={y(ipcVal)} x2={x(epcVal)} y2={H - PAD_B} stroke={C.accentSolid} strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
            <circle cx={x(epcVal)} cy={y(ipcVal)} r="6" fill="none" stroke={C.accentSolid} strokeWidth="2" />
            <circle cx={x(epcVal)} cy={y(ipcVal)} r="3" fill={C.accentSolid} />
            <rect x={x(epcVal) + 8} y={y(ipcVal) - 26} width="130" height="36" rx="4" fill="rgba(59, 130, 246, 0.12)" stroke={C.accentSolid} strokeWidth="0.5" />
            <text x={x(epcVal) + 14} y={y(ipcVal) - 10} fill={C.accentSolid} fontSize="11" fontFamily="system-ui, sans-serif" fontWeight="600">E_pc: {epcVal} mV</text>
            <text x={x(epcVal) + 14} y={y(ipcVal) + 4} fill={C.accentSolid} fontSize="11" fontFamily="system-ui, sans-serif" fontWeight="600">I_pc: {ipcVal} µA</text>
          </g>
        )}
        {epaVal != null && ipaVal != null && !isCat && (
          <g>
            <line x1={x(epaVal)} y1={y(ipaVal)} x2={x(epaVal)} y2={H - PAD_B} stroke={C.accentSoft} strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
            <circle cx={x(epaVal)} cy={y(ipaVal)} r="6" fill="none" stroke={C.accentSoft} strokeWidth="2" />
            <circle cx={x(epaVal)} cy={y(ipaVal)} r="3" fill={C.accentSoft} />
            <rect x={x(epaVal) + 8} y={y(ipaVal) - 46} width="130" height="36" rx="4" fill="rgba(96, 165, 250, 0.12)" stroke={C.accentSoft} strokeWidth="0.5" />
            <text x={x(epaVal) + 14} y={y(ipaVal) - 30} fill={C.accentSoft} fontSize="11" fontFamily="system-ui, sans-serif" fontWeight="600">E_pa: {epaVal} mV</text>
            <text x={x(epaVal) + 14} y={y(ipaVal) - 16} fill={C.accentSoft} fontSize="11" fontFamily="system-ui, sans-serif" fontWeight="600">I_pa: {Math.abs(ipaVal)} µA</text>
          </g>
        )}
        {/* Catalytic plateau pin */}
        {isCat && ipcVal != null && (
          <g>
            <line x1={x(0)} y1={y(ipcVal)} x2={x(0)} y2={H - PAD_B} stroke={C.warning} strokeWidth="1" strokeDasharray="3 3" opacity="0.5" />
            <rect x={x(0) + 8} y={y(ipcVal) - 22} width="140" height="20" rx="4" fill="rgba(245, 158, 11, 0.12)" stroke={C.warning} strokeWidth="0.5" />
            <text x={x(0) + 14} y={y(ipcVal) - 6} fill={C.warning} fontSize="11" fontFamily="system-ui, sans-serif" fontWeight="600">Plateau: {ipcVal} µA</text>
          </g>
        )}

        {/* Hover crosshair */}
        {hover && (
          <g>
            <line x1={hover.x} y1={PAD_T} x2={hover.x} y2={H - PAD_B} stroke="rgba(59, 130, 246, 0.4)" strokeWidth="1" strokeDasharray="3 3" />
            <line x1={PAD_L} y1={hover.y} x2={W - PAD_R} y2={hover.y} stroke="rgba(59, 130, 246, 0.4)" strokeWidth="1" strokeDasharray="3 3" />
            <circle cx={hover.x} cy={hover.y} r="5" fill={C.accentSolid} stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>

      {/* Floating tooltip */}
      {hover && (
        <div
          className="crosshair-tooltip absolute pointer-events-none z-10"
          style={{
            left: `${(hover.x / W) * 100}%`,
            top: `${(hover.y / H) * 100}%`,
            transform: "translate(-50%, calc(-100% - 14px))",
            background: "var(--bg-subtle)",
            border: "1px solid var(--accent)",
            borderRadius: 8,
            padding: "8px 12px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
            minWidth: 120,
          }}
        >
          <div className="text-[11px]" style={{ color: C.textMuted, fontFamily: "system-ui, sans-serif" }}>Potential</div>
          <div className="text-[14px] font-semibold" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>{hover.pot.toFixed(1)} mV</div>
          <div className="text-[11px] mt-1" style={{ color: C.textMuted, fontFamily: "system-ui, sans-serif" }}>Current</div>
          <div className="text-[14px] font-semibold" style={{ color: C.accent, fontFamily: "system-ui, sans-serif" }}>{hover.cur.toFixed(2)} µA</div>
        </div>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * ACCORDION ITEM — smooth height expand/collapse (~250ms), chevron rotates
 * ════════════════════════════════════════════════════════════════════════════ */
function AccordionItem({ title, icon, children, defaultOpen = false, reducedMotion }: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  reducedMotion: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.border}` }}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
        aria-expanded={open}
      >
        <span style={{ color: "var(--accent)" }}>{icon}</span>
        <span className="text-[13px] font-semibold flex-1" style={{ color: C.text }}>{title}</span>
        <motion.div
          animate={{ rotate: open ? 0 : -90 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.25, ease: "easeInOut" }}
        >
          <ChevronDown className="h-4 w-4" style={{ color: C.textMuted }} />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.25, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="p-4 pt-0">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * SCRAMBLE VALUE + PARAM ROW + STAT
 * ════════════════════════════════════════════════════════════════════════════ */
function ScrambleValue({ value, active, suffix, color }: { value: number | null | undefined; active: boolean; suffix?: string; color?: string }) {
  const display = useScramble(value, active);
  return <span className="tabular-nums" style={{ color: color || C.text }}>{display}{suffix}</span>;
}

/* ══ InfoButton — clickable info icon with tooltip ═══════════════════════════ */
function InfoButton({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
        onBlur={() => setOpen(false)}
        className="inline-flex items-center justify-center rounded-full transition-colors hover:bg-[var(--bg-subtle)]"
        style={{ width: 16, height: 16 }}
        aria-label="More info"
      >
        <Info className="h-3 w-3" style={{ color: C.textMuted }} />
      </button>
      {open && (
        <span
          className="absolute top-full left-0 mt-1 z-20 rounded-lg px-3 py-2 text-[11px] leading-relaxed"
          style={{
            background: C.bg,
            border: `1px solid ${C.border}`,
            color: C.text,
            fontFamily: "system-ui, sans-serif",
            minWidth: 200,
            maxWidth: 280,
            boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
          }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {text}
        </span>
      )}
    </span>
  );
}

/* ══ Labeled row with optional info icon ══════════════════════════════════ */
function ParamRow({ label, value, color, muted, info }: { label: string; value: React.ReactNode; color?: string; muted?: boolean; info?: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-[12px] flex items-center gap-1" style={{ color: muted ? C.textMuted : C.textSec }}>
        {label}
        {info && <InfoButton text={info} />}
      </dt>
      <dd className="text-[12.5px] font-semibold text-right" style={{ color: color || (muted ? C.textMuted : C.text) }}>{value}</dd>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: React.ReactNode; color: string }) {
  return (
    <div className="px-3 py-2.5">
      <div className="text-[9.5px] font-semibold uppercase tracking-wider" style={{ color: C.textMuted }}><UnitText text={label} /></div>
      <div className="text-[13px] font-semibold tabular-nums mt-0.5" style={{ color }}>{value}</div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * RUN BUTTON — accent fill, "Running…" loading state, disabled while in flight
 * ════════════════════════════════════════════════════════════════════════════ */
function RunButton({ onClick, loading, reducedMotion }: { onClick: () => void; loading: boolean; reducedMotion: boolean }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!loading) {
      const t1 = setTimeout(() => setDone(true), 0);
      const t2 = setTimeout(() => setDone(false), 1200);
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }
  }, [loading]);
  const stage: "idle" | "loading" | "done" = loading ? "loading" : done ? "done" : "idle";
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="relative inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[14px] font-semibold transition-all overflow-hidden disabled:cursor-not-allowed"
      style={{
        background: stage === "done" ? C.success : "var(--accent)",
        color: stage === "done" ? "#fff" : "var(--accent-contrast)",
        boxShadow: stage === "loading"
          ? "0 4px 12px color-mix(in srgb, var(--accent) 15%, transparent)"
          : "0 4px 12px color-mix(in srgb, var(--accent) 25%, transparent)",
        opacity: stage === "loading" ? 0.85 : 1,
      }}
    >
      <AnimatePresence mode="wait">
        {stage === "loading" ? (
          <motion.span
            key="l"
            initial={reducedMotion ? false : { opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, scale: 0.8 }}
            className="inline-flex items-center gap-2"
          >
            <Loader2 className="h-4 w-4 animate-spin" /> Running…
          </motion.span>
        ) : stage === "done" ? (
          <motion.span
            key="d"
            initial={reducedMotion ? false : { scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 400, damping: 15 }}
            className="inline-flex items-center gap-2"
          >
            <Check className="h-4 w-4" /> Done
          </motion.span>
        ) : (
          <motion.span
            key="i"
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            className="inline-flex items-center gap-2"
          >
            <Play className="h-4 w-4 fill-current" /> Run Simulation
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * PEAK ANALYSIS + VALIDATION BLOCKS (preserved logic, accent-unified colors)
 * ════════════════════════════════════════════════════════════════════════════ */
function PeakAnalysisBlock({ result, scrambling }: { result: SimulationResponse; scrambling: boolean }) {
  const p = result.peakData;
  const isFowa = p.regime === "catalytic";
  if (isFowa) return (
    <div className="space-y-2.5">
      <div className="rounded-lg px-3 py-2 flex items-start gap-2" style={{ background: `${C.warning}12`, border: `1px solid ${C.warning}25` }}>
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: C.warning }} />
        <p className="text-[10.5px] leading-relaxed" style={{ color: C.warning }}>
          No return peak — fully catalytic plateau regime (lambda &gt; 0.5). The forward wave plateaus before the scan reverses, so E_pa/deltaEp are boundary artifacts.
        </p>
      </div>
      <ParamRow label="Plateau current (I_pc)" info="The steady-state catalytic current reached when the reaction rate is limited by the catalytic turnover, not by diffusion." value={<ScrambleValue value={p.ipc} active={scrambling} suffix=" µA" />} color={C.warning} />
      <ParamRow label="E_pc" info="Cathodic peak potential — the voltage at which the reduction current is maximum." value="N/A — plateau" muted />
      <ParamRow label="E_pa" info="Anodic peak potential — the voltage at which the oxidation current is maximum on the reverse scan." value="N/A — plateau" muted />
      <ParamRow label="ΔE_p" info="Peak separation — voltage difference between anodic and cathodic peaks. 59 mV indicates a reversible 1-electron transfer." value="N/A" muted />
      <ParamRow label="I_pa / I_pc" info="Peak current ratio — 1.0 indicates a reversible reaction with no chemical follow-up. Less than 1 suggests product consumption (EC mechanism)." value="N/A" muted />
    </div>
  );
  return (
    <div className="space-y-2.5">
      <ParamRow label="E_pc" info="Cathodic peak potential — the voltage at maximum reduction current." value={<ScrambleValue value={p.Epc as number} active={scrambling} suffix=" mV" />} color="var(--accent)" />
      <ParamRow label="I_pc" info="Cathodic peak current — maximum current during the forward (reduction) scan." value={<ScrambleValue value={p.ipc} active={scrambling} suffix=" µA" />} color="var(--accent)" />
      <ParamRow label="E_pa" info="Anodic peak potential — the voltage at maximum oxidation current on the reverse scan." value={<ScrambleValue value={p.Epa as number} active={scrambling} suffix=" mV" />} color={C.accentSoft} />
      <ParamRow label="I_pa" info="Anodic peak current — maximum current during the reverse (oxidation) scan." value={p.ipa != null ? <ScrambleValue value={p.ipa} active={scrambling} suffix=" µA" /> : "-"} color={C.accentSoft} />
      <ParamRow label="ΔE_p" info="Peak separation — voltage difference between anodic and cathodic peaks. For a reversible 1-electron process at 25°C, ΔE_p = 59 mV." value={<ScrambleValue value={p.deltaEp as number} active={scrambling} suffix=" mV" />} />
      <ParamRow label="I_pa / I_pc" info="Peak current ratio — 1.0 indicates reversible (no product consumption). <1 suggests EC mechanism (product consumed by chemical reaction)." value={String(p.ipRatio)} />
      <div className="mt-1 pt-2 border-t" style={{ borderColor: C.border }}>
        <p className="text-[10px] leading-relaxed flex items-start gap-1" style={{ color: C.textMuted }}>
          <HelpCircle className="h-3 w-3 mt-0.5 shrink-0" />
          I_pa and I_pc are measured from the zero-current axis. The ratio I_pa/I_pc uses Nicholson&apos;s (1966) correction for the decaying cathodic baseline, so it is close to 1 for a reversible couple.
        </p>
      </div>
    </div>
  );
}

function ValidationBlock({ validation, scrambling }: { validation: Validation; scrambling: boolean }) {
  if (validation.mode === "fowa") {
    const dev = validation.deviation;
    const isGood = dev != null && dev < 30;
    const devColor = dev == null ? C.textMuted : dev < 10 ? C.success : dev < 30 ? C.warning : C.danger;
    return (
      <div className="space-y-3">
        <div className="rounded-lg px-3 py-2" style={{ background: `${C.purple}12`, border: `1px solid ${C.purple}25` }}>
          <p className="text-[10.5px] leading-relaxed" style={{ color: C.purple }}>
            Forward wave doesn&apos;t return to baseline — switched to <strong>FOWA</strong> (Foot of the Wave Analysis). Lambda is extracted from the sigmoid fit and compared to the input.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg p-3" style={{ border: `1px solid ${C.border}`, background: C.surfaceAlt }}>
            <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: C.textMuted }}>Lambda Input</div>
            <div className="mt-1 text-[17px] font-semibold tabular-nums" style={{ color: C.text }}>
              <ScrambleValue value={validation.lambda_input} active={scrambling} />
            </div>
          </div>
          <div
            className={cn("rounded-lg border p-3", isGood ? "glow-mint" : "glow-amber")}
            style={{ borderColor: isGood ? `${C.success}30` : `${C.warning}30`, background: isGood ? `${C.success}08` : `${C.warning}08` }}
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: isGood ? C.success : C.warning }}>Lambda Extracted <span className="normal-case">(FOWA)</span></div>
            <div className="mt-1 text-[17px] font-semibold tabular-nums" style={{ color: isGood ? C.success : C.warning }}>
              <ScrambleValue value={validation.lambda_fowa} active={scrambling} />
            </div>
          </div>
        </div>
        <ParamRow label="psi_cat (plateau)" info="Dimensionless plateau current — equals √λ for catalytic systems. Used to extract the catalytic rate constant via FOWA." value={<ScrambleValue value={validation.psi_cat} active={scrambling} />} />
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[12px]" style={{ color: C.textSec }}>Deviation</dt>
          <dd className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: devColor, boxShadow: `0 0 8px ${devColor}` }} />
            <ScrambleValue value={dev} active={scrambling} suffix="%" color={devColor} />
          </dd>
        </div>
      </div>
    );
  }
  const dev = validation.deviation;
  const devColor = dev < 10 ? C.success : dev < 30 ? C.warning : C.danger;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg p-3" style={{ border: `1px solid ${C.border}`, background: C.surfaceAlt }}>
          <div className="text-[10px] font-semibold tracking-wider" style={{ color: C.textMuted }}>Predicted I_pa</div>
          <div className="mt-1 text-[15px] font-semibold tabular-nums" style={{ color: C.text }}>
            <ScrambleValue value={validation.predicted_ipa} active={scrambling} suffix=" uA" />
          </div>
        </div>
        <div className={cn("rounded-lg border p-3", dev < 10 ? "glow-mint" : dev < 30 ? "glow-amber" : "")} style={{ borderColor: `${devColor}30`, background: `${devColor}08` }}>
          <div className="text-[10px] font-semibold tracking-wider" style={{ color: devColor }}>Measured I_pa</div>
          <div className="mt-1 text-[15px] font-semibold tabular-nums" style={{ color: devColor }}>
            <ScrambleValue value={validation.measured_ipa} active={scrambling} suffix=" uA" />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <dt className="text-[12px]" style={{ color: C.textSec }}>Deviation</dt>
        <dd className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: devColor, boxShadow: `0 0 8px ${devColor}` }} />
          <ScrambleValue value={dev} active={scrambling} suffix="%" color={devColor} />
        </dd>
      </div>
      <p className="text-[10px] leading-relaxed pt-1" style={{ color: C.textMuted }}>
        Randles-Sevcik predicted vs measured peak current. Green &lt;10%, amber 10-30%, red &gt;30%.
      </p>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAIN SIMULATION STUDIO — role-aware progressive disclosure
 * ════════════════════════════════════════════════════════════════════════════ */
export function SimulationStudio() {
  const role = useElectrosimStore((s) => s.role) || "researcher";
  const { simRequest, setSimRequest, simResult, setSimResult, simLoading, setSimLoading, simError, setSimError } = useElectrosimStore();
  const [scrambling, setScrambling] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  // Student/Professor see plain-language solver names; Researcher sees technical.
  const simplified = role !== "researcher";

  const run = useCallback(async () => {
    setSimLoading(true);
    setSimError(null);
    setScrambling(true);
    try {
      const res = await runSimulation(simRequest);
      setSimResult(res);
    } catch (e) {
      setSimError(e instanceof Error ? e.message : String(e));
    } finally {
      setSimLoading(false);
      setTimeout(() => setScrambling(false), 600);
    }
  }, [simRequest, setSimResult, setSimLoading, setSimError]);

  // Auto-run once on mount so the first view isn't empty
  useEffect(() => {
    if (!simResult && !simLoading) run();
  }, []);

  const validation = simResult?.validation;
  const isFowa = validation?.mode === "fowa";
  const perfColor = simResult
    ? (simResult.performance.computeTime < 10 ? C.success : simResult.performance.computeTime < 50 ? C.warning : C.danger)
    : C.textMuted;

  const exportPNG = () => {
    const svg = document.querySelector(".graph-retina svg") as SVGElement;
    if (!svg) return;
    logReport("Simulation Studio figure (PNG)");
    const clone = svg.cloneNode(true) as SVGElement;
    const bgRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    bgRect.setAttribute("x", "0");
    bgRect.setAttribute("y", "0");
    bgRect.setAttribute("width", "760");
    bgRect.setAttribute("height", "400");
    bgRect.setAttribute("fill", themeBackground(svg));
    clone.insertBefore(bgRect, clone.firstChild);
    const svgData = resolveCssVars(new XMLSerializer().serializeToString(clone), svg);
    const canvas = document.createElement("canvas");
    canvas.width = 1520;
    canvas.height = 800;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = themeBackground(svg);
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `electrosim_cv_kcat${simResult?.kineticParams.kcat}_${simResult?.performance.solver}.png`;
      a.click();
    };
    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
  };

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8" style={{ background: C.bg, color: C.text }}>
      <div className="max-w-[1600px] mx-auto">
        {/* Header */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <div
              className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider mb-3"
              style={{ border: `1px solid ${C.border}`, background: C.surface, color: "var(--accent)" }}
            >
              <Activity className="h-3.5 w-3.5" /> Lab Console
            </div>
            <h1
              className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight"
              style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}
            >
              Simulation Studio
            </h1>
            <p className="mt-1 text-[14px]" style={{ color: C.textSec }}>
              Run EC&apos; cyclic voltammetry simulations. The validator auto-switches between Randles-Sevcik (reversible) and FOWA self-consistency (catalytic).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <RunButton onClick={run} loading={simLoading} reducedMotion={reducedMotion} />
            {simResult && (
              <button
                onClick={exportPNG}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-[13px] font-semibold transition-all hover:border-[var(--accent)]"
                style={{ border: `1px solid ${C.border}`, background: C.surface, color: C.textSec }}
              >
                <Download className="h-4 w-4" /> Export PNG
              </button>
            )}
          </div>
        </div>

        {/* Layout: primary (graph + params) | secondary (accordion analytics) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT: scan params + solver */}
          <div className="lg:col-span-3 space-y-5">
            {/* Scan Parameters — always visible */}
            <div className="rounded-2xl overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.border}` }}>
              <div className="flex items-center gap-2 px-4 sm:px-5 py-3" style={{ borderBottom: `1px solid ${C.border}` }}>
                <span style={{ color: "var(--accent)" }}><Gauge className="h-4 w-4" /></span>
                <h3 className="text-[13.5px] font-semibold" style={{ color: C.text }}>Scan Parameters</h3>
              </div>
              <div className="p-4 sm:p-5">
                <LiquidSlider label="Scan Rate" unit="mV/s" value={simRequest.scanRate} min={10} max={1000} step={10} onChange={(v) => setSimRequest({ scanRate: v })} hint="Potential sweep speed" color="var(--accent)" info="The speed at which the electrode potential changes during the experiment. Faster scan rates probe shorter timescales — use high rates for reversible systems and low rates for catalytic systems." />
                <LiquidSlider label="k_cat" unit="s⁻¹" value={simRequest.kcat} min={0} max={500} step={1} onChange={(v) => setSimRequest({ kcat: v })} hint="Catalytic rate constant" color="var(--accent)" info="The rate constant of the chemical step that regenerates the starting material. Set to 0 for a pure reversible (no catalysis) experiment. Higher values produce sigmoidal catalytic waves." />
                {/* Transfer Coefficient — static readout (NOT a slider). Locked at 0.50
                    because quasi-reversible kinetics aren't yet supported. */}
                <div className="py-2.5">
                  <div className="flex items-center justify-between">
                    <label
                      className="flex items-center gap-1.5 text-[12.5px] font-medium"
                      style={{ color: C.textSec }}
                    >
                      <Lock className="h-3 w-3" style={{ color: C.textMuted }} />
                      Transfer Coefficient (α)
                    </label>
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[14px] font-semibold tabular-nums"
                        style={{ color: C.textMuted }}
                      >
                        0.50
                      </span>
                      <span
                        className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded"
                        style={{ color: C.textMuted, background: C.surfaceAlt, border: `1px solid ${C.border}` }}
                      >
                        Coming in v0.2
                      </span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed" style={{ color: C.textMuted }}>
                    Fixed at 0.50 — assumes reversible (Nernstian) electron transfer.
                  </p>
                </div>
              </div>
            </div>

            {/* Solver — role-aware labels + "Show technical details" toggle */}
            <div className="rounded-2xl overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.border}` }}>
              <div className="flex items-center gap-2 px-4 sm:px-5 py-3" style={{ borderBottom: `1px solid ${C.border}` }}>
                <span style={{ color: "var(--accent)" }}><Cpu className="h-4 w-4" /></span>
                <h3 className="text-[13.5px] font-semibold flex-1" style={{ color: C.text }}>Solver</h3>
              </div>
              <div className="p-4 space-y-2">
                {SOLVER_ORDER.map((id) => {
                  const plain = SOLVER_PLAIN[id];
                  const tech = SOLVER_TECHNICAL[id];
                  return (
                    <SolverCard
                      key={id}
                      id={id}
                      label={simplified ? plain.label : tech.label}
                      desc={simplified ? plain.desc : tech.desc}
                      technicalLabel={simplified ? tech.label : undefined}
                      technicalDesc={simplified ? tech.desc : undefined}
                      showTechnical={simplified && showTechnical}
                      selected={simRequest.solver === id}
                      onSelect={() => setSimRequest({ solver: id })}
                      reducedMotion={reducedMotion}
                    />
                  );
                })}
                {simplified && (
                  <button
                    onClick={() => setShowTechnical((v) => !v)}
                    className="mt-1 w-full text-center text-[11px] font-medium transition-colors hover:opacity-80"
                    style={{ color: "var(--accent)" }}
                  >
                    {showTechnical ? "Hide technical details" : "Show technical details"}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* CENTER: CV graph */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.border}` }}>
              <div className="flex items-center gap-2 px-4 sm:px-5 py-3" style={{ borderBottom: `1px solid ${C.border}` }}>
                <span style={{ color: "var(--accent)" }}><Activity className="h-4 w-4" /></span>
                <h3 className="text-[13.5px] font-semibold" style={{ color: C.text }}>Cyclic Voltammogram</h3>
              </div>
              <RetinaGraph result={simResult} loading={simLoading} reducedMotion={reducedMotion} />
              {simResult && (
                <div className="grid grid-cols-3 divide-x" style={{ borderTop: `1px solid ${C.border}`, borderColor: C.border }}>
                  <Stat label="lambda (dimensionless)" value={<ScrambleValue value={simResult.lambda} active={scrambling} />} color="var(--accent)" />
                  <Stat label="psi peak" value={<ScrambleValue value={simResult.psiPeak} active={scrambling} />} color={C.accentSoft} />
                  <Stat label="Regime" value={simResult.regime === "catalytic" ? "Catalytic" : "Reversible"} color={simResult.regime === "catalytic" ? C.warning : C.success} />
                </div>
              )}
            </div>
            {simError && (
              <div className="mt-4 rounded-xl p-4 flex items-start gap-3" style={{ border: `1px solid ${C.danger}30`, background: `${C.danger}08` }}>
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" style={{ color: C.danger }} />
                <div>
                  <div className="text-[13px] font-semibold" style={{ color: C.danger }}>Simulation failed</div>
                  <div className="text-[12px] mt-0.5" style={{ color: C.textSec }}>{simError}</div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Analytics — progressive disclosure accordion */}
          <div className="lg:col-span-3 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider mb-1 flex items-center gap-1.5" style={{ color: C.textMuted }}>
              <ChevronRight className="h-3 w-3" /> Analytics (tap to expand)
            </div>
            {simResult ? (
              <>
                <AccordionItem title="Peak Analysis" icon={<TrendingUp className="h-4 w-4" />} defaultOpen reducedMotion={reducedMotion}>
                  <PeakAnalysisBlock result={simResult} scrambling={scrambling} />
                </AccordionItem>
                <AccordionItem
                  title={isFowa ? "Validation (FOWA)" : "Validation (Randles-Sevcik)"}
                  icon={<FlaskConical className="h-4 w-4" />}
                  defaultOpen={!simplified}
                  reducedMotion={reducedMotion}
                >
                  <ValidationBlock validation={validation!} scrambling={scrambling} />
                </AccordionItem>
                <AccordionItem title="Kinetic Parameters" icon={<Zap className="h-4 w-4" />} reducedMotion={reducedMotion}>
                  <dl className="space-y-2">
                    <ParamRow label="k_cat" info="Catalytic rate constant — the speed of the chemical step that regenerates the starting material. Higher values mean faster catalysis." value={<ScrambleValue value={simResult.kineticParams.kcat} active={scrambling} suffix=" s⁻¹" />} />
                    <ParamRow label="α" info="Transfer coefficient — describes the symmetry of the energy barrier. 0.5 is symmetric. Currently fixed at 0.50 (quasi-reversible kinetics coming in v0.2)." value={simResult.kineticParams.alpha.toFixed(2)} muted />
                    <ParamRow label="k₀" info="Standard rate constant — the intrinsic speed of electron transfer. The simulator assumes Nernstian (very fast) electron transfer, so k₀ is not a finite input here." value="Nernstian (fast)" muted />
                    <ParamRow label="D" info="Diffusion coefficient used in the simulation (1 mM, 1 cm² electrode). The Randles–Ševčík check under Validation compares the simulated peak with the value it predicts." value={`${simResult.kineticParams.D.toExponential(2)} cm²/s`} />
                  </dl>
                </AccordionItem>
                <AccordionItem title="Solver Performance" icon={<Clock className="h-4 w-4" />} defaultOpen={false} reducedMotion={reducedMotion}>
                  <dl className="space-y-2">
                    <ParamRow label="Solver" info="The numerical method used to solve the diffusion-reaction equations." value={String(simResult.performance.solver)} />
                    <ParamRow label="Convergence" info="How close the numerical solution is to the exact answer. Higher is better." value={<ScrambleValue value={simResult.performance.convergence} active={scrambling} suffix="%" />} />
                    <ParamRow label="Iterations" info="Number of computational steps the solver took." value={<ScrambleValue value={simResult.performance.iterations} active={scrambling} />} />
                    <div className="flex items-center justify-between gap-2 slide-in-right">
                      <dt className="text-[12px]" style={{ color: C.textSec }}>Compute time</dt>
                      <dd className="text-[12.5px] font-semibold tabular-nums" style={{ color: perfColor }}>
                        <ScrambleValue value={simResult.performance.computeTime} active={scrambling} suffix=" ms" color={perfColor} />
                      </dd>
                    </div>
                  </dl>
                </AccordionItem>
              </>
            ) : (
              <div className="rounded-xl p-5 text-center" style={{ background: C.surface, border: `1px solid ${C.border}` }}>
                <p className="text-[12px]" style={{ color: C.textMuted }}>Run a simulation to see analytics.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
