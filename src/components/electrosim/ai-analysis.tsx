"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  UploadCloud,
  FileText,
  CheckCircle2,
  X,
  Loader2,
  Beaker,
  Target,
  TrendingUp,
  AlertCircle,
  ChevronDown,
} from "lucide-react";
import { extractParameters } from "@/lib/api";
import type { ExtractResponse } from "@/lib/electrosim-types";
import { useElectrosimStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const EASE = [0.25, 1, 0.5, 1] as const;

const SAMPLE_CSV = [
  [128, -58], [120, 16], [110, 29], [100, 39], [90, 51], [80, 66],
  [70, 84], [60, 107], [50, 134], [40, 157], [30, 157], [20, 142],
  [10, 120], [0, 95], [-10, 70], [-20, 48], [-30, 30], [-40, 16],
  [-30, 22], [-20, 40], [-10, 62], [0, 88], [10, 116], [20, 140],
  [30, 150], [40, 140], [50, 118], [60, 92], [70, 68], [80, 48],
  [90, 32], [100, 20], [110, 12], [120, 8],
].map(([potential, current]) => ({ potential, current }));

/* ════════════════════════════════════════════════════════════════════════════
 * AI CORE - breathing multi-layer gradient orb (empty state)
 * ════════════════════════════════════════════════════════════════════════════ */
function AICore({ spinning }: { spinning: boolean }) {
  return (
    <div className="relative flex items-center justify-center" style={{ width: 200, height: 200 }}>
      {/* Outer glow halo */}
      <div
        className={cn("absolute inset-0 rounded-full blur-3xl opacity-40", spinning ? "ai-core-spin" : "ai-core")}
        style={{ background: "radial-gradient(circle, #8B5CF6, #D946EF 40%, #06B6D4 80%, transparent)" }}
      />
      {/* Middle layer */}
      <div
        className={cn("absolute rounded-full blur-xl opacity-60", spinning ? "ai-core-spin" : "ai-core")}
        style={{ width: 140, height: 140, background: "radial-gradient(circle at 40% 35%, #D946EF, #8B5CF6 50%, #06B6D4)", animationDelay: spinning ? "0s" : "0.5s" }}
      />
      {/* Inner core */}
      <div
        className={cn("relative rounded-full blur-md", spinning ? "ai-core-spin" : "ai-core")}
        style={{
          width: 80, height: 80,
          background: "radial-gradient(circle at 35% 30%, #161616, #D946EF 30%, #8B5CF6 60%, #06B6D4 90%)",
          animationDelay: spinning ? "0s" : "1s",
          boxShadow: "0 0 40px rgba(139, 92, 246, 0.5)",
        }}
      />
      {/* Sparkles overlay */}
      {!spinning && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Sparkles className="h-6 w-6 text-white/80" style={{ filter: "drop-shadow(0 0 4px rgba(255,255,255,0.8))" }} />
        </div>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * SKELETON LOADER (shimmer)
 * ════════════════════════════════════════════════════════════════════════════ */
function SkeletonCard() {
  return (
    <div className="space-y-4">
      <div className="h-5 w-32 skeleton-shimmer rounded-md" />
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-8 w-8 skeleton-shimmer rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 w-3/4 skeleton-shimmer rounded" />
              <div className="h-2.5 w-1/2 skeleton-shimmer rounded" />
            </div>
            <div className="h-3 w-12 skeleton-shimmer rounded" />
          </div>
        ))}
      </div>
      <div className="h-1.5 w-full skeleton-shimmer rounded-full" />
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * PARTICLE STREAM - glowing particles fly from left to right pane
 * ════════════════════════════════════════════════════════════════════════════ */
function ParticleStream({ active }: { active: boolean }) {
  if (!active) return null;
  const particles = Array.from({ length: 12 }, (_, i) => i);
  return (
    <div className="fixed inset-0 z-[60] pointer-events-none">
      {particles.map((i) => {
        const delay = i * 0.06;
        const yOffset = (Math.random() - 0.5) * 100;
        return (
          <div
            key={i}
            className="particle-fly absolute rounded-full"
            style={{
              left: "30%",
              top: "50%",
              width: 6 + Math.random() * 4,
              height: 6 + Math.random() * 4,
              background: ["#8B5CF6", "#D946EF", "#06B6D4"][i % 3],
              boxShadow: `0 0 8px ${["#8B5CF6", "#D946EF", "#06B6D4"][i % 3]}`,
              ["--dx" as string]: "500px",
              ["--dy" as string]: `${yOffset}px`,
              animationDelay: `${delay}s`,
            }}
          />
        );
      })}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAIN AI ANALYSIS PAGE
 * ════════════════════════════════════════════════════════════════════════════ */
export function AiAnalysis() {
  const role = useElectrosimStore((s) => s.role) || "researcher";
  // For Student/Professor: the Confidence Breakdown is hidden inside an
  // "Advanced details" toggle that's collapsed by default. For Researcher:
  // shown expanded by default (current behavior).
  const isResearcher = role === "researcher";
  const [advancedOpen, setAdvancedOpen] = useState(isResearcher);
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState<{ name: string; size: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Phase: "idle" (AI core breathing) → "ingesting" (particles + spin) → "skeleton" → "results"
  const [phase, setPhase] = useState<"idle" | "ingesting" | "skeleton" | "results">("idle");
  const inputRef = useRef<HTMLInputElement>(null);

  // Force light bg
  useEffect(() => {
    const prevHtml = document.documentElement.style.backgroundColor;
    const prevBody = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = "#0A0A0A";
    document.body.style.backgroundColor = "#0A0A0A";
    return () => {
      document.documentElement.style.backgroundColor = prevHtml;
      document.body.style.backgroundColor = prevBody;
    };
  }, []);

  // The ingestion sequence: drop zone shrinks → particles fly → core spins → skeleton → results
  const runIngestion = useCallback(async (data: { potential: number; current: number }[], label?: string) => {
    setError(null);
    setResult(null);
    setPhase("ingesting");
    if (label) setFile({ name: label, size: "-" });
    // Phase 1: particles + core spin (0.8s)
    await new Promise((r) => setTimeout(r, 800));
    // Phase 2: skeleton loader (1.5s while API runs)
    setPhase("skeleton");
    setLoading(true);
    try {
      const res = await extractParameters(data, 100);
      setResult(res);
      setPhase("results");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("idle");
    } finally {
      setLoading(false);
    }
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const f = e.dataTransfer.files?.[0];
      if (f) {
        setFile({ name: f.name, size: f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${(f.size / 1024).toFixed(0)} KB` });
        const reader = new FileReader();
        reader.onload = () => {
          const text = String(reader.result || "");
          const rows = text
            .trim()
            .split(/\r?\n/)
            .slice(1)
            .map((line) => {
              const cols = line.split(/[,;\t\s]+/).map(Number);
              return { potential: cols[0], current: cols[1] };
            })
            .filter((r) => !Number.isNaN(r.potential) && !Number.isNaN(r.current));
          if (rows.length >= 10) runIngestion(rows, f.name);
          else {
            setError("CSV needs at least 10 valid rows of (potential, current).");
            setPhase("idle");
          }
        };
        reader.readAsText(f);
      }
    },
    [runIngestion]
  );

  const isBusy = phase === "ingesting" || phase === "skeleton" || loading;

  return (
    <div className="dark-bg min-h-screen p-4 sm:p-6 lg:p-8">
      <ParticleStream active={phase === "ingesting"} />
      <div className="max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="mb-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#2A2A2A] bg-[#161616]/80 backdrop-blur px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#8B5CF6] mb-3">
            <Sparkles className="h-3.5 w-3.5" /> AI-Powered
          </div>
          <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#E5E5E5]" style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>
            AI Mechanism Analysis
          </h1>
          <p className="mt-1 text-[14px] text-[#737373]">
            Drop a CV CSV to automatically detect peaks, identify the reaction mechanism, and extract kinetic parameters.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ══ LEFT PANE: Drag & Drop Receptacle ════════════════════════════ */}
          <div className="lg:col-span-5 space-y-4">
            {/* Drop zone with marching-ants dashed border */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                "ai-panel relative overflow-hidden transition-all duration-300",
                dragging && "ai-drop-active",
                phase === "ingesting" && "drop-zone-ingest"
              )}
              style={{ minHeight: 320 }}
            >
              {/* SVG dashed border - marching ants (idle) + solid glow (drag-over) */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
                <rect
                  x="2" y="2" width="calc(100% - 4px)" height="calc(100% - 4px)" rx="22"
                  fill="none"
                  stroke="rgba(139, 92, 246, 0.3)"
                  strokeWidth="2"
                  strokeDasharray="10 8"
                  className={cn("march-ants ai-drop-border-dashed transition-opacity duration-300", dragging && "opacity-0")}
                />
                <rect
                  x="2" y="2" width="calc(100% - 4px)" height="calc(100% - 4px)" rx="22"
                  fill="none"
                  stroke="#8B5CF6"
                  strokeWidth="2.5"
                  className="ai-drop-border-solid transition-opacity duration-300"
                  style={{ opacity: dragging ? 1 : 0, filter: "drop-shadow(0 0 8px rgba(139,92,246,0.5))" }}
                />
              </svg>

              <div className="relative p-8 flex flex-col items-center justify-center text-center" style={{ minHeight: 320 }}>
                {isBusy ? (
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-10 w-10 text-[#8B5CF6] animate-spin" style={{ filter: "drop-shadow(0 0 8px #8B5CF6)" }} />
                    <span className="text-[13px] text-[#737373] font-mono">
                      {phase === "ingesting" ? "ingesting data…" : "extracting parameters…"}
                    </span>
                  </div>
                ) : file ? (
                  <div className="flex items-center gap-3 w-full">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#10B981]/10 border border-[#10B981]/30">
                      <CheckCircle2 className="h-6 w-6 text-[#10B981]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#525252] shrink-0" />
                        <span className="truncate text-[13px] font-semibold text-[#E5E5E5] font-mono">{file.name}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#525252] font-mono">{file.size}</div>
                    </div>
                    <button
                      onClick={() => { setFile(null); setResult(null); setPhase("idle"); }}
                      className="shrink-0 rounded-lg p-1.5 text-[#525252] hover:text-[#E5E5E5] hover:bg-[#262626] transition-colors"
                      aria-label="Clear"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => inputRef.current?.click()}
                    className="relative w-full flex flex-col items-center text-center cursor-pointer"
                  >
                    <motion.div
                      whileHover={{ scale: 1.1 }}
                      transition={{ type: "spring", stiffness: 400, damping: 15 }}
                      className="relative mb-4"
                    >
                      <div className="absolute inset-0 rounded-2xl bg-[#8B5CF6] blur-xl opacity-20" />
                      <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[#161616] border border-[#8B5CF6]/30" style={{ boxShadow: "0 4px 16px rgba(139,92,246,0.12)" }}>
                        <UploadCloud className="h-8 w-8 text-[#8B5CF6]" strokeWidth={2} />
                      </div>
                    </motion.div>
                    <div className="text-[15px] font-semibold text-[#E5E5E5]">Drag &amp; Drop CV Data</div>
                    <div className="mt-1 text-[12px] text-[#525252]">
                      or <span className="text-[#8B5CF6] font-medium underline underline-offset-2">browse files</span> · .csv .txt .dat
                    </div>
                  </button>
                )}
              </div>
            </div>

            <input ref={inputRef} type="file" accept=".csv,.txt,.dat" className="hidden" onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                const ev = { dataTransfer: { files: [f] }, preventDefault: () => {} } as unknown as React.DragEvent;
                onDrop(ev);
              }
            }} />

            {/* Magic Button - liquid fill + magnetic pull */}
            <button
              onClick={() => !isBusy && runIngestion(SAMPLE_CSV, "sample_cv.csv")}
              disabled={isBusy}
              className="liquid-fill-btn w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#8B5CF6]/30 bg-[#161616] px-4 py-3 text-[13px] font-semibold text-[#8B5CF6] disabled:opacity-50"
            >
              <Beaker className="h-4 w-4" /> Try with sample data
            </button>

            {error && (
              <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/5 p-3 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
                <div className="text-[12px] text-[#EF4444]">{error}</div>
              </div>
            )}
          </div>

          {/* ══ RIGHT PANE: AI Core / Skeleton / Results ═════════════════════ */}
          <div className="lg:col-span-7">
            <div className="ai-panel p-6 sm:p-8 min-h-[500px]">
              <AnimatePresence mode="wait">
                {phase === "idle" && (
                  /* ── Awake AI Empty State - breathing core ── */
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.4 }}
                    className="flex flex-col items-center justify-center text-center py-12"
                  >
                    <AICore spinning={false} />
                    <div className="mt-8 text-[16px] font-semibold text-[#E5E5E5]">AI Engine Ready</div>
                    <div className="mt-2 text-[13px] text-[#525252] max-w-sm">
                      Upload a CV CSV file or try the sample data. The engine will detect peaks, identify mechanisms, and extract kinetic parameters.
                    </div>
                    <div className="mt-6 flex items-center gap-2 text-[11px] font-mono text-[#8B5CF6]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#8B5CF6] animate-pulse" />
                      ENGINE STATUS: AWAKE
                    </div>
                  </motion.div>
                )}

                {phase === "ingesting" && (
                  /* ── Ingesting: core spinning ── */
                  <motion.div
                    key="ingesting"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center justify-center text-center py-12"
                  >
                    <AICore spinning />
                    <div className="mt-8 text-[15px] font-semibold text-[#8B5CF6] font-mono">INGESTING DATA…</div>
                  </motion.div>
                )}

                {phase === "skeleton" && (
                  /* ── Skeleton loader (shimmer) ── */
                  <motion.div
                    key="skeleton"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="space-y-6"
                  >
                    <SkeletonCard />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <SkeletonCard />
                      <SkeletonCard />
                    </div>
                    <SkeletonCard />
                  </motion.div>
                )}

                {phase === "results" && result && (
                  /* ── Results ── */
                  <motion.div
                    key="results"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.4, ease: EASE }}
                    className="space-y-5"
                  >
                    {/* Confidence header */}
                    <div className="rounded-2xl p-5" style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.06), rgba(6,182,212,0.04))", border: "1px solid rgba(139,92,246,0.15)" }}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Target className="h-5 w-5 text-[#8B5CF6]" />
                          <span className="text-[14px] font-semibold text-[#E5E5E5]">Analysis Complete</span>
                          {result.engineVersion && (
                            <span className="ml-1 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-1.5 py-0.5 text-[9.5px] font-mono font-semibold text-[#10B981]" title="Engine version — if you see this badge, you are running the fixed (Bug 6) data-driven engine">
                              {result.engineVersion}
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[22px] font-bold text-gradient-ai">{result.confidence.overall.toFixed(1)}%</div>
                      </div>
                      <div className="mt-2 text-[12px] text-[#737373]">Overall confidence across peak detection, mechanism ID, and parameter fit.</div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      {/* Peaks */}
                      <div className="rounded-xl border border-[#2A2A2A] p-5">
                        <h3 className="text-[13.5px] font-semibold text-[#E5E5E5] mb-3 flex items-center gap-1.5">
                          <TrendingUp className="h-4 w-4 text-[#8B5CF6]" /> Detected Peaks
                        </h3>
                        <div className="space-y-2">
                          {result.peaks.map((p, i) => (
                            <div key={i} className="flex items-center justify-between rounded-lg bg-[#0A0A0A] px-3 py-2">
                              <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-semibold font-mono", p.type === "Cathodic" ? "bg-[#06B6D4]/15 text-[#06B6D4]" : "bg-[#10B981]/15 text-[#10B981]")}>{p.type}</span>
                              <span className="font-mono text-[12px] text-[#E5E5E5] tabular-nums">{p.potential} mV · {p.current} µA</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Mechanisms */}
                      <div className="rounded-xl border border-[#2A2A2A] p-5">
                        <h3 className="text-[13.5px] font-semibold text-[#E5E5E5] mb-3 flex items-center gap-1.5">
                          <Beaker className="h-4 w-4 text-[#8B5CF6]" /> Mechanism ID
                        </h3>
                        <div className="space-y-2.5">
                          {result.mechanisms.map((m, i) => (
                            <div key={i}>
                              <div className="flex items-center justify-between text-[12px] mb-1">
                                <span className="font-mono font-semibold text-[#E5E5E5]">{m.type}</span>
                                <span className="font-mono text-[#737373] tabular-nums">{m.confidence.toFixed(1)}%</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-[#262626] overflow-hidden">
                                <motion.div
                                  className={cn("h-full rounded-full", i === 0 ? "bg-gradient-to-r from-[#8B5CF6] to-[#D946EF]" : "bg-[#CBD5E1]")}
                                  initial={{ width: 0 }}
                                  animate={{ width: `${m.confidence}%` }}
                                  transition={{ duration: 0.6, delay: i * 0.1 }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Parameters */}
                    <div className="rounded-xl border border-[#2A2A2A] p-5">
                      <h3 className="text-[13.5px] font-semibold text-[#E5E5E5] mb-3">Extracted Parameters</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {result.parameters.map((p, i) => (
                          <div key={i} className="rounded-lg border border-[#2A2A2A] bg-[#0A0A0A] p-3">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#525252]">{p.name}</div>
                            <div className="mt-1 font-mono text-[14px] font-semibold text-[#E5E5E5]">{p.value}</div>
                            <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-[#525252]">
                              <span className="font-mono">±{p.uncertainty}</span>
                              <span className="font-mono">{p.confidence.toFixed(1)}%</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Confidence breakdown — role-aware progressive disclosure.
                        Student/Professor: hidden inside an "Advanced details" toggle (collapsed by default).
                        Researcher: shown expanded by default. */}
                    <div className="rounded-xl border border-[#2A2A2A] overflow-hidden">
                      <button
                        onClick={() => setAdvancedOpen((v) => !v)}
                        className="w-full flex items-center gap-2 px-5 py-3 text-left transition-colors hover:bg-[#161616]"
                        aria-expanded={advancedOpen}
                      >
                        <TrendingUp className="h-4 w-4 text-[#8B5CF6]" />
                        <span className="text-[13.5px] font-semibold text-[#E5E5E5] flex-1">Advanced details</span>
                        <span className="text-[10.5px] text-[#525252] mr-2">Confidence breakdown</span>
                        <motion.div
                          animate={{ rotate: advancedOpen ? 0 : -90 }}
                          transition={{ duration: 0.25, ease: "easeInOut" }}
                        >
                          <ChevronDown className="h-4 w-4 text-[#525252]" />
                        </motion.div>
                      </button>
                      <AnimatePresence initial={false}>
                        {advancedOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.25, ease: EASE }}
                            className="overflow-hidden"
                          >
                            <div className="p-5 pt-0">
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {Object.entries(result.confidence).map(([k, v]) => (
                                  <div key={k} className="text-center">
                                    <div className="font-mono text-[18px] font-bold text-gradient-ai tabular-nums">{v.toFixed(1)}%</div>
                                    <div className="text-[10px] text-[#525252] mt-0.5 capitalize">{k.replace(/([A-Z])/g, " $1").trim()}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
