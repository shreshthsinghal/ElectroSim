"use client";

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
  LayoutDashboard,
  Sparkles,
  Trophy,
  ArrowLeft,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";
import { runSimulation } from "@/lib/api";
import type { SimulationResponse, SolverId, Validation } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";

const EASE = [0.25, 1, 0.5, 1] as const;

const SOLVERS: { id: SolverId; label: string; desc: string }[] = [
  { id: "bdf", label: "FIRM (BDF)", desc: "Non-uniform sinh grid · 50 nodes" },
  { id: "newton", label: "Crank-Nicolson", desc: "Implicit · 200 nodes" },
  { id: "rk4", label: "EFD (RK4)", desc: "Explicit · 200 nodes" },
  { id: "adam", label: "FIRM (Adam)", desc: "Non-uniform · gamma=4" },
];

/* ════════════════════════════════════════════════════════════════════════════
 * HOOKS
 * ════════════════════════════════════════════════════════════════════════════ */

// Rolling-ticker number: bounces when the value changes.
// Uses key-based remount (TickerNumber) to replay the CSS animation — no
// setState-in-effect needed.
function TickerNumber({ value, suffix, color, disabled }: { value: number | string; suffix?: string; color?: string; disabled?: boolean }) {
  return (
    <span
      key={String(value)}
      className="scramble-text text-[14px] font-semibold tabular-nums ticker-bounce"
      style={{ color: disabled ? "#94A3B8" : color || "#0F172A" }}
    >
      {value}
      {suffix && <span className="text-[10px] text-[#94A3B8] font-sans font-normal ml-1">{suffix}</span>}
    </span>
  );
}

// Number scramble: shows random digits for 0.5s before locking to the real value
function useScramble(value: number | null | undefined, active: boolean, duration = 500) {
  const [display, setDisplay] = useState<string>(value != null ? String(value) : "—");
  const prevRef = useRef<number | null | undefined>(value);
  useEffect(() => {
    if (value === prevRef.current) return;
    prevRef.current = value;
    if (!active || value == null) {
      setDisplay(value != null ? String(value) : "—");
      return;
    }
    const target = String(value);
    const chars = "0123456789.";
    let frame = 0;
    const totalFrames = Math.floor(duration / 30);
    const interval = setInterval(() => {
      frame++;
      if (frame >= totalFrames) {
        setDisplay(target);
        clearInterval(interval);
        return;
      }
      // gradually reveal more real chars
      const revealCount = Math.floor((frame / totalFrames) * target.length);
      let scrambled = "";
      for (let i = 0; i < target.length; i++) {
        scrambled += i < revealCount ? target[i] : chars[Math.floor(Math.random() * chars.length)];
      }
      setDisplay(scrambled);
    }, 30);
    return () => clearInterval(interval);
  }, [value, active, duration]);
  return display;
}

// Magnetic pull — inlined into components to avoid ref-access-during-render
// lint errors. Returns handlers + transform style; the component owns the ref.
function useMagneticOffset(strength = 0.3, threshold = 80) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const onMouseMove = useCallback(
    (e: React.MouseEvent, el: HTMLElement | null) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < threshold) setOffset({ x: dx * strength, y: dy * strength });
      else setOffset({ x: 0, y: 0 });
    },
    [strength, threshold]
  );
  const onMouseLeave = useCallback(() => setOffset({ x: 0, y: 0 }), []);
  return { offset, onMouseMove, onMouseLeave };
}

/* ════════════════════════════════════════════════════════════════════════════
 * LIQUID SLIDER — bulges on drag, fluid fill, rolling ticker number
 * ════════════════════════════════════════════════════════════════════════════ */
function LiquidSlider({
  label,
  unit,
  value,
  min,
  max,
  step,
  onChange,
  hint,
  color = "#06B6D4",
  disabled,
  disabledNote,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  hint?: string;
  color?: string;
  disabled?: boolean;
  disabledNote?: string;
}) {
  const fillPct = ((value - min) / (max - min)) * 100;

  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between mb-2">
        <label className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#475569]">
          {disabled && <Lock className="h-3 w-3 text-[#94A3B8]" />}
          {label}
        </label>
        <TickerNumber value={value} suffix={unit} color="#0F172A" disabled={disabled} />
      </div>
      <div className="relative">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          disabled={disabled}
          className={cn("liquid-slider", disabled && "opacity-50 cursor-not-allowed")}
          style={{ ["--fill" as string]: `${fillPct}%`, accentColor: color }}
        />
        {disabled && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-[9px] font-semibold uppercase tracking-wider text-[#94A3B8] bg-white/80 px-1.5 py-0.5 rounded">disabled</span>
          </div>
        )}
      </div>
      {disabledNote ? (
        <p className="mt-1.5 text-[10.5px] leading-relaxed text-[#94A3B8] flex items-start gap-1">
          <Info className="h-3 w-3 mt-0.5 shrink-0" />
          {disabledNote}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[10.5px] text-[#94A3B8]">{hint}</p>
      ) : null}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAGNETIC SOLVER CARD — pulls toward cursor, ripple on click, border draw
 * ════════════════════════════════════════════════════════════════════════════ */
function SolverCard({
  solver,
  selected,
  onSelect,
}: {
  solver: { id: SolverId; label: string; desc: string };
  selected: boolean;
  onSelect: () => void;
}) {
  const cardRef = useRef<HTMLButtonElement>(null);
  const { offset, onMouseMove, onMouseLeave } = useMagneticOffset(0.25, 70);
  const [ripples, setRipples] = useState<{ x: number; y: number; id: number }[]>([]);

  const handleClick = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const id = Date.now();
    setRipples((r) => [...r, { x, y, id }]);
    setTimeout(() => setRipples((r) => r.filter((rp) => rp.id !== id)), 600);
    onSelect();
  };

  return (
    <button
      ref={cardRef}
      onMouseMove={(e) => onMouseMove(e, cardRef.current)}
      onMouseLeave={onMouseLeave}
      onClick={handleClick}
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      className={cn(
        "solver-card relative w-full text-left rounded-xl border px-3.5 py-3 overflow-hidden bg-white",
        selected ? "solver-card-selected" : "border-[#E2E8F0] hover:border-[#06B6D4]/40 hover:shadow-md"
      )}
    >
      {/* Ripple effects */}
      {ripples.map((r) => (
        <span
          key={r.id}
          className="ripple-span"
          style={{ left: r.x - 10, top: r.y - 10, width: 20, height: 20 }}
        />
      ))}
      {/* SVG border-draw animation when selected */}
      {selected && (
        <svg className="absolute inset-0 pointer-events-none" width="100%" height="100%" preserveAspectRatio="none">
          <rect
            x="1"
            y="1"
            width="calc(100% - 2px)"
            height="calc(100% - 2px)"
            rx="11"
            fill="none"
            stroke="#06B6D4"
            strokeWidth="2"
            strokeDasharray="400"
            strokeDashoffset="0"
            style={{ animation: "draw-line 0.5s cubic-bezier(0.25,1,0.5,1) forwards" }}
          />
        </svg>
      )}
      <div className="relative flex items-center justify-between">
        <div>
          <div className="text-[13px] font-semibold text-[#0F172A]">{solver.label}</div>
          <div className="text-[11px] text-[#94A3B8] scramble-text mt-0.5">{solver.desc}</div>
        </div>
        {selected && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 20 }}
            className="h-2.5 w-2.5 rounded-full bg-[#06B6D4] shrink-0"
            style={{ boxShadow: "0 0 8px #06B6D4" }}
          />
        )}
      </div>
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * DARK RETINA GRAPH — custom SVG with curve morphing + particle tracer + crosshair
 * ════════════════════════════════════════════════════════════════════════════ */
function RetinaGraph({ result, loading }: { result: SimulationResponse | null; loading: boolean }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const particleRef = useRef<SVGCircleElement>(null);
  const [hover, setHover] = useState<{ x: number; y: number; pot: number; cur: number } | null>(null);

  // Build the SVG path from curveData (memoized — recomputes only when result changes)
  const displayPath = useMemo(() => {
    if (!result?.curveData.length) return "";
    const data = result.curveData;
    const W = 760, H = 380, PAD_L = 50, PAD_R = 20, PAD_T = 20, PAD_B = 40;
    const pots = data.map((d) => d.potential);
    const curs = data.map((d) => d.current);
    const minP = Math.min(...pots), maxP = Math.max(...pots);
    const minC = Math.min(...curs, 0), maxC = Math.max(...curs, 0);
    const x = (p: number) => PAD_L + ((p - minP) / (maxP - minP || 1)) * (W - PAD_L - PAD_R);
    const y = (c: number) => PAD_T + (1 - (c - minC) / (maxC - minC || 1)) * (H - PAD_T - PAD_B);
    return data.map((d, i) => `${i === 0 ? "M" : "L"} ${x(d.potential).toFixed(1)} ${y(d.current).toFixed(1)}`).join(" ");
  }, [result]);

  // Particle tracer — infinitely traces the path
  useEffect(() => {
    if (!displayPath || !pathRef.current || !particleRef.current) return;
    const path = pathRef.current;
    const particle = particleRef.current;
    const len = path.getTotalLength();
    if (!len) return;
    let raf = 0;
    let start: number | null = null;
    const speed = 8000; // ms per loop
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
  }, [displayPath]);

  // Hover crosshair
  const onMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!result?.curveData.length || !svgRef.current) return;
    const svg = svgRef.current;
    const rect = svg.getBoundingClientRect();
    const scaleX = 760 / rect.width;
    const mx = (e.clientX - rect.left) * scaleX;
    // find nearest data point by x
    const W = 760, PAD_L = 50, PAD_R = 20;
    const pots = result.curveData.map((d) => d.potential);
    const minP = Math.min(...pots), maxP = Math.max(...pots);
    const targetPot = minP + ((mx - PAD_L) / (W - PAD_L - PAD_R)) * (maxP - minP);
    let nearest = result.curveData[0];
    let minDist = Infinity;
    for (const d of result.curveData) {
      const dist = Math.abs(d.potential - targetPot);
      if (dist < minDist) {
        minDist = dist;
        nearest = d;
      }
    }
    // recompute x,y for nearest
    const curs = result.curveData.map((d) => d.current);
    const minC = Math.min(...curs, 0), maxC = Math.max(...curs, 0);
    const H = 380, PAD_T = 20, PAD_B = 40;
    const px = PAD_L + ((nearest.potential - minP) / (maxP - minP || 1)) * (W - PAD_L - PAD_R);
    const py = PAD_T + (1 - (nearest.current - minC) / (maxC - minC || 1)) * (H - PAD_T - PAD_B);
    setHover({ x: px, y: py, pot: nearest.potential, cur: nearest.current });
  };

  if (loading && !result) {
    return (
      <div className="graph-retina h-[420px] sm:h-[460px] flex flex-col items-center justify-center gap-3">
        <div className="flex items-end gap-1 h-10">
          {[0.4, 0.7, 1, 0.7, 0.4].map((h, i) => (
            <span key={i} className="w-1.5 rounded-full bg-[#06B6D4]" style={{ height: `${h * 100}%`, animation: `waveform 1.1s ease-in-out infinite`, animationDelay: `${i * 0.12}s` }} />
          ))}
        </div>
        <span className="text-[12px] text-[#64748B] scramble-text">solving diffusion equations…</span>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="graph-retina h-[420px] sm:h-[460px] flex items-center justify-center text-[13px] text-[#64748B]">
        No simulation yet — press “Run Simulation”.
      </div>
    );
  }

  const W = 760, H = 380, PAD_L = 50, PAD_R = 20, PAD_T = 20, PAD_B = 40;
  const pots = result.curveData.map((d) => d.potential);
  const curs = result.curveData.map((d) => d.current);
  const minP = Math.min(...pots), maxP = Math.max(...pots);
  const minC = Math.min(...curs, 0), maxC = Math.max(...curs, 0);
  const x = (p: number) => PAD_L + ((p - minP) / (maxP - minP || 1)) * (W - PAD_L - PAD_R);
  const y = (c: number) => PAD_T + (1 - (c - minC) / (maxC - minC || 1)) * (H - PAD_T - PAD_B);
  const zeroY = y(0);
  // grid lines
  const gridXs = Array.from({ length: 7 }, (_, i) => PAD_L + (i * (W - PAD_L - PAD_R)) / 6);
  const gridYs = Array.from({ length: 5 }, (_, i) => PAD_T + (i * (H - PAD_T - PAD_B)) / 4);

  return (
    <div className="graph-retina h-[420px] sm:h-[460px] p-3 relative overflow-hidden">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-full block"
        onMouseMove={onMouseMove}
        onMouseLeave={() => setHover(null)}
        style={{ cursor: "crosshair" }}
      >
        <defs>
          <linearGradient id="curve-stroke" x1="0" y1="0" x2={W} y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor="#06B6D4" />
            <stop offset="0.5" stopColor="#3B82F6" />
            <stop offset="1" stopColor="#10B981" />
          </linearGradient>
          <linearGradient id="curve-fill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#06B6D4" stopOpacity="0.18" />
            <stop offset="1" stopColor="#06B6D4" stopOpacity="0" />
          </linearGradient>
          <filter id="curve-glow">
            <feGaussianBlur stdDeviation="2" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* Grid */}
        <g stroke="rgba(255,255,255,0.05)" strokeWidth="0.5">
          {gridYs.map((gy) => <line key={gy} x1={PAD_L} y1={gy} x2={W - PAD_R} y2={gy} />)}
          {gridXs.map((gx) => <line key={gx} x1={gx} y1={PAD_T} x2={gx} y2={H - PAD_B} />)}
        </g>

        {/* Axes */}
        <g stroke="rgba(255,255,255,0.15)" strokeWidth="1">
          <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={H - PAD_B} />
          <line x1={PAD_L} y1={H - PAD_B} x2={W - PAD_R} y2={H - PAD_B} />
        </g>
        <line x1={PAD_L} y1={zeroY} x2={W - PAD_R} y2={zeroY} stroke="rgba(255,255,255,0.12)" strokeWidth="0.5" strokeDasharray="4 4" />

        {/* Axis labels */}
        <text x={W / 2} y={H - 8} textAnchor="middle" fill="#64748B" fontSize="11" fontFamily="ui-monospace, monospace">Potential E (mV vs Ag/AgCl)</text>
        <text x={14} y={H / 2} textAnchor="middle" fill="#64748B" fontSize="11" fontFamily="ui-monospace, monospace" transform={`rotate(-90 14 ${H / 2})`}>Current I (μA)</text>

        {/* Fill under curve */}
        {displayPath && <path d={`${displayPath} L ${x(maxP).toFixed(1)} ${zeroY} L ${x(minP).toFixed(1)} ${zeroY} Z`} fill="url(#curve-fill)" />}

        {/* The curve — morphs via d change + Recharts-like transition */}
        <path
          ref={pathRef}
          d={displayPath}
          fill="none"
          stroke="url(#curve-stroke)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#curve-glow)"
          style={{ transition: "d 0.6s cubic-bezier(0.25,1,0.5,1)" }}
        />

        {/* Particle tracer */}
        <circle ref={particleRef} r="4" fill="#06B6D4" style={{ filter: "drop-shadow(0 0 6px #06B6D4) drop-shadow(0 0 12px #06B6D4)" }} />

        {/* Hover crosshair */}
        {hover && (
          <g>
            <line x1={hover.x} y1={PAD_T} x2={hover.x} y2={H - PAD_B} stroke="rgba(6,182,212,0.4)" strokeWidth="1" strokeDasharray="3 3" />
            <line x1={PAD_L} y1={hover.y} x2={W - PAD_R} y2={hover.y} stroke="rgba(6,182,212,0.4)" strokeWidth="1" strokeDasharray="3 3" />
            <circle cx={hover.x} cy={hover.y} r="5" fill="#06B6D4" stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>

      {/* Floating glassmorphic tooltip */}
      {hover && (
        <div
          className="crosshair-tooltip absolute px-3 py-2 pointer-events-none z-10"
          style={{
            left: `${(hover.x / W) * 100}%`,
            top: `${(hover.y / H) * 100}%`,
            transform: "translate(-50%, calc(-100% - 12px))",
          }}
        >
          <div className="text-[10px] text-[#94A3B8] scramble-text">E = {hover.pot.toFixed(1)} mV</div>
          <div className="text-[12px] font-semibold text-[#0F172A] scramble-text">I = {hover.cur.toFixed(2)} μA</div>
        </div>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * SCRAMBLE NUMBER — displays scrambled digits then locks
 * ════════════════════════════════════════════════════════════════════════════ */
function ScrambleValue({ value, active, suffix, color }: { value: number | null | undefined; active: boolean; suffix?: string; color?: string }) {
  const display = useScramble(value, active);
  return (
    <span className="scramble-text tabular-nums" style={{ color: color || "#0F172A" }}>
      {display}{suffix}
    </span>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * RUN BUTTON — glow pulse → spinner → checkmark → text
 * ════════════════════════════════════════════════════════════════════════════ */
function RunButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  const [done, setDone] = useState(false);

  // Flash the "done" checkmark for 1.2s when loading transitions true→false.
  // This is an intentional animation state machine syncing the external
  // `loading` prop to a temporary UI state — the setState-in-effect rule is
  // disabled here because this is the correct pattern for prop-driven transitions.
  useEffect(() => {
    if (!loading) {
      // Deferred via setTimeout(0) to avoid synchronous setState in effect body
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
      className={cn(
        "btn-glow-pulse relative inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[14px] font-semibold transition-all overflow-hidden",
        stage === "done" ? "bg-[#10B981] text-white" : "bg-[#06B6D4] text-white"
      )}
      style={{ boxShadow: "0 0 16px rgba(6,182,212,0.3), 0 4px 12px rgba(6,182,212,0.2)" }}
    >
      <AnimatePresence mode="wait">
        {stage === "loading" ? (
          <motion.span key="loading" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="inline-flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Simulating…
          </motion.span>
        ) : stage === "done" ? (
          <motion.span key="done" initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 400, damping: 15 }} className="inline-flex items-center gap-2">
            <Check className="h-4 w-4" /> Done
          </motion.span>
        ) : (
          <motion.span key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-2">
            <Play className="h-4 w-4 fill-white" /> Run Simulation
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * PANEL — white card wrapper
 * ════════════════════════════════════════════════════════════════════════════ */
function Panel({ title, icon, children, noPad, accent = "#06B6D4" }: { title: string; icon: React.ReactNode; children: React.ReactNode; noPad?: boolean; accent?: string }) {
  return (
    <div className="studio-card rounded-2xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 sm:px-5 py-3 border-b border-[#F1F5F9]">
        <span style={{ color: accent }}>{icon}</span>
        <h3 className="text-[13.5px] font-semibold text-[#0F172A]">{title}</h3>
      </div>
      <div className={noPad ? "" : "p-4 sm:p-5"}>{children}</div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * PEAK ANALYSIS BLOCK (conditional on regime)
 * ════════════════════════════════════════════════════════════════════════════ */
function PeakAnalysisBlock({ result, scrambling }: { result: SimulationResponse; scrambling: boolean }) {
  const p = result.peakData;
  const isFowa = p.regime === "catalytic";
  if (isFowa) {
    return (
      <div className="space-y-2.5">
        <div className="rounded-lg bg-[#F59E0B]/8 border border-[#F59E0B]/20 px-3 py-2 flex items-start gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
          <p className="text-[10.5px] leading-relaxed text-[#F59E0B]">No return peak — fully catalytic plateau regime (λ &gt; 0.5). The forward wave plateaus before the scan reverses, so E_pa/ΔEp are boundary artifacts.</p>
        </div>
        <ParamRow label="Plateau current (I_pc)" value={<ScrambleValue value={p.ipc} active={scrambling} suffix=" µA" />} color="#F59E0B" />
        <ParamRow label="E_pc" value="N/A — plateau" muted />
        <ParamRow label="E_pa" value="N/A — plateau" muted />
        <ParamRow label="ΔE_p" value="N/A" muted />
        <ParamRow label="I_pa / I_pc" value="N/A" muted />
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      <ParamRow label="E_pc" value={<ScrambleValue value={p.Epc as number} active={scrambling} suffix=" mV" />} color="#06B6D4" />
      <ParamRow label="I_pc" value={<ScrambleValue value={p.ipc} active={scrambling} suffix=" µA" />} color="#06B6D4" />
      <ParamRow label="E_pa" value={<ScrambleValue value={p.Epa as number} active={scrambling} suffix=" mV" />} color="#3B82F6" />
      <ParamRow label="I_pa" value={p.ipa != null ? <ScrambleValue value={p.ipa} active={scrambling} suffix=" µA" /> : "—"} color="#3B82F6" />
      <ParamRow label="ΔE_p" value={<ScrambleValue value={p.deltaEp as number} active={scrambling} suffix=" mV" />} />
      <ParamRow label="I_pa / I_pc" value={String(p.ipRatio)} />
      <div className="mt-1 pt-2 border-t border-[#F1F5F9]">
        <p className="text-[10px] leading-relaxed text-[#94A3B8] flex items-start gap-1">
          <HelpCircle className="h-3 w-3 mt-0.5 shrink-0" />
          I_pa and I_pc are measured from the zero-current axis. Baseline-corrected values (per Nicholson, 1966) may differ.
        </p>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * VALIDATION BLOCK (conditional mode, with traffic light + FOWA glow)
 * ════════════════════════════════════════════════════════════════════════════ */
function ValidationBlock({ validation, scrambling }: { validation: Validation; scrambling: boolean }) {
  if (validation.mode === "fowa") {
    const dev = validation.deviation;
    const isGood = dev != null && dev < 30;
    const glowClass = isGood ? "glow-mint" : "glow-amber";
    const devColor = dev == null ? "#94A3B8" : dev < 10 ? "#10B981" : dev < 30 ? "#F59E0B" : "#EF4444";
    return (
      <div className="space-y-3">
        <div className="rounded-lg bg-[#8B5CF6]/8 border border-[#8B5CF6]/20 px-3 py-2">
          <p className="text-[10.5px] leading-relaxed text-[#8B5CF6]">Forward wave doesn't return to baseline → switched to <strong>FOWA</strong> (Foot of the Wave Analysis). λ is extracted from the sigmoid fit and compared to the input.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">λ Input</div>
            <div className="mt-1 scramble-text text-[17px] font-semibold text-[#0F172A] tabular-nums"><ScrambleValue value={validation.lambda_input} active={scrambling} /></div>
          </div>
          <div className={cn("rounded-lg border p-3", glowClass)} style={{ borderColor: isGood ? "rgba(16,185,129,0.3)" : "rgba(245,158,11,0.3)", background: isGood ? "rgba(16,185,129,0.05)" : "rgba(245,158,11,0.05)" }}>
            <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: isGood ? "#10B981" : "#F59E0B" }}>λ Extracted (FOWA)</div>
            <div className="mt-1 scramble-text text-[17px] font-semibold tabular-nums" style={{ color: isGood ? "#10B981" : "#F59E0B" }}><ScrambleValue value={validation.lambda_fowa} active={scrambling} /></div>
          </div>
        </div>
        <ParamRow label="ψ_cat (plateau)" value={<ScrambleValue value={validation.psi_cat} active={scrambling} />} />
        <div className="flex items-center justify-between gap-2">
          <dt className="text-[12px] text-[#475569]">Deviation</dt>
          <dd className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: devColor, boxShadow: `0 0 8px ${devColor}` }} />
            <ScrambleValue value={dev} active={scrambling} suffix="%" color={devColor} />
          </dd>
        </div>
      </div>
    );
  }
  const dev = validation.deviation;
  const devColor = dev < 10 ? "#10B981" : dev < 30 ? "#F59E0B" : "#EF4444";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">Predicted I_pa</div>
          <div className="mt-1 scramble-text text-[15px] font-semibold text-[#0F172A] tabular-nums"><ScrambleValue value={validation.predicted_ipa} active={scrambling} suffix=" µA" /></div>
        </div>
        <div className={cn("rounded-lg border p-3", dev < 10 ? "glow-mint" : dev < 30 ? "glow-amber" : "")} style={{ borderColor: `${devColor}30`, background: `${devColor}08` }}>
          <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: devColor }}>Measured I_pa</div>
          <div className="mt-1 scramble-text text-[15px] font-semibold tabular-nums" style={{ color: devColor }}><ScrambleValue value={validation.measured_ipa} active={scrambling} suffix=" µA" /></div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <dt className="text-[12px] text-[#475569]">Deviation</dt>
        <dd className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: devColor, boxShadow: `0 0 8px ${devColor}` }} />
          <ScrambleValue value={dev} active={scrambling} suffix="%" color={devColor} />
        </dd>
      </div>
      <p className="text-[10px] leading-relaxed text-[#94A3B8] pt-1">Randles-Ševčík predicted vs measured peak current. Green &lt;10%, amber 10–30%, red &gt;30%.</p>
    </div>
  );
}

function ParamRow({ label, value, color, muted }: { label: string; value: React.ReactNode; color?: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className={cn("text-[12px]", muted ? "text-[#94A3B8]" : "text-[#475569]")}>{label}</dt>
      <dd className="scramble-text text-[12.5px] font-semibold text-right" style={{ color: color || (muted ? "#94A3B8" : "#0F172A") }}>{value}</dd>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAIN SIMULATION STUDIO — 10X light theme
 * ════════════════════════════════════════════════════════════════════════════ */
export function SimulationStudio() {
  const { simRequest, setSimRequest, simResult, setSimResult, simLoading, setSimLoading, simError, setSimError, setView } = useElectrosimStore();
  const [scrambling, setScrambling] = useState(false);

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

  useEffect(() => {
    if (!simResult && !simLoading) run();
    // run is a useCallback; intentionally only run once on mount.
  }, []);

  // Force light bg on the studio container (covers the dark app-shell)
  useEffect(() => {
    const prev = document.documentElement.style.backgroundColor;
    const prevBody = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = "#F8FAFC";
    document.body.style.backgroundColor = "#F8FAFC";
    return () => {
      document.documentElement.style.backgroundColor = prev;
      document.body.style.backgroundColor = prevBody;
    };
  }, []);

  const validation = simResult?.validation;
  const isFowa = validation?.mode === "fowa";
  const perfColor = simResult ? (simResult.performance.computeTime < 10 ? "#10B981" : simResult.performance.computeTime < 50 ? "#F59E0B" : "#EF4444") : "#94A3B8";

  return (
    <div className="studio-bg min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="max-w-[1600px] mx-auto">
        {/* Header */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#06B6D4] mb-3">
              <Activity className="h-3.5 w-3.5" /> Lab Console
            </div>
            <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
              Simulation Studio
            </h1>
            <p className="mt-1 text-[14px] text-[#475569]">
              Run EC′ cyclic voltammetry simulations. The validator auto-switches between Randles-Ševčík (reversible) and FOWA self-consistency (catalytic).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <RunButton onClick={run} loading={simLoading} />
            {simResult && (
              <button
                onClick={() => {
                  const svg = document.querySelector(".graph-retina svg") as SVGElement;
                  if (!svg) return;
                  const svgData = new XMLSerializer().serializeToString(svg);
                  const canvas = document.createElement("canvas");
                  const rect = svg.getBoundingClientRect();
                  canvas.width = rect.width * 2;
                  canvas.height = rect.height * 2;
                  const ctx = canvas.getContext("2d");
                  if (!ctx) return;
                  ctx.fillStyle = "#1E293B";
                  ctx.fillRect(0, 0, canvas.width, canvas.height);
                  const img = new Image();
                  img.onload = () => {
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    const a = document.createElement("a");
                    a.href = canvas.toDataURL("image/png");
                    a.download = `electrosim_cv_kcat${simResult.kineticParams.kcat}_${simResult.performance.solver}.png`;
                    a.click();
                  };
                  img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#475569] hover:text-[#0F172A] hover:border-[#06B6D4]/40 transition-all"
              >
                <Download className="h-4 w-4" /> Export PNG
              </button>
            )}
          </div>
        </div>

        {/* 3-panel layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT: controls */}
          <div className="lg:col-span-3 space-y-5">
            <Panel title="Scan Parameters" icon={<Gauge className="h-4 w-4" />} accent="#06B6D4">
              <LiquidSlider label="Scan Rate" unit="mV/s" value={simRequest.scanRate} min={10} max={1000} step={10} onChange={(v) => setSimRequest({ scanRate: v })} hint="Potential sweep speed" color="#06B6D4" />
              <LiquidSlider label="k_cat" unit="s⁻¹" value={simRequest.kcat} min={0} max={500} step={1} onChange={(v) => setSimRequest({ kcat: v })} hint="Catalytic rate constant" color="#3B82F6" />
              <LiquidSlider
                label="Transfer Coefficient (α)"
                unit=""
                value={simRequest.alpha}
                min={0.1}
                max={0.9}
                step={0.05}
                onChange={() => {}}
                disabled
                disabledNote="Assumes reversible (Nernstian) electron transfer. Quasi-reversible kinetics coming in v0.2."
                color="#94A3B8"
              />
            </Panel>

            <Panel title="Solver" icon={<Cpu className="h-4 w-4" />} accent="#8B5CF6">
              <div className="space-y-2">
                {SOLVERS.map((s) => (
                  <SolverCard key={s.id} solver={s} selected={simRequest.solver === s.id} onSelect={() => setSimRequest({ solver: s.id })} />
                ))}
              </div>
            </Panel>
          </div>

          {/* CENTER: graph */}
          <div className="lg:col-span-6">
            <Panel title="Cyclic Voltammogram" icon={<Activity className="h-4 w-4" />} accent="#06B6D4" noPad>
              <RetinaGraph result={simResult} loading={simLoading} />
              {simResult && (
                <div className="grid grid-cols-3 divide-x divide-[#F1F5F9] border-t border-[#F1F5F9]">
                  <Stat label="λ (dimensionless)" value={<ScrambleValue value={simResult.lambda} active={scrambling} />} color="#06B6D4" />
                  <Stat label="ψ peak" value={<ScrambleValue value={simResult.psiPeak} active={scrambling} />} color="#3B82F6" />
                  <Stat label="Regime" value={simResult.regime === "catalytic" ? "Catalytic" : "Reversible"} color={simResult.regime === "catalytic" ? "#F59E0B" : "#10B981"} />
                </div>
              )}
            </Panel>

            {simError && (
              <div className="mt-4 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/5 p-4 flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-[#EF4444] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[13px] font-semibold text-[#EF4444]">Simulation failed</div>
                  <div className="text-[12px] text-[#475569] mt-0.5 scramble-text">{simError}</div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: analytics */}
          <div className="lg:col-span-3 space-y-5">
            <Panel title="Peak Analysis" icon={<TrendingUp className="h-4 w-4" />} accent="#06B6D4">
              {simResult ? <PeakAnalysisBlock result={simResult} scrambling={scrambling} /> : <p className="text-[12px] text-[#94A3B8] py-2">Run a simulation to see peak data.</p>}
            </Panel>

            <Panel title={isFowa ? "Validation (FOWA Self-Consistency)" : "Validation (Randles-Ševčík)"} icon={<FlaskConical className="h-4 w-4" />} accent={isFowa ? "#8B5CF6" : "#10B981"}>
              {validation ? <ValidationBlock validation={validation} scrambling={scrambling} /> : <p className="text-[12px] text-[#94A3B8] py-2">Run a simulation to see validation.</p>}
            </Panel>

            {simResult && (
              <Panel title="Kinetic Parameters" icon={<Zap className="h-4 w-4" />} accent="#F59E0B">
                <dl className="space-y-2">
                  <ParamRow label="k_cat" value={<ScrambleValue value={simResult.kineticParams.kcat} active={scrambling} suffix=" s⁻¹" />} />
                  <ParamRow label="α" value={simResult.kineticParams.alpha.toFixed(2)} muted />
                  <ParamRow label="k₀ (not yet active)" value={String(simResult.kineticParams.k0)} muted />
                  <ParamRow label="D" value={`${simResult.kineticParams.D.toExponential(2)} cm²/s`} />
                </dl>
              </Panel>
            )}

            {simResult && (
              <Panel title="Solver Performance" icon={<Clock className="h-4 w-4" />} accent="#06B6D4">
                <dl className="space-y-2">
                  <ParamRow label="Solver" value={String(simResult.performance.solver)} />
                  <ParamRow label="Convergence" value={<ScrambleValue value={simResult.performance.convergence} active={scrambling} suffix="%" />} />
                  <ParamRow label="Iterations" value={<ScrambleValue value={simResult.performance.iterations} active={scrambling} />} />
                  <div className="flex items-center justify-between gap-2 slide-in-right">
                    <dt className="text-[12px] text-[#475569]">Compute time</dt>
                    <dd className="scramble-text text-[12.5px] font-semibold tabular-nums" style={{ color: perfColor }}>
                      <ScrambleValue value={simResult.performance.computeTime} active={scrambling} suffix=" ms" color={perfColor} />
                    </dd>
                  </div>
                </dl>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: React.ReactNode; color: string }) {
  return (
    <div className="px-3 py-2.5">
      <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">{label}</div>
      <div className="scramble-text text-[13px] font-semibold tabular-nums mt-0.5" style={{ color }}>{value}</div>
    </div>
  );
}
