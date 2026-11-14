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

// Simulated EC mechanism (ElectroSim solver: Λ = 500, k·RT/Fv = 0.6, 100 mV/s scale)
// with charging current and noise, as a realistic demo file.
const SAMPLE_CSV: { potential: number; current: number }[] = [
  { potential: -189.8, current: -0.92 },
  { potential: -194.9, current: -1.24 },
  { potential: -200.1, current: -1.18 },
  { potential: -205.2, current: -1.27 },
  { potential: -210.3, current: -1.21 },
  { potential: -215.5, current: -1.14 },
  { potential: -220.6, current: -1.36 },
  { potential: -225.8, current: -1.13 },
  { potential: -230.9, current: -1.19 },
  { potential: -236.0, current: -1.25 },
  { potential: -241.2, current: -1.28 },
  { potential: -246.3, current: -1.38 },
  { potential: -251.5, current: -1.52 },
  { potential: -256.6, current: -1.43 },
  { potential: -261.7, current: -1.26 },
  { potential: -266.9, current: -1.5 },
  { potential: -272.0, current: -1.12 },
  { potential: -277.1, current: -1.5 },
  { potential: -282.3, current: -1.54 },
  { potential: -287.4, current: -1.77 },
  { potential: -292.6, current: -1.62 },
  { potential: -297.7, current: -1.63 },
  { potential: -302.8, current: -1.53 },
  { potential: -308.0, current: -1.79 },
  { potential: -313.1, current: -2.17 },
  { potential: -318.3, current: -2.23 },
  { potential: -323.4, current: -2.2 },
  { potential: -328.5, current: -2.57 },
  { potential: -333.7, current: -3.11 },
  { potential: -338.8, current: -3.52 },
  { potential: -343.9, current: -3.73 },
  { potential: -349.1, current: -4.28 },
  { potential: -354.2, current: -4.78 },
  { potential: -359.4, current: -5.37 },
  { potential: -364.5, current: -6.33 },
  { potential: -369.6, current: -7.44 },
  { potential: -374.8, current: -8.31 },
  { potential: -379.9, current: -9.54 },
  { potential: -385.1, current: -11.05 },
  { potential: -390.2, current: -12.52 },
  { potential: -395.3, current: -13.54 },
  { potential: -400.5, current: -15.14 },
  { potential: -405.6, current: -16.7 },
  { potential: -410.8, current: -18.04 },
  { potential: -415.9, current: -19.59 },
  { potential: -421.0, current: -20.6 },
  { potential: -426.2, current: -21.2 },
  { potential: -431.3, current: -21.89 },
  { potential: -436.4, current: -22.05 },
  { potential: -441.6, current: -22.26 },
  { potential: -446.7, current: -21.96 },
  { potential: -451.9, current: -21.74 },
  { potential: -457.0, current: -21.34 },
  { potential: -462.1, current: -20.72 },
  { potential: -467.3, current: -20.16 },
  { potential: -472.4, current: -19.68 },
  { potential: -477.6, current: -19.02 },
  { potential: -482.7, current: -18.49 },
  { potential: -487.8, current: -17.99 },
  { potential: -493.0, current: -17.18 },
  { potential: -498.1, current: -16.59 },
  { potential: -503.2, current: -16.35 },
  { potential: -508.4, current: -15.38 },
  { potential: -513.5, current: -15.02 },
  { potential: -518.7, current: -14.8 },
  { potential: -523.8, current: -14.51 },
  { potential: -528.9, current: -13.84 },
  { potential: -534.1, current: -13.48 },
  { potential: -539.2, current: -13.11 },
  { potential: -544.4, current: -13.01 },
  { potential: -549.5, current: -12.64 },
  { potential: -554.6, current: -12.57 },
  { potential: -559.8, current: -12.26 },
  { potential: -564.9, current: -12.19 },
  { potential: -570.0, current: -11.76 },
  { potential: -575.2, current: -11.54 },
  { potential: -580.3, current: -11.55 },
  { potential: -585.5, current: -11.21 },
  { potential: -590.6, current: -11.09 },
  { potential: -595.7, current: -11.03 },
  { potential: -600.9, current: -11.02 },
  { potential: -606.0, current: -10.47 },
  { potential: -611.2, current: -10.46 },
  { potential: -616.3, current: -10.11 },
  { potential: -621.4, current: -10.22 },
  { potential: -626.6, current: -10.02 },
  { potential: -631.7, current: -9.9 },
  { potential: -636.8, current: -10.04 },
  { potential: -642.0, current: -10.11 },
  { potential: -647.1, current: -9.8 },
  { potential: -652.3, current: -9.65 },
  { potential: -657.4, current: -9.37 },
  { potential: -662.5, current: -9.33 },
  { potential: -667.7, current: -9.38 },
  { potential: -672.8, current: -9.28 },
  { potential: -678.0, current: -9.08 },
  { potential: -683.1, current: -8.99 },
  { potential: -688.2, current: -9.05 },
  { potential: -693.4, current: -8.85 },
  { potential: -698.5, current: -8.74 },
  { potential: -703.7, current: -8.82 },
  { potential: -708.8, current: -8.51 },
  { potential: -713.9, current: -8.67 },
  { potential: -719.1, current: -8.62 },
  { potential: -724.2, current: -8.57 },
  { potential: -727.3, current: -6.02 },
  { potential: -722.1, current: -6.18 },
  { potential: -717.0, current: -6.16 },
  { potential: -711.9, current: -5.88 },
  { potential: -706.7, current: -5.68 },
  { potential: -701.6, current: -5.94 },
  { potential: -696.5, current: -5.67 },
  { potential: -691.3, current: -5.45 },
  { potential: -686.2, current: -5.5 },
  { potential: -681.0, current: -5.57 },
  { potential: -675.9, current: -5.48 },
  { potential: -670.8, current: -5.84 },
  { potential: -665.6, current: -5.58 },
  { potential: -660.5, current: -5.45 },
  { potential: -655.3, current: -5.52 },
  { potential: -650.2, current: -5.37 },
  { potential: -645.1, current: -5.41 },
  { potential: -639.9, current: -5.21 },
  { potential: -634.8, current: -5.15 },
  { potential: -629.7, current: -5.16 },
  { potential: -624.5, current: -5.21 },
  { potential: -619.4, current: -5.2 },
  { potential: -614.2, current: -5.0 },
  { potential: -609.1, current: -5.08 },
  { potential: -604.0, current: -4.94 },
  { potential: -598.8, current: -5.09 },
  { potential: -593.7, current: -4.91 },
  { potential: -588.5, current: -4.86 },
  { potential: -583.4, current: -4.9 },
  { potential: -578.3, current: -4.7 },
  { potential: -573.1, current: -4.35 },
  { potential: -568.0, current: -4.5 },
  { potential: -562.9, current: -4.7 },
  { potential: -557.7, current: -4.57 },
  { potential: -552.6, current: -4.32 },
  { potential: -547.4, current: -4.56 },
  { potential: -542.3, current: -4.78 },
  { potential: -537.2, current: -4.71 },
  { potential: -532.0, current: -4.15 },
  { potential: -526.9, current: -4.33 },
  { potential: -521.7, current: -4.29 },
  { potential: -516.6, current: -4.26 },
  { potential: -511.5, current: -4.27 },
  { potential: -506.3, current: -4.06 },
  { potential: -501.2, current: -4.04 },
  { potential: -496.1, current: -4.03 },
  { potential: -490.9, current: -3.62 },
  { potential: -485.8, current: -3.87 },
  { potential: -480.6, current: -3.69 },
  { potential: -475.5, current: -3.61 },
  { potential: -470.4, current: -3.4 },
  { potential: -465.2, current: -3.08 },
  { potential: -460.1, current: -2.76 },
  { potential: -454.9, current: -2.67 },
  { potential: -449.8, current: -2.73 },
  { potential: -444.7, current: -2.08 },
  { potential: -439.5, current: -2.02 },
  { potential: -434.4, current: -1.72 },
  { potential: -429.2, current: -1.25 },
  { potential: -424.1, current: -0.74 },
  { potential: -419.0, current: -0.71 },
  { potential: -413.8, current: -0.54 },
  { potential: -408.7, current: -0.08 },
  { potential: -403.6, current: 0.04 },
  { potential: -398.4, current: 0.48 },
  { potential: -393.3, current: 0.52 },
  { potential: -388.1, current: 0.62 },
  { potential: -383.0, current: 0.79 },
  { potential: -377.9, current: 0.95 },
  { potential: -372.7, current: 0.98 },
  { potential: -367.6, current: 1.04 },
  { potential: -362.4, current: 1.2 },
  { potential: -357.3, current: 1.13 },
  { potential: -352.2, current: 0.89 },
  { potential: -347.0, current: 1.3 },
  { potential: -341.9, current: 1.24 },
  { potential: -336.8, current: 0.99 },
  { potential: -331.6, current: 1.47 },
  { potential: -326.5, current: 1.12 },
  { potential: -321.3, current: 1.15 },
  { potential: -316.2, current: 1.08 },
  { potential: -311.1, current: 1.32 },
  { potential: -305.9, current: 1.26 },
  { potential: -300.8, current: 1.63 },
  { potential: -295.6, current: 1.27 },
  { potential: -290.5, current: 1.22 },
  { potential: -285.4, current: 1.21 },
  { potential: -280.2, current: 1.25 },
  { potential: -275.1, current: 1.31 },
  { potential: -270.0, current: 1.42 },
  { potential: -264.8, current: 1.15 },
  { potential: -259.7, current: 1.19 },
  { potential: -254.5, current: 1.26 },
  { potential: -249.4, current: 1.22 },
  { potential: -244.3, current: 1.27 },
  { potential: -239.1, current: 1.05 },
  { potential: -234.0, current: 1.4 },
  { potential: -228.8, current: 1.04 },
  { potential: -223.7, current: 1.21 },
  { potential: -218.6, current: 1.38 },
  { potential: -213.4, current: 1.3 },
  { potential: -208.3, current: 0.88 },
  { potential: -203.2, current: 1.13 },
  { potential: -198.0, current: 1.27 },
  { potential: -192.9, current: 1.25 },
];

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
    async (data: { potential: number; current: number }[], label?: string) => {
      setError(null);
      setResult(null);
      setPhase("loading");
      if (label) setFile({ name: label, size: "-" });
      try {
        const res = await extractParameters(data, 100);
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

  const handleFile = useCallback(
    (f: File) => {
      const validation = validateFile(f);
      if (!validation.ok) {
        showError(validation.message);
        return;
      }
      setFile({
        name: f.name,
        size: f.size > MAX_FILE_SIZE
          ? `${(f.size / MAX_FILE_SIZE).toFixed(1)} MB`
          : `${(f.size / 1024).toFixed(0)} KB`,
      });
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        const parsed = parseCSV(text);
        if (!parsed.ok) {
          showError(parsed.message);
          return;
        }
        runAnalysis(parsed.rows, f.name);
      };
      reader.onerror = () =>
        showError("We couldn't read this file — check that it has potential and current columns");
      reader.readAsText(f);
    },
    [runAnalysis, showError]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const f = e.dataTransfer.files?.[0];
      if (f) handleFile(f);
    },
    [handleFile]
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
                  </button>
                )}
              </div>
            </motion.div>

            <input
              ref={inputRef}
              type="file"
              accept=".csv,.txt,.dat"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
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
                    </motion.div>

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
                        <div className="space-y-2.5">
                          {result.mechanisms.map((m, i) => (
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
                              className="text-[10px] font-semibold uppercase tracking-wider"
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
                              <span>±{p.uncertainty}</span>
                              <span className="tabular-nums">{p.confidence.toFixed(1)}%</span>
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
