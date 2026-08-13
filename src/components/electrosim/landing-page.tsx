/* eslint-disable react-hooks/refs */
"use client";

import { useEffect, useState, useRef, useCallback, type RefObject } from "react";
import { motion, AnimatePresence, useScroll, useTransform, useSpring } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Github,
  Star,
  Grid3x3,
  Workflow,
  TerminalSquare,
  Trophy,
  UploadCloud,
  Activity,
  Download,
  Copy,
  Check,
  Menu,
  X,
  TrendingUp,
  TrendingDown,
  Zap,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";

const EASE = [0.25, 1, 0.5, 1] as const;

/* ════════════════════════════════════════════════════════════════════════════
 * HOOKS
 * ════════════════════════════════════════════════════════════════════════════ */
function useActiveAfter(delay = 400) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setActive(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return active;
}

// 3D tilt hook - tracks mouse over the element and returns rotateX/rotateY
function useTilt<T extends HTMLElement>(): {
  ref: RefObject<T | null>;
  style: React.CSSProperties;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseLeave: () => void;
} {
  const ref = useRef<T>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const onMouseMove = useCallback((e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;  // 0..1
    const py = (e.clientY - r.top) / r.height;  // 0..1
    // max tilt ±8deg
    const ry = (px - 0.5) * 16;
    const rx = -(py - 0.5) * 16;
    setTilt({ rx, ry });
  }, []);
  const onMouseLeave = useCallback(() => setTilt({ rx: 0, ry: 0 }), []);
  return {
    ref,
    style: {
      transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
    },
    onMouseMove,
    onMouseLeave,
  };
}

// Magnetic button hook - pulls the button towards the cursor within a threshold
function useMagnetic<T extends HTMLElement>(strength = 0.4, threshold = 120): {
  ref: RefObject<T | null>;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseLeave: () => void;
  style: React.CSSProperties;
} {
  const ref = useRef<T>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const onMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < threshold) {
        setOffset({ x: dx * strength, y: dy * strength });
      } else {
        setOffset({ x: 0, y: 0 });
      }
    },
    [strength, threshold]
  );
  const onMouseLeave = useCallback(() => setOffset({ x: 0, y: 0 }), []);
  return {
    ref,
    onMouseMove,
    onMouseLeave,
    style: { transform: `translate(${offset.x}px, ${offset.y}px)` },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * NAV - bright, airy, glassmorphic
 * ════════════════════════════════════════════════════════════════════════════ */
function Navbar() {
  const setView = useElectrosimStore((s) => s.setView);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = [
    { label: "Solvers", href: "#features" },
    { label: "Workflow", href: "#workflow" },
    { label: "Benchmark", href: "#benchmark" },
    { label: "Docs", href: "#" },
  ];

  return (
    <>
      <header
        className={cn(
          "fixed top-0 inset-x-0 z-50 h-16 border-b transition-all duration-500",
          scrolled
            ? "border-[#2A2A2A] bg-[#161616]/80 backdrop-blur-xl"
            : "border-transparent bg-transparent"
        )}
        style={{ transitionTimingFunction: "cubic-bezier(0.25, 1, 0.5, 1)" }}
      >
        <div className="mx-auto max-w-[1240px] px-6 sm:px-10 h-full flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <svg width="28" height="28" viewBox="0 0 64 64" fill="none" aria-hidden>
              <defs>
                <linearGradient id="nav-mark" x1="6" y1="32" x2="58" y2="32" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#06B6D4" />
                  <stop offset="0.5" stopColor="#3B82F6" />
                  <stop offset="1" stopColor="#10B981" />
                </linearGradient>
              </defs>
              <path d="M10 38 C 20 38, 22 18, 32 18 C 42 18, 44 46, 54 46" stroke="url(#nav-mark)" strokeWidth="3.4" strokeLinecap="round" fill="none" />
              <circle cx="32" cy="18" r="3" fill="#3B82F6" />
            </svg>
            <span className="text-[17px] font-semibold tracking-tight text-[#E5E5E5]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
              Electro<span className="text-[#3B82F6]">Sim</span>
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8">
            {links.map((l) => (
              <a key={l.label} href={l.href} className="text-[14px] font-medium text-[#A3A3A3] hover:text-[#E5E5E5] transition-colors duration-300">
                {l.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <a
              href="https://github.com/shreshthsinghal/ElectroSim"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#161616] px-3.5 py-1.5 hover:border-[#3B82F6]/40 hover:shadow-sm transition-all duration-300"
            >
              <Github className="h-4 w-4 text-[#E5E5E5]" />
              <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
              <span className="text-[13px] font-semibold text-[#E5E5E5] tabular-nums">12.4k</span>
            </a>
            <button
              onClick={() => setView("role-select")}
              className="group relative inline-flex items-center gap-1.5 rounded-full bg-[#E5E5E5] px-5 py-2 text-[14px] font-semibold text-white hover:bg-[#1E293B] transition-all duration-300"
              style={{ transitionTimingFunction: "cubic-bezier(0.25, 1, 0.5, 1)" }}
            >
              Launch App
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
            <button onClick={() => setMobileOpen(true)} className="md:hidden p-2 rounded-lg hover:bg-[#262626]" aria-label="Open menu">
              <Menu className="h-5 w-5 text-[#E5E5E5]" />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-[#161616]/95 backdrop-blur-xl md:hidden flex flex-col items-center justify-center gap-8"
          >
            <button onClick={() => setMobileOpen(false)} className="absolute top-5 right-5 p-2 rounded-lg hover:bg-[#262626]" aria-label="Close menu">
              <X className="h-6 w-6 text-[#E5E5E5]" />
            </button>
            {links.map((l) => (
              <a key={l.label} href={l.href} onClick={() => setMobileOpen(false)} className="text-[24px] font-semibold text-[#E5E5E5] hover:text-[#3B82F6] transition-colors" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
                {l.label}
              </a>
            ))}
            <button onClick={() => { setMobileOpen(false); setView("role-select"); }} className="mt-4 rounded-full bg-[#E5E5E5] px-6 py-3 text-[16px] font-semibold text-white">
              Launch App <ArrowUpRight className="inline h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * HERO - floating glass window with self-drawing CV curve
 * ════════════════════════════════════════════════════════════════════════════ */
function CVGraphPanel() {
  const [drawn, setDrawn] = useState(false);
  const [peaksVisible, setPeaksVisible] = useState(false);
  useEffect(() => {
    const t1 = setTimeout(() => setDrawn(true), 500);
    const t2 = setTimeout(() => setPeaksVisible(true), 2400);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  // Standard CV: positive potential on LEFT, negative on RIGHT
  // Forward (cathodic) scan: LEFT -> RIGHT, peak (upper) at center-RIGHT (more negative)
  // Reverse (anodic) scan: RIGHT -> LEFT, peak (lower) at center-LEFT (more positive)
  const fwdPath = "M 40 160 C 80 160, 120 158, 160 155 C 200 150, 240 145, 280 135 C 300 120, 310 80, 320 50 C 325 42, 330 40, 340 50 C 350 70, 360 110, 380 140 C 420 158, 480 160, 510 160 C 525 160, 535 160, 540 160";
  const revPath = "M 540 160 C 510 161, 470 164, 430 170 C 390 180, 360 200, 330 225 C 310 245, 290 268, 270 275 C 250 280, 230 275, 210 260 C 180 235, 150 200, 120 180 C 90 168, 60 162, 40 160";


  return (
    <div className="animate-float-window">
      <div className="rounded-2xl glass-light overflow-hidden" style={{ boxShadow: "0 24px 64px rgba(59, 130, 246, 0.10), 0 8px 24px rgba(255, 255, 255, 0.04), inset 0 1px 0 rgba(255,255,255,0.08)" }}>
        {/* Title bar */}
        <div className="h-10 flex items-center justify-between px-4 border-b border-[#2A2A2A]/60 bg-[#161616]/40">
          <div className="flex items-center gap-2">
            <span className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
            </span>
            <span className="text-[11px] font-mono text-[#525252] ml-1.5">cv_sim.py - ElectroSim Studio</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold text-[#10B981]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
            LIVE
          </span>
        </div>

        {/* Stats strip */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#2A2A2A]/60 bg-[#0A0A0A]/60">
          <div>
            <div className="text-[8px] font-mono uppercase tracking-wider text-[#525252]">k_cat</div>
            <div className="text-[18px] font-mono font-bold text-[#E5E5E5] tabular-nums leading-tight">1.84 × 10³ <span className="text-[11px] text-[#525252] font-normal">s⁻¹</span></div>
          </div>
          <div className="text-[11px] font-mono text-[#525252]">100 mV/s · 0.1 M KCl</div>
        </div>

        {/* Chart */}
        <div className="px-4 pt-3 pb-1 bg-[#161616]/30">
          <svg viewBox="0 0 560 320" className="w-full h-auto block" role="img" aria-label="Cyclic voltammetry simulation curve">
            <defs>
              <linearGradient id="cv-stroke-light" x1="40" y1="50" x2="540" y2="280" gradientUnits="userSpaceOnUse">
                <stop stopColor="#06B6D4" />
                <stop offset="0.5" stopColor="#3B82F6" />
                <stop offset="1" stopColor="#10B981" />
              </linearGradient>
              <linearGradient id="cv-fill-light" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#3B82F6" stopOpacity="0.12" />
                <stop offset="1" stopColor="#3B82F6" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Grid */}
            <g stroke="#2A2A2A" strokeWidth="0.5">
              {[40, 90, 140, 160, 180, 230, 280].map((y) => <line key={`h-${y}`} x1="40" y1={y} x2="540" y2={y} />)}
              {[40, 140, 240, 340, 440, 540].map((x) => <line key={`v-${x}`} x1={x} y1="20" x2={x} y2="300" />)}
            </g>
            {/* Axes */}
            <g stroke="#CBD5E1" strokeWidth="1">
              <line x1="40" y1="20" x2="40" y2="300" />
              <line x1="40" y1="300" x2="540" y2="300" />
            </g>
            <line x1="40" y1="160" x2="540" y2="160" stroke="#CBD5E1" strokeWidth="0.5" strokeDasharray="4 4" />

            {/* Axis labels */}
            <text x="290" y="318" textAnchor="middle" fill="#525252" fontSize="10" fontFamily="ui-monospace, monospace">Potential E (V vs Ag/AgCl)</text>
            <text x="14" y="160" textAnchor="middle" fill="#525252" fontSize="10" fontFamily="ui-monospace, monospace" transform="rotate(-90 14 160)">Current I (μA)</text>

            {/* Fill under forward scan */}
            <path d={`${fwdPath} L 540 160 L 40 160 Z`} fill="url(#cv-fill-light)" opacity={drawn ? 1 : 0} style={{ transition: "opacity 1s ease 1.4s" }} />

            {/* Forward scan - draw on */}
            <path
              d={fwdPath}
              fill="none"
              stroke="url(#cv-stroke-light)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                strokeDasharray: 2000,
                strokeDashoffset: drawn ? 0 : 2000,
                transition: "stroke-dashoffset 1.8s cubic-bezier(0.25, 1, 0.5, 1)",
              }}
            />
            {/* Reverse scan - dashed, fades in */}
            <path
              d={revPath}
              fill="none"
              stroke="#3B82F6"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="6 3"
              opacity={peaksVisible ? 0.5 : 0}
              style={{ transition: "opacity 0.8s ease" }}
            />

            {/* Peak markers */}
            <g style={{ opacity: peaksVisible ? 1 : 0, transition: "opacity 0.6s ease" }}>
              <line x1="330" y1="50" x2="330" y2="300" stroke="#EF4444" strokeWidth="1" strokeDasharray="4 3" opacity="0.5" />
              <circle cx="330" cy="50" r="7" fill="rgba(239,68,68,0.12)" stroke="#EF4444" strokeWidth="1.5" />
              <circle cx="330" cy="50" r="3" fill="#EF4444" />
              <circle cx="260" cy="275" r="7" fill="rgba(16,185,129,0.12)" stroke="#10B981" strokeWidth="1.5" />
              <circle cx="260" cy="275" r="3" fill="#10B981" />
            </g>
          </svg>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-4 border-t border-[#2A2A2A]/60 bg-[#0A0A0A]/60">
          {[
            { label: "ΔE_P", value: "59 mV", color: "#06B6D4" },
            { label: "I_pc/I_pa", value: "0.98", color: "#3B82F6" },
            { label: "Scan rate", value: "100 mV/s", color: "#E5E5E5" },
            { label: "TOF", value: "912 s⁻¹", color: "#10B981", pulse: true },
          ].map((m, i) => (
            <div key={m.label} className={cn("px-3.5 py-2.5", i < 3 && "border-r border-[#2A2A2A]/60")}>
              <div className="text-[9px] font-mono uppercase tracking-wider text-[#525252]">{m.label}</div>
              <div className="text-[14px] font-mono font-semibold tabular-nums mt-0.5 flex items-center gap-1.5" style={{ color: m.color }}>
                {m.pulse && <span className="h-1.5 w-1.5 rounded-full animate-pulse" style={{ backgroundColor: m.color }} />}
                {m.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Hero() {
  const setView = useElectrosimStore((s) => s.setView);
  return (
    <section className="relative pt-32 pb-20 px-6 sm:px-10 overflow-hidden">
      {/* Mesh gradient bg */}
      <div className="absolute inset-0 mesh-gradient opacity-70" />
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 80% 50% at 50% 0%, rgba(59,130,246,0.06), transparent 70%)" }} />

      <div className="relative mx-auto max-w-[1240px] grid grid-cols-1 lg:grid-cols-[1fr_1.05fr] gap-12 items-center">
        {/* Left - copy */}
        <div>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: EASE }}
            className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#161616]/80 backdrop-blur px-3.5 py-1.5 mb-7"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#06B6D4]/10 to-[#10B981]/10 px-2 py-0.5 text-[11px] font-semibold text-[#3B82F6]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" /> v2.4
            </span>
            <span className="text-[12px] text-[#A3A3A3]">FOWA self-consistency validation is now live</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#3B82F6]" />
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.05 }}
            className="text-[clamp(40px,5.5vw,68px)] font-bold leading-[1.05] tracking-[-0.03em] text-[#E5E5E5]"
            style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}
          >
            Publication-Ready<br />
            <span className="text-gradient-flow">Electrochemistry.</span><br />
            Zero Coding Required.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.15 }}
            className="mt-6 max-w-[520px] text-[17px] text-[#A3A3A3] leading-[1.65]"
          >
            Simulate cyclic voltammetry with a non-uniform grid solver built for diffusion-gradient precision - no code required. Drop a CSV, get publication-ready figures in seconds.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.25 }}
            className="mt-8 flex flex-wrap gap-3"
          >
            <button
              onClick={() => setView("role-select")}
              className="group inline-flex items-center gap-2 rounded-full bg-[#E5E5E5] px-7 py-3.5 text-[15px] font-semibold text-white hover:bg-[#1E293B] transition-all duration-300"
              style={{ transitionTimingFunction: "cubic-bezier(0.25, 1, 0.5, 1)", boxShadow: "0 8px 24px rgba(15,23,42,0.15)" }}
            >
              Launch App
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
            <a
              href="#workflow"
              className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#161616] px-7 py-3.5 text-[15px] font-semibold text-[#E5E5E5] hover:border-[#3B82F6]/40 hover:shadow-sm transition-all duration-300"
              style={{ transitionTimingFunction: "cubic-bezier(0.25, 1, 0.5, 1)" }}
            >
              See how it works
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.4 }}
            className="mt-6 text-[12px] text-[#525252]"
          >
            Free &amp; open-source · MIT licensed · Trusted by 2,400+ researchers
          </motion.div>
        </div>

        {/* Right - floating glass window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.9, ease: EASE, delay: 0.3 }}
        >
          <CVGraphPanel />
        </motion.div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * FEATURES - glassmorphic cards with 3D tilt + mesh gradient bg
 * ════════════════════════════════════════════════════════════════════════════ */
function FeatureCard({
  icon: Icon,
  badge,
  badgeColor,
  title,
  body,
  children,
}: {
  icon: typeof Grid3x3;
  badge: string;
  badgeColor: string;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  const tilt = useTilt<HTMLDivElement>();
   
  const tiltRef = tilt.ref as React.RefObject<HTMLDivElement>;
  const tiltStyle = tilt.style;
  const tiltMove = tilt.onMouseMove;
  const tiltLeave = tilt.onMouseLeave;
  return (
    <div
      ref={tiltRef}
      onMouseMove={tiltMove}
      onMouseLeave={tiltLeave}
      style={tiltStyle}
      className="tilt-card glass-light glass-light-hover rounded-2xl p-7 relative overflow-hidden"
    >
      {/* Glow accent that follows tilt */}
      <div
        className="absolute -top-20 -right-20 h-40 w-40 rounded-full opacity-30 blur-3xl pointer-events-none"
        style={{ background: badgeColor }}
      />
      <div className="relative" style={{ transform: "translateZ(40px)" }}>
        <div className="flex justify-between items-start mb-5">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-xl"
            style={{ background: `${badgeColor}15`, border: `1px solid ${badgeColor}30`, color: badgeColor }}
          >
            <Icon className="h-5 w-5" />
          </div>
          <span
            className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full"
            style={{ background: `${badgeColor}12`, color: badgeColor, border: `1px solid ${badgeColor}25` }}
          >
            {badge}
          </span>
        </div>
        <h3 className="text-[22px] font-semibold text-[#E5E5E5] mb-2.5" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
          {title}
        </h3>
        <p className="text-[14px] text-[#A3A3A3] leading-[1.65] mb-5">{body}</p>
        {children}
      </div>
    </div>
  );
}

function FirmViz() {
  const lines: number[] = [];
  for (let i = 0; i < 14; i++) {
    const x = 10 + Math.pow(i, 1.7) * 1.9;
    if (x <= 200) lines.push(x);
  }
  return (
    <svg viewBox="0 0 210 110" className="w-full h-[110px] block">
      <line x1="10" y1="5" x2="10" y2="105" stroke="#06B6D4" strokeWidth="2" />
      <g stroke="#CBD5E1" strokeWidth="0.5">
        {lines.map((x, i) => <line key={i} x1={x} y1="10" x2={x} y2="100" />)}
      </g>
      <path d="M 10 88 C 40 88, 80 62, 120 38 C 160 22, 190 16, 205 14" fill="none" stroke="#3B82F6" strokeWidth="2" strokeLinecap="round" />
      <text x="130" y="32" fontSize="9" fill="#3B82F6" fontFamily="ui-monospace, monospace">C(x,t)</text>
      <text x="14" y="60" fontSize="8" fill="#525252" fontFamily="ui-monospace, monospace" transform="rotate(90 14 60)">electrode</text>
    </svg>
  );
}

function MechanismViz() {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex-1">
          <div className="text-[9px] font-mono uppercase tracking-wider text-[#525252] mb-1">Experimental</div>
          <svg viewBox="0 0 90 45" className="w-full"><path d="M 6 30 C 22 30, 28 6, 42 6 C 56 6, 60 38, 76 38" fill="none" stroke="#A3A3A3" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </div>
        <ArrowRight className="h-5 w-5 text-[#3B82F6] shrink-0" />
        <div className="flex-1">
          <div className="text-[9px] font-mono uppercase tracking-wider text-[#525252] mb-1">Template</div>
          <svg viewBox="0 0 90 45" className="w-full"><path d="M 6 30 C 22 30, 28 6, 42 6 C 56 6, 60 38, 76 38" fill="none" stroke="#3B82F6" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </div>
      </div>
      <div className="flex items-center gap-2 mb-2">
        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
        <span className="text-[11px] font-mono text-[#10B981] font-semibold">98.7% match</span>
      </div>
      <div className="h-1.5 rounded-full bg-[#262626] overflow-hidden">
        <div className="h-full rounded-full" style={{ width: "98.7%", background: "linear-gradient(90deg, #06B6D4, #3B82F6, #10B981)" }} />
      </div>
    </div>
  );
}

function PipelineViz() {
  const [copied, setCopied] = useState(false);
  const code = `from electrosim import simulate_firm, fowa

result = simulate_firm(lambda_val=12.8)
fw     = fowa(result, scan_rate=0.1)
print(fw["lambda_fowa"], fw["k_cat"])
# → 12.06  18.78  (self-consistent)`;
  return (
    <div className="relative rounded-xl border border-[#2A2A2A] bg-[#E5E5E5] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#1E293B] bg-[#E5E5E5]">
        <span className="text-[10px] font-mono text-[#737373]">analysis.py</span>
        <button
          onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
          className="inline-flex items-center gap-1 text-[10px] font-mono text-[#525252] hover:text-white transition-colors"
        >
          {copied ? <><Check className="h-3 w-3 text-[#10B981]" /><span className="text-[#10B981]">Copied</span></> : <><Copy className="h-3 w-3" />Copy</>}
        </button>
      </div>
      <pre className="px-3.5 py-3 text-[11.5px] leading-[1.7] font-mono overflow-x-auto"><code>
<span className="text-[#A78BFA]">from</span><span className="text-[#2A2A2A]"> electrosim </span><span className="text-[#A78BFA]">import</span><span className="text-[#2A2A2A]"> simulate_firm, fowa</span>{"\n\n"}
<span className="text-[#2A2A2A]">result </span><span className="text-[#525252]">=</span><span className="text-[#2A2A2A]"> simulate_firm(lambda_val=</span><span className="text-[#FBBF24]">12.8</span><span className="text-[#2A2A2A]">)</span>{"\n"}
<span className="text-[#2A2A2A]">fw     </span><span className="text-[#525252]">=</span><span className="text-[#2A2A2A]"> fowa(result, scan_rate=</span><span className="text-[#FBBF24]">0.1</span><span className="text-[#2A2A2A]">)</span>{"\n"}
<span className="text-[#22D3EE]">print</span><span className="text-[#2A2A2A]">(fw[</span><span className="text-[#4ADE80]">"lambda_fowa"</span><span className="text-[#2A2A2A]">], fw[</span><span className="text-[#4ADE80]">"k_cat"</span><span className="text-[#2A2A2A]">])</span>{"\n"}
<span className="text-[#737373]"># → 12.06  18.78  (self-consistent)</span>
      </code></pre>
    </div>
  );
}

function Features() {
  return (
    <section id="features" className="relative py-24 px-6 sm:px-10 overflow-hidden">
      {/* Mesh gradient background behind cards */}
      <div className="absolute inset-0 mesh-gradient opacity-50" />
      <div className="absolute inset-0 bg-gradient-to-b from-white via-transparent to-white" />

      <div className="relative mx-auto max-w-[1240px]">
        <div className="max-w-[680px] mb-14">
          <span className="text-[12px] font-mono font-semibold uppercase tracking-[0.1em] text-[#3B82F6] mb-4 inline-block">• Solvers &amp; Analytics</span>
          <h2 className="text-[clamp(36px,4.5vw,56px)] font-bold leading-[1.08] tracking-[-0.025em] text-[#E5E5E5]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            The engine room of modern <span className="text-gradient-flow">electroanalysis.</span>
          </h2>
          <p className="mt-5 text-[17px] text-[#A3A3A3] leading-[1.65] max-w-[560px]">
            Three pillars: a non-uniform grid solver for speed, an automated mechanism classifier for insight, and a Python API that ships figures straight to your manuscript.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <FeatureCard
            icon={Grid3x3}
            badge="48× faster"
            badgeColor="#06B6D4"
            title="FIRM Solver"
            body="Fully Implicit Runge–Kutta on a non-uniform sinh grid that adapts near the electrode - capturing sharp diffusion gradients with a fraction of the nodes."
          >
            <FirmViz />
          </FeatureCard>
          <FeatureCard
            icon={Workflow}
            badge="98.7% match"
            badgeColor="#3B82F6"
            title="Automated Mechanism ID"
            body="Match experimental waveforms against a library of E, EC, EC′ and catalytic templates. Confidence-scored in milliseconds, no manual fitting."
          >
            <MechanismViz />
          </FeatureCard>
          <FeatureCard
            icon={TerminalSquare}
            badge="4 lines"
            badgeColor="#10B981"
            title="Python Pipeline"
            body="A clean, typed API. Run simulations, detect peaks and extract kinetics via FOWA in four lines. Publish-ready figures out of the box."
          >
            <PipelineViz />
          </FeatureCard>
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * WORKFLOW - scroll-triggered vertical timeline with drawing line
 * ════════════════════════════════════════════════════════════════════════════ */
function WorkflowSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 60%", "end 40%"],
  });
  // Smooth the line height growth
  const lineHeight = useSpring(scrollYProgress, { stiffness: 100, damping: 30, restDelta: 0.001 });
  // Hoisted to top-level (Rules of Hooks - can't call useTransform inside JSX)
  const lineHeightPct = useTransform(lineHeight, (v) => `${v * 100}%`);

  const steps = [
    {
      num: "01",
      icon: UploadCloud,
      title: "Upload",
      body: "Drop a raw .csv, .txt, or .dat file. ElectroSim detects scan rate, file format, and potential range automatically - no manual configuration.",
      color: "#06B6D4",
    },
    {
      num: "02",
      icon: Activity,
      title: "Simulate & Analyze",
      body: "The FIRM solver runs in milliseconds. FOWA extracts λ, k_cat, and TOF. The mechanism classifier identifies EC, catalytic, or E schemes.",
      color: "#3B82F6",
    },
    {
      num: "03",
      icon: Download,
      title: "Export",
      body: "One-click export generates a publication-ready figure at 300 DPI - formatted for ACS, RSC, or Wiley journals. Ship it straight to your manuscript.",
      color: "#10B981",
    },
  ];

  return (
    <section id="workflow" className="relative py-24 px-6 sm:px-10 bg-[#0A0A0A]">
      <div ref={sectionRef} className="relative mx-auto max-w-[1000px]">
        <div className="max-w-[680px] mb-16 text-center mx-auto">
          <span className="text-[12px] font-mono font-semibold uppercase tracking-[0.1em] text-[#3B82F6] mb-4 inline-block">• Workflow</span>
          <h2 className="text-[clamp(36px,4.5vw,56px)] font-bold leading-[1.08] tracking-[-0.025em] text-[#E5E5E5]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            From raw data to published figure.
          </h2>
          <p className="mt-5 text-[17px] text-[#A3A3A3] leading-[1.65]">
            Three steps. No PhD in numerical methods required.
          </p>
        </div>

        <div className="relative">
          {/* Track (background) line */}
          <div className="absolute left-[28px] sm:left-1/2 top-0 bottom-0 w-[2px] -translate-x-1/2 bg-[#2A2A2A]" />
          {/* Animated gradient line - grows with scroll */}
          <motion.div
            className="absolute left-[28px] sm:left-1/2 top-0 w-[2px] -translate-x-1/2 gradient-line-vertical"
            style={{ height: lineHeightPct }}
          />

          <div className="space-y-16">
            {steps.map((s, i) => {
              const Icon = s.icon;
              const isLeft = i % 2 === 0;
              return (
                <motion.div
                  key={s.num}
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.4 }}
                  transition={{ duration: 0.7, ease: EASE }}
                  className={cn("relative flex items-center gap-6 sm:gap-10", isLeft ? "sm:flex-row" : "sm:flex-row-reverse")}
                >
                  {/* Node dot on the line */}
                  <div className="absolute left-[28px] sm:left-1/2 -translate-x-1/2 z-10">
                    <motion.div
                      initial={{ scale: 0 }}
                      whileInView={{ scale: 1 }}
                      viewport={{ once: true, amount: 0.5 }}
                      transition={{ duration: 0.5, ease: EASE, delay: 0.2 }}
                      className="h-14 w-14 rounded-2xl bg-[#161616] flex items-center justify-center shadow-lg"
                      style={{ border: `2px solid ${s.color}`, boxShadow: `0 8px 24px ${s.color}30` }}
                    >
                      <Icon className="h-6 w-6" style={{ color: s.color }} />
                    </motion.div>
                  </div>

                  {/* Spacer for the line side on desktop */}
                  <div className="hidden sm:block sm:w-[calc(50%-3rem)]" />

                  {/* Card */}
                  <div className={cn("flex-1 sm:w-[calc(50%-3rem)] pl-20 sm:pl-0", !isLeft && "sm:text-right")}>
                    <div className="glass-light rounded-2xl p-6 inline-block w-full text-left">
                      <div className="flex items-center gap-3 mb-3">
                        <span className="text-[12px] font-mono font-semibold uppercase tracking-wider" style={{ color: s.color }}>{s.num}</span>
                        <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, ${s.color}40, transparent)` }} />
                      </div>
                      <h3 className="text-[20px] font-semibold text-[#E5E5E5] mb-2" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>{s.title}</h3>
                      <p className="text-[14px] text-[#A3A3A3] leading-[1.65]">{s.body}</p>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * LEADERBOARD - animated bars, hover scale + dim siblings
 * ════════════════════════════════════════════════════════════════════════════ */
type Catalyst = { name: string; formula: string; overpotential: number; tof: number; color: string; abbr: string };
const CATALYSTS: Catalyst[] = [
  { name: "Fe-N-C", formula: "Fe–N₄/C", overpotential: 380, tof: 1540, color: "#10B981", abbr: "Fe" },
  { name: "NiFe-LDH", formula: "NiFe-LDH", overpotential: 240, tof: 1240, color: "#06B6D4", abbr: "Ni" },
  { name: "Pt/C", formula: "Pt/C 20%", overpotential: 110, tof: 912, color: "#3B82F6", abbr: "Pt" },
  { name: "CoP", formula: "CoP nano", overpotential: 210, tof: 670, color: "#8B5CF6", abbr: "Co" },
  { name: "RuO₂", formula: "RuO₂", overpotential: 180, tof: 480, color: "#F59E0B", abbr: "Ru" },
  { name: "MoS₂", formula: "MoS₂ edge", overpotential: 320, tof: 210, color: "#EF4444", abbr: "Mo" },
];

function Leaderboard() {
  const active = useActiveAfter(500);
  const [hovered, setHovered] = useState<number | null>(null);

  const ranges = {
    overpotential: { min: Math.min(...CATALYSTS.map((d) => d.overpotential)), max: Math.max(...CATALYSTS.map((d) => d.overpotential)) },
    tof: { min: Math.min(...CATALYSTS.map((d) => d.tof)), max: Math.max(...CATALYSTS.map((d) => d.tof)) },
  };
  const opWidth = (v: number) => ((ranges.overpotential.max - v) / (ranges.overpotential.max - ranges.overpotential.min)) * 100; // lower is better → wider bar
  const tofWidth = (v: number) => ((v - ranges.tof.min) / (ranges.tof.max - ranges.tof.min)) * 100;

  return (
    <section id="benchmark" className="relative py-24 px-6 sm:px-10">
      <div className="mx-auto max-w-[1100px]">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-10">
          <div className="max-w-[560px]">
            <span className="text-[12px] font-mono font-semibold uppercase tracking-[0.1em] text-[#3B82F6] mb-4 inline-block">• Benchmarking</span>
            <h2 className="text-[clamp(36px,4.5vw,56px)] font-bold leading-[1.08] tracking-[-0.025em] text-[#E5E5E5]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
              Compare catalysts at a glance.
            </h2>
            <p className="mt-4 text-[16px] text-[#A3A3A3] leading-[1.6]">
              Every uploaded dataset is normalised and ranked. Bars animate when scrolled into view. Hover a row to focus it.
            </p>
          </div>
          <div className="flex gap-4 text-[12px] text-[#525252]">
            <span className="inline-flex items-center gap-1.5"><TrendingDown className="h-3.5 w-3.5 text-[#06B6D4]" />overpotential (lower = better)</span>
            <span className="inline-flex items-center gap-1.5"><TrendingUp className="h-3.5 w-3.5 text-[#10B981]" />TOF (higher = better)</span>
          </div>
        </div>

        <div className="rounded-3xl border border-[#2A2A2A] bg-[#161616] overflow-hidden" style={{ boxShadow: "0 8px 32px rgba(15,23,42,0.04)" }}>
          {/* Header */}
          <div className="grid grid-cols-[1fr_1.4fr_1.4fr] gap-4 px-6 sm:px-8 py-4 border-b border-[#2A2A2A] bg-[#0A0A0A]">
            <div className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#525252]">Catalyst</div>
            <div className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#525252]">Overpotential (mV)</div>
            <div className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#525252]">TOF (s⁻¹)</div>
          </div>

          {/* Rows */}
          <div
            className="divide-y divide-[#262626]"
            onMouseLeave={() => setHovered(null)}
          >
            {CATALYSTS.map((c, i) => {
              const isHovered = hovered === i;
              const dimmed = hovered !== null && !isHovered;
              return (
                <div
                  key={c.name}
                  onMouseEnter={() => setHovered(i)}
                  className={cn(
                    "grid grid-cols-[1fr_1.4fr_1.4fr] gap-4 px-6 sm:px-8 py-5 items-center transition-all duration-400 cursor-default",
                    isHovered && "scale-[1.02] shadow-blue-glow z-10 relative bg-[#161616] rounded-xl",
                    dimmed && "opacity-40"
                  )}
                  style={{ transitionTimingFunction: "cubic-bezier(0.25, 1, 0.5, 1)" }}
                >
                  {/* Catalyst cell */}
                  <div className="flex items-center gap-3">
                    <span className="h-10 w-10 rounded-xl flex items-center justify-center text-[12px] font-mono font-bold shrink-0" style={{ background: `${c.color}15`, color: c.color, border: `1px solid ${c.color}30` }}>
                      {c.abbr}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[15px] font-semibold text-[#E5E5E5] truncate">{c.name}</span>
                        {i === 0 && <Trophy className="h-3.5 w-3.5 text-[#F59E0B]" />}
                      </div>
                      <div className="text-[12px] text-[#525252] font-mono truncate">{c.formula}</div>
                    </div>
                  </div>

                  {/* Overpotential bar */}
                  <div>
                    <div className="flex items-baseline gap-2 mb-1.5">
                      <span className="text-[16px] font-mono font-semibold text-[#E5E5E5] tabular-nums">{c.overpotential}</span>
                      <span className="text-[11px] text-[#525252]">mV</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#262626] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: active ? `${opWidth(c.overpotential)}%` : "0%",
                          background: "linear-gradient(90deg, #06B6D4, #3B82F6)",
                          transition: "width 1s cubic-bezier(0.25, 1, 0.5, 1)",
                          transitionDelay: `${i * 0.1}s`,
                        }}
                      />
                    </div>
                  </div>

                  {/* TOF bar */}
                  <div>
                    <div className="flex items-baseline gap-2 mb-1.5">
                      <span className="text-[16px] font-mono font-semibold text-[#E5E5E5] tabular-nums">{c.tof.toLocaleString()}</span>
                      <span className="text-[11px] text-[#525252]">s⁻¹</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#262626] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: active ? `${tofWidth(c.tof)}%` : "0%",
                          background: "linear-gradient(90deg, #3B82F6, #10B981)",
                          transition: "width 1s cubic-bezier(0.25, 1, 0.5, 1)",
                          transitionDelay: `${i * 0.1 + 0.05}s`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between items-center px-6 sm:px-8 py-3 border-t border-[#2A2A2A] bg-[#0A0A0A]">
            <span className="text-[12px] text-[#525252]">Showing 6 catalysts · normalised to 1 M, 25 °C</span>
            <span className="text-[12px] text-[#3B82F6] font-medium hover:underline cursor-pointer">Submit your catalyst →</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAGNETIC CTA - dotted grid + magnetic button
 * ════════════════════════════════════════════════════════════════════════════ */
function MagneticCTA() {
  const setView = useElectrosimStore((s) => s.setView);
  const [hovered, setHovered] = useState(false);
  const mag = useMagnetic<HTMLButtonElement>(0.5, 140);

  return (
    <section className="relative py-24 px-6 sm:px-10 overflow-hidden">
      <div
        className="relative mx-auto max-w-[1100px] rounded-3xl border border-[#2A2A2A] bg-[#161616] overflow-hidden"
        style={{ boxShadow: "0 16px 48px rgba(59,130,246,0.08)" }}
        onMouseMove={(e) => {
          // Tint the dotted grid based on cursor proximity - simple hover-state toggle
          const r = e.currentTarget.getBoundingClientRect();
          const inside = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
          setHovered(inside);
        }}
        onMouseLeave={() => setHovered(false)}
      >
        {/* Dotted grid bg - dots shift color on hover */}
        <div
          className="absolute inset-0 transition-all duration-500"
          style={{
            backgroundImage: `radial-gradient(circle, ${hovered ? "rgba(59,130,246,0.22)" : "rgba(15,23,42,0.10)"} 1.5px, transparent 1.5px)`,
            backgroundSize: "24px 24px",
            transitionTimingFunction: "cubic-bezier(0.25, 1, 0.5, 1)",
          }}
        />
        {/* Gradient glow */}
        <div className="absolute -bottom-32 left-1/2 -translate-x-1/2 h-64 w-3/4 rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(ellipse, rgba(59,130,246,0.25), transparent 70%)" }} />

        <div className="relative px-8 sm:px-16 py-20 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#161616]/80 backdrop-blur px-3.5 py-1.5 mb-8">
            <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
            <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.06em] text-[#A3A3A3]">Trusted by 2,400+ researchers</span>
          </div>
          <h2 className="text-[clamp(36px,5vw,64px)] font-bold leading-[1.05] tracking-[-0.025em] text-[#E5E5E5]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            Run your next <span className="text-gradient-flow">publication</span>
            <br />on ElectroSim.
          </h2>
          <p className="mt-6 text-[17px] text-[#A3A3A3] leading-[1.65] max-w-[520px] mx-auto">
            Free forever for academics. Open-source under MIT. Ship reproducible figures in minutes, not weeks.
          </p>

          <div className="mt-12 flex flex-wrap justify-center gap-4">
            { }
            <button
              ref={mag.ref as React.RefObject<HTMLButtonElement>}
              onMouseMove={mag.onMouseMove}
              onMouseLeave={mag.onMouseLeave}
              style={mag.style as React.CSSProperties}
              onClick={() => setView("role-select")}
              className="magnetic-btn group inline-flex items-center gap-2 rounded-full bg-[#E5E5E5] px-10 py-4 text-[16px] font-semibold text-white hover:bg-[#1E293B]"
            >
              <Zap className="h-4 w-4 fill-white" />
              Launch App
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
            <a
              href="https://github.com/shreshthsinghal/ElectroSim"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#161616] px-10 py-4 text-[16px] font-semibold text-[#E5E5E5] hover:border-[#3B82F6]/40 hover:shadow-sm transition-all duration-300"
              style={{ transitionTimingFunction: "cubic-bezier(0.25, 1, 0.5, 1)" }}
            >
              <Github className="h-4 w-4" /> Star on GitHub
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * FOOTER
 * ════════════════════════════════════════════════════════════════════════════ */
function Footer() {
  const groups = [
    { title: "Product", links: ["Solvers", "Analytics", "Pipeline", "Benchmarking", "Changelog"] },
    { title: "Resources", links: ["Documentation", "API Reference", "Tutorials", "Examples", "FAQ"] },
    { title: "Community", links: ["GitHub", "Discussions", "Contributing", "Code of Conduct", "Roadmap"] },
  ];
  return (
    <footer className="border-t border-[#2A2A2A] bg-[#0A0A0A] mt-auto">
      <div className="mx-auto max-w-[1240px] px-6 sm:px-10 py-14">
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_1fr] gap-10">
          <div>
            <div className="flex items-center gap-2.5">
              <svg width="28" height="28" viewBox="0 0 64 64" fill="none" aria-hidden>
                <defs><linearGradient id="ft-mark" x1="6" y1="32" x2="58" y2="32" gradientUnits="userSpaceOnUse"><stop stopColor="#06B6D4" /><stop offset="0.5" stopColor="#3B82F6" /><stop offset="1" stopColor="#10B981" /></linearGradient></defs>
                <path d="M10 38 C 20 38, 22 18, 32 18 C 42 18, 44 46, 54 46" stroke="url(#ft-mark)" strokeWidth="3.4" strokeLinecap="round" fill="none" />
                <circle cx="32" cy="18" r="3" fill="#3B82F6" />
              </svg>
              <span className="text-[17px] font-semibold tracking-tight text-[#E5E5E5]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
                Electro<span className="text-[#3B82F6]">Sim</span>
              </span>
            </div>
            <p className="mt-4 text-[13px] text-[#525252] leading-[1.65] max-w-[260px]">
              Open-source electrochemical simulation &amp; data analysis. Publication-ready electrochemistry, zero coding required.
            </p>
            <div className="inline-flex items-center gap-2 mt-5 rounded-full border border-[#2A2A2A] bg-[#161616] px-3 py-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
              <span className="text-[12px] text-[#A3A3A3]">All systems operational</span>
            </div>
          </div>
          {groups.map((g) => (
            <div key={g.title}>
              <h4 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#525252] mb-4">{g.title}</h4>
              <ul className="space-y-2.5">
                {g.links.map((l) => (
                  <li key={l}><a href="#" className="text-[13.5px] text-[#A3A3A3] hover:text-[#E5E5E5] transition-colors">{l}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row justify-between items-center gap-3 border-t border-[#2A2A2A] mt-12 pt-6">
          <span className="text-[12px] text-[#525252]">© 2025 ElectroSim · MIT License</span>
          <div className="flex gap-5 text-[12px] text-[#525252]">
            <a href="#" className="hover:text-[#A3A3A3]">Privacy</a>
            <a href="#" className="hover:text-[#A3A3A3]">Terms</a>
            <a href="#" className="hover:text-[#A3A3A3]">License</a>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * LANDING PAGE
 * ════════════════════════════════════════════════════════════════════════════ */
export function LandingPage() {
  // Force the document background to white while the landing page is mounted,
  // so overscroll rubber-banding stays pristine (the global theme is dark for
  // the app shell; the landing page is light).
  useEffect(() => {
    const prev = document.documentElement.style.backgroundColor;
    const prevBody = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = "#161616";
    document.body.style.backgroundColor = "#161616";
    return () => {
      document.documentElement.style.backgroundColor = prev;
      document.body.style.backgroundColor = prevBody;
    };
  }, []);

  return (
    <div className="relative min-h-screen flex flex-col bg-[#0A0A0A] text-[#E5E5E5]">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <Features />
        <WorkflowSection />
        <Leaderboard />
        <MagneticCTA />
        <Footer />
      </main>
    </div>
  );
}
