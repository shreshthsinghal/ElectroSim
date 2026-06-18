"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  Zap,
  Star,
  Github,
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
  FileText,
  CheckCircle2,
  X,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";
import { Logo } from "./logo";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/* ════════════════════════════════════════════════════════════════════════════
 * NAVBAR
 * ════════════════════════════════════════════════════════════════════════════ */
function Navbar() {
  const setView = useElectrosimStore((s) => s.setView);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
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
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease }}
      className="fixed top-0 inset-x-0 z-50 px-4 sm:px-6"
    >
      <div
        className={cn(
          "mx-auto max-w-7xl mt-3 transition-all duration-300 rounded-2xl",
          scrolled
            ? "bg-white/80 backdrop-blur border border-[#E2E8F0] shadow-elev-md"
            : "border border-transparent"
        )}
      >
        <nav className="flex items-center justify-between h-16 px-4 sm:px-5">
          <Logo theme="light" size={34} href="#" />

          <div className="hidden md:flex items-center gap-1 absolute left-1/2 -translate-x-1/2">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="relative px-3.5 py-2 text-[13.5px] font-medium text-[#475569] hover:text-[#0F172A] transition-colors rounded-lg"
              >
                {link.label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <a
              href="https://github.com/shreshthsinghal/ElectroSim"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white pl-2.5 pr-3 py-1.5 hover:border-[#0891A8]/40 hover:shadow-elev-sm transition-all"
            >
              <Github className="h-4 w-4 text-[#0F172A]" strokeWidth={2} />
              <span className="hidden sm:flex items-center gap-1 text-[12.5px] font-semibold text-[#0F172A] tabular-nums">
                <Star className="h-3.5 w-3.5 fill-[#C2780A] text-[#C2780A]" />
                12.4k
              </span>
            </a>
            <button
              onClick={() => setView("studio")}
              className="btn-shimmer group relative inline-flex items-center gap-1.5 rounded-full bg-[#0891A8] px-4 sm:px-5 py-2 text-[13px] font-semibold text-white shadow-elev-md hover:bg-[#0B7E92] hover:-translate-y-0.5 transition-all overflow-hidden"
            >
              Launch App
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
        </nav>
      </div>
    </motion.header>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * HERO — animated CV canvas + CSV dropzone
 * ════════════════════════════════════════════════════════════════════════════ */
function CVGraph() {
  const anodicPeak = { x: 332, y: 40 };
  const cathodicPeak = { x: 332, y: 292 };
  const forwardPath =
    "M 548 178 C 510 178, 470 174, 430 158 C 400 142, 380 95, 358 58 C 346 44, 340 40, 332 40 C 322 44, 312 70, 296 110 C 270 150, 230 168, 188 174 C 150 178, 110 180, 70 182";
  const reversePath =
    "M 70 182 C 120 184, 170 192, 210 210 C 250 232, 280 270, 308 286 C 316 290, 324 292, 332 292 C 344 290, 356 280, 372 256 C 400 220, 440 196, 480 186 C 510 180, 540 178, 548 178";

  return (
    <div className="relative">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ delay: 1.4, duration: 0.5 }}
        className="absolute -top-3 -left-3 sm:-left-5 z-20 animate-float-badge"
      >
        <div className="bg-white border border-[#E2E8F0] rounded-xl px-3 py-2 shadow-elev-lg">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0D9F7C]" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              k<sub>cat</sub>
            </span>
          </div>
          <div className="font-mono text-[15px] font-semibold text-[#0F172A] tabular-nums leading-tight mt-0.5">
            1.84 × 10³
            <span className="text-[10px] text-[#94A3B8] font-sans font-normal ml-1">
              s⁻¹
            </span>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ delay: 1.7, duration: 0.5 }}
        className="absolute -bottom-3 -right-3 sm:-right-5 z-20 animate-float-badge-delayed"
      >
        <div className="bg-white border border-[#E2E8F0] rounded-xl px-3 py-2 shadow-elev-lg">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0891A8]" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              TOF
            </span>
          </div>
          <div className="font-mono text-[15px] font-semibold text-[#0F172A] tabular-nums leading-tight mt-0.5">
            912
            <span className="text-[10px] text-[#94A3B8] font-sans font-normal ml-1">
              s⁻¹
            </span>
          </div>
        </div>
      </motion.div>

      <div className="relative rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#E2E8F0] bg-[#FAFBFC]">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#E2E8F0] bg-white" />
            <span className="h-2.5 w-2.5 rounded-full border border-[#E2E8F0] bg-white" />
            <span className="h-2.5 w-2.5 rounded-full border border-[#E2E8F0] bg-white" />
          </div>
          <div className="font-mono text-[10.5px] text-[#94A3B8] tracking-tight">
            cv_sim.py · 100 mV/s · 0.1 M KCl
          </div>
          <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#0891A8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0891A8] animate-pulse" />
            LIVE
          </div>
        </div>

        <div className="relative hex-grid">
          <svg viewBox="0 0 580 360" className="w-full h-auto block" role="img" aria-label="Cyclic voltammetry simulation curve">
            <defs>
              <linearGradient id="cv-stroke" x1="56" y1="172" x2="556" y2="172" gradientUnits="userSpaceOnUse">
                <stop stopColor="#0891A8" />
                <stop offset="1" stopColor="#0D9F7C" />
              </linearGradient>
              <linearGradient id="cv-fill" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#0891A8" stopOpacity="0.15" />
                <stop offset="1" stopColor="#0891A8" stopOpacity="0" />
              </linearGradient>
            </defs>

            <g stroke="#EEF2F7" strokeWidth="1">
              {[40, 80, 120, 160, 172, 200, 240, 280, 316].map((y) => (
                <line key={`h-${y}`} x1="56" y1={y} x2="556" y2={y} />
              ))}
              {[56, 120, 184, 248, 312, 376, 440, 504, 556].map((x) => (
                <line key={`v-${x}`} x1={x} y1="28" x2={x} y2="316" />
              ))}
            </g>
            <g stroke="#CBD5E1" strokeWidth="1">
              <line x1="56" y1="28" x2="56" y2="316" />
              <line x1="56" y1="316" x2="556" y2="316" />
            </g>
            <line x1="56" y1="172" x2="556" y2="172" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 4" />

            <g fill="#94A3B8" fontSize="10" fontFamily="ui-monospace, monospace">
              <text x="306" y="342" textAnchor="middle" fontSize="11" fill="#475569">Potential  E  (V vs Ag/AgCl)</text>
              <text x="20" y="172" textAnchor="middle" fontSize="11" fill="#475569" transform="rotate(-90 20 172)">Current  i  (µA)</text>
              <text x="120" y="330" textAnchor="middle">0.6</text>
              <text x="248" y="330" textAnchor="middle">0.3</text>
              <text x="332" y="330" textAnchor="middle">0.0</text>
              <text x="440" y="330" textAnchor="middle">-0.3</text>
              <text x="548" y="330" textAnchor="middle">-0.6</text>
              <text x="48" y="44" textAnchor="end">40</text>
              <text x="48" y="176" textAnchor="end">0</text>
              <text x="48" y="296" textAnchor="end">-30</text>
            </g>

            <line x1={anodicPeak.x} y1={anodicPeak.y} x2={anodicPeak.x} y2="316" stroke="#0D9F7C" strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />
            <line x1="56" y1={anodicPeak.y} x2={anodicPeak.x} y2={anodicPeak.y} stroke="#0D9F7C" strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />

            <motion.path d={forwardPath} fill="none" stroke="url(#cv-stroke)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.8, ease: "easeInOut", delay: 0.3 }} />
            <motion.path d={reversePath} fill="none" stroke="url(#cv-stroke)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.8, ease: "easeInOut", delay: 1.1 }} />

            <g>
              <circle cx={anodicPeak.x} cy={anodicPeak.y} r="11" fill="#0D9F7C" opacity="0.18" className="animate-pulse-peak" />
              <circle cx={anodicPeak.x} cy={anodicPeak.y} r="4.5" fill="#0D9F7C" className="animate-pulse-peak" />
              <circle cx={anodicPeak.x} cy={anodicPeak.y} r="4.5" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
            </g>
            <g>
              <circle cx={cathodicPeak.x} cy={cathodicPeak.y} r="8" fill="#0D9F7C" opacity="0.12" className="animate-pulse-peak-delayed" />
              <circle cx={cathodicPeak.x} cy={cathodicPeak.y} r="3.5" fill="#0D9F7C" className="animate-pulse-peak-delayed" />
            </g>

            <g fill="#94A3B8" fontSize="9" fontFamily="ui-monospace, monospace">
              <text x="500" y="150" textAnchor="middle">→ fwd</text>
              <text x="150" y="210" textAnchor="middle">rev ←</text>
            </g>
          </svg>
        </div>

        <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] border-t border-[#E2E8F0]">
          {[
            { label: "ΔE_p", value: "59 mV" },
            { label: "I_pc / I_pa", value: "0.98" },
            { label: "Scan rate", value: "100 mV/s" },
          ].map((s) => (
            <div key={s.label} className="px-3 py-2.5">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">{s.label}</div>
              <div className="font-mono text-[13px] font-semibold tabular-nums text-[#0F172A]">{s.value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CSVDropzone() {
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState<{ name: string; size: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) setFile({ name: f.name, size: f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${(f.size / 1024).toFixed(0)} KB` });
  }, []);

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cn(
        "group relative rounded-2xl border-2 border-dashed transition-all duration-300",
        dragging ? "border-[#0891A8] bg-[#0891A8]/[0.04] shadow-glow-accent scale-[1.01]" : "border-[#CBD5E1] bg-white hover:border-[#0891A8]/70 hover:bg-[#0891A8]/[0.02]"
      )}
    >
      <input ref={inputRef} type="file" accept=".csv,.txt,.dat" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile({ name: f.name, size: f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${(f.size / 1024).toFixed(0)} KB` }); }} />
      <div className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden">
        <div className="absolute inset-0 animate-shimmer opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
      {file ? (
        <div className="relative px-5 py-6 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0891A8]/10 border border-[#0891A8]/30">
            <CheckCircle2 className="h-6 w-6 text-[#0891A8]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#94A3B8] shrink-0" />
              <span className="truncate text-[14px] font-semibold text-[#0F172A] font-mono">{file.name}</span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-[11.5px] text-[#94A3B8]">
              <span className="font-mono">{file.size}</span>
              <span className="h-1 w-1 rounded-full bg-[#CBD5E1]" />
              <span className="text-[#0891A8] font-medium">Parsing peaks…</span>
            </div>
          </div>
          <button type="button" onClick={() => setFile(null)} className="shrink-0 rounded-lg p-1.5 text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#EEF2F7] transition-colors" aria-label="Remove file">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => inputRef.current?.click()} className="relative w-full px-5 py-7 sm:py-8 flex flex-col items-center text-center cursor-pointer">
          <div className="relative mb-3">
            <motion.div whileHover={{ y: -3 }} className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-white border border-[#0891A8]/40 shadow-elev-md">
              <UploadCloud className="h-7 w-7 text-[#0891A8]" strokeWidth={2} />
            </motion.div>
          </div>
          <div className="text-[15px] font-semibold text-[#0F172A]">Drag &amp; Drop CSV File</div>
          <div className="mt-1 text-[12px] text-[#94A3B8]">
            or <span className="text-[#0891A8] font-medium underline underline-offset-2 decoration-[#0891A8]/50">browse files</span> · supports .csv .txt .dat
          </div>
        </button>
      )}
    </div>
  );
}

function Hero() {
  const setView = useElectrosimStore((s) => s.setView);
  return (
    <section className="relative pt-28 sm:pt-32 pb-16 sm:pb-24 px-4 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="flex justify-center">
          <a href="#solvers" className="group inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white/80 backdrop-blur px-3 py-1.5 text-[12px] font-medium text-[#475569] shadow-elev-sm hover:border-[#0891A8]/50 transition-colors">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0891A8]/10 px-2 py-0.5 text-[#0891A8] font-semibold">
              <Sparkles className="h-3 w-3" /> v2.4
            </span>
            FOWA self-consistency validation now live
            <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8] group-hover:translate-x-0.5 group-hover:text-[#0F172A] transition-all" />
          </a>
        </motion.div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
          <div>
            <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease, delay: 0.05 }} className="text-[2.5rem] leading-[1.05] sm:text-[3.4rem] sm:leading-[1.02] lg:text-[3.7rem] lg:leading-[1.0] font-semibold tracking-[-0.02em] text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk)" }}>
              Publication-Ready{" "}
              <span className="text-gradient-cyan-teal">Electrochemistry.</span>
              <br className="hidden sm:block" /> Zero Coding Required.
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease, delay: 0.15 }} className="mt-5 max-w-xl text-[15.5px] sm:text-[16.5px] leading-relaxed text-[#475569]">
              Simulate cyclic voltammetry with non-uniform grid solvers. Drop your raw CSVs for instant peak detection, FOWA kinetic extraction, and benchmark analytics — all in a light, fast interface.
            </motion.p>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease, delay: 0.28 }} className="mt-7 max-w-xl">
              <CSVDropzone />
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease, delay: 0.4 }} className="mt-6 flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <button onClick={() => setView("studio")} className="btn-shimmer group relative inline-flex items-center gap-2 rounded-full bg-[#0891A8] px-6 py-3 text-[14px] font-semibold text-white shadow-elev-md hover:bg-[#0B7E92] hover:-translate-y-0.5 transition-all overflow-hidden">
                <Zap className="h-4 w-4 fill-white" />
                Launch App
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
              <a href="#pipeline" className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-6 py-3 text-[14px] font-semibold text-[#0F172A] hover:border-[#0891A8]/40 hover:shadow-elev-sm transition-all">
                View Python API
              </a>
              <span className="text-[12px] text-[#94A3B8] sm:ml-1">Free &amp; open-source · MIT licensed</span>
            </motion.div>
          </div>
          <motion.div initial={{ opacity: 0, scale: 0.96, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.8, ease, delay: 0.3 }} className="relative">
            <CVGraph />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * FEATURES (3-card bento)
 * ════════════════════════════════════════════════════════════════════════════ */
function FirmSolverVisual() {
  const lines: number[] = [];
  for (let i = 0; i < 22; i++) { const x = 8 + Math.pow(i, 1.85) * 1.35; if (x <= 300) lines.push(x); }
  return (
    <div className="relative rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
      <svg viewBox="0 0 320 180" className="w-full h-auto block">
        <g stroke="#EEF2F7" strokeWidth="1">{[30, 60, 90, 120, 150].map((y) => <line key={y} x1="0" y1={y} x2="320" y2={y} />)}</g>
        <rect x="0" y="0" width="8" height="180" fill="#0F172A" />
        <text x="14" y="16" fontSize="9" fill="#94A3B8" fontFamily="ui-monospace, monospace">electrode</text>
        <g stroke="#0891A8" strokeWidth="1.1" opacity="0.7">
          {lines.map((x, i) => <motion.line key={i} x1={x} y1="0" x2={x} y2="180" initial={{ pathLength: 0, opacity: 0 }} whileInView={{ pathLength: 1, opacity: 0.7 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: i * 0.03 }} />)}
        </g>
        <motion.path d="M 8 30 C 60 30, 120 80, 180 110 C 240 135, 290 150, 312 158" fill="none" stroke="#0D9F7C" strokeWidth="2" strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.2, delay: 0.4 }} />
        <text x="220" y="100" fontSize="9" fill="#0D9F7C" fontFamily="ui-monospace, monospace">C(x,t)</text>
        <line x1="8" y1="172" x2="312" y2="172" stroke="#CBD5E1" strokeWidth="1" />
      </svg>
    </div>
  );
}

function PythonTerminalVisual() {
  return (
    <div className="relative rounded-xl border border-[#E2E8F0] overflow-hidden shadow-elev-sm">
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-[#1f2937] code-surface">
        <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57] opacity-70" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E] opacity-70" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28C840] opacity-70" />
        <span className="ml-2 font-mono text-[10px] text-[#6B7280]">analysis.py</span>
      </div>
      <pre className="code-surface px-4 py-3.5 font-mono text-[11.5px] leading-relaxed overflow-x-auto custom-scroll">
        <code>
          <span className="text-[#6B7280]">1  </span><span className="tok-key">from</span><span className="tok-txt"> electrosim </span><span className="tok-key">import</span><span className="tok-txt"> simulate_firm, fowa</span>{"\n"}
          <span className="text-[#6B7280]">2  </span><span className="tok-txt">{"\n"}</span>
          <span className="text-[#6B7280]">3  </span><span className="tok-txt">result </span><span className="text-[#94A3B8]">=</span><span className="tok-txt"> simulate_firm(lambda_val=</span><span className="tok-num">12.8</span><span className="tok-txt">)</span>{"\n"}
          <span className="text-[#6B7280]">4  </span><span className="tok-txt">fw     </span><span className="text-[#94A3B8]">=</span><span className="tok-txt"> fowa(result, scan_rate=</span><span className="tok-num">0.1</span><span className="tok-txt">)</span>{"\n"}
          <span className="text-[#6B7280]">5  </span><span className="tok-key">print</span><span className="tok-txt">(fw[</span><span className="tok-str">"lambda_fowa"</span><span className="tok-txt">], fw[</span><span className="tok-str">"k_cat"</span><span className="tok-txt">])</span>{"\n"}
          <span className="text-[#6B7280]">6  </span><span className="tok-com"># → 12.06  18.78  (self-consistent)</span>
          <span className="inline-block w-[7px] h-[13px] align-middle bg-[#0891A8] ml-0.5 animate-blink-cursor" />
        </code>
      </pre>
    </div>
  );
}

function MechanismFlowVisual() {
  return (
    <div className="relative rounded-xl border border-[#E2E8F0] bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-1">Experimental</div>
          <svg viewBox="0 0 90 60" className="w-full h-auto"><g stroke="#EEF2F7" strokeWidth="1">{[15, 30, 45].map((y) => <line key={y} x1="0" y1={y} x2="90" y2={y} />)}</g><path d="M 6 38 C 22 38, 28 12, 42 12 C 56 12, 60 44, 76 44" fill="none" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </div>
        <div className="flex flex-col items-center gap-1 shrink-0"><motion.div initial={{ x: -6, opacity: 0 }} whileInView={{ x: 0, opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.4 }}><ArrowRight className="h-4 w-4 text-[#0891A8]" /></motion.div></div>
        <div className="flex-1">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-1">Template</div>
          <svg viewBox="0 0 90 60" className="w-full h-auto"><g stroke="#EEF2F7" strokeWidth="1">{[15, 30, 45].map((y) => <line key={y} x1="0" y1={y} x2="90" y2={y} />)}</g><path d="M 6 38 C 22 38, 28 12, 42 12 C 56 12, 60 44, 76 44" fill="none" stroke="#0891A8" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2 2" /></svg>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="rounded-md bg-[#0D9F7C]/10 text-[#0D9F7C] px-2 py-0.5 text-[10.5px] font-semibold font-mono border border-[#0D9F7C]/20">EC&apos;</span>
        <span className="rounded-md bg-[#0891A8]/10 text-[#0891A8] px-2 py-0.5 text-[10.5px] font-semibold font-mono border border-[#0891A8]/20">E + C</span>
        <span className="rounded-md bg-[#7C3AED]/10 text-[#7C3AED] px-2 py-0.5 text-[10.5px] font-semibold font-mono border border-[#7C3AED]/20">Catalytic</span>
        <span className="ml-auto inline-flex items-center gap-1 rounded-md bg-[#15803D]/10 text-[#15803D] px-2 py-0.5 text-[10.5px] font-semibold border border-[#15803D]/15"><span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" />98.7% match</span>
      </div>
    </div>
  );
}

function Features() {
  const cards = [
    { id: "firm", tag: "Solver", title: "FIRM Solver", desc: "Fully Implicit Runge–Kutta on a non-uniform sinh grid that adapts near the electrode — capturing sharp diffusion gradients with a fraction of the nodes.", icon: <Grid3x3 className="h-5 w-5" />, visual: <FirmSolverVisual />, stat: { value: "40×", label: "faster than uniform" } },
    { id: "mechanism", tag: "Analytics", title: "Automated Mechanism ID", desc: "Match experimental waveforms against a library of E, EC, EC′ and catalytic templates. Confidence-scored in milliseconds, no manual fitting.", icon: <Workflow className="h-5 w-5" />, visual: <MechanismFlowVisual />, stat: { value: "98.7%", label: "template match" } },
    { id: "pipeline", tag: "Pipeline", title: "Python Pipeline", desc: "A clean, typed API. Run simulations, detect peaks and extract kinetics via FOWA in four lines. Publish-ready figures out of the box.", icon: <TerminalSquare className="h-5 w-5" />, visual: <PythonTerminalVisual />, stat: { value: "4 lines", label: "to a figure" } },
  ];
  return (
    <section id="solvers" className="relative py-20 sm:py-28 px-4 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="max-w-2xl">
          <motion.div initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, ease }} className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#475569]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0891A8]" />Solvers &amp; Benchmarking
          </motion.div>
          <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, ease, delay: 0.05 }} className="mt-4 text-[1.9rem] sm:text-[2.6rem] leading-[1.08] font-semibold tracking-[-0.02em] text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk)" }}>
            The engine room of modern <span className="text-gradient-cyan-teal">electroanalysis.</span>
          </motion.h2>
          <motion.p initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, ease, delay: 0.12 }} className="mt-4 text-[15px] text-[#475569] leading-relaxed">
            Three pillars: a non-uniform grid solver for speed, an automated mechanism classifier for insight, and a Python API that ships figures straight to your manuscript.
          </motion.p>
        </div>
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {cards.map((card, i) => (
            <motion.article key={card.id} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, ease, delay: i * 0.1 }} className="group relative flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-elev-sm lift-hover">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] text-[#0F172A] group-hover:border-[#0891A8]/40 group-hover:text-[#0891A8] transition-colors">{card.icon}</div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">{card.tag}</span>
                </div>
                <span className="rounded-full bg-[#EEF2F7] border border-[#E2E8F0] px-2 py-0.5 text-[10.5px] font-semibold text-[#475569] font-mono">{card.stat.value}<span className="text-[#94A3B8] font-sans font-normal ml-1">{card.stat.label}</span></span>
              </div>
              <h3 className="mt-4 text-[18px] font-semibold tracking-tight text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk)" }}>{card.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#475569]">{card.desc}</p>
              <div className="mt-4">{card.visual}</div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * LEADERBOARD
 * ════════════════════════════════════════════════════════════════════════════ */
type Catalyst = { name: string; formula: string; overpotential: number; tafel: number; tof: number; color: string };
const CATALYSTS: Catalyst[] = [
  { name: "Fe-N-C", formula: "Fe–N₄/C", overpotential: 380, tafel: 75, tof: 1540, color: "#0D9F7C" },
  { name: "NiFe-LDH", formula: "NiFe-LDH", overpotential: 240, tafel: 42, tof: 1240, color: "#0891A8" },
  { name: "Pt/C", formula: "Pt/C 20%", overpotential: 110, tafel: 30, tof: 912, color: "#0F172A" },
  { name: "CoP", formula: "CoP nano", overpotential: 210, tafel: 51, tof: 670, color: "#7C3AED" },
  { name: "RuO₂", formula: "RuO₂", overpotential: 180, tafel: 55, tof: 480, color: "#15803D" },
  { name: "MoS₂", formula: "MoS₂ edge", overpotential: 320, tafel: 68, tof: 210, color: "#C2780A" },
];

function Leaderboard() {
  const [sortKey, setSortKey] = useState<"overpotential" | "tafel" | "tof">("tof");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const ranges = { overpotential: { min: Math.min(...CATALYSTS.map(d => d.overpotential)), max: Math.max(...CATALYSTS.map(d => d.overpotential)) }, tafel: { min: Math.min(...CATALYSTS.map(d => d.tafel)), max: Math.max(...CATALYSTS.map(d => d.tafel)) }, tof: { min: Math.min(...CATALYSTS.map(d => d.tof)), max: Math.max(...CATALYSTS.map(d => d.tof)) } };
  const barWidth = (key: typeof sortKey, val: number) => { const { min, max } = ranges[key]; if (max === min) return 100; return key === "tof" ? ((val - min) / (max - min)) * 100 : ((max - val) / (max - min)) * 100; };
  const sorted = [...CATALYSTS].sort((a, b) => { const diff = a[sortKey] - b[sortKey]; return sortDir === "asc" ? diff : -diff; });
  const toggleSort = (key: typeof sortKey) => { if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc"); else { setSortKey(key); setSortDir(key === "tof" ? "desc" : "asc"); } };

  const SortIcon = ({ k }: { k: typeof sortKey }) => sortKey !== k ? <ArrowUpDown className="h-3 w-3 text-[#94A3B8] opacity-60" /> : sortDir === "asc" ? <ArrowUp className="h-3 w-3 text-[#0891A8]" /> : <ArrowDown className="h-3 w-3 text-[#0891A8]" />;

  return (
    <section id="analytics" className="relative py-20 sm:py-28 px-4 sm:px-6 bg-[#FAFBFC]">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="max-w-2xl">
            <motion.div initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }} className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#475569]">
              <Trophy className="h-3.5 w-3.5 text-[#C2780A]" />Benchmarking Leaderboard
            </motion.div>
            <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: 0.05 }} className="mt-4 text-[1.9rem] sm:text-[2.6rem] leading-[1.08] font-semibold tracking-[-0.02em] text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk)" }}>
              Compare catalysts at a glance.
            </motion.h2>
            <motion.p initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: 0.12 }} className="mt-3 text-[15px] text-[#475569] leading-relaxed">
              Every uploaded dataset is normalised and ranked against the community benchmark. Longer bars = better performance. Click a column header to re-sort.
            </motion.p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5"><TrendingDown className="h-3.5 w-3.5 text-[#0891A8]" />lower is better</span>
            <span className="inline-flex items-center gap-1.5"><TrendingUp className="h-3.5 w-3.5 text-[#0D9F7C]" />higher is better</span>
          </div>
        </div>

        <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, delay: 0.1 }} className="mt-8 rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-md overflow-hidden">
          <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3.5 border-b border-[#E2E8F0] bg-[#FAFBFC]">
            <div className="col-span-3 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">Catalyst</div>
            {(["overpotential", "tafel", "tof"] as const).map((k) => (
              <button key={k} onClick={() => toggleSort(k)} className="col-span-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] hover:text-[#0F172A] transition-colors text-left">
                {k === "overpotential" ? "Overpotential" : k === "tafel" ? "Tafel Slope" : "TOF"}
                <SortIcon k={k} />
                <span className="font-normal normal-case tracking-normal text-[10px] text-[#CBD5E1]">({k === "overpotential" ? "mV" : k === "tafel" ? "mV/dec" : "s⁻¹"})</span>
              </button>
            ))}
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {sorted.map((c, i) => {
              const isTop = i === 0 && sortKey === "tof" && sortDir === "desc";
              return (
                <motion.div key={c.name} layout transition={{ type: "spring", stiffness: 380, damping: 32 }} className={cn("group grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 px-5 py-4 hover:bg-[#FAFBFC] transition-colors", isTop && "bg-[#15803D]/[0.04]")}>
                  <div className="col-span-3 flex items-center gap-3">
                    <span className="font-mono text-[11px] text-[#94A3B8] w-4 tabular-nums">{i + 1}</span>
                    <span className="h-8 w-8 rounded-lg shrink-0 border border-[#E2E8F0] flex items-center justify-center text-[10px] font-bold font-mono text-white" style={{ backgroundColor: c.color }}>{c.name.slice(0, 2)}</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[14px] font-semibold text-[#0F172A] truncate">{c.name}</span>
                        {isTop && <span className="inline-flex items-center gap-0.5 rounded-full bg-[#C2780A] px-1.5 py-0.5 text-[9px] font-bold text-white uppercase tracking-wide"><Trophy className="h-2.5 w-2.5" />Top</span>}
                      </div>
                      <div className="text-[11px] text-[#94A3B8] font-mono truncate">{c.formula}</div>
                    </div>
                  </div>
                  {(["overpotential", "tafel", "tof"] as const).map((k) => (
                    <div key={k} className="col-span-3 flex md:flex-col gap-2 md:gap-1 items-center md:items-stretch">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-[15px] font-semibold text-[#0F172A] tabular-nums">{k === "tof" ? c[k].toLocaleString() : c[k]}</span>
                        {k === "tof" ? <TrendingUp className="h-3 w-3 text-[#0D9F7C]" /> : <TrendingDown className="h-3 w-3 text-[#0891A8]" />}
                      </div>
                      <div className="flex-1 h-1.5 w-full rounded-full bg-[#EEF2F7] overflow-hidden">
                        <motion.div className={cn("h-full rounded-full", k === "tof" ? "bg-gradient-to-r from-[#0D9F7C] to-[#15803D]" : "bg-gradient-to-r from-[#0891A8] to-[#0B7E92]")} initial={{ width: 0 }} whileInView={{ width: `${barWidth(k, c[k])}%` }} viewport={{ once: true }} transition={{ duration: 0.9, ease: "easeOut", delay: 0.1 }} />
                      </div>
                    </div>
                  ))}
                </motion.div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-[#E2E8F0] bg-[#FAFBFC]">
            <span className="text-[11.5px] text-[#94A3B8]">Showing <span className="font-mono font-semibold text-[#0F172A]">6</span> catalysts · normalised to 1 M, 25 °C</span>
            <span className="font-mono text-[11px] text-[#CBD5E1]">last sync: 2 min ago</span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * FOOTER (CTA band + links)
 * ════════════════════════════════════════════════════════════════════════════ */
function Footer() {
  const setView = useElectrosimStore((s) => s.setView);
  const linkGroups = [
    { title: "Product", links: ["Solvers", "Analytics", "Pipeline", "Benchmarking", "Changelog"] },
    { title: "Resources", links: ["Documentation", "API Reference", "Tutorials", "Examples", "FAQ"] },
    { title: "Community", links: ["GitHub", "Discussions", "Contributing", "Code of Conduct", "Roadmap"] },
  ];
  return (
    <>
      <section id="launch" className="relative py-20 sm:py-28 px-4 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, ease }} className="relative overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-elev-lg">
            <div className="absolute inset-0 hex-grid opacity-60" />
            <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#0891A8]/10 blur-3xl" />
            <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#0D9F7C]/10 blur-3xl" />
            <div className="relative px-6 sm:px-12 py-12 sm:py-16 text-center">
              <motion.div initial={{ opacity: 0, scale: 0.9 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.1 }} className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#475569]">
                <Star className="h-3.5 w-3.5 fill-[#C2780A] text-[#C2780A]" />Trusted by 2,400+ researchers
              </motion.div>
              <h2 className="mt-5 text-[2rem] sm:text-[3rem] leading-[1.05] font-semibold tracking-[-0.02em] text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk)" }}>
                Run your next <span className="text-gradient-cyan-teal">publication</span><br className="hidden sm:block" /> on ElectroSim.
              </h2>
              <p className="mt-4 max-w-xl mx-auto text-[15px] text-[#475569] leading-relaxed">Free forever for academics. Open-source under MIT. Ship reproducible figures in minutes, not weeks.</p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button onClick={() => setView("studio")} className="btn-shimmer group relative inline-flex items-center gap-2 rounded-full bg-[#0891A8] px-7 py-3.5 text-[14.5px] font-semibold text-white shadow-elev-md hover:bg-[#0B7E92] hover:-translate-y-0.5 transition-all overflow-hidden">
                  Launch App <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
                <a href="https://github.com/shreshthsinghal/ElectroSim" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-7 py-3.5 text-[14.5px] font-semibold text-[#0F172A] hover:border-[#0891A8]/40 hover:shadow-elev-sm transition-all">
                  <Github className="h-4 w-4" /> Star on GitHub
                </a>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <footer className="relative border-t border-[#E2E8F0] bg-white mt-auto">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-14">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-8">
            <div className="col-span-2">
              <Logo theme="light" size={32} />
              <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-[#94A3B8]">Open-source electrochemical simulation &amp; data analysis. Publication-ready electrochemistry, zero coding required.</p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F7F9FC] px-3 py-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#15803D] animate-pulse" />
                <span className="text-[11.5px] font-medium text-[#475569]">All systems operational</span>
              </div>
            </div>
            {linkGroups.map((group) => (
              <div key={group.title}>
                <h4 className="text-[11.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">{group.title}</h4>
                <ul className="mt-3 space-y-2.5">{group.links.map((link) => <li key={link}><a href="#" className="text-[13.5px] text-[#475569] hover:text-[#0F172A] transition-colors">{link}</a></li>)}</ul>
              </div>
            ))}
          </div>
          <div className="mt-12 pt-6 border-t border-[#F1F5F9] flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-[12px] text-[#94A3B8]">© {new Date().getFullYear()} ElectroSim. MIT Licensed. Built for open science.</p>
            <div className="flex items-center gap-4 text-[12px] text-[#94A3B8]">
              <a href="#" className="hover:text-[#0F172A] transition-colors">Privacy</a>
              <a href="#" className="hover:text-[#0F172A] transition-colors">Terms</a>
              <a href="#" className="hover:text-[#0F172A] transition-colors">License</a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * LANDING PAGE (composition)
 * ════════════════════════════════════════════════════════════════════════════ */
export function LandingPage() {
  return (
    <div className="relative min-h-screen flex flex-col bg-[#F7F9FC]">
      <div aria-hidden className="pointer-events-none fixed inset-0 hex-grid opacity-40 z-0" />
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 h-[520px] z-0" style={{ background: "radial-gradient(60% 100% at 50% 0%, rgba(8,145,168,0.06) 0%, rgba(8,145,168,0) 70%)" }} />
      <div className="relative z-10 flex-1 flex flex-col">
        <Navbar />
        <main className="flex-1">
          <Hero />
          <Features />
          <Leaderboard />
          <Footer />
        </main>
      </div>
    </div>
  );
}
