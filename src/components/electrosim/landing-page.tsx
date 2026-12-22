"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import {
  Sun,
  Moon,
  Menu,
  X,
  ArrowRight,
  ChevronRight,
  Zap,
  FileText,
  FlaskConical,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";
import { useThemeStore } from "@/lib/theme";

/* ════════════════════════════════════════════════════════════════════════════
 * ElectroSim Landing Page v2 - Gestalt logo, dual theme, splash animation
 * ════════════════════════════════════════════════════════════════════════════ */

// ── Gestalt Logo: Waveform Monogram "E" ─────────────────────────────────────
function LogoMark({ size = 32, color = "currentColor" }: { size?: number; color?: string }) {
  // A single continuous stroke that reads as a CV peak AND completes into an "E"
  // via closure. The path traces: down-stroke (cathodic wave) → peak → up-stroke
  // (anodic wave) → horizontal closure bars forming the E.
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M8 10 L8 38 M8 10 L34 10 M8 24 L26 24 M8 38 L34 38"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* The waveform "tail" that gives it the CV character */}
      <path
        d="M34 10 C36 10, 38 14, 40 24 C42 34, 44 38, 46 38"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
        opacity="0.7"
      />
    </svg>
  );
}

function LogoLockup({ size = 32, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={size} color={color} />
      <span
        className="font-bold tracking-tight"
        style={{ fontSize: size * 0.6, fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}
      >
        ElectroSim
      </span>
    </div>
  );
}

// ── Splash Animation ────────────────────────────────────────────────────────
// Gate to first visit per session (sessionStorage, not localStorage) so a refresh
// during the same browser session skips the splash, but a new session shows it.
const SPLASH_FLAG = "electrosim_splash_seen";

function shouldShowSplash(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return !window.sessionStorage.getItem(SPLASH_FLAG);
  } catch {
    return true;
  }
}

function markSplashSeen() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SPLASH_FLAG, "1");
  } catch {
    /* sessionStorage may be unavailable (private mode) - non-fatal */
  }
}

function Splash({ onComplete }: { onComplete: () => void }) {
  const prefersReducedMotion = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    // Always mark as seen the moment the splash mounts, so a mid-animation
    // navigation still records the visit.
    markSplashSeen();
    if (prefersReducedMotion) {
      onComplete();
      return;
    }
    const timer = setTimeout(onComplete, 1800);
    return () => clearTimeout(timer);
  }, [onComplete, prefersReducedMotion]);

  if (prefersReducedMotion) return null;

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      style={{ background: "var(--bg)" }}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <motion.div
        className="flex items-center gap-3"
        initial={{ scale: 1 }}
        animate={{ scale: 1 }}
      >
        <svg width="64" height="64" viewBox="0 0 48 48" fill="none">
          <motion.path
            d="M8 10 L8 38 M8 10 L34 10 M8 24 L26 24 M8 38 L34 38"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.8, ease: "easeInOut" }}
          />
          <motion.path
            d="M34 10 C36 10, 38 14, 40 24 C42 34, 44 38, 46 38"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.6, ease: "easeInOut", delay: 0.5 }}
          />
        </svg>
        <motion.span
          className="font-bold text-2xl tracking-tight"
          style={{
            fontFamily: "var(--font-space-grotesk), system-ui, sans-serif",
            color: "var(--text-primary)",
          }}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3, delay: 0.9 }}
        >
          ElectroSim
        </motion.span>
      </motion.div>
    </motion.div>
  );
}

// ── CV Chart ─────────────────────────────────────────────────────────────────
// A real cyclic voltammogram, not an illustration: a reversible one-electron
// couple simulated with ElectroSim's validated solver (ml/sim.py, Λ = 10⁴),
// 1 mM, A = 0.0707 cm², D = 1×10⁻⁵ cm²/s, 100 mV/s, 298 K, scanned from
// +308 mV to −308 mV vs E°′ and back. IUPAC convention: potential increases
// to the right, cathodic (reduction) current is negative.
// Checks: i_pc = 19.0 µA (Randles–Ševčík 19.0 µA), ΔEp = 58 mV, i_pa/i_pc = 1.01.
const DEMO_CV: [number, number][] = [[307.8,-0.0],[300.1,-0.0],[292.4,-0.0],[284.7,-0.0],[277.0,-0.0],[269.3,-0.0],[261.6,-0.0],[253.8,-0.0],[246.1,-0.0],[238.4,-0.0],[230.7,-0.01],[223.0,-0.01],[214.8,-0.01],[207.1,-0.01],[199.4,-0.02],[191.7,-0.02],[184.0,-0.03],[176.3,-0.04],[168.5,-0.06],[160.8,-0.08],[153.1,-0.11],[145.4,-0.15],[137.7,-0.2],[129.5,-0.27],[121.8,-0.37],[114.1,-0.49],[106.4,-0.66],[98.7,-0.88],[91.0,-1.18],[83.2,-1.57],[75.5,-2.08],[67.8,-2.75],[60.1,-3.59],[52.4,-4.64],[44.7,-5.93],[36.5,-7.56],[28.8,-9.31],[21.1,-11.21],[13.4,-13.14],[5.7,-14.97],[-2.1,-16.56],[-9.8,-17.79],[-17.5,-18.6],[-25.2,-18.97],[-28.8,-19.01],[-32.9,-18.96],[-40.6,-18.63],[-48.8,-18.04],[-56.5,-17.35],[-64.2,-16.6],[-71.9,-15.83],[-79.6,-15.08],[-87.4,-14.37],[-95.1,-13.71],[-102.8,-13.11],[-110.5,-12.55],[-118.2,-12.05],[-125.9,-11.6],[-134.1,-11.16],[-141.8,-10.79],[-149.5,-10.45],[-157.2,-10.15],[-164.9,-9.87],[-172.7,-9.61],[-180.4,-9.37],[-188.1,-9.15],[-195.8,-8.94],[-203.5,-8.75],[-211.2,-8.57],[-218.9,-8.4],[-227.1,-8.24],[-234.8,-8.09],[-242.5,-7.95],[-250.2,-7.82],[-258.0,-7.69],[-265.7,-7.57],[-273.4,-7.46],[-281.1,-7.35],[-288.8,-7.25],[-296.5,-7.15],[-304.2,-7.05],[-304.2,-6.95],[-296.5,-6.87],[-288.8,-6.78],[-281.1,-6.7],[-273.4,-6.62],[-265.7,-6.55],[-258.0,-6.47],[-250.2,-6.4],[-242.5,-6.33],[-234.8,-6.27],[-227.1,-6.2],[-218.9,-6.13],[-211.2,-6.07],[-203.5,-6.01],[-195.8,-5.95],[-188.1,-5.88],[-180.4,-5.82],[-172.7,-5.76],[-164.9,-5.69],[-157.2,-5.61],[-149.5,-5.53],[-141.8,-5.44],[-134.1,-5.34],[-125.9,-5.21],[-118.2,-5.05],[-110.5,-4.87],[-102.8,-4.63],[-95.1,-4.34],[-87.4,-3.96],[-79.6,-3.48],[-71.9,-2.86],[-64.2,-2.08],[-56.5,-1.11],[-48.8,0.09],[-40.6,1.63],[-32.9,3.3],[-25.2,5.16],[-17.5,7.12],[-9.8,9.06],[-2.1,10.82],[5.7,12.29],[13.4,13.36],[21.1,13.99],[28.8,14.21],[29.3,14.21],[36.5,14.06],[44.7,13.62],[52.4,13.01],[60.1,12.31],[67.8,11.57],[75.5,10.84],[83.2,10.13],[91.0,9.47],[98.7,8.86],[106.4,8.3],[114.1,7.8],[121.8,7.35],[129.5,6.94],[137.7,6.54],[145.4,6.21],[153.1,5.91],[160.8,5.64],[168.5,5.39],[176.3,5.16],[184.0,4.95],[191.7,4.76],[199.4,4.58],[207.1,4.42],[214.8,4.26],[223.0,4.11],[230.7,3.98],[238.4,3.85],[246.1,3.74],[253.8,3.62],[261.6,3.52],[269.3,3.42],[277.0,3.33],[284.7,3.24],[292.4,3.16],[300.1,3.08],[308.3,2.99]];
const DEMO_PEAK_C = 44; // index of the cathodic peak in DEMO_CV
const DEMO_PEAK_A = 125; // index of the anodic peak in DEMO_CV

function CVChart() {
  const width = 600;
  const height = 300;
  const pad = { l: 48, r: 16, t: 14, b: 40 };
  const eMin = -320, eMax = 320, iMin = -24, iMax = 24;
  const sx = (e: number) => pad.l + ((e - eMin) / (eMax - eMin)) * (width - pad.l - pad.r);
  const sy = (i: number) => pad.t + ((iMax - i) / (iMax - iMin)) * (height - pad.t - pad.b);
  const path = DEMO_CV.map(([e, i], k) => `${k === 0 ? "M" : "L"} ${sx(e).toFixed(1)} ${sy(i).toFixed(1)}`).join(" ");
  const [eC, iC] = DEMO_CV[DEMO_PEAK_C];
  const [eA, iA] = DEMO_CV[DEMO_PEAK_A];
  const prefersReducedMotion = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const mono = "var(--font-jetbrains-mono), monospace";
  const xTicks = [-300, -150, 0, 150, 300];
  const yTicks = [-20, -10, 0, 10, 20];
  const [e0, i0] = DEMO_CV[0];
  const [e1, i1] = DEMO_CV[6];

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img"
        aria-label="Simulated cyclic voltammogram of a reversible one-electron couple: cathodic peak at −29 mV, anodic peak at +29 mV, 19 µA">
        {/* Grid + ticks */}
        {xTicks.map((e) => (
          <g key={`x${e}`}>
            <line x1={sx(e)} x2={sx(e)} y1={pad.t} y2={height - pad.b} stroke="var(--border)" strokeWidth="0.75" opacity="0.6" />
            <text x={sx(e)} y={height - pad.b + 16} textAnchor="middle" fontSize="10" fill="var(--text-secondary)" fontFamily={mono}>{e}</text>
          </g>
        ))}
        {yTicks.map((i) => (
          <g key={`y${i}`}>
            <line x1={pad.l} x2={width - pad.r} y1={sy(i)} y2={sy(i)} stroke="var(--border)" strokeWidth={i === 0 ? 1 : 0.75} opacity={i === 0 ? 1 : 0.6} strokeDasharray={i === 0 ? "4 4" : undefined} />
            <text x={pad.l - 8} y={sy(i) + 3} textAnchor="end" fontSize="10" fill="var(--text-secondary)" fontFamily={mono}>{i}</text>
          </g>
        ))}

        {/* The voltammogram */}
        <motion.path
          d={path}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : 1.4, ease: "easeInOut", delay: 0.3 }}
        />

        {/* Scan direction: starts at the positive end and sweeps negative */}
        <line x1={sx(e0)} y1={sy(i0) - 10} x2={sx(e1)} y2={sy(i1) - 10} stroke="var(--text-secondary)" strokeWidth="1.2" markerEnd="url(#cv-arrow)" />
        <defs>
          <marker id="cv-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--text-secondary)" />
          </marker>
        </defs>
        <text x={sx(e0) - 4} y={sy(i0) - 16} textAnchor="end" fontSize="10" fill="var(--text-secondary)">start</text>

        {/* Peaks */}
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: prefersReducedMotion ? 0 : 1.5, duration: 0.3 }}>
          <circle cx={sx(eC)} cy={sy(iC)} r="4.5" fill="#EF4444" />
          <text x={sx(eC) + 10} y={sy(iC) + 4} fontSize="10.5" fill="var(--text-primary)" fontFamily={mono}>{`E_pc ${Math.round(eC)} mV`}</text>
          <circle cx={sx(eA)} cy={sy(iA)} r="4.5" fill="#10B981" />
          <text x={sx(eA) + 10} y={sy(iA) + 4} fontSize="10.5" fill="var(--text-primary)" fontFamily={mono}>{`E_pa +${Math.round(eA)} mV`}</text>
        </motion.g>

        {/* Axis titles */}
        <text x={(pad.l + width - pad.r) / 2} y={height - 4} textAnchor="middle" fontSize="11" fill="var(--text-secondary)" fontFamily={mono}>
          E − E°′ (mV)
        </text>
        <text x={-(pad.t + height - pad.b) / 2} y={12} textAnchor="middle" fontSize="11" fill="var(--text-secondary)" fontFamily={mono} transform="rotate(-90)">
          Current (µA)
        </text>
      </svg>
    </div>
  );
}

// ── Metrics readout ─────────────────────────────────────────────────────────
function MetricReadout({ label, value, unit, delay, title }: { label: string; value: string; unit: string; delay: number; title?: string }) {
  return (
    <motion.div
      className="flex flex-col gap-0.5 rounded-lg border p-3 cursor-help"
      style={{ borderColor: "var(--border)", background: "var(--bg-subtle)" }}
      title={title}
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.3 }}
    >
      <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>{label}</span>
      <span className="font-mono text-base font-semibold" style={{ color: "var(--text-primary)", fontFamily: "var(--font-jetbrains-mono), monospace" }}>
        {value} <span className="text-xs" style={{ color: "var(--text-secondary)" }}>{unit}</span>
      </span>
    </motion.div>
  );
}

// ── Scroll reveal wrapper ───────────────────────────────────────────────────
function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });
  const prefersReducedMotion = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  return (
    <motion.div
      ref={ref}
      className={className}
      initial={prefersReducedMotion ? {} : { opacity: 0, y: 24 }}
      animate={isInView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

// ── Nav ─────────────────────────────────────────────────────────────────────
function Nav({ theme, toggleTheme }: { theme: "light" | "dark"; toggleTheme: () => void }) {
  const setView = useElectrosimStore((s) => s.setView);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const links = [
    { label: "Solvers", href: "#solvers" },
    { label: "Workflow", href: "#workflow" },
    { label: "Benchmark", href: "#benchmark" },
    { label: "Docs", href: "#docs" },
  ];

  const handleNavClick = (href: string) => {
    setMobileOpen(false);
    const el = document.querySelector(href);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <nav
      className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
      style={{
        background: "var(--bg)",
        borderBottom: `1px solid ${scrolled ? "var(--border)" : "transparent"}`,
        boxShadow: scrolled ? "0 1px 3px rgba(0,0,0,0.04)" : "none",
      }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 h-16">
        <LogoLockup size={28} color="var(--text-primary)" />

        <div className="hidden md:flex items-center gap-1">
          {links.map((l) => (
            <button
              key={l.label}
              onClick={() => handleNavClick(l.href)}
              className="px-3 py-1.5 text-sm font-medium rounded-lg transition-colors hover:bg-[var(--bg-subtle)]"
              style={{ color: "var(--text-secondary)" }}
            >
              {l.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {/* Theme toggle */}
          <button
            onClick={toggleTheme}
            className="relative h-9 w-9 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)]"
            aria-label="Toggle theme"
            style={{ border: `1px solid var(--border)` }}
          >
            <AnimatePresence mode="wait">
              {theme === "light" ? (
                <motion.div key="sun" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Sun className="h-4 w-4" style={{ color: "var(--text-primary)" }} />
                </motion.div>
              ) : (
                <motion.div key="moon" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Moon className="h-4 w-4" style={{ color: "var(--text-primary)" }} />
                </motion.div>
              )}
            </AnimatePresence>
          </button>

          {/* CTA */}
          <button
            onClick={() => setView(useElectrosimStore.getState().role ? "studio" : "role-select")}
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition-transform hover:scale-[1.02]"
            style={{
              background: "var(--accent)",
              color: "var(--accent-contrast)",
            }}
          >
            Open Workspace
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          {/* Mobile menu button */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden h-9 w-9 rounded-lg flex items-center justify-center"
            style={{ border: `1px solid var(--border)` }}
            aria-label="Menu"
          >
            {mobileOpen ? <X className="h-4 w-4" style={{ color: "var(--text-primary)" }} /> : <Menu className="h-4 w-4" style={{ color: "var(--text-primary)" }} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="md:hidden overflow-hidden"
            style={{ background: "var(--bg)", borderTop: `1px solid var(--border)` }}
          >
            <div className="px-5 py-4 space-y-1">
              {links.map((l) => (
                <button
                  key={l.label}
                  onClick={() => handleNavClick(l.href)}
                  className="block w-full text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-[var(--bg-subtle)]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {l.label}
                </button>
              ))}
              <button
                onClick={() => { setMobileOpen(false); setView(useElectrosimStore.getState().role ? "studio" : "role-select"); }}
                className="block w-full text-left px-3 py-2 text-sm font-semibold rounded-lg"
                style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
              >
                Open Workspace
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}

// ── Hero ────────────────────────────────────────────────────────────────────
function Hero() {
  const setView = useElectrosimStore((s) => s.setView);

  return (
    <section className="pt-24 pb-16 px-5">
      <div className="mx-auto max-w-6xl">
        {/* Changelog pill */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex justify-center mb-6"
        >
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border)",
              color: "var(--text-secondary)",
            }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--accent)" }} />
            New: More accurate kinetics extraction
          </span>
        </motion.div>

        {/* Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-center text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.1] mb-4"
          style={{ color: "var(--text-primary)", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}
        >
          Publication-ready<br />electrochemistry, zero coding.
        </motion.h1>

        {/* Subheadline */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="text-center text-lg max-w-xl mx-auto mb-6"
          style={{ color: "var(--text-secondary)" }}
        >
          Run cyclic voltammetry simulations, identify reaction mechanisms automatically, and export figures - all in your browser.
        </motion.p>

        {/* Trust line */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="text-center text-sm mb-8"
          style={{ color: "var(--text-secondary)" }}
        >
          Free &amp; open-source
        </motion.p>

        {/* CTAs */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.35 }}
          className="flex flex-wrap justify-center gap-3 mb-12"
        >
          <button
            onClick={() => setView(useElectrosimStore.getState().role ? "studio" : "role-select")}
            className="inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-sm font-semibold transition-transform hover:scale-[1.02]"
            style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
          >
            Open Workspace
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            onClick={() => document.querySelector("#workflow")?.scrollIntoView({ behavior: "smooth" })}
            className="inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ border: "1px solid var(--border)", color: "var(--text-primary)" }}
          >
            See how it works
            <ChevronRight className="h-4 w-4" />
          </button>
        </motion.div>

        {/* CV Chart demo */}
        <motion.div
          className="mx-auto max-w-2xl rounded-xl p-6"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          style={{ background: "var(--bg-subtle)", border: "1px solid var(--border)" }}
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>Simulated with ElectroSim</span>
            <div className="flex gap-2 text-[11px] font-mono" style={{ color: "var(--text-secondary)", fontFamily: "var(--font-jetbrains-mono), monospace" }}>
              <span>Reversible, n = 1</span>
              <span>·</span>
              <span>100 mV/s</span>
              <span>·</span>
              <span>1 mM</span>
            </div>
          </div>

          <CVChart />

          {/* Metrics readout */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
            <MetricReadout label="ΔEₚ" value="58" unit="mV" delay={1.4} title="Peak separation - 57–59 mV for a fast one-electron couple at 25 °C" />
            <MetricReadout label="i_pa / i_pc" value="1.01" unit="" delay={1.5} title="Peak current ratio, return peak measured from the decaying forward current (Nicholson 1966) - ≈ 1 when the product is stable" />
            <MetricReadout label="i_pc" value="19.0" unit="µA" delay={1.6} title="Cathodic peak current - matches the Randles–Ševčík equation (19.0 µA for 1 mM, 0.0707 cm², D = 1×10⁻⁵ cm²/s)" />
            <MetricReadout label="E½" value="0" unit="mV vs E°′" delay={1.7} title="Midpoint of the two peaks - equals the formal potential for equal diffusion coefficients" />
          </div>
        </motion.div>
      </div>
    </section>
  );
}

// ── Audience section ────────────────────────────────────────────────────────
// Simplified to a single static, non-interactive line of text (no tabs, cards, or bullets).
function AudienceSection() {
  return (
    <section className="py-16 px-5">
      <div className="mx-auto max-w-3xl text-center">
        <Reveal>
          <p
            className="text-base sm:text-lg leading-relaxed"
            style={{ color: "var(--text-secondary)" }}
          >
            Built for students learning the fundamentals, professors running a classroom,
            and researchers publishing results.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

// ── Solvers & Analytics ─────────────────────────────────────────────────────
function Solvers() {
  const cards = [
    {
      title: "FIRM Solver",
      desc: "Implicit solver optimized for catalytic systems. Handles high reaction rates without instability.",
      icon: Zap,
    },
    {
      title: "Automated Mechanism ID",
      desc: "Automatically identifies your reaction mechanism from experimental data.",
      icon: FlaskConical,
    },
  ];

  return (
    <section id="solvers" className="py-16 px-5" style={{ background: "var(--bg-subtle)" }}>
      <div className="mx-auto max-w-4xl">
        <Reveal>
          <h2 className="text-3xl font-bold tracking-tight mb-2" style={{ color: "var(--text-primary)", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            The engine room.
          </h2>
          <p className="text-sm mb-10" style={{ color: "var(--text-secondary)" }}>
            A robust numerical solver and an automated mechanism ID engine, all running in your browser.
          </p>
        </Reveal>

        <div className="grid md:grid-cols-2 gap-4">
          {cards.map((card, i) => (
            <Reveal key={card.title} delay={i * 0.1}>
              <div
                className="h-full rounded-xl p-6 transition-shadow hover:shadow-sm"
                style={{ background: "var(--bg)", border: "1px solid var(--border)" }}
              >
                <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: "var(--bg-subtle)" }}>
                  <card.icon className="h-5 w-5" style={{ color: "var(--accent)" }} />
                </div>
                <h3 className="text-base font-semibold mb-2" style={{ color: "var(--text-primary)" }}>{card.title}</h3>
                <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>{card.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Workflow ────────────────────────────────────────────────────────────────
function Workflow() {
  const steps = [
    { num: "01", title: "Upload your data", desc: "Drop a CSV of potential vs. current. Or start from simulation parameters - scan rate, k_cat, solver." },
    { num: "02", title: "Simulate & analyze", desc: "The engine runs the solver, detects peaks, classifies the mechanism, and extracts kinetic parameters via FOWA." },
    { num: "03", title: "Export your figure", desc: "Download a publication-ready figure with journal-specific presets (JACS, ACS Catalysis, Angewandte, Electrochimica Acta)." },
  ];

  return (
    <section id="workflow" className="py-20 px-5">
      <div className="mx-auto max-w-4xl">
        <Reveal>
          <h2 className="text-center text-3xl font-bold tracking-tight mb-2" style={{ color: "var(--text-primary)", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            From raw data to published figure.
          </h2>
          <p className="text-center text-sm mb-12" style={{ color: "var(--text-secondary)" }}>
            Three steps. No code.
          </p>
        </Reveal>

        <div className="space-y-4">
          {steps.map((step, i) => (
            <Reveal key={step.num} delay={i * 0.15}>
              <div className="flex items-start gap-5 rounded-xl p-6" style={{ background: "var(--bg-subtle)", border: "1px solid var(--border)" }}>
                <span className="font-mono text-2xl font-bold shrink-0" style={{ color: "var(--accent)", fontFamily: "var(--font-jetbrains-mono), monospace" }}>
                  {step.num}
                </span>
                <div>
                  <h3 className="text-base font-semibold mb-1" style={{ color: "var(--text-primary)" }}>{step.title}</h3>
                  <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>{step.desc}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Benchmark ───────────────────────────────────────────────────────────────
type BenchmarkRow = { name: string; overpotential: number; tof: number };

function Benchmark() {
  const [catalysts, setCatalysts] = useState<BenchmarkRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/catalysts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((rows: BenchmarkRow[]) => {
        if (cancelled) return;
        setCatalysts(
          [...rows]
            .sort((a, b) => a.overpotential - b.overpotential)
            .map((c) => ({ name: c.name, overpotential: c.overpotential, tof: c.tof }))
        );
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section id="benchmark" className="py-16 px-5" style={{ background: "var(--bg-subtle)" }}>
      <div className="mx-auto max-w-3xl">
        <Reveal>
          <h2 className="text-3xl font-bold tracking-tight mb-2" style={{ color: "var(--text-primary)", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            Compare catalysts at a glance.
          </h2>
          <p className="text-sm mb-8" style={{ color: "var(--text-secondary)" }}>
            Sample values from the ElectroSim catalyst library, sorted by overpotential.
          </p>
        </Reveal>

        <Reveal delay={0.1}>
          <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--border)" }}>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: "var(--bg)" }}>
                  <th className="text-left px-4 py-3 font-semibold" style={{ color: "var(--text-primary)" }}>Catalyst</th>
                  <th className="text-right px-4 py-3 font-semibold" style={{ color: "var(--text-primary)" }}>Overpotential (mV)</th>
                  <th className="text-right px-4 py-3 font-semibold" style={{ color: "var(--text-primary)" }}>TOF (s⁻¹)</th>
                </tr>
              </thead>
              <tbody>
                {catalysts === null && !failed && (
                  <tr style={{ borderTop: "1px solid var(--border)" }}>
                    <td colSpan={3} className="px-4 py-6 text-center" style={{ color: "var(--text-secondary)" }}>
                      Loading catalysts…
                    </td>
                  </tr>
                )}
                {(failed || (catalysts !== null && catalysts.length === 0)) && (
                  <tr style={{ borderTop: "1px solid var(--border)" }}>
                    <td colSpan={3} className="px-4 py-6 text-center" style={{ color: "var(--text-secondary)" }}>
                      Catalyst data isn&apos;t available right now.
                    </td>
                  </tr>
                )}
                {(catalysts ?? []).map((c, i) => (
                  <motion.tr
                    key={c.name}
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.08, duration: 0.3 }}
                    className="transition-colors hover:bg-[var(--bg)]"
                    style={{ borderTop: "1px solid var(--border)" }}
                  >
                    <td className="px-4 py-3 font-medium" style={{ color: "var(--text-primary)" }}>{c.name}</td>
                    <td className="px-4 py-3 text-right font-mono" style={{ color: "var(--text-secondary)", fontFamily: "var(--font-jetbrains-mono), monospace" }}>{c.overpotential}</td>
                    <td className="px-4 py-3 text-right font-mono" style={{ color: "var(--text-secondary)", fontFamily: "var(--font-jetbrains-mono), monospace" }}>{c.tof.toLocaleString()}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ── Final CTA ───────────────────────────────────────────────────────────────
function FinalCTA() {
  const setView = useElectrosimStore((s) => s.setView);

  return (
    <section className="py-20 px-5 text-center">
      <Reveal>
        <h2 className="text-3xl font-bold tracking-tight mb-4" style={{ color: "var(--text-primary)", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
          Start simulating in seconds.
        </h2>
        <p className="text-sm mb-8" style={{ color: "var(--text-secondary)" }}>
          No installation. No registration. Just open and go.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            onClick={() => setView(useElectrosimStore.getState().role ? "studio" : "role-select")}
            className="inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-sm font-semibold transition-transform hover:scale-[1.02]"
            style={{ background: "var(--accent)", color: "var(--accent-contrast)" }}
          >
            Open Workspace
            <ArrowRight className="h-4 w-4" />
          </button>
          <a
            href="/api-doc"
            className="inline-flex items-center gap-1.5 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ border: "1px solid var(--border)", color: "var(--text-primary)" }}
          >
            <FileText className="h-4 w-4" />
            View documentation
          </a>
        </div>
      </Reveal>
    </section>
  );
}

// ── Footer ──────────────────────────────────────────────────────────────────
function Footer() {
  const columns = [
    {
      title: "Product",
      links: ["Solvers", "Analytics", "Pipeline", "Benchmarking"],
    },
    {
      title: "Resources",
      links: ["Documentation", "API Reference", "FAQ"],
    },
    {
      title: "Community",
      links: ["GitHub", "Discussions"],
    },
  ];

  return (
    <footer className="py-12 px-5" style={{ borderTop: "1px solid var(--border)" }}>
      <div className="mx-auto max-w-5xl">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
          <div>
            <LogoLockup size={24} color="var(--text-primary)" />
            <p className="mt-3 text-xs" style={{ color: "var(--text-secondary)" }}>Free &amp; open-source</p>
          </div>
          {columns.map((col) => (
            <div key={col.title}>
              <h4 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-secondary)" }}>{col.title}</h4>
              <ul className="space-y-2">
                {col.links.map((link) => (
                  <li key={link}>
                    <a
                      href={link === "Documentation" ? "/api-doc" : link === "GitHub" ? "https://github.com/shreshthsinghal/ElectroSim" : "#"}
                      className="text-sm hover:underline"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
}

// ── Main component ──────────────────────────────────────────────────────────
export function LandingPage() {
  // Gate splash to first-ever visit per browser session (sessionStorage).
  // Subsequent mounts in the same session skip the splash entirely.
  // null until mounted: the server cannot read sessionStorage, so deciding in
  // the first render made server and client HTML differ (React error #418).
  const [showSplash, setShowSplash] = useState<boolean | null>(null);
  useEffect(() => {
    queueMicrotask(() => setShowSplash(shouldShowSplash()));
  }, []);
  // One shared theme for every page: light by default, the visitor's choice remembered.
  const theme = useThemeStore((st) => st.theme);
  const toggleTheme = useThemeStore((st) => st.toggleTheme);

  // CSS custom properties for the current theme
  const themeVars = theme === "light"
    ? {
        "--bg": "#FFFFFF",
        "--bg-subtle": "#FAFAFA",
        "--text-primary": "#0A0A0A",
        "--text-secondary": "#6B7280",
        "--border": "#E5E7EB",
        "--accent": "#2563EB",
        "--accent-contrast": "#FFFFFF",
      }
    : {
        "--bg": "#0A0A0B",
        "--bg-subtle": "#111113",
        "--text-primary": "#F5F5F5",
        "--text-secondary": "#9CA3AF",
        "--border": "#27272A",
        "--accent": "#3B82F6",
        "--accent-contrast": "#0A0A0B",
      };

  return (
    <>
      <AnimatePresence>
        {showSplash === true && <Splash onComplete={() => setShowSplash(false)} />}
      </AnimatePresence>

      {/* Page content: hidden until splash completes */}
      <motion.div
        data-theme={theme}
        style={{
          ...themeVars,
          background: "var(--bg)",
          color: "var(--text-primary)",
          minHeight: "100vh",
          transition: "background 0.3s, color 0.3s",
          visibility: showSplash === false ? "visible" : "hidden",
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: showSplash === false ? 1 : 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      >
        <Nav theme={theme} toggleTheme={toggleTheme} />
        <main>
          <Hero />
          <AudienceSection />
          <Solvers />
          <Workflow />
          <Benchmark />
          <FinalCTA />
          <Footer />
        </main>
      </motion.div>
    </>
  );
}
