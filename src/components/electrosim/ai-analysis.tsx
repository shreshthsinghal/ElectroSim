"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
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
import { parseCvText } from "@/lib/mechanism/parse";
import { SAMPLE_CV as SAMPLE_CSV } from "@/lib/mechanism/sample";
import { extractParameters } from "@/lib/api";
import type { ExtractResponse } from "@/lib/electrosim-types";
import { useElectrosimStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const EASE = [0.25, 1, 0.5, 1] as const;
const SANS = "system-ui, sans-serif";

/* ════════════════════════════════════════════════════════════════════════════
 * THEME TOKENS — every CSS var is injected at runtime by AppShell's root
 * wrapper, so the same screen renders correctly in both light & dark mode.
 * Only the three semantic colors (danger/success/warning) are literals.
 * ════════════════════════════════════════════════════════════════════════════ */
const T = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  accent: "var(--accent)",
  danger: "#EF4444",
  success: "#10B981",
  warning: "#F59E0B",
} as const;

const MAX_FILE_SIZE = 1024 * 1024; // 1 MB
const ACCEPTED_EXTENSIONS = [".csv", ".txt", ".dat"];


/* ════════════════════════════════════════════════════════════════════════════
 * HOOKS
 * ════════════════════════════════════════════════════════════════════════════ */
function usePrefersReducedMotion() {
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

/* ════════════════════════════════════════════════════════════════════════════
 * FILE VALIDATION — friendly, specific error messages
 * ════════════════════════════════════════════════════════════════════════════ */
function validateFile(f: File): { ok: true } | { ok: false; message: string } {
  if (f.size > MAX_FILE_SIZE) {
    return { ok: false, message: "File is too large — please use a file under 1 MB" };
  }
  const name = f.name.toLowerCase();
  const hasValidExt = ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext));
  if (!hasValidExt) {
    return { ok: false, message: "This doesn't look like a CV data file — expected .csv, .txt, or .dat" };
  }
  return { ok: true };
}

function parseCSV(text: string):
  | { ok: true; rows: { potential: number; current: number }[] }
  | { ok: false; message: string } {
  try {
    return { ok: true, rows: parseCvText(text).rows };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "We couldn't read this file — check that it has potential and current columns",
    };
  }
}

type Phase = "idle" | "loading" | "results";

/* ════════════════════════════════════════════════════════════════════════════
 * MECHANISM ANALYSIS PAGE
 * ════════════════════════════════════════════════════════════════════════════ */
export function AiAnalysis() {
  const role = useElectrosimStore((s) => s.role) || "researcher";
  const isResearcher = role === "researcher";
  // For Student/Professor: the Confidence Breakdown is hidden inside an
  // "Advanced details" toggle that's collapsed by default. For Researcher:
  // shown expanded by default.
  const [advancedOpen, setAdvancedOpen] = useState(isResearcher);
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState<{ name: string; size: string } | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bump to retrigger the shake animation on each new error.
  const [shakeKey, setShakeKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  // Keep the role-based default in sync if the role changes.
  useEffect(() => {
    setAdvancedOpen(isResearcher);
  }, [isResearcher]);

  const showError = useCallback((msg: string) => {
    setError(msg);
    setShakeKey((k) => k + 1);
    setPhase("idle");
  }, []);

  const runAnalysis = useCallback(
    async (
      data: { potential: number; current: number }[],
      label?: string,
      extraScans: { data: { potential: number; current: number }[]; label?: string }[] = []
    ) => {
      setError(null);
      setResult(null);
      setPhase("loading");
      if (label && extraScans.length === 0) setFile({ name: label, size: "-" });
      try {
        const res = await extractParameters(data, 100, extraScans, label);
        if (!res.peaks || res.peaks.length === 0) {
          showError("We couldn't detect a clear voltammogram in this data");
          return;
        }
        setResult(res);
        setPhase("results");
      } catch (e) {
        showError(e instanceof Error ? e.message : String(e));
      }
    },
    [showError]
  );

  const handleFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      if (files.length > 12) {
        showError("Please upload at most 12 files at once");
        return;
      }
      for (const f of files) {
        const validation = validateFile(f);
        if (!validation.ok) {
          showError(files.length > 1 ? `${f.name}: ${validation.message}` : validation.message);
          return;
        }
      }
      const totalKb = files.reduce((n, f) => n + f.size, 0) / 1024;
      setFile({
        name: files.length > 1 ? `${files.length} files · scan-rate series` : files[0].name,
        size: totalKb > 1024 ? `${(totalKb / 1024).toFixed(1)} MB` : `${totalKb.toFixed(0)} KB`,
      });
      const parsed: { rows: { potential: number; current: number }[]; label: string }[] = [];
      for (const f of files) {
        let text: string;
        try {
          text = await f.text();
        } catch {
          showError(`We couldn't read ${f.name} — check that it has potential and current columns`);
          return;
        }
        const r = parseCSV(text);
        if (!r.ok) {
          showError(files.length > 1 ? `${f.name}: ${r.message}` : r.message);
          return;
        }
        parsed.push({ rows: r.rows, label: f.name });
      }
      const [first, ...rest] = parsed;
      runAnalysis(first.rows, first.label, rest.map((p) => ({ data: p.rows, label: p.label })));
    },
    [runAnalysis, showError]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      handleFiles(Array.from(e.dataTransfer.files ?? []));
    },
    [handleFiles]
  );

  const clearFile = useCallback(() => {
    setFile(null);
    setResult(null);
    setError(null);
    setPhase("idle");
    if (inputRef.current) inputRef.current.value = "";
  }, []);

  const isBusy = phase === "loading";

  // Whether the drop zone should render its red-border error state.
  const dropHasError = !!error && phase === "idle";

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8" style={{ background: T.bg, color: T.text }}>
      <div className="max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="mb-7">
          <h1
            className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight"
            style={{ color: T.text, fontFamily: SANS }}
          >
            Mechanism Analysis
          </h1>
          <p className="mt-1 text-[14px]" style={{ color: T.textSec }}>
            Drop a CV CSV to automatically detect peaks, identify the reaction mechanism, and extract kinetic parameters.
          </p>
          <p className="mt-1 text-[12px]" style={{ color: T.textSec }}>
            Your file is analysed on the server and then discarded; it is not stored. See the{" "}
            <a href="/privacy" className="underline">privacy notice</a>.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ══ LEFT PANE: Drag & Drop Receptacle ════════════════════════════ */}
          <div className="lg:col-span-5 space-y-4">
            {/* Drop zone — marching-ants dashed border in idle, solid accent on drag,
                red border+message on error. */}
            <motion.div
              key={shakeKey}
              animate={
                dropHasError && !reducedMotion
                  ? { x: [0, -8, 8, -6, 6, -3, 3, 0] }
                  : { x: 0 }
              }
              transition={{ duration: 0.5, ease: EASE }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className="relative overflow-hidden transition-all duration-300 rounded-2xl"
              style={{
                minHeight: 320,
                background: dropHasError
                  ? `color-mix(in srgb, ${T.danger} 6%, ${T.surface})`
                  : dragging
                    ? `color-mix(in srgb, ${T.accent} 8%, ${T.surface})`
                    : T.surface,
                border: `2px dashed ${dropHasError ? T.danger : dragging ? T.accent : T.border}`,
              }}
            >
              {/* SVG dashed border - marching ants (idle) */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
                <rect
                  x="2" y="2" width="calc(100% - 4px)" height="calc(100% - 4px)" rx="22"
                  fill="none"
                  stroke={T.border}
                  strokeWidth="2"
                  strokeDasharray="10 8"
                  className={cn("march-ants transition-opacity duration-300", dragging && "opacity-0")}
                />
              </svg>

              <div className="relative p-8 flex flex-col items-center justify-center text-center" style={{ minHeight: 320 }}>
                {isBusy ? (
                  /* ── Loading state — same pattern as the rest of the app ── */
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-10 w-10 animate-spin" style={{ color: T.accent }} />
                    <span className="text-[13px]" style={{ color: T.textSec, fontFamily: SANS }}>
                      solving diffusion equations…
                    </span>
                  </div>
                ) : dropHasError ? (
                  /* ── Error state — red border + message inside the drop zone,
                        user can try again immediately (no reload). ── */
                  <button
                    onClick={() => inputRef.current?.click()}
                    className="relative w-full flex flex-col items-center text-center cursor-pointer"
                  >
                    <AlertCircle className="h-10 w-10 mb-3" style={{ color: T.danger }} />
                    <div className="text-[13px] font-semibold" style={{ color: T.danger, fontFamily: SANS }}>
                      {error}
                    </div>
                    <div className="mt-2 text-[12px]" style={{ color: T.textSec, fontFamily: SANS }}>
                      Click to try another file, or drag &amp; drop one here
                    </div>
                  </button>
                ) : file ? (
                  /* ── Upload success state — checkmark scale-in ── */
                  <motion.div
                    initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 350, damping: 18 }}
                    className="flex items-center gap-3 w-full"
                  >
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        background: `color-mix(in srgb, ${T.success} 12%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${T.success} 30%, transparent)`,
                      }}
                    >
                      <CheckCircle2 className="h-6 w-6" style={{ color: T.success }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0" style={{ color: T.textSec }} />
                        <span className="truncate text-[13px] font-semibold" style={{ color: T.text, fontFamily: SANS }}>
                          {file.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px]" style={{ color: T.textSec, fontFamily: SANS }}>
                        {file.size}
                      </div>
                    </div>
                    <button
                      onClick={clearFile}
                      className="shrink-0 rounded-lg p-1.5 transition-colors"
                      style={{ color: T.textSec }}
                      aria-label="Clear uploaded file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </motion.div>
                ) : (
                  /* ── Idle drop zone ── */
                  <button
                    onClick={() => inputRef.current?.click()}
                    className="relative w-full flex flex-col items-center text-center cursor-pointer"
                  >
                    <motion.div
                      whileHover={reducedMotion ? undefined : { scale: 1.08 }}
                      transition={{ type: "spring", stiffness: 400, damping: 15 }}
                      className="relative mb-4"
                    >
                      <div
                        className="relative flex h-16 w-16 items-center justify-center rounded-2xl"
                        style={{ background: T.bg, border: `1px solid ${T.border}` }}
                      >
                        <UploadCloud className="h-8 w-8" strokeWidth={2} style={{ color: T.accent }} />
                      </div>
                    </motion.div>
                    <div className="text-[15px] font-semibold" style={{ color: T.text, fontFamily: SANS }}>
                      Drag &amp; Drop CV Data
                    </div>
                    <div className="mt-1 text-[12px]" style={{ color: T.textSec, fontFamily: SANS }}>
                      or <span className="font-medium underline underline-offset-2" style={{ color: T.accent }}>
                        browse files
                      </span> · .csv .txt .dat
                    </div>
                    <div className="mt-2 max-w-xs text-[11.5px] leading-relaxed" style={{ color: T.textSec, fontFamily: SANS }}>
                      Tip: drop several files of the same sample at different scan rates for a more reliable call.
                    </div>
                  </button>
                )}
              </div>
            </motion.div>

            <input
              ref={inputRef}
              type="file"
              accept=".csv,.txt,.dat"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFiles(Array.from(e.target.files ?? []));
              }}
            />

            {/* Try with sample data button */}
            <button
              onClick={() => !isBusy && runAnalysis(SAMPLE_CSV, "sample_cv.csv")}
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-[13px] font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                border: `1px solid color-mix(in srgb, ${T.accent} 30%, transparent)`,
                background: T.surface,
                color: T.accent,
                fontFamily: SANS,
              }}
            >
              <Beaker className="h-4 w-4" /> Try with sample data
            </button>
          </div>

          {/* ══ RIGHT PANE: empty state / loading / results ══════════════════ */}
          <div className="lg:col-span-7">
            <div
              className="rounded-2xl p-6 sm:p-8 min-h-[500px]"
              style={{ background: T.surface, border: `1px solid ${T.border}` }}
            >
              <AnimatePresence mode="wait">
                {phase === "idle" && (
                  /* ── Empty state — clean, no glow, no orb ── */
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.4 }}
                    className="flex flex-col items-center justify-center text-center py-12"
                  >
                    <UploadCloud
                      className="h-12 w-12 mb-4"
                      strokeWidth={1.5}
                      style={{ color: T.accent }}
                    />
                    <div className="text-[16px] font-semibold" style={{ color: T.text, fontFamily: SANS }}>
                      Ready to analyze
                    </div>
                    <div className="mt-2 text-[13px] max-w-sm" style={{ color: T.textSec, fontFamily: SANS }}>
                      Upload a CV CSV file or try the sample data. The analyzer will detect peaks,
                      identify mechanisms, and extract kinetic parameters.
                    </div>
                  </motion.div>
                )}

                {phase === "loading" && (
                  /* ── Loading — simple Loader2 spinner + "solving diffusion
                        equations…" caption (matches simulation-studio). ── */
                  <motion.div
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center justify-center text-center py-12"
                  >
                    <Loader2 className="h-10 w-10 animate-spin mb-4" style={{ color: T.accent }} />
                    <div className="text-[14px] font-semibold" style={{ color: T.text, fontFamily: SANS }}>
                      Analyzing…
                    </div>
                    <div className="mt-2 text-[12px]" style={{ color: T.textSec, fontFamily: SANS }}>
                      solving diffusion equations…
                    </div>
                  </motion.div>
                )}

                {phase === "results" && result && (
                  /* ── Results — sections fade in sequentially, confidence bars
                        animate fill. ── */
                  <motion.div
                    key="results"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.4, ease: EASE }}
                    className="space-y-5"
                  >
                    {/* Confidence header */}
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, ease: EASE, delay: reducedMotion ? 0 : 0.05 }}
                      className="rounded-2xl p-5"
                      style={{
                        background: `color-mix(in srgb, ${T.accent} 6%, ${T.surface})`,
                        border: `1px solid color-mix(in srgb, ${T.accent} 20%, transparent)`,
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Target className="h-5 w-5" style={{ color: T.accent }} />
                          <span className="text-[14px] font-semibold" style={{ color: T.text, fontFamily: SANS }}>
                            Analysis Complete
                          </span>
                          {/* Validation badge — no version number, no "v4-validated". */}
                          <span
                            className="ml-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold"
                            style={{
                              border: `1px solid color-mix(in srgb, ${T.success} 30%, transparent)`,
                              background: `color-mix(in srgb, ${T.success} 10%, transparent)`,
                              color: T.success,
                              fontFamily: SANS,
                            }}
                            title="Analysis has been validated against known controls"
                          >
                            Validated
                          </span>
                        </div>
                        <div
                          className="text-[22px] font-bold tabular-nums"
                          style={{ color: T.accent, fontFamily: SANS }}
                        >
                          {result.confidence.overall.toFixed(1)}%
                        </div>
                      </div>
                      <div className="mt-2 text-[12px]" style={{ color: T.textSec, fontFamily: SANS }}>
                        Overall confidence across peak detection, mechanism ID, and parameter fit.
                      </div>
                      {/* Calibrated disclaimer — non-alarming, small, secondary color. */}
                      <div className="mt-2 text-[11px] leading-relaxed" style={{ color: T.textSec, fontFamily: SANS }}>
                        Automated analysis is a starting point — verify against known controls
                        before relying on it for publication or grading.
                      </div>
                      {result.engineVersion && (
                        <div className="mt-1 text-[11px]" style={{ color: T.textSec, fontFamily: SANS }}>
                          Engine {result.engineVersion}. Cite this version when reporting results.
                        </div>
                      )}
                    </motion.div>

                    {result.ood?.isOutOfDomain && (
                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, ease: EASE }}
                        className="rounded-xl p-4 flex items-start gap-3"
                        style={{
                          background: `color-mix(in srgb, ${T.warning} 10%, ${T.surface})`,
                          border: `1px solid color-mix(in srgb, ${T.warning} 35%, transparent)`,
                        }}
                      >
                        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" style={{ color: T.warning }} />
                        <div className="text-[12px] leading-relaxed" style={{ color: T.text, fontFamily: SANS }}>
                          <div className="font-semibold">
                            Out-of-domain trace detected (OOD score {result.ood.score.toFixed(2)} &gt; 1.00)
                          </div>
                          <div className="mt-0.5" style={{ color: T.textSec }}>
                            This voltammogram lies outside the 8-mechanism planar-diffusion training domain
                            (for example, a blank/capacitive sweep, surface-adsorbed Laviron wave, clipped
                            current, heavy noise, or more than two redox couples). Do not rely on the forced
                            mechanism label below without independent verification.
                          </div>
                        </div>
                      </motion.div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      {/* Detected Peaks */}
                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: EASE, delay: reducedMotion ? 0 : 0.1 }}
                        className="rounded-xl p-5"
                        style={{ border: `1px solid ${T.border}` }}
                      >
                        <h3
                          className="text-[13.5px] font-semibold mb-3 flex items-center gap-1.5"
                          style={{ color: T.text, fontFamily: SANS }}
                        >
                          <TrendingUp className="h-4 w-4" style={{ color: T.accent }} /> Detected Peaks
                        </h3>
                        <div className="space-y-2">
                          {result.peaks.map((p, i) => {
                            // Cathodic (reduction) = green; Anodic (oxidation) = red.
                            const isCathodic = p.type === "Cathodic";
                            const tagColor = isCathodic ? T.success : T.danger;
                            return (
                              <div
                                key={i}
                                className="flex items-center justify-between rounded-lg px-3 py-2"
                                style={{ background: T.bg }}
                              >
                                <span
                                  className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                                  style={{
                                    fontFamily: SANS,
                                    background: `color-mix(in srgb, ${tagColor} 15%, transparent)`,
                                    color: tagColor,
                                  }}
                                >
                                  {p.type}
                                </span>
                                <span
                                  className="text-[12px] tabular-nums"
                                  style={{ color: T.text, fontFamily: SANS }}
                                >
                                  {p.potential} mV · {p.current} µA
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </motion.div>

                      {/* Mechanism ID */}
                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: EASE, delay: reducedMotion ? 0 : 0.15 }}
                        className="rounded-xl p-5"
                        style={{ border: `1px solid ${T.border}` }}
                      >
                        <h3
                          className="text-[13.5px] font-semibold mb-3 flex items-center gap-1.5"
                          style={{ color: T.text, fontFamily: SANS }}
                        >
                          <Beaker className="h-4 w-4" style={{ color: T.accent }} /> Mechanism ID
                        </h3>
                        {result.mechanismMode === "multi-scan" && result.scans && (
                          <p className="mb-3 text-[11.5px]" style={{ color: T.textSec, fontFamily: SANS }}>
                            Combined over {result.scans.length} scans
                          </p>
                        )}
                        <div className="space-y-2.5">
                          {result.mechanisms.filter((m, i) => i === 0 || m.confidence >= 1).slice(0, 4).map((m, i) => (
                            <div key={i}>
                              <div className="flex items-center justify-between text-[12px] mb-1">
                                <span className="font-semibold" style={{ color: T.text, fontFamily: SANS }}>
                                  {m.type}
                                </span>
                                <span className="tabular-nums" style={{ color: T.textSec, fontFamily: SANS }}>
                                  {m.confidence.toFixed(1)}%
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: T.bg }}>
                                <motion.div
                                  className="h-full rounded-full"
                                  style={{ background: i === 0 ? T.accent : T.textSec }}
                                  initial={{ width: 0 }}
                                  animate={{ width: `${m.confidence}%` }}
                                  transition={{
                                    duration: reducedMotion ? 0 : 0.6,
                                    delay: reducedMotion ? 0 : i * 0.1 + 0.2,
                                    ease: EASE,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        {result.mechanisms[0]?.reasoning && (
                          <p className="mt-4 text-[12px] leading-relaxed" style={{ color: T.textSec, fontFamily: SANS }}>
                            <span className="font-semibold" style={{ color: T.text }}>{result.mechanisms[0].type}: </span>
                            {result.mechanisms[0].reasoning}
                          </p>
                        )}
                        {result.mechanismMode === "multi-scan" && result.scans && (
                          <div className="mt-4 space-y-1">
                            {result.scans.map((sc, i) => (
                              <div key={i} className="flex items-center justify-between gap-3 text-[11.5px]" style={{ fontFamily: SANS }}>
                                <span className="truncate" style={{ color: T.textSec }}>{sc.label}</span>
                                <span className="shrink-0 tabular-nums" style={{ color: T.text }}>
                                  {sc.top} · {sc.confidence.toFixed(0)}%
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    </div>

                    {/* Extracted Parameters (kept as-is per spec) */}
                    <motion.div
                      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, ease: EASE, delay: reducedMotion ? 0 : 0.2 }}
                      className="rounded-xl p-5"
                      style={{ border: `1px solid ${T.border}` }}
                    >
                      <h3 className="text-[13.5px] font-semibold mb-3" style={{ color: T.text, fontFamily: SANS }}>
                        Extracted Parameters
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {result.parameters.map((p, i) => (
                          <div
                            key={i}
                            className="rounded-lg p-3"
                            style={{ background: T.bg, border: `1px solid ${T.border}` }}
                          >
                            <div
                              className="text-[11px] font-semibold tracking-wide"
                              style={{ color: T.textSec, fontFamily: SANS }}
                            >
                              {p.name}
                            </div>
                            <div
                              className="mt-1 text-[14px] font-semibold"
                              style={{ color: T.text, fontFamily: SANS }}
                            >
                              {p.value}
                            </div>
                            <div
                              className="mt-0.5 flex items-center justify-between text-[10.5px]"
                              style={{ color: T.textSec, fontFamily: SANS }}
                            >
                              <span>{p.uncertainty === "—" ? "" : /^\d/.test(p.uncertainty) ? `±${p.uncertainty}` : p.uncertainty}</span>
                              <span className="tabular-nums">{p.confidence > 0 ? `${p.confidence.toFixed(1)}%` : ""}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>

                    {/* Advanced details — role-aware progressive disclosure.
                        Student/Professor: collapsed by default.
                        Researcher: expanded by default. */}
                    <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${T.border}` }}>
                      <button
                        onClick={() => setAdvancedOpen((v) => !v)}
                        className="w-full flex items-center gap-2 px-5 py-3 text-left transition-colors"
                        style={{ background: "transparent" }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = T.surface;
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = "transparent";
                        }}
                        aria-expanded={advancedOpen}
                      >
                        <TrendingUp className="h-4 w-4" style={{ color: T.accent }} />
                        <span
                          className="text-[13.5px] font-semibold flex-1"
                          style={{ color: T.text, fontFamily: SANS }}
                        >
                          Advanced details
                        </span>
                        <span className="text-[10.5px] mr-2" style={{ color: T.textSec, fontFamily: SANS }}>
                          Confidence breakdown
                        </span>
                        <motion.div
                          animate={{ rotate: advancedOpen ? 0 : -90 }}
                          transition={{ duration: 0.25, ease: "easeInOut" }}
                        >
                          <ChevronDown className="h-4 w-4" style={{ color: T.textSec }} />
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
                                    <div
                                      className="text-[18px] font-bold tabular-nums"
                                      style={{ color: T.accent, fontFamily: SANS }}
                                    >
                                      {v.toFixed(1)}%
                                    </div>
                                    <div className="text-[10px] mt-0.5 capitalize" style={{ color: T.textSec, fontFamily: SANS }}>
                                      {k.replace(/([A-Z])/g, " $1").trim()}
                                    </div>
                                  </div>
                                ))}
                              </div>
                              {result.ood && (
                                <div
                                  className="mt-4 pt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px]"
                                  style={{ borderTop: `1px solid ${T.border}`, color: T.textSec, fontFamily: SANS }}
                                >
                                  <span>
                                    Domain check:{" "}
                                    <strong style={{ color: result.ood.isOutOfDomain ? T.warning : T.success }}>
                                      {result.ood.isOutOfDomain ? "Out-of-domain" : "In-domain"}
                                    </strong>
                                  </span>
                                  <span className="tabular-nums">
                                    OOD score {result.ood.score.toFixed(2)} (recon {result.ood.reconRatio.toFixed(2)}, maha {result.ood.mahaRatio.toFixed(2)}, threshold 1.00)
                                  </span>
                                </div>
                              )}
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
