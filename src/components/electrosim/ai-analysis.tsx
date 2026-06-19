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
    setLoading(true); setError(null); setResult(null);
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
    e.preventDefault(); setDragging(false);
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
        <div className="inline-flex items-center gap-2 rounded-full glass px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#A78BFA] mb-3 glow-ai">
          <Sparkles className="h-3.5 w-3.5" />AI-Powered
        </div>
        <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight text-[#F0F6FC]" style={{ fontFamily: "var(--font-space-grotesk)" }}>AI Mechanism Analysis</h1>
        <p className="mt-1 text-[14px] text-[#94A3B8]">Drop a CV CSV to automatically detect peaks, identify the reaction mechanism, and extract kinetic parameters.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-4">
          <div onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop} className={cn("group relative rounded-2xl border-2 border-dashed transition-all duration-300 min-h-[280px] flex flex-col items-center justify-center p-6", dragging ? "border-[#A78BFA] bg-[#A78BFA]/[0.06] glow-ai scale-[1.01]" : "border-[#1F2937] bg-[#0A0E1A]/60 backdrop-blur hover:border-[#A78BFA]/60 hover:bg-[#A78BFA]/[0.03]")}>
            <input ref={inputRef} type="file" accept=".csv,.txt,.dat" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { const ev = { dataTransfer: { files: [f] }, preventDefault: () => {} } as unknown as React.DragEvent; onDrop(ev); } }} />
            <div className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden"><div className="absolute inset-0 animate-shimmer opacity-0 group-hover:opacity-100 transition-opacity" /></div>
            {loading ? (
              <div className="flex flex-col items-center gap-3"><Loader2 className="h-10 w-10 text-[#A78BFA] animate-spin" style={{ filter: "drop-shadow(0 0 8px #A78BFA)" }} /><span className="text-[13px] text-[#94A3B8] readout">extracting parameters…</span></div>
            ) : file ? (
              <div className="flex items-center gap-3 w-full">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#00FF94]/10 border border-[#00FF94]/40 glow-plasma"><CheckCircle2 className="h-6 w-6 text-[#00FF94]" /></div>
                <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><FileText className="h-4 w-4 text-[#64748B] shrink-0" /><span className="truncate text-[13px] font-semibold text-[#F0F6FC] readout">{file.name}</span></div><div className="mt-0.5 text-[11px] text-[#64748B] readout">{file.size}</div></div>
                <button onClick={() => { setFile(null); setResult(null); }} className="shrink-0 rounded-lg p-1.5 text-[#64748B] hover:text-[#F0F6FC] hover:bg-[#1F2937] transition-colors" aria-label="Clear"><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <button onClick={() => inputRef.current?.click()} className="relative w-full flex flex-col items-center text-center cursor-pointer">
                <motion.div whileHover={{ y: -3 }} className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0F1421] border border-[#A78BFA]/40 glow-ai mb-3"><UploadCloud className="h-7 w-7 text-[#A78BFA]" strokeWidth={2} /></motion.div>
                <div className="text-[15px] font-semibold text-[#F0F6FC]">Drag &amp; Drop CV Data</div>
                <div className="mt-1 text-[12px] text-[#64748B]">or <span className="text-[#A78BFA] font-medium underline underline-offset-2 decoration-[#A78BFA]/50">browse</span> · .csv .txt .dat</div>
              </button>
            )}
          </div>

          <button onClick={() => analyze(SAMPLE_CSV, "sample_cv.csv")} disabled={loading} className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#A78BFA]/30 bg-[#A78BFA]/8 px-4 py-2.5 text-[13px] font-semibold text-[#A78BFA] hover:bg-[#A78BFA]/15 transition-colors disabled:opacity-50">
            <Beaker className="h-4 w-4" />Try with sample data
          </button>

          {error && (
            <div className="rounded-xl border border-[#FF3366]/30 bg-[#FF3366]/5 p-3 flex items-start gap-2 glow-magenta"><AlertCircle className="h-4 w-4 text-[#FF3366] shrink-0 mt-0.5" /><div className="text-[12px] text-[#FF3366]">{error}</div></div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-5">
          <AnimatePresence mode="wait">
            {result ? (
              <motion.div key="results" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} className="space-y-5">
                <div className="rounded-2xl glass border-[#A78BFA]/30 p-5 glow-ai">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2"><Target className="h-5 w-5 text-[#A78BFA]" /><span className="text-[14px] font-semibold text-[#F0F6FC]">Analysis Complete</span></div>
                    <div className="readout text-[22px] font-semibold text-[#A78BFA] tabular-nums glow-text-cyan" style={{ textShadow: "0 0 12px rgba(167,139,250,0.6)" }}>{result.confidence.overall.toFixed(1)}%</div>
                  </div>
                  <div className="mt-2 text-[12px] text-[#94A3B8]">Overall confidence across peak detection, mechanism ID, and parameter fit.</div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="rounded-2xl glass p-5">
                    <h3 className="text-[13.5px] font-semibold text-[#F0F6FC] mb-3 flex items-center gap-1.5"><TrendingUp className="h-4 w-4 text-[#A78BFA]" />Detected Peaks</h3>
                    <div className="space-y-2">
                      {result.peaks.map((p, i) => (
                        <div key={i} className="flex items-center justify-between rounded-lg bg-[#0A0E1A] border border-[#1F2937] px-3 py-2">
                          <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-semibold readout", p.type === "Cathodic" ? "bg-[#22D3EE]/15 text-[#22D3EE]" : "bg-[#00FF94]/15 text-[#00FF94]")}>{p.type}</span>
                          <span className="readout text-[12px] text-[#F0F6FC] tabular-nums">{p.potential} mV · {p.current} µA</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl glass p-5">
                    <h3 className="text-[13.5px] font-semibold text-[#F0F6FC] mb-3 flex items-center gap-1.5"><Beaker className="h-4 w-4 text-[#A78BFA]" />Mechanism ID</h3>
                    <div className="space-y-2">
                      {result.mechanisms.map((m, i) => (
                        <div key={i}>
                          <div className="flex items-center justify-between text-[12px] mb-1"><span className="readout font-semibold text-[#F0F6FC]">{m.type}</span><span className="readout text-[#94A3B8] tabular-nums">{m.confidence.toFixed(1)}%</span></div>
                          <div className="h-1.5 rounded-full bg-[#0F1421] overflow-hidden"><motion.div className={cn("h-full rounded-full", i === 0 ? "bg-[#A78BFA]" : "bg-[#64748B]")} style={i === 0 ? { boxShadow: "0 0 8px #A78BFA" } : undefined} initial={{ width: 0 }} animate={{ width: `${m.confidence}%` }} transition={{ duration: 0.6, delay: i * 0.1 }} /></div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl glass p-5">
                  <h3 className="text-[13.5px] font-semibold text-[#F0F6FC] mb-3">Extracted Parameters</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {result.parameters.map((p, i) => (
                      <div key={i} className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">{p.name}</div>
                        <div className="mt-1 readout text-[14px] font-semibold text-[#F0F6FC]">{p.value}</div>
                        <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-[#64748B]"><span className="readout">±{p.uncertainty}</span><span className="readout">{p.confidence.toFixed(1)}%</span></div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl glass p-5">
                  <h3 className="text-[13.5px] font-semibold text-[#F0F6FC] mb-3">Confidence Breakdown</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {Object.entries(result.confidence).map(([k, v]) => (
                      <div key={k} className="text-center">
                        <div className="readout text-[18px] font-semibold text-[#A78BFA] tabular-nums">{v.toFixed(1)}%</div>
                        <div className="text-[10px] text-[#64748B] mt-0.5 capitalize">{k.replace(/([A-Z])/g, " $1").trim()}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-2xl border border-dashed border-[#1F2937] bg-[#0A0E1A]/40 p-10 min-h-[300px] flex flex-col items-center justify-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#A78BFA]/10 border border-[#A78BFA]/30 glow-ai mb-3"><Sparkles className="h-7 w-7 text-[#A78BFA]" /></div>
                <div className="text-[15px] font-semibold text-[#F0F6FC]">No analysis yet</div>
                <div className="mt-1 text-[12.5px] text-[#64748B] max-w-sm">Upload a CV CSV file or try the sample data to see automated peak detection, mechanism identification, and kinetic parameter extraction.</div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
