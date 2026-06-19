"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  Star,
  Github,
  Twitter,
  MessageCircle,
  Grid3x3,
  Workflow,
  TerminalSquare,
  Trophy,
  TrendingDown,
  TrendingUp,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  UploadCloud,
  CloudUpload,
  Download,
  Activity,
  Copy,
  Check,
  Menu,
  X,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/* ════════════════════════════════════════════════════════════════════════════
 * HOOKS — scroll reveal + counter animation
 * ════════════════════════════════════════════════════════════════════════════ */
function useInViewRef<T extends HTMLElement>(threshold = 0.1) {
  const ref = useRef<T>(null);
  const inView = useInView(ref, { amount: threshold, once: true });
  return { ref, inView };
}

// Mount-triggered "active" flag — animates shortly after mount regardless of
// scroll position. More reliable than IntersectionObserver across browsers
// (including headless). Real users still see the animation on page load.
function useActiveAfter(delay = 600) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setActive(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return active;
}

function useCounter(target: number, active: boolean, duration = 1500, isK = false) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const start = performance.now();
    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const v = Math.floor(easeOut(p) * target);
      setVal(isK ? Math.floor(v / 100) / 10 : v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, active, duration, isK]);
  return val;
}

/* ════════════════════════════════════════════════════════════════════════════
 * NAV — sticky glassmorphic
 * ════════════════════════════════════════════════════════════════════════════ */
function Navbar() {
  const setView = useElectrosimStore((s) => s.setView);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navLinks = [
    { label: "Solvers", href: "#solvers" },
    { label: "Analytics", href: "#analytics" },
    { label: "Pipeline", href: "#pipeline" },
    { label: "Docs", href: "#docs" },
  ];

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[9999] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#00F5C4] focus:text-[#050B14] focus:font-semibold">
        Skip to main content
      </a>
      <header
        className={cn(
          "sticky top-0 z-[1000] h-16 border-b backdrop-blur-xl transition-all duration-300",
          scrolled
            ? "border-[rgba(255,255,255,0.10)] bg-[rgba(5,11,20,0.92)]"
            : "border-[rgba(255,255,255,0.06)] bg-[rgba(5,11,20,0.82)]"
        )}
      >
        <div className="mx-auto max-w-[1200px] px-6 sm:px-12 h-full flex items-center justify-between">
          <Logo theme="dark" size={28} href="#" />

          <nav className="hidden md:flex items-center gap-8">
            {navLinks.map((link, i) => (
              <a
                key={link.label}
                href={link.href}
                className={cn(
                  "text-[14px] font-medium transition-colors hover:text-[#F0F6FF]",
                  i === 0 ? "text-[#F0F6FF] border-b-2 border-[#00F5C4] pb-1" : "text-[#8899B0]"
                )}
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <a
              href="https://github.com/shreshthsinghal/ElectroSim"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.03)] px-3.5 py-1.5 hover:border-[rgba(255,255,255,0.18)] hover:bg-[rgba(255,255,255,0.06)] transition-all"
            >
              <Github className="h-4 w-4 text-[#F0F6FF]" />
              <Star className="h-3.5 w-3.5 fill-[#FBD24D] text-[#FBD24D]" />
              <span className="text-[13px] font-medium text-[#F0F6FF] readout">12.4k</span>
            </a>
            <button
              onClick={() => setView("studio")}
              className="btn-neon inline-flex items-center gap-1.5 rounded-full bg-[#00F5C4] px-5 py-2 text-[14px] font-semibold text-[#050B14]"
              style={{ boxShadow: "0 0 20px rgba(0,245,196,0.25)" }}
            >
              Launch App
              <ArrowUpRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-2 rounded-lg hover:bg-[rgba(255,255,255,0.06)]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5 text-[#F0F6FF]" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[2000] bg-[#050B14]/95 backdrop-blur-xl md:hidden flex flex-col items-center justify-center gap-8"
          >
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-lg hover:bg-[rgba(255,255,255,0.06)]"
              aria-label="Close menu"
            >
              <X className="h-6 w-6 text-[#F0F6FF]" />
            </button>
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="text-[22px] font-semibold text-[#F0F6FF] hover:text-[#00F5C4] transition-colors"
              >
                {link.label}
              </a>
            ))}
            <button
              onClick={() => {
                setMobileOpen(false);
                setView("studio");
              }}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#00F5C4] px-6 py-3 text-[16px] font-semibold text-[#050B14]"
            >
              Launch App <ArrowUpRight className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * ANNOUNCEMENT CHIP
 * ════════════════════════════════════════════════════════════════════════════ */
function AnnouncementChip() {
  return (
    <div className="flex justify-center mt-10 mb-0">
      <a
        href="#solvers"
        role="status"
        className="group inline-flex items-stretch overflow-hidden rounded-full border border-[rgba(255,255,255,0.10)] hover:border-[rgba(0,245,196,0.25)] transition-colors"
      >
        <span className="inline-flex items-center gap-2 bg-[rgba(255,255,255,0.06)] px-3 py-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#00F5C4] animate-glow-pulse" style={{ color: "#00F5C4" }} />
          <span className="readout text-[12px] font-semibold text-[#00F5C4]">v2.4</span>
        </span>
        <span className="w-px bg-[rgba(255,255,255,0.10)]" />
        <span className="inline-flex items-center px-3.5 py-1.5 text-[12px] text-[#8899B0]">
          FOWA self-consistency validation is now live
          <ArrowRight className="h-3.5 w-3.5 ml-1.5 text-[#00F5C4] inline-block transition-transform group-hover:translate-x-1" />
        </span>
      </a>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * HERO — instrument panel with draw-on CV curve
 * ════════════════════════════════════════════════════════════════════════════ */
function InstrumentPanel() {
  const [drawn, setDrawn] = useState(false);
  const [peaksVisible, setPeaksVisible] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setDrawn(true), 600);
    const t2 = setTimeout(() => setPeaksVisible(true), 2500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // CV curve path (viewBox 0 0 560 320) — realistic cyclic voltammogram
  const fwdPath =
    "M 40 160 C 100 160, 140 155, 170 140 C 200 120, 215 70, 235 50 C 245 42, 255 40, 265 50 C 275 70, 285 110, 300 135 C 320 155, 360 158, 420 158 C 470 158, 510 159, 540 160";
  const revPath =
    "M 540 160 C 510 161, 470 165, 430 180 C 390 200, 360 240, 340 268 C 330 278, 320 282, 310 280 C 300 270, 290 240, 280 210 C 265 180, 230 168, 180 164 C 130 162, 80 161, 40 160";

  return (
    <div className="relative panel-glow">
      <div
        className="relative z-10 rounded-3xl border border-[rgba(255,255,255,0.10)] overflow-hidden"
        style={{
          background: "linear-gradient(145deg, #0D1829, #080F1C)",
          boxShadow: "0 8px 40px rgba(0,0,0,0.60), inset 0 1px 0 rgba(255,255,255,0.06)",
        }}
      >
        {/* Header bar */}
        <div className="h-[42px] flex items-center justify-between px-3.5 border-b border-[rgba(255,255,255,0.06)] bg-[#0F1E30]">
          <div className="flex items-center gap-2.5">
            <span className="flex gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#FF5F56]" />
              <span className="h-2 w-2 rounded-full bg-[#FFBD2E]" />
              <span className="h-2 w-2 rounded-full bg-[#27C93F]" />
            </span>
            <span className="readout text-[12px] text-[#4A6080] ml-1">cv_sim.py</span>
          </div>
          <span className="inline-flex items-center gap-1.5 readout text-[11px] font-semibold text-[#4ADE80]" aria-live="polite" aria-label="Live simulation running">
            <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80] animate-glow-pulse" style={{ color: "#4ADE80" }} />
            <span className="tracking-wider">LIVE</span>
          </span>
        </div>

        {/* Stats strip */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.03)]">
          <div>
            <div className="readout text-[8px] uppercase tracking-wider text-[#4A6080]">K<sub>CAT</sub></div>
            <div className="readout text-[20px] font-bold text-[#00F5C4] tabular-nums leading-tight">1.84 × 10³ <span className="text-[11px] text-[#8899B0] font-normal">s⁻¹</span></div>
          </div>
          <div className="readout text-[11px] text-[#4A6080]">cv_sim.py · 100 mV/s · 0.1 M KCl</div>
        </div>

        {/* Chart area */}
        <div className="relative px-4 pt-4 pb-2">
          <svg viewBox="0 0 560 320" className="w-full h-auto block" role="img" aria-label="Cyclic voltammetry simulation curve">
            <defs>
              <linearGradient id="cv-stroke" x1="40" y1="160" x2="540" y2="160" gradientUnits="userSpaceOnUse">
                <stop stopColor="#00F5C4" />
                <stop offset="1" stopColor="#00C49A" />
              </linearGradient>
            </defs>

            {/* Grid lines */}
            <g stroke="rgba(255,255,255,0.04)" strokeWidth="0.5">
              {[40, 90, 140, 160, 180, 230, 280].map((y) => (
                <line key={`h-${y}`} x1="40" y1={y} x2="540" y2={y} />
              ))}
              {[40, 140, 240, 340, 440, 540].map((x) => (
                <line key={`v-${x}`} x1={x} y1="20" x2={x} y2="300" />
              ))}
            </g>

            {/* Axes */}
            <g stroke="rgba(255,255,255,0.12)" strokeWidth="1">
              <line x1="40" y1="20" x2="40" y2="300" />
              <line x1="40" y1="300" x2="540" y2="300" />
            </g>

            {/* Zero baseline */}
            <line x1="40" y1="160" x2="540" y2="160" stroke="rgba(255,255,255,0.10)" strokeWidth="0.5" strokeDasharray="4 4" />

            {/* Axis labels */}
            <text x="290" y="318" textAnchor="middle" fill="#4A6080" fontSize="10" fontFamily="ui-monospace, monospace">Potential E (V vs Ag/AgCl)</text>
            <text x="14" y="160" textAnchor="middle" fill="#4A6080" fontSize="10" fontFamily="ui-monospace, monospace" transform="rotate(-90 14 160)">Current I (μA)</text>
            <text x="45" y="156" textAnchor="end" fill="#4A6080" fontSize="9" fontFamily="ui-monospace, monospace">0</text>
            <text x="45" y="54" textAnchor="end" fill="#4A6080" fontSize="9" fontFamily="ui-monospace, monospace">+30</text>
            <text x="45" y="272" textAnchor="end" fill="#4A6080" fontSize="9" fontFamily="ui-monospace, monospace">-30</text>

            {/* Forward scan — draw on */}
            <path
              d={fwdPath}
              fill="none"
              stroke="url(#cv-stroke)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                strokeDasharray: 2000,
                strokeDashoffset: drawn ? 0 : 2000,
                transition: "stroke-dashoffset 1.8s ease-in-out",
                filter: "drop-shadow(0 0 4px rgba(0,245,196,0.5))",
              }}
            />
            {/* Reverse scan — dashed */}
            <path
              d={revPath}
              fill="none"
              stroke="rgba(0,245,196,0.40)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="6 3"
              style={{
                opacity: peaksVisible ? 1 : 0,
                transition: "opacity 0.8s ease",
              }}
            />

            {/* Peak markers (appear after draw) */}
            <g style={{ opacity: peaksVisible ? 1 : 0, transition: "opacity 0.6s ease" }}>
              {/* Oxidation peak (top) */}
              <line x1="265" y1="50" x2="265" y2="300" stroke="#FF6B9D" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />
              <circle cx="265" cy="50" r="7" fill="rgba(255,107,157,0.12)" stroke="#FF6B9D" strokeWidth="1.5" />
              <circle cx="265" cy="50" r="3" fill="#FF6B9D" />
              {/* Reduction peak (bottom) */}
              <circle cx="310" cy="280" r="7" fill="rgba(0,245,196,0.14)" stroke="#00F5C4" strokeWidth="1.5" />
              <circle cx="310" cy="280" r="3" fill="#00F5C4" />
            </g>
          </svg>
        </div>

        {/* Bottom metrics strip */}
        <div className="grid grid-cols-4 border-t border-[rgba(255,255,255,0.06)] bg-[#0F1E30]">
          {[
            { label: "ΔE_P", value: "59 mV", color: "#00F5C4" },
            { label: "I_PC/I_PA", value: "0.98", color: "#818CF8" },
            { label: "SCAN RATE", value: "100 mV/s", color: "#F0F6FF" },
            { label: "TOF", value: "912 s⁻¹", color: "#4ADE80", pulse: true },
          ].map((m, i) => (
            <div key={m.label} className={cn("px-3.5 py-2.5", i < 3 && "border-r border-[rgba(255,255,255,0.06)]")}>
              <div className="readout text-[9px] uppercase tracking-wider text-[#4A6080]">{m.label}</div>
              <div className="readout text-[15px] font-semibold tabular-nums mt-0.5 flex items-center gap-1.5" style={{ color: m.color }}>
                {m.pulse && <span className="h-1.5 w-1.5 rounded-full animate-glow-pulse" style={{ backgroundColor: m.color, color: m.color }} />}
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
  const [dragOver, setDragOver] = useState(false);
  const [fileMsg, setFileMsg] = useState<string | null>(null);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const name = e.dataTransfer.files[0]?.name || "file";
    setFileMsg(`✓ ${name} received`);
    setTimeout(() => setFileMsg(null), 2500);
  }, []);

  return (
    <section className="relative">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-12 py-12 sm:py-16">
        <AnnouncementChip />
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.1fr] gap-12 items-center mt-12">
          {/* Left column */}
          <div>
            <h1 className="text-[clamp(44px,5.8vw,72px)] font-extrabold leading-[1.05] tracking-[-0.03em] text-[#F0F6FF] mb-6" style={{ fontFamily: "var(--font-inter)" }}>
              Publication-Ready<br />
              <span className="text-gradient-neon">Electrochemistry.</span><br />
              Zero Coding Required.
            </h1>
            <p className="text-[17px] text-[#8899B0] leading-[1.65] mb-5">
              Simulate cyclic voltammetry with a non-uniform grid solver built for diffusion-gradient precision — no code required.
            </p>
            <div className="flex flex-wrap gap-2 mb-8">
              {["⚡ CV Simulation", "◈ FOWA Extraction", "◉ Peak Detection"].map((pill) => (
                <span key={pill} className="rounded-full border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.06)] px-3.5 py-1 text-[12px] text-[#8899B0]">
                  {pill}
                </span>
              ))}
            </div>

            {/* Upload zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              role="button"
              tabIndex={0}
              aria-label="Upload CV data file"
              className={cn(
                "rounded-2xl border-[1.5px] border-dashed text-center cursor-pointer transition-all duration-200 px-6 py-9 mb-7",
                dragOver
                  ? "border-[#00F5C4] bg-[rgba(0,245,196,0.14)] scale-[1.01]"
                  : fileMsg
                  ? "border-[#4ADE80] bg-[rgba(74,222,128,0.06)]"
                  : "border-[rgba(0,245,196,0.25)] bg-[rgba(255,255,255,0.03)] hover:bg-[rgba(0,245,196,0.14)] hover:border-[#00F5C4]"
              )}
            >
              <UploadCloud className="h-12 w-12 text-[#00F5C4] mx-auto mb-3 animate-float-badge" style={{ animation: "float-badge 2.2s ease-in-out infinite" }} />
              <div className="text-[15px] font-medium text-[#F0F6FF]">
                {fileMsg || "Drop your CV data here"}
              </div>
              {!fileMsg && (
                <div className="mt-1 text-[13px] text-[#8899B0]">
                  or <span className="text-[#00F5C4] underline underline-offset-2">browse files</span> · .csv · .txt · .dat
                </div>
              )}
            </div>

            {/* Action row */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => setView("studio")}
                className="btn-neon inline-flex items-center gap-2 rounded-full bg-[#00F5C4] px-7 py-3 text-[15px] font-semibold text-[#050B14]"
                style={{ boxShadow: "0 0 24px rgba(0,245,196,0.30), 0 2px 8px rgba(0,0,0,0.30)" }}
              >
                Launch App <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#pipeline"
                className="inline-flex items-center gap-2 rounded-full border border-[rgba(255,255,255,0.18)] px-7 py-3 text-[15px] font-medium text-[#F0F6FF] hover:bg-[rgba(255,255,255,0.06)] hover:border-[rgba(0,245,196,0.25)] transition-all"
              >
                View Python API
              </a>
            </div>
            <p className="text-[12px] text-[#4A6080] mt-3">Free &amp; open-source · MIT licensed</p>
          </div>

          {/* Right column — instrument panel */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.8, ease, delay: 0.2 }}
          >
            <InstrumentPanel />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * SOCIAL PROOF BAR
 * ════════════════════════════════════════════════════════════════════════════ */
function SocialProofBar() {
  const institutions = ["MIT", "Stanford", "ETH Zürich", "Oxford", "KAIST", "Caltech", "TU Berlin"];
  return (
    <section className="border-t border-b border-[rgba(255,255,255,0.06)] py-5 overflow-hidden">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-12">
        <div className="flex items-center gap-0 whitespace-nowrap">
          <span className="text-[12px] font-medium text-[#4A6080] shrink-0 pr-6">Trusted by researchers at</span>
          <span className="flex-1 h-px bg-[rgba(255,255,255,0.06)] mr-8" />
          <div className="hidden md:flex items-center">
            {institutions.map((inst, i) => (
              <span key={inst} className="flex items-center">
                <span className="text-[13px] font-medium text-[#4A6080] opacity-55 px-5">{inst}</span>
                {i < institutions.length - 1 && <span className="text-[#4A6080] opacity-40">·</span>}
              </span>
            ))}
          </div>
          {/* Mobile marquee */}
          <div className="md:hidden overflow-hidden flex-1">
            <div className="flex animate-marquee">
              {[...institutions, ...institutions].map((inst, i) => (
                <span key={i} className="text-[13px] font-medium text-[#4A6080] opacity-55 px-5 shrink-0">
                  {inst}<span className="ml-10 text-[#4A6080] opacity-40">·</span>
                </span>
              ))}
            </div>
          </div>
          <span className="hidden md:block flex-1 h-px bg-[rgba(255,255,255,0.06)] ml-8" />
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * FEATURES — 3 cards with accent bars + visualizations + code block
 * ════════════════════════════════════════════════════════════════════════════ */
function FeatureCard1() {
  // FIRM Solver — non-uniform grid viz
  const lines: number[] = [];
  for (let i = 0; i < 12; i++) {
    const x = 10 + Math.pow(i, 1.7) * 2.2;
    if (x <= 200) lines.push(x);
  }
  return (
    <article className="group relative rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[#080F1C] p-7 overflow-hidden transition-all duration-200 hover:bg-[#0D1829] hover:border-[rgba(255,255,255,0.18)] hover:-translate-y-1 hover:shadow-[0_8px_40px_rgba(0,0,0,0.60)]">
      <div className="absolute top-0 left-0 right-0 h-[3px] rounded-t-2xl bg-[#00F5C4]" />
      <div className="flex justify-between items-start mb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[rgba(0,245,196,0.10)] border border-[rgba(0,245,196,0.25)] text-[#00F5C4]">
          <Grid3x3 className="h-5 w-5" />
        </div>
        <span className="readout text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[rgba(251,210,77,0.18)] text-[#FBD24D] border border-[rgba(251,210,77,0.25)]">
          48× faster
        </span>
      </div>
      <h3 className="text-[22px] font-semibold text-[#F0F6FF] mb-2" style={{ fontFamily: "var(--font-inter)" }}>FIRM Solver</h3>
      <p className="text-[14px] text-[#8899B0] leading-relaxed mb-5">
        Fully Implicit Runge–Kutta on a non-uniform sinh grid that adapts near the electrode — capturing sharp diffusion gradients with a fraction of the nodes.
      </p>
      {/* Visualization: electrode + concentration curve + non-uniform grid */}
      <svg viewBox="0 0 210 120" className="w-full h-[120px] block mb-4">
        <line x1="10" y1="0" x2="10" y2="120" stroke="#00F5C4" strokeWidth="2" />
        <text x="13" y="70" fontSize="9" fill="#4A6080" fontFamily="ui-monospace, monospace" transform="rotate(90 13 70)">electrode</text>
        <g stroke="rgba(255,255,255,0.10)" strokeWidth="0.5">
          {lines.map((x, i) => (
            <line key={i} x1={x} y1="10" x2={x} y2="110" />
          ))}
        </g>
        <path d="M 10 95 C 40 95, 80 70, 120 45 C 160 25, 190 18, 205 15" fill="none" stroke="#00F5C4" strokeWidth="2" strokeLinecap="round" />
        <text x="135" y="38" fontSize="9" fill="#00F5C4" fontFamily="ui-monospace, monospace">C(x,t)</text>
        <text x="195" y="115" fontSize="9" fill="#4A6080" fontFamily="ui-monospace, monospace">bulk</text>
      </svg>
      <div className="flex flex-wrap gap-2">
        {["Crank-Nicolson", "sinh spacing"].map((chip) => (
          <span key={chip} className="readout text-[11px] rounded-full bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.10)] px-2.5 py-1 text-[#8899B0]">{chip}</span>
        ))}
      </div>
    </article>
  );
}

function FeatureCard2() {
  // Automated Mechanism ID — Venn + confidence bar
  return (
    <article className="group relative rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[#080F1C] p-7 overflow-hidden transition-all duration-200 hover:bg-[#0D1829] hover:border-[rgba(255,255,255,0.18)] hover:-translate-y-1 hover:shadow-[0_8px_40px_rgba(0,0,0,0.60)]">
      <div className="absolute top-0 left-0 right-0 h-[3px] rounded-t-2xl bg-[#818CF8]" />
      <div className="flex justify-between items-start mb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[rgba(129,140,248,0.10)] border border-[rgba(129,140,248,0.25)] text-[#818CF8]">
          <Workflow className="h-5 w-5" />
        </div>
        <span className="readout text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[rgba(0,245,196,0.14)] text-[#00F5C4] border border-[rgba(0,245,196,0.25)] inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80]" />
          98.7% match
        </span>
      </div>
      <h3 className="text-[22px] font-semibold text-[#F0F6FF] mb-2" style={{ fontFamily: "var(--font-inter)" }}>Automated Mechanism ID</h3>
      <p className="text-[14px] text-[#8899B0] leading-relaxed mb-5">
        Match experimental waveforms against a library of E, EC, EC′ and catalytic templates. Confidence-scored in milliseconds, no manual fitting.
      </p>
      {/* Viz: two mini charts + arrow */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex-1">
          <div className="readout text-[9px] uppercase tracking-wider text-[#4A6080] mb-1">EXPERIMENTAL</div>
          <svg viewBox="0 0 90 50" className="w-full"><path d="M 6 32 C 22 32, 28 8, 42 8 C 56 8, 60 42, 76 42" fill="none" stroke="#F0F6FF" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </div>
        <ArrowRight className="h-5 w-5 text-[#00F5C4] shrink-0" />
        <div className="flex-1">
          <div className="readout text-[9px] uppercase tracking-wider text-[#4A6080] mb-1">TEMPLATE</div>
          <svg viewBox="0 0 90 50" className="w-full"><path d="M 6 32 C 22 32, 28 8, 42 8 C 56 8, 60 42, 76 42" fill="none" stroke="#00F5C4" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </div>
      </div>
      <div className="text-[11px] text-[#00F5C4] readout mb-2">• 98.7% match</div>
      <div className="h-1 rounded-full bg-[rgba(255,255,255,0.06)] overflow-hidden">
        <div className="h-full rounded-full" style={{ width: "98.7%", background: "linear-gradient(90deg, #00F5C4, #00E5FF)", boxShadow: "0 0 8px rgba(0,245,196,0.45)" }} />
      </div>
      <div className="flex flex-wrap gap-2 mt-4">
        {["EC′", "E + C", "★ Catalytic"].map((chip) => (
          <span key={chip} className="readout text-[11px] rounded-full bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.10)] px-2.5 py-1 text-[#8899B0]">{chip}</span>
        ))}
      </div>
    </article>
  );
}

function FeatureCard3() {
  // Python Pipeline — code block with copy button
  const [copied, setCopied] = useState(false);
  const code = `from electrosim import simulate_firm, fowa

result = simulate_firm(lambda_val=12.8)
fw     = fowa(result, scan_rate=0.1)
print(fw["lambda_fowa"], fw["k_cat"])
# → 12.06  18.78  (self-consistent)`;
  return (
    <article className="group relative rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[#080F1C] p-7 overflow-hidden transition-all duration-200 hover:bg-[#0D1829] hover:border-[rgba(255,255,255,0.18)] hover:-translate-y-1 hover:shadow-[0_8px_40px_rgba(0,0,0,0.60)]">
      <div className="absolute top-0 left-0 right-0 h-[3px] rounded-t-2xl bg-[#FBD24D]" />
      <div className="flex justify-between items-start mb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[rgba(129,140,248,0.10)] border border-[rgba(129,140,248,0.25)] text-[#818CF8]">
          <TerminalSquare className="h-5 w-5" />
        </div>
        <span className="readout text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[rgba(129,140,248,0.18)] text-[#818CF8] border border-[rgba(129,140,248,0.25)]">4 lines</span>
      </div>
      <h3 className="text-[22px] font-semibold text-[#F0F6FF] mb-2" style={{ fontFamily: "var(--font-inter)" }}>Python Pipeline</h3>
      <p className="text-[14px] text-[#8899B0] leading-relaxed mb-4">
        A clean, typed API. Run simulations, detect peaks and extract kinetics via FOWA in four lines. Publish-ready figures out of the box.
      </p>
      <div className="code-surface relative rounded-[10px] p-3.5 readout text-[12.5px] leading-[1.7] my-4">
        <button
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="absolute top-2 right-2 rounded-md border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.06)] px-2 py-1 text-[11px] text-[#4A6080] opacity-0 group-hover:opacity-100 transition-opacity hover:text-[#F0F6FF]"
          aria-label="Copy code"
        >
          {copied ? <span className="text-[#4ADE80]">Copied ✓</span> : <span className="inline-flex items-center gap-1"><Copy className="h-3 w-3" />Copy</span>}
        </button>
        <pre className="overflow-x-auto custom-scroll"><code>
<span className="tok-key">from</span><span className="tok-txt"> electrosim </span><span className="tok-key">import</span><span className="tok-txt"> simulate_firm, fowa</span>{"\n\n"}
<span className="tok-txt">result </span><span className="tok-com">=</span><span className="tok-txt"> simulate_firm(lambda_val=</span><span className="tok-num">12.8</span><span className="tok-txt">)</span>{"\n"}
<span className="tok-txt">fw     </span><span className="tok-com">=</span><span className="tok-txt"> fowa(result, scan_rate=</span><span className="tok-num">0.1</span><span className="tok-txt">)</span>{"\n"}
<span className="tok-fn">print</span><span className="tok-txt">(fw[</span><span className="tok-str">"lambda_fowa"</span><span className="tok-txt">], fw[</span><span className="tok-str">"k_cat"</span><span className="tok-txt">])</span>{"\n"}
<span className="tok-com"># → 12.06  18.78  (self-consistent)</span>
        </code></pre>
      </div>
    </article>
  );
}

function Features() {
  const active = useActiveAfter(300);
  return (
    <section id="solvers" className="py-20 sm:py-28 relative">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-12">
        <div className="max-w-[640px] mb-12">
          <span className="readout text-[11px] uppercase tracking-[0.08em] text-[#00F5C4] mb-3.5 inline-block">• SOLVERS &amp; ANALYTICS</span>
          <h2 className="text-[clamp(36px,4vw,52px)] font-bold tracking-[-0.025em] text-[#F0F6FF] leading-[1.1]" style={{ fontFamily: "var(--font-inter)" }}>
            The engine room of modern <span className="text-[#00F5C4]">electroanalysis.</span>
          </h2>
          <p className="mt-4 text-[17px] text-[#8899B0] leading-[1.65] max-w-[560px]">
            Three pillars: a non-uniform grid solver for speed, an automated mechanism classifier for insight, and a Python API that ships figures straight to your manuscript.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {active && (
            <>
              <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0 }}>
                <FeatureCard1 />
              </motion.div>
              <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.08 }}>
                <FeatureCard2 />
              </motion.div>
              <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.16 }}>
                <FeatureCard3 />
              </motion.div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * HOW IT WORKS — 3 steps with connectors
 * ════════════════════════════════════════════════════════════════════════════ */
function HowItWorks() {
  const steps = [
    { num: "01", icon: CloudUpload, title: "Upload", body: "Drop a raw .csv, .txt, or .dat file. ElectroSim detects scan rate, file format, and potential range automatically." },
    { num: "02", icon: Activity, title: "Simulate & Analyze", body: "The FIRM solver runs in milliseconds. FOWA extracts λ, k_cat, and TOF. The mechanism classifier identifies EC, catalytic, or E schemes." },
    { num: "03", icon: Download, title: "Export", body: "One-click export generates a publication-ready figure at 300 DPI — formatted for ACS, RSC, or Wiley journals." },
  ];
  return (
    <section id="pipeline" className="py-20 sm:py-28 bg-[#080F1C] border-y border-[rgba(255,255,255,0.06)]">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-12">
        <div className="max-w-[640px] mb-14">
          <span className="readout text-[11px] uppercase tracking-[0.08em] text-[#00F5C4] mb-3.5 inline-block">• WORKFLOW</span>
          <h2 className="text-[clamp(36px,4vw,52px)] font-bold tracking-[-0.025em] text-[#F0F6FF] leading-[1.1]" style={{ fontFamily: "var(--font-inter)" }}>
            From raw data to published figure.
          </h2>
          <p className="mt-4 text-[17px] text-[#8899B0] leading-[1.65]">Three steps. No PhD in numerical methods required.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_40px_1fr_40px_1fr] items-center gap-6">
          {steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <div key={s.num} className="contents">
                <div className="relative rounded-2xl border border-[rgba(255,255,255,0.10)] bg-[#0D1829] p-7 overflow-hidden hover:border-[rgba(255,255,255,0.18)] transition-colors">
                  <span className="absolute top-3 right-4 readout text-[72px] font-extrabold text-[#00F5C4] opacity-[0.07] leading-none select-none" style={{ fontFamily: "var(--font-inter)" }}>{s.num}</span>
                  <div className="readout text-[11px] font-semibold uppercase tracking-wider text-[#00F5C4] mb-2">{s.num}</div>
                  <div className="h-9 w-9 rounded-lg bg-[rgba(0,245,196,0.10)] border border-[rgba(0,245,196,0.25)] flex items-center justify-center text-[#00F5C4] mb-3">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-[18px] font-semibold text-[#F0F6FF] mb-2" style={{ fontFamily: "var(--font-inter)" }}>{s.title}</h3>
                  <p className="text-[14px] text-[#8899B0] leading-[1.6]">{s.body}</p>
                </div>
                {i < steps.length - 1 && (
                  <div className="hidden md:flex items-center justify-center">
                    <svg width="40" height="20" viewBox="0 0 40 20">
                      <line x1="0" y1="10" x2="32" y2="10" stroke="#00F5C4" strokeWidth="1.5" strokeDasharray="5 3" opacity="0.4" />
                      <path d="M 28 5 L 34 10 L 28 15" fill="none" stroke="#00F5C4" strokeWidth="1.5" opacity="0.4" />
                    </svg>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * LEADERBOARD — table + chart toggle, rank gradients
 * ════════════════════════════════════════════════════════════════════════════ */
type Catalyst = { name: string; formula: string; overpotential: number; tafel: number; tof: number; abbr: string; bg: string; text: string };
const CATALYSTS: Catalyst[] = [
  { name: "Fe-N-C", formula: "Fe–N₄/C", overpotential: 380, tafel: 75, tof: 1540, abbr: "Fe", bg: "rgba(251,210,77,0.14)", text: "#FBD24D" },
  { name: "NiFe-LDH", formula: "NiFe-LDH", overpotential: 240, tafel: 42, tof: 1240, abbr: "Ni", bg: "rgba(56,189,248,0.14)", text: "#38BDF8" },
  { name: "Pt/C", formula: "Pt/C 20%", overpotential: 110, tafel: 30, tof: 912, abbr: "Pt", bg: "rgba(255,255,255,0.08)", text: "#8899B0" },
  { name: "CoP", formula: "CoP nano", overpotential: 210, tafel: 51, tof: 670, abbr: "Co", bg: "rgba(167,139,250,0.14)", text: "#A78BFA" },
  { name: "RuO₂", formula: "RuO₂", overpotential: 180, tafel: 55, tof: 480, abbr: "Ru", bg: "rgba(74,222,128,0.14)", text: "#4ADE80" },
  { name: "MoS₂", formula: "MoS₂ edge", overpotential: 320, tafel: 68, tof: 210, abbr: "Mo", bg: "rgba(251,146,60,0.14)", text: "#FB923C" },
];

function Leaderboard() {
  const [sortKey, setSortKey] = useState<"overpotential" | "tafel" | "tof">("tof");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [view, setView] = useState<"table" | "chart">("table");
  const active = useActiveAfter(800);

  const ranges = {
    overpotential: { min: Math.min(...CATALYSTS.map((d) => d.overpotential)), max: Math.max(...CATALYSTS.map((d) => d.overpotential)) },
    tafel: { min: Math.min(...CATALYSTS.map((d) => d.tafel)), max: Math.max(...CATALYSTS.map((d) => d.tafel)) },
    tof: { min: Math.min(...CATALYSTS.map((d) => d.tof)), max: Math.max(...CATALYSTS.map((d) => d.tof)) },
  };
  // bar width: for "higher is better" (tof) → val/max; for "lower is better" → (max-val)/max
  const barWidth = (key: typeof sortKey, val: number) => {
    const { min, max } = ranges[key];
    if (max === min) return 100;
    return key === "tof" ? ((val - min) / (max - min)) * 100 : ((max - val) / (max - min)) * 100;
  };
  const barGradient = (rank: number) => {
    if (rank === 1) return "linear-gradient(90deg, #00F5C4, #00E5FF)";
    if (rank === 2) return "linear-gradient(90deg, #00C49A, #00F5C4)";
    if (rank === 3) return "#00C49A";
    if (rank === 4) return "rgba(0,245,196,0.6)";
    if (rank === 5) return "rgba(0,245,196,0.4)";
    return "rgba(0,245,196,0.25)";
  };
  const sorted = [...CATALYSTS].sort((a, b) => {
    const diff = a[sortKey] - b[sortKey];
    return sortDir === "asc" ? diff : -diff;
  });
  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "tof" ? "desc" : "asc");
    }
  };
  const SortIcon = ({ k }: { k: typeof sortKey }) =>
    sortKey !== k ? (
      <ArrowUpDown className="inline h-3 w-3 opacity-50 ml-0.5" />
    ) : sortDir === "asc" ? (
      <ArrowUp className="inline h-3 w-3 text-[#00F5C4] ml-0.5" />
    ) : (
      <ArrowDown className="inline h-3 w-3 text-[#00F5C4] ml-0.5" />
    );

  return (
    <section id="analytics" className="py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-12">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
          <div className="max-w-[640px]">
            <span className="readout text-[11px] uppercase tracking-[0.08em] text-[#00F5C4] mb-3.5 inline-block">• BENCHMARKING</span>
            <h2 className="text-[clamp(36px,4vw,52px)] font-bold tracking-[-0.025em] text-[#F0F6FF] leading-[1.1]" style={{ fontFamily: "var(--font-inter)" }}>
              Compare catalysts at a glance.
            </h2>
            <p className="mt-3 text-[17px] text-[#8899B0] leading-[1.65]">
              Every uploaded dataset is normalised and ranked against the community benchmark. Longer bars = better performance.
            </p>
          </div>
          <div className="text-[12px] text-[#4A6080] flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <TrendingDown className="h-3.5 w-3.5 text-[#00F5C4]" /> lower is better
            </span>
            <span className="inline-flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-[#4ADE80]" /> higher is better
            </span>
          </div>
        </div>

        {/* Toggle */}
        <div className="flex justify-end mb-4">
          <div className="inline-flex rounded-lg border border-[rgba(255,255,255,0.10)] overflow-hidden">
            <button
              onClick={() => setView("table")}
              className={cn("px-3.5 py-1.5 text-[12px] font-medium transition-colors", view === "table" ? "bg-[rgba(255,255,255,0.06)] text-[#F0F6FF] border-r border-[rgba(255,255,255,0.10)]" : "text-[#4A6080] hover:text-[#8899B0]")}
            >
              ⊞ Table
            </button>
            <button
              onClick={() => setView("chart")}
              className={cn("px-3.5 py-1.5 text-[12px] font-medium transition-colors", view === "chart" ? "bg-[rgba(255,255,255,0.06)] text-[#F0F6FF]" : "text-[#4A6080] hover:text-[#8899B0]")}
            >
              ▰ Chart
            </button>
          </div>
        </div>

        <div
          className="rounded-3xl border border-[rgba(255,255,255,0.10)] bg-[#080F1C] overflow-hidden"
          style={{ boxShadow: "0 4px 24px rgba(0,0,0,0.40), inset 0 1px 0 rgba(255,255,255,0.05)" }}
        >
          {view === "table" ? (
            <>
              {/* Header */}
              <div className="grid grid-cols-[48px_1fr_1fr_1fr_1fr] gap-2 px-6 h-11 items-center border-b border-[rgba(255,255,255,0.10)] bg-[#0F1E30]">
                <div className="readout text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6A80A0]">#</div>
                {[
                  { k: null, label: "CATALYST" },
                  { k: "overpotential" as const, label: "OVERPOTENTIAL ↓ (mV)" },
                  { k: "tafel" as const, label: "TAFEL SLOPE ↓ (mV/dec)" },
                  { k: "tof" as const, label: "TOF ↑ (s⁻¹)" },
                ].map((col) => (
                  <button
                    key={col.label}
                    onClick={() => col.k && toggleSort(col.k)}
                    className={cn("readout text-[11px] font-semibold uppercase tracking-[0.06em] text-left hover:text-[#00F5C4] transition-colors", !col.k && "cursor-default")}
                  >
                    {col.label}
                    {col.k && <SortIcon k={col.k} />}
                  </button>
                ))}
              </div>
              {/* Rows */}
              {sorted.map((c, i) => {
                const rank = i + 1;
                return (
                  <div
                    key={c.name}
                    className="grid grid-cols-[48px_1fr_1fr_1fr_1fr] gap-2 px-6 h-[72px] items-center border-b border-[rgba(255,255,255,0.06)] last:border-b-0 hover:bg-[#0D1829] hover:border-l-[3px] hover:border-l-[rgba(0,245,196,0.4)] hover:pl-[21px] transition-all group"
                  >
                    <div>
                      {rank === 1 ? (
                        <Trophy className="h-4 w-4 text-[#FBD24D]" />
                      ) : rank === 2 ? (
                        <span className="readout text-[14px] font-semibold text-[#9BA3AF]">2</span>
                      ) : rank === 3 ? (
                        <span className="readout text-[14px] font-semibold text-[#CD8A5A]">3</span>
                      ) : (
                        <span className="readout text-[14px] font-medium text-[#4A6080]">{rank}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="h-[34px] w-[34px] rounded-full flex items-center justify-center readout text-[12px] font-semibold shrink-0" style={{ background: c.bg, color: c.text }}>
                        {c.abbr}
                      </span>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[14px] font-medium text-[#F0F6FF] truncate">{c.name}</span>
                        {rank === 1 && (
                          <span className="readout text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#FBD24D] text-[#050B14]">TOP</span>
                        )}
                        <span className="readout text-[12px] text-[#4A6080] truncate hidden lg:block">{c.formula}</span>
                      </div>
                    </div>
                    {(["overpotential", "tafel", "tof"] as const).map((k) => (
                      <div key={k} className="min-w-0">
                        <div className="flex items-baseline gap-1.5">
                          <span className="readout text-[15px] font-semibold text-[#F0F6FF] tabular-nums">{k === "tof" ? c[k].toLocaleString() : c[k]}</span>
                          <span className="text-[11px] text-[#4A6080]">{k === "tof" ? "↑" : "↓"}</span>
                        </div>
                        <div className="h-1 rounded-full bg-[rgba(255,255,255,0.06)] mt-1.5 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: active ? `${barWidth(k, c[k])}%` : "0%",
                              background: k === "tof" ? barGradient(rank) : barGradient(rank),
                              boxShadow: rank === 1 && k === "tof" ? "0 0 8px rgba(0,245,196,0.45)" : undefined,
                              transition: "width 0.85s ease-out",
                              transitionDelay: `${i * 0.1}s`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
              {/* Footer */}
              <div className="flex justify-between items-center px-6 py-3 border-t border-[rgba(255,255,255,0.06)]">
                <span className="text-[12px] text-[#4A6080]">Showing 6 catalysts · normalised to 1 M, 25 °C</span>
                <span className="text-[12px]">
                  <span className="readout text-[#4A6080]">⟳ last sync: 2 min ago</span>
                  <span className="text-[#00F5C4] ml-4 hover:underline cursor-pointer">Submit your catalyst →</span>
                </span>
              </div>
            </>
          ) : (
            // Chart view — simple bar chart
            <div className="p-8">
              <div className="space-y-4">
                {sorted.map((c, i) => (
                  <div key={c.name} className="flex items-center gap-4">
                    <div className="flex items-center gap-2.5 w-32 shrink-0">
                      <span className="h-7 w-7 rounded-full flex items-center justify-center readout text-[11px] font-semibold shrink-0" style={{ background: c.bg, color: c.text }}>{c.abbr}</span>
                      <span className="text-[13px] font-medium text-[#F0F6FF] truncate">{c.name}</span>
                    </div>
                    <div className="flex-1 h-7 rounded-md bg-[rgba(255,255,255,0.03)] overflow-hidden relative">
                      <div
                        className="h-full rounded-md flex items-center justify-end pr-3"
                        style={{
                          width: active ? `${barWidth("tof", c.tof)}%` : "0%",
                          background: barGradient(i + 1),
                          boxShadow: i === 0 ? "0 0 12px rgba(0,245,196,0.45)" : undefined,
                          transition: "width 0.85s ease-out",
                          transitionDelay: `${i * 0.1}s`,
                        }}
                      >
                        <span className="readout text-[12px] font-semibold text-[#050B14]">{c.tof.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-6 text-center text-[12px] text-[#4A6080] readout">Turnover frequency (s⁻¹) · higher is better</div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * STATS BAR — animated counters
 * ════════════════════════════════════════════════════════════════════════════ */
function StatsBar() {
  const active = useActiveAfter(1000);
  const researchers = useCounter(2400, active);
  const publications = useCounter(340, active);
  const stars = useCounter(12400, active, 1500, true);

  return (
    <section className="py-16">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-12">
        <div className="flex flex-col md:flex-row items-center justify-center gap-8 md:gap-0 rounded-3xl border border-[rgba(255,255,255,0.10)] bg-[#080F1C] p-12">
          {[
            { num: researchers.toLocaleString(), suffix: "+", label: "Researchers" },
            { num: publications.toLocaleString(), suffix: "+", label: "Publications" },
            { num: String(stars), suffix: "k", label: "GitHub Stars" },
          ].map((s, i) => (
            <div key={s.label} className="contents">
              <div className="flex-1 text-center">
                <div className="readout font-extrabold text-[#00F5C4] tabular-nums" style={{ fontSize: "52px", lineHeight: 1 }}>
                  {s.num}<span className="font-bold" style={{ fontSize: "32px" }}>{s.suffix}</span>
                </div>
                <div className="text-[14px] text-[#8899B0] mt-2">{s.label}</div>
              </div>
              {i < 2 && <div className="w-px h-15 md:h-[60px] bg-[rgba(255,255,255,0.10)]" style={{ height: "60px", width: "1px" }} />}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * FINAL CTA — trust badge + avatar stack
 * ════════════════════════════════════════════════════════════════════════════ */
function FinalCTA() {
  const setView = useElectrosimStore((s) => s.setView);
  return (
    <section className="py-20">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-12">
        <div className="cta-grid relative rounded-3xl border border-[rgba(0,245,196,0.25)] px-8 sm:px-16 py-16 sm:py-22 text-center overflow-hidden" style={{ background: "radial-gradient(ellipse 80% 100% at 50% 110%, rgba(0,245,196,0.09) 0%, transparent 70%), #080F1C" }}>
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(251,210,77,0.25)] bg-[rgba(251,210,77,0.10)] px-4 py-1.5 mb-8">
              <Star className="h-3.5 w-3.5 fill-[#FBD24D] text-[#FBD24D]" />
              <span className="readout text-[11px] font-semibold text-[#FBD24D] uppercase tracking-[0.06em]">TRUSTED BY 2,400+ RESEARCHERS</span>
              <div className="flex ml-1">
                {[
                  { bg: "#2D3B55", fg: "#7B9EC7", t: "AR" },
                  { bg: "#2A3B2D", fg: "#6BAA72", t: "CL" },
                  { bg: "#3B2D3B", fg: "#AA72AA", t: "MK" },
                ].map((av) => (
                  <div key={av.t} className="h-[22px] w-[22px] rounded-full flex items-center justify-center readout text-[9px] font-semibold -ml-1.5 first:ml-0 border-[1.5px] border-[#080F1C]" style={{ background: av.bg, color: av.fg }}>
                    {av.t}
                  </div>
                ))}
              </div>
            </div>
            <h2 className="text-[clamp(36px,5vw,60px)] font-extrabold tracking-[-0.02em] text-[#F0F6FF] leading-[1.05]" style={{ fontFamily: "var(--font-inter)" }}>
              Run your next <span className="text-gradient-neon">publication</span>
              <br />
              on ElectroSim.
            </h2>
            <p className="mt-4 text-[17px] text-[#8899B0] leading-[1.65] max-w-[500px] mx-auto">
              Free forever for academics. Open-source under MIT. Ship reproducible figures in minutes, not weeks.
            </p>
            <div className="mt-10 flex flex-wrap justify-center gap-3.5">
              <button
                onClick={() => setView("studio")}
                className="btn-neon inline-flex items-center gap-2 rounded-full bg-[#00F5C4] px-10 py-3.5 text-[16px] font-semibold text-[#050B14]"
                style={{ boxShadow: "0 0 24px rgba(0,245,196,0.30)" }}
              >
                Launch App <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="https://github.com/shreshthsinghal/ElectroSim"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[rgba(255,255,255,0.18)] px-10 py-3.5 text-[16px] font-medium text-[#F0F6FF] hover:bg-[rgba(255,255,255,0.06)] hover:border-[rgba(0,245,196,0.25)] transition-all"
              >
                <Github className="h-4 w-4" /> Star on GitHub
              </a>
            </div>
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
  const linkGroups = [
    { title: "PRODUCT", links: ["Solvers", "Analytics", "Pipeline", "Benchmarking", "Changelog"] },
    { title: "RESOURCES", links: ["Documentation", "API Reference", "Tutorials", "Examples", "FAQ"] },
    { title: "COMMUNITY", links: ["GitHub", "Discussions (2.4k members)", "Contributing", "Code of Conduct", "Roadmap"] },
  ];
  return (
    <footer className="border-t border-[rgba(255,255,255,0.06)] pt-16 mt-auto">
      <div className="mx-auto max-w-[1200px] px-6 sm:px-12">
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_1fr] gap-12">
          {/* Brand col */}
          <div>
            <Logo theme="dark" size={28} />
            <p className="mt-4 text-[14px] text-[#4A6080] leading-[1.65] max-w-[260px]">
              Open-source electrochemical simulation &amp; data analysis. Publication-ready electrochemistry, zero coding required.
            </p>
            <div className="inline-flex items-center gap-2 mt-5 rounded-full border border-[rgba(255,255,255,0.10)] bg-[rgba(255,255,255,0.03)] px-3 py-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80] animate-glow-pulse" style={{ color: "#4ADE80" }} />
              <span className="text-[12px] text-[#8899B0]">All systems operational</span>
            </div>
            <div className="flex gap-4 mt-5">
              {[
                { icon: Github, href: "https://github.com/shreshthsinghal/ElectroSim", label: "GitHub" },
                { icon: Twitter, href: "#", label: "Twitter" },
                { icon: MessageCircle, href: "#", label: "Discord" },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <a
                    key={s.label}
                    href={s.href}
                    target={s.href.startsWith("http") ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    className="text-[#4A6080] hover:text-[#F0F6FF] hover:scale-110 transition-all"
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </a>
                );
              })}
            </div>
          </div>
          {/* Link cols */}
          {linkGroups.map((group) => (
            <div key={group.title}>
              <h4 className="readout text-[11px] font-semibold uppercase tracking-[0.07em] text-[#4A6080] mb-5">{group.title}</h4>
              <ul className="space-y-3">
                {group.links.map((link) => (
                  <li key={link}>
                    <a href="#" className="text-[14px] text-[#8899B0] hover:text-[#F0F6FF] transition-colors">
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row justify-between items-center gap-3 border-t border-[rgba(255,255,255,0.06)] py-6 mt-16">
          <span className="text-[13px] text-[#4A6080]">© 2025 ElectroSim · MIT License</span>
          <div className="flex gap-5 text-[13px] text-[#4A6080]">
            <a href="#" className="hover:text-[#8899B0] transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-[#8899B0] transition-colors">Terms of Service</a>
            <a href="#" className="hover:text-[#8899B0] transition-colors">Cookie Preferences</a>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * LANDING PAGE — composition
 * ════════════════════════════════════════════════════════════════════════════ */
export function LandingPage() {
  return (
    <div className="relative min-h-screen flex flex-col bg-cosmos">
      <div aria-hidden className="pointer-events-none fixed inset-0 dot-grid opacity-100 z-0" />
      <div className="relative z-10 flex-1 flex flex-col">
        <Navbar />
        <main id="main" className="flex-1">
          <Hero />
          <SocialProofBar />
          <Features />
          <HowItWorks />
          <Leaderboard />
          <StatsBar />
          <FinalCTA />
          <Footer />
        </main>
      </div>
    </div>
  );
}
