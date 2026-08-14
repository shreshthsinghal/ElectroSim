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
  GitBranch,
  FileText,
  BarChart3,
  FlaskConical,
  GraduationCap,
  Presentation,
  Microscope,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";

/* ════════════════════════════════════════════════════════════════════════════
 * ElectroSim Landing Page v2 — Gestalt logo, dual theme, splash animation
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
function Splash({ onComplete }: { onComplete: () => void }) {
  const prefersReducedMotion = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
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

// ── CV Chart (smooth Catmull-Rom spline, animated draw-in) ──────────────────
function generateCVCurve(): { x: number; y: number }[] {
  // Generate a classic "duck-shaped" reversible CV matching the reference:
  // - Start slightly above baseline (small positive current)
  // - Rise UP to anodic peak (GREEN dot, above zero) at ~30% of sweep
  // - Fall DOWN crossing zero, to cathodic trough (RED dot, below zero) at ~70%
  // - Recover back toward baseline
  const points: { x: number; y: number }[] = [];
  const N = 200;
  const baseline = 0.50; // y=0.5 is the zero-current line in SVG coords (y increases downward)

  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const x = 0.06 + t * 0.88; // x from 0.06 to 0.94

    // The CV is a single continuous sweep. We model it as:
    // y(t) = baseline - anodic_peak(t) + cathodic_trough(t)
    // where anodic_peak is a Gaussian centered at t=0.25 (positive current, goes UP = y decreases)
    // and cathodic_trough is a Gaussian centered at t=0.65 (negative current, goes DOWN = y increases)

    // Anodic peak (above baseline, positive current)
    // Gaussian: exp(-((t - 0.25) * 8)^2) * 0.30
    const anodic = Math.exp(-Math.pow((t - 0.25) * 8, 2)) * 0.30;

    // Cathodic trough (below baseline, negative current)
    // Gaussian: exp(-((t - 0.65) * 8)^2) * 0.26
    const cathodic = Math.exp(-Math.pow((t - 0.65) * 8, 2)) * 0.26;

    // Small baseline drift: starts slightly positive, ends slightly positive
    const drift = 0.02 * Math.sin(t * Math.PI);

    // SVG y increases downward, so:
    // - positive current (anodic) → y decreases (goes up on screen)
    // - negative current (cathodic) → y increases (goes down on screen)
    const y = baseline - anodic + cathodic + drift;

    points.push({ x, y });
  }
  return points;
}

function cvToPath(points: { x: number; y: number }[], width: number, height: number): string {
  // Catmull-Rom spline interpolation for smooth curves
  if (points.length < 2) return "";
  let d = `M ${points[0].x * width} ${points[0].y * height}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    // Catmull-Rom to Bezier conversion
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x * width} ${cp1y * height}, ${cp2x * width} ${cp2y * height}, ${p2.x * width} ${p2.y * height}`;
  }
  return d;
}

function CVChart({ _isInView }: { _isInView?: boolean }) {
  const points = generateCVCurve();
  const width = 600;
  const height = 280;
  const path = cvToPath(points, width, height);
  const prefersReducedMotion = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // Always animate on mount (chart is in the hero, always visible)
  const shouldAnimate = true;

  // Peak positions: anodic at 25% (above baseline, GREEN), cathodic at 65% (below baseline, RED)
  const anodicPeakIdx = Math.floor(points.length * 0.25);
  const cathodicPeakIdx = Math.floor(points.length * 0.65);
  const anodicPeak = points[anodicPeakIdx];
  const cathodicPeak = points[cathodicPeakIdx];

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" style={{ overflow: "visible" }}>
        {/* Grid */}
        <defs>
          <pattern id="grid" width="60" height="40" patternUnits="userSpaceOnUse">
            <path d="M 60 0 L 0 0 0 40" fill="none" stroke="var(--border)" strokeWidth="0.5" opacity="0.5" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="url(#grid)" />

        {/* Zero line */}
        <line x1="0" y1={height * 0.5} x2={width} y2={height * 0.5} stroke="var(--border)" strokeWidth="1" strokeDasharray="4 4" />

        {/* CV curve */}
        <motion.path
          d={path}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={shouldAnimate || prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 1.2, ease: "easeOut", delay: 0.3 }}
        />

        {/* Peak markers — show after curve draws */}
        {shouldAnimate && (
          <>
            {/* Anodic peak (above baseline) — GREEN dot */}
            <motion.circle
              cx={anodicPeak.x * width}
              cy={anodicPeak.y * height}
              r="5"
              fill="#10B981"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: prefersReducedMotion ? 0 : 1.3, duration: 0.3 }}
            />
            <motion.circle
              cx={anodicPeak.x * width}
              cy={anodicPeak.y * height}
              r="5"
              fill="none"
              stroke="#10B981"
              strokeWidth="2"
              initial={{ scale: 1, opacity: 0.6 }}
              animate={prefersReducedMotion ? {} : { scale: 2.5, opacity: 0 }}
              transition={{ delay: 1.5, duration: 1.5, repeat: Infinity }}
            />
            {/* Cathodic peak (below baseline) — RED dot */}
            <motion.circle
              cx={cathodicPeak.x * width}
              cy={cathodicPeak.y * height}
              r="5"
              fill="#EF4444"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: prefersReducedMotion ? 0 : 1.3, duration: 0.3 }}
            />
            <motion.circle
              cx={cathodicPeak.x * width}
              cy={cathodicPeak.y * height}
              r="5"
              fill="none"
              stroke="#EF4444"
              strokeWidth="2"
              initial={{ scale: 1, opacity: 0.6 }}
              animate={prefersReducedMotion ? {} : { scale: 2.5, opacity: 0 }}
              transition={{ delay: 1.5, duration: 1.5, repeat: Infinity }}
            />
          </>
        )}

        {/* Axis labels */}
        <text x={width / 2} y={height + 20} textAnchor="middle" fontSize="11" fill="var(--text-secondary)" fontFamily="var(--font-jetbrains-mono), monospace">
          Potential (mV vs. Ag/AgCl)
        </text>
        <text x={-height / 2} y={-5} textAnchor="middle" fontSize="11" fill="var(--text-secondary)" fontFamily="var(--font-jetbrains-mono), monospace" transform="rotate(-90)">
          Current (µA)
        </text>
      </svg>
    </div>
  );
}

// ── Metrics readout ─────────────────────────────────────────────────────────
function MetricReadout({ label, value, unit, delay }: { label: string; value: string; unit: string; delay: number }) {
  return (
    <motion.div
      className="flex flex-col gap-0.5 rounded-lg border p-3"
      style={{ borderColor: "var(--border)", background: "var(--bg-subtle)" }}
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
            onClick={() => setView("role-select")}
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
                onClick={() => { setMobileOpen(false); setView("role-select"); }}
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
            v2 — FOWA self-consistency validation is now live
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
          Run cyclic voltammetry simulations, identify reaction mechanisms automatically, and export figures — all in your browser.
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
            onClick={() => setView("role-select")}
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
            <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>Live CV demo</span>
            <div className="flex gap-2 text-[11px] font-mono" style={{ color: "var(--text-secondary)", fontFamily: "var(--font-jetbrains-mono), monospace" }}>
              <span>k_cat: 50 s⁻¹</span>
              <span>·</span>
              <span>100 mV/s</span>
              <span>·</span>
              <span>1 mM</span>
            </div>
          </div>

          <CVChart />

          {/* Metrics readout */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
            <MetricReadout label="ΔEₚ" value="59" unit="mV" delay={1.4} />
            <MetricReadout label="I_pc/I_pa" value="1.00" unit="" delay={1.5} />
            <MetricReadout label="Scan rate" value="100" unit="mV/s" delay={1.6} />
            <MetricReadout label="TOF" value="49.3" unit="s⁻¹" delay={1.7} />
          </div>
        </motion.div>
      </div>
    </section>
  );
}

// ── Audience section ────────────────────────────────────────────────────────
function AudienceSection() {
  const [activeTab, setActiveTab] = useState<"students" | "professors" | "researchers">("students");

  const tabs = [
    {
      id: "students" as const,
      label: "Students",
      icon: GraduationCap,
      value: "Learn electrochemistry through interactive visual exploration.",
      points: ["Interactive tutorials with live CV updates", "Parameter exploration playground", "Mechanism identification quizzes"],
    },
    {
      id: "professors" as const,
      label: "Professors",
      icon: Presentation,
      value: "Classroom-ready demos with reproducible assignments and figures.",
      points: ["Create and auto-grade CV analysis assignments", "Lecture mode with live annotations", "Comparative catalyst benchmarking"],
    },
    {
      id: "researchers" as const,
      label: "Researchers",
      icon: Microscope,
      value: "Fast, accurate solvers and publication-ready figures for papers.",
      points: ["Multi-scan FOWA with consistency checks", "Batch processing of multiple CVs", "Export figures in journal-specific formats"],
    },
  ];

  const current = tabs.find((t) => t.id === activeTab)!;

  return (
    <section className="py-16 px-5">
      <div className="mx-auto max-w-4xl">
        <Reveal>
          <h2 className="text-center text-3xl font-bold tracking-tight mb-2" style={{ color: "var(--text-primary)", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            Built for everyone in electrochemistry.
          </h2>
          <p className="text-center text-sm mb-8" style={{ color: "var(--text-secondary)" }}>
            Choose your role to get a tailored experience.
          </p>
        </Reveal>

        {/* Tab buttons */}
        <div className="flex justify-center gap-1 mb-8 rounded-lg p-1" style={{ background: "var(--bg-subtle)", border: "1px solid var(--border)" }}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="flex-1 flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-all"
              style={{
                background: activeTab === tab.id ? "var(--accent)" : "transparent",
                color: activeTab === tab.id ? "var(--accent-contrast)" : "var(--text-secondary)",
              }}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab content with cross-fade */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="rounded-xl p-8 text-center"
            style={{ background: "var(--bg-subtle)", border: "1px solid var(--border)" }}
          >
            <current.icon className="h-10 w-10 mx-auto mb-4" style={{ color: "var(--accent)" }} />
            <p className="text-lg font-medium mb-6" style={{ color: "var(--text-primary)" }}>
              {current.value}
            </p>
            <div className="grid sm:grid-cols-3 gap-3 max-w-2xl mx-auto">
              {current.points.map((point, i) => (
                <div key={i} className="text-sm text-left rounded-lg p-3" style={{ background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text-secondary)" }}>
                  {point}
                </div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

// ── Solvers & Analytics ─────────────────────────────────────────────────────
function Solvers() {
  const cards = [
    {
      title: "FIRM Solver",
      desc: "Fully implicit solver on a non-uniform sinh grid. Achieves high accuracy with 50 nodes — where other solvers need 200.",
      icon: Zap,
    },
    {
      title: "Automated Mechanism ID",
      desc: "Multi-feature scoring engine classifies 8 mechanism types (E, EC, CE, ECE, EE, EC', ECEC) from your CV data with explainable reasoning.",
      icon: FlaskConical,
    },
    {
      title: "Python Pipeline",
      desc: "Run simulations, extract parameters, and generate publication figures — all from your browser. No installation required.",
      icon: GitBranch,
    },
  ];

  return (
    <section id="solvers" className="py-16 px-5" style={{ background: "var(--bg-subtle)" }}>
      <div className="mx-auto max-w-5xl">
        <Reveal>
          <h2 className="text-3xl font-bold tracking-tight mb-2" style={{ color: "var(--text-primary)", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            The engine room.
          </h2>
          <p className="text-sm mb-10" style={{ color: "var(--text-secondary)" }}>
            Three numerical solvers and an AI engine, all running in your browser.
          </p>
        </Reveal>

        <div className="grid md:grid-cols-3 gap-4">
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
    { num: "01", title: "Upload your data", desc: "Drop a CSV of potential vs. current. Or start from simulation parameters — scan rate, k_cat, solver." },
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
function Benchmark() {
  const catalysts = [
    { name: "Fe-porphyrin", overpotential: 420, tof: 1200 },
    { name: "Co-bipyridine", overpotential: 510, tof: 850 },
    { name: "Ni-cyclam", overpotential: 680, tof: 320 },
    { name: "Mn-carbonyl", overpotential: 550, tof: 670 },
    { name: "Cu-phenanthroline", overpotential: 480, tof: 950 },
  ];

  return (
    <section id="benchmark" className="py-16 px-5" style={{ background: "var(--bg-subtle)" }}>
      <div className="mx-auto max-w-3xl">
        <Reveal>
          <h2 className="text-3xl font-bold tracking-tight mb-2" style={{ color: "var(--text-primary)", fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            Compare catalysts at a glance.
          </h2>
          <p className="text-sm mb-8" style={{ color: "var(--text-secondary)" }}>
            Community-submitted benchmark data — see methodology for details.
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
                {catalysts.map((c, i) => (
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
            onClick={() => setView("role-select")}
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
  const [showSplash, setShowSplash] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  // Initialize theme from OS preference
  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    // Use a microtask to avoid synchronous setState in effect
    queueMicrotask(() => {
      setTheme(prefersDark ? "dark" : "light");
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  }, []);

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
        {showSplash && <Splash onComplete={() => setShowSplash(false)} />}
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
          visibility: showSplash ? "hidden" : "visible",
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: showSplash ? 0 : 1 }}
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
