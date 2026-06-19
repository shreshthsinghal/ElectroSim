"use client";

import { useState, useRef, useCallback } from "react";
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
} from "lucide-react";
import { extractParameters } from "@/lib/api";
import type { ExtractResponse } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

// A small built-in sample dataset (a reversible-ish CV) so the page is
// demonstrable without a real CSV upload. Two columns: potential (mV), current (µA).
const SAMPLE_CSV = [
  [128, -58], [120, 16], [110, 29], [100, 39], [90, 51], [80, 66],
  [70, 84], [60, 107], [50, 134], [40, 157], [30, 157], [20, 142],
  [10, 120], [0, 95], [-10, 70], [-20, 48], [-30, 30], [-40, 16],
  [-30, 22], [-20, 40], [-10, 62], [0, 88], [10, 116], [20, 140],
  [30, 150], [40, 140], [50, 118], [60, 92], [70, 68], [80, 48],
  [90, 32], [100, 20], [110, 12], [120, 8],
].map(([potential, current]) => ({ potential, current }));

export function AiAnalysis() {
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState<{ name: string; size: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const analyze = useCallback(async (data: { potential: number; current: number }[], label?: string) => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await extractParameters(data, 100);
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      if (label) setFile({ name: label, size: "—" });
    }
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) {
      setFile({ name: f.name, size: f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${(f.size / 1024).toFixed(0)} KB` });
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        const rows = text.trim().split(/\r?\n/).slice(1).map((line) => {
          const cols = line.split(/[,;\t\s]+/).map(Number);
          return { potential: cols[0], current: cols[1] };
        }).filter((r) => !Number.isNaN(r.potential) && !Number.isNaN(r.current));
        if (rows.length >= 10) analyze(rows, f.name);
        else setError("CSV needs at least 10 valid rows of (potential, current).");
      };
      reader.readAsText(f);
    }
  }, [analyze]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto">
      <div className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#7C3AED]/25 bg-[#7C3AED]/8 px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#7C3AED] mb-3">
          <Sparkles className="h-3.5 w-3.5" /> AI-Powered
        </div>
        <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#0F172A]" style={{ fontFamily: "var(--font-space-grotesk)" }}>
          AI Mechanism Analysis
        </h1>
        <p className="mt-1 text-[14px] text-[#475569]">
          Drop a CV CSV to automatically detect peaks, identify the reaction mechanism, and extract kinetic parameters.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Dropzone */}
        <div className="lg:col-span-5 space-y-4">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              "group relative rounded-2xl border-2 border-dashed transition-all duration-300 min-h-[280px] flex flex-col items-center justify-center p-6",
              dragging ? "border-[#7C3AED] bg-[#7C3AED]/[0.04] shadow-glow-accent scale-[1.01]" : "border-[#CBD5E1] bg-white hover:border-[#7C3AED]/70 hover:bg-[#7C3AED]/[0.02]"
            )}
          >
            <input ref={inputRef} type="file" accept=".csv,.txt,.dat" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { const ev = { dataTransfer: { files: [f] }, preventDefault: () => {} } as unknown as React.DragEvent; onDrop(ev); } }} />
            <div className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden"><div className="absolute inset-0 animate-shimmer opacity-0 group-hover:opacity-100 transition-opacity" /></div>
            {loading ? (
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-10 w-10 text-[#7C3AED] animate-spin" />
                <span className="text-[13px] text-[#475569] font-mono">extracting parameters…</span>
              </div>
            ) : file ? (
              <div className="flex items-center gap-3 w-full">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0D9F7C]/10 border border-[#0D9F7C]/30"><CheckCircle2 className="h-6 w-6 text-[#0D9F7C]" /></div>
                <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><FileText className="h-4 w-4 text-[#94A3B8] shrink-0" /><span className="truncate text-[13px] font-semibold text-[#0F172A] font-mono">{file.name}</span></div><div className="mt-0.5 text-[11px] text-[#94A3B8] font-mono">{file.size}</div></div>
                <button onClick={() => { setFile(null); setResult(null); }} className="shrink-0 rounded-lg p-1.5 text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#EEF2F7] transition-colors" aria-label="Clear"><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <button onClick={() => inputRef.current?.click()} className="relative w-full flex flex-col items-center text-center cursor-pointer">
                <motion.div whileHover={{ y: -3 }} className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-white border border-[#7C3AED]/40 shadow-elev-md mb-3"><UploadCloud className="h-7 w-7 text-[#7C3AED]" strokeWidth={2} /></motion.div>
                <div className="text-[15px] font-semibold text-[#0F172A]">Drag &amp; Drop CV Data</div>
                <div className="mt-1 text-[12px] text-[#94A3B8]">or <span className="text-[#7C3AED] font-medium underline underline-offset-2">browse</span> · .csv .txt .dat</div>
              </button>
            )}
          </div>

          <button onClick={() => analyze(SAMPLE_CSV, "sample_cv.csv")} disabled={loading} className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#7C3AED]/30 bg-[#7C3AED]/5 px-4 py-2.5 text-[13px] font-semibold text-[#7C3AED] hover:bg-[#7C3AED]/10 transition-colors disabled:opacity-50">
            <Beaker className="h-4 w-4" /> Try with sample data
          </button>

          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/5 p-3 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="text-[12px] text-[#DC2626]">{error}</div>
            </div>
          )}
        </div>

        {/* Results */}
        <div className="lg:col-span-7 space-y-5">
          <AnimatePresence mode="wait">
            {result ? (
              <motion.div key="results" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease }} className="space-y-5">
                {/* Confidence header */}
                <div className="rounded-2xl border border-[#7C3AED]/25 bg-gradient-to-br from-[#7C3AED]/8 to-[#7C3AED]/2 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2"><Target className="h-5 w-5 text-[#7C3AED]" /><span className="text-[14px] font-semibold text-[#0F172A]">Analysis Complete</span></div>
                    <div className="font-mono text-[22px] font-semibold text-[#7C3AED] tabular-nums">{result.confidence.overall.toFixed(1)}%</div>
                  </div>
                  <div className="mt-2 text-[12px] text-[#475569]">Overall confidence across peak detection, mechanism ID, and parameter fit.</div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {/* Peaks */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-sm p-5">
                    <h3 className="text-[13.5px] font-semibold text-[#0F172A] mb-3 flex items-center gap-1.5"><TrendingUp className="h-4 w-4 text-[#7C3AED]" /> Detected Peaks</h3>
                    <div className="space-y-2">
                      {result.peaks.map((p, i) => (
                        <div key={i} className="flex items-center justify-between rounded-lg bg-[#F7F9FC] px-3 py-2">
                          <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-semibold font-mono", p.type === "Cathodic" ? "bg-[#0891A8]/15 text-[#0891A8]" : "bg-[#0D9F7C]/15 text-[#0D9F7C]")}>{p.type}</span>
                          <span className="font-mono text-[12px] text-[#0F172A] tabular-nums">{p.potential} mV · {p.current} µA</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Mechanisms */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-sm p-5">
                    <h3 className="text-[13.5px] font-semibold text-[#0F172A] mb-3 flex items-center gap-1.5"><Beaker className="h-4 w-4 text-[#7C3AED]" /> Mechanism ID</h3>
                    <div className="space-y-2">
                      {result.mechanisms.map((m, i) => (
                        <div key={i}>
                          <div className="flex items-center justify-between text-[12px] mb-1">
                            <span className="font-mono font-semibold text-[#0F172A]">{m.type}</span>
                            <span className="font-mono text-[#475569] tabular-nums">{m.confidence.toFixed(1)}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#EEF2F7] overflow-hidden"><motion.div className={cn("h-full rounded-full", i === 0 ? "bg-[#7C3AED]" : "bg-[#94A3B8]")} initial={{ width: 0 }} animate={{ width: `${m.confidence}%` }} transition={{ duration: 0.6, delay: i * 0.1 }} /></div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Parameters */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-sm p-5">
                  <h3 className="text-[13.5px] font-semibold text-[#0F172A] mb-3">Extracted Parameters</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {result.parameters.map((p, i) => (
                      <div key={i} className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">{p.name}</div>
                        <div className="mt-1 font-mono text-[14px] font-semibold text-[#0F172A]">{p.value}</div>
                        <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-[#94A3B8]"><span className="font-mono">±{p.uncertainty}</span><span className="font-mono">{p.confidence.toFixed(1)}%</span></div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Confidence breakdown */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-elev-sm p-5">
                  <h3 className="text-[13.5px] font-semibold text-[#0F172A] mb-3">Confidence Breakdown</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {Object.entries(result.confidence).map(([k, v]) => (
                      <div key={k} className="text-center">
                        <div className="font-mono text-[18px] font-semibold text-[#7C3AED] tabular-nums">{v.toFixed(1)}%</div>
                        <div className="text-[10px] text-[#94A3B8] mt-0.5 capitalize">{k.replace(/([A-Z])/g, " $1").trim()}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-10 min-h-[300px] flex flex-col items-center justify-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#7C3AED]/10 mb-3"><Sparkles className="h-7 w-7 text-[#7C3AED]" /></div>
                <div className="text-[15px] font-semibold text-[#0F172A]">No analysis yet</div>
                <div className="mt-1 text-[12.5px] text-[#94A3B8] max-w-sm">Upload a CV CSV file or try the sample data to see automated peak detection, mechanism identification, and kinetic parameter extraction.</div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
