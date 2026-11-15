"use client";

import { UnitText } from "@/lib/unit-text";
import { useCallback, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Layers,
  UploadCloud,
  FileText,
  X,
  Loader2,
  Play,
  Download,
  AlertCircle,
  CheckCircle2,
  Activity,
  Gauge,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { ExtractResponse } from "@/lib/electrosim-types";

/* ══ Palette ══════════════════════════════════════════════════════════════════ */
const C = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  surfaceAlt: "var(--bg-subtle)",
  border: "var(--border)",
  borderAlt: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  accent: "var(--accent)",
  accent2: "var(--accent)",
  accent3: "var(--accent)",
  warning: "var(--warning)",
  danger: "var(--danger)",
};

/* ══ Types ════════════════════════════════════════════════════════════════════ */
interface UploadedFile {
  id: string;
  name: string;
  size: number;
  points: { potential: number; current: number }[];
  parseError?: string;
}

type FileStatus = "pending" | "analyzing" | "done" | "error";

interface FileResult {
  mechanism: string;
  confidence: number;
  E0: string;
  k0: string;
  alpha: string;
  D: string;
  error?: string;
}

interface FileRow extends UploadedFile {
  status: FileStatus;
  result?: FileResult;
}

/* ══ CSV parsing helper ═══════════════════════════════════════════════════════ */
function parseCsvCv(text: string): { potential: number; current: number }[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) {
    throw new Error("File must contain at least one header row + data");
  }
  // Skip the first line (header). Then parse "potential,current" pairs.
  const rows: { potential: number; current: number }[] = [];
  let skipped = 0;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    // Split on comma, semicolon, tab, or whitespace
    const cols = line.split(/[,;\t\s]+/);
    if (cols.length < 2) { skipped++; continue; }
    const p = Number(cols[0]);
    const c = Number(cols[1]);
    if (Number.isNaN(p) || Number.isNaN(c)) { skipped++; continue; }
    rows.push({ potential: p, current: c });
  }
  if (rows.length < 10) {
    throw new Error(`Only ${rows.length} valid rows found (need ≥10)`);
  }
  return rows;
}

/* ══ Mechanism color mapping (matches conventions used elsewhere) ════════════ */
const MECH_COLORS: Record<string, string> = {
  "Reversible": C.accent3,
  "Quasi-E": C.accent,
  "EC": C.warning,
  "CE": C.accent2,
  "ECE": "#EC4899",
  "EE": "#3B82F6",
  "EC'": C.danger,
  "ECEC": "#A855F7",
};

function mechColor(m: string): string {
  return MECH_COLORS[m] ?? C.textMuted;
}

/* ══ Parameter finder (parses "0.182 cm/s" → "0.182") ════════════════════════ */
function findParam(params: { name: string; value: string }[], name: string | string[]): string {
  const names = Array.isArray(name) ? name : [name];
  const p = params.find((x) => names.includes(x.name));
  return p?.value ?? "—";
}

/* ════════════════════════════════════════════════════════════════════════════
 * BatchProcessor
 * ════════════════════════════════════════════════════════════════════════════ */
export function BatchProcessor() {
  const [files, setFiles] = useState<FileRow[]>([]);
  const [dragging, setDragging] = useState(false);
  const [scanRate, setScanRate] = useState(100);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  /* ── File ingestion ──────────────────────────────────────────────────────── */
  const ingestFiles = useCallback(async (fileList: FileList | File[]) => {
    setGlobalError(null);
    const arr = Array.from(fileList);
    const newRows: FileRow[] = [];
    for (const f of arr) {
      const id = `${f.name}-${f.size}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      try {
        const text = await f.text();
        const points = parseCsvCv(text);
        newRows.push({
          id,
          name: f.name,
          size: f.size,
          points,
          status: "pending",
        });
      } catch (e) {
        newRows.push({
          id,
          name: f.name,
          size: f.size,
          points: [],
          status: "error",
          parseError: e instanceof Error ? e.message : String(e),
          result: {
            mechanism: "—",
            confidence: 0,
            E0: "—", k0: "—", alpha: "—", D: "—",
            error: e instanceof Error ? e.message : String(e),
          },
        });
      }
    }
    setFiles((prev) => [...prev, ...newRows]);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      if (e.dataTransfer.files?.length) ingestFiles(e.dataTransfer.files);
    },
    [ingestFiles]
  );

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files?.length) ingestFiles(e.target.files);
      // Reset so the same file can be re-selected later
      e.target.value = "";
    },
    [ingestFiles]
  );

  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    setFiles([]);
    setProgress(0);
    setGlobalError(null);
  }, []);

  /* ── Run batch analysis sequentially ─────────────────────────────────────── */
  const runBatch = useCallback(async () => {
    const pending = files.filter((f) => f.status === "pending" || f.status === "error" && !f.parseError);
    if (pending.length === 0) {
      setGlobalError("No analyzable files (upload valid CSVs first).");
      return;
    }
    setRunning(true);
    setGlobalError(null);
    setProgress(0);

    let done = 0;
    for (const file of pending) {
      // mark as analyzing
      setFiles((prev) =>
        prev.map((f) => (f.id === file.id ? { ...f, status: "analyzing" } : f))
      );
      try {
        const resp = await fetch("/api/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: file.points, scanRate }),
          cache: "no-store",
        });
        if (!resp.ok) {
          const txt = await resp.text().catch(() => "");
          throw new Error(`API ${resp.status}: ${txt.slice(0, 120)}`);
        }
        const json = (await resp.json()) as ExtractResponse;
        const top = json.mechanisms?.[0] ?? { type: "Unknown", confidence: 0 };
        setFiles((prev) =>
          prev.map((f) =>
            f.id === file.id
              ? {
                  ...f,
                  status: "done",
                  result: {
                    mechanism: top.type,
                    confidence: top.confidence,
                    E0: findParam(json.parameters, ["E½", "E_cat/2", "E_p", "E°"]),
                    k0: findParam(json.parameters, "k₀"),
                    alpha: findParam(json.parameters, "α"),
                    D: findParam(json.parameters, "D"),
                  },
                }
              : f
          )
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setFiles((prev) =>
          prev.map((f) =>
            f.id === file.id
              ? {
                  ...f,
                  status: "error",
                  result: {
                    mechanism: "—",
                    confidence: 0,
                    E0: "—", k0: "—", alpha: "—", D: "—",
                    error: msg,
                  },
                }
              : f
          )
        );
      }
      done += 1;
      setProgress(Math.round((done / pending.length) * 100));
    }
    setRunning(false);
  }, [files, scanRate]);

  /* ── Export results table as CSV ─────────────────────────────────────────── */
  const exportCsv = useCallback(() => {
    const header = [
      "File",
      "Data Points",
      "Mechanism",
      "Confidence (%)",
      "E0",
      "k0",
      "alpha",
      "D",
      "Status",
      "Error",
    ];
    const rows = files.map((f) => [
      f.name,
      String(f.points.length),
      f.result?.mechanism ?? "—",
      f.result ? f.result.confidence.toFixed(1) : "0",
      f.result?.E0 ?? "—",
      f.result?.k0 ?? "—",
      f.result?.alpha ?? "—",
      f.result?.D ?? "—",
      f.parseError ? "parse-error" : f.status,
      f.result?.error ?? f.parseError ?? "",
    ]);
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csv = [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `electrosim-batch-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [files]);

  /* ══ Render ════════════════════════════════════════════════════════════════ */
  const stats = {
    total: files.length,
    done: files.filter((f) => f.status === "done").length,
    errors: files.filter((f) => f.status === "error").length,
    pending: files.filter((f) => f.status === "pending").length,
  };

  return (
    <div className="min-h-full bg-[var(--bg)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="border-b border-[var(--border)] bg-gradient-to-r from-[var(--accent)]/10 via-transparent to-[var(--accent)]/10 px-4 lg:px-8 py-5">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent)]/15 border border-[var(--accent)]/30">
              <Layers className="h-4.5 w-4.5 text-[var(--accent)]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Batch Processing</h1>
          </div>
          <p className="text-[13px] text-[var(--text-secondary)] ml-11">
            Drag-and-drop multiple CV files · extract mechanism + kinetic parameters in one pass · export as CSV
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6">
        {/* Stat row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Total Files", value: stats.total, color: C.text, icon: FileText },
            { label: "Analyzed", value: stats.done, color: C.accent3, icon: CheckCircle2 },
            { label: "Pending", value: stats.pending, color: C.textMuted, icon: Activity },
            { label: "Errors", value: stats.errors, color: stats.errors > 0 ? C.danger : C.textMuted, icon: AlertCircle },
          ].map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    <UnitText text={s.label} />
                  </span>
                  <Icon className="h-3.5 w-3.5" style={{ color: s.color }} />
                </div>
                <div className="text-2xl font-bold tabular-nums" style={{ color: s.color }}>
                  {s.value}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Upload zone + scan rate + actions */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Drag-drop zone (spans 2 cols on lg) */}
          <div className="lg:col-span-2">
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => inputRef.current?.click()}
              className={cn(
                "relative cursor-pointer rounded-2xl border-2 border-dashed p-8 lg:p-10 text-center transition-all",
                dragging
                  ? "border-[var(--accent)] bg-[var(--accent)]/8 scale-[1.01]"
                  : "border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--accent)]/50 hover:bg-[var(--bg-subtle)]/80"
              )}
            >
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".csv,.txt,text/csv,text/plain"
                onChange={onInputChange}
                className="hidden"
              />
              <motion.div
                animate={dragging ? { y: -4 } : { y: 0 }}
                className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--accent)]/15 border border-[var(--accent)]/30"
              >
                <UploadCloud className="h-7 w-7 text-[var(--accent)]" />
              </motion.div>
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                Drop CV files here, or click to browse
              </div>
              <div className="mt-1 text-[11.5px] text-[var(--text-secondary)]">
                Accepts <code className="text-[var(--text-secondary)]">.csv</code> / <code className="text-[var(--text-secondary)]">.txt</code> · format: <code className="text-[var(--text-secondary)]">potential,current</code> with header row · multiple files supported
              </div>
            </div>
          </div>

          {/* Right column: scan-rate + actions */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5 flex flex-col gap-4">
            <div>
              <label className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2 block">
                Scan Rate <span className="normal-case">(mV/s)</span>
              </label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={1}
                  max={10000}
                  value={scanRate}
                  onChange={(e) => setScanRate(Math.max(1, Number(e.target.value) || 0))}
                  className="bg-[var(--bg)] border-[var(--border)] text-[var(--text-primary)] font-mono tabular-nums"
                />
                <Gauge className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
              </div>
              <p className="mt-1.5 text-[10.5px] text-[var(--text-secondary)]">
                Single scan rate applied to all files
              </p>
            </div>

            <div className="flex flex-col gap-2 mt-auto">
              <Button
                onClick={runBatch}
                disabled={running || stats.pending === 0}
                className="bg-[var(--accent)] hover:bg-[var(--accent)]/90 text-white font-semibold"
              >
                {running ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing… ({progress}%)
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Analyze All ({stats.pending})
                  </>
                )}
              </Button>
              <Button
                onClick={exportCsv}
                disabled={running || stats.total === 0}
                variant="outline"
                className="border-[var(--border)] bg-[var(--bg)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
              <Button
                onClick={clearAll}
                disabled={running || stats.total === 0}
                variant="ghost"
                className="text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/10"
              >
                <Trash2 className="h-4 w-4" />
                Clear All
              </Button>
            </div>
          </div>
        </div>

        {/* Progress bar */}
        {running && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">Batch progress</span>
              <span className="text-[12px] font-mono tabular-nums text-[var(--accent)]">{progress}%</span>
            </div>
            <Progress value={progress} className="h-2 bg-[var(--bg)]" />
          </div>
        )}

        {/* Global error */}
        {globalError && (
          <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger)]/8 px-4 py-3 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-[var(--danger)] mt-0.5 shrink-0" />
            <div className="text-[12.5px] text-[var(--text-primary)]">{globalError}</div>
          </div>
        )}

        {/* File list (uploaded files) */}
        {files.length > 0 && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">Uploaded Files</h3>
              <span className="text-[11px] text-[var(--text-secondary)]">{files.length} file{files.length !== 1 ? "s" : ""}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {files.map((f) => (
                <div
                  key={f.id}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 flex items-center gap-2.5"
                >
                  <FileText className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium text-[var(--text-primary)] truncate" title={f.name}>
                      {f.name}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-secondary)]">
                      {f.points.length > 0 ? `${f.points.length} pts` : (f.parseError ? "parse failed" : "—")}
                    </div>
                  </div>
                  <button
                    onClick={() => removeFile(f.id)}
                    disabled={running}
                    className="text-[var(--text-secondary)] hover:text-[var(--danger)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    title="Remove file"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Results table */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">Results</h3>
            <span className="text-[11px] text-[var(--text-secondary)] font-mono">
              {stats.done} analyzed · {stats.errors} errors
            </span>
          </div>
          {files.length === 0 ? (
            <div className="px-4 py-16 text-center text-[12.5px] text-[var(--text-secondary)]">
              No files yet. Drop CV CSV files above to start.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-[var(--border)] hover:bg-transparent">
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">File</TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Mechanism</TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] text-right">Conf.</TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">E½ <span className="normal-case">(mV)</span></TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">k₀ <span className="normal-case">(cm/s)</span></TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">α</TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">D <span className="normal-case">(cm²/s)</span></TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {files.map((f) => (
                  <TableRow key={f.id} className="border-[var(--border)]">
                    <TableCell className="max-w-[200px]">
                      <div className="flex items-center gap-2">
                        <FileText className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium text-[var(--text-primary)] truncate" title={f.name}>
                            {f.name}
                          </div>
                          <div className="text-[10.5px] text-[var(--text-secondary)] font-mono">
                            {f.points.length > 0 ? `${f.points.length} pts` : "—"}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {f.result?.mechanism && f.result.mechanism !== "—" ? (
                        <span
                          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-semibold"
                          style={{
                            color: mechColor(f.result.mechanism),
                            background: `${mechColor(f.result.mechanism)}15`,
                            boxShadow: `inset 0 0 0 1px ${mechColor(f.result.mechanism)}30`,
                          }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: mechColor(f.result.mechanism) }}
                          />
                          {f.result.mechanism}
                        </span>
                      ) : (
                        <span className="text-[12px] text-[var(--text-secondary)]">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {f.result && f.result.confidence > 0 ? (
                        <span className="text-[12px] font-mono tabular-nums" style={{
                          color: f.result.confidence >= 70 ? C.accent3 : f.result.confidence >= 50 ? C.warning : C.danger,
                        }}>
                          {f.result.confidence.toFixed(1)}%
                        </span>
                      ) : (
                        <span className="text-[12px] text-[var(--text-secondary)]">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-[12px] font-mono tabular-nums text-[var(--text-secondary)]">{f.result?.E0 ?? "—"}</TableCell>
                    <TableCell className="text-[12px] font-mono tabular-nums text-[var(--text-secondary)]">{f.result?.k0 ?? "—"}</TableCell>
                    <TableCell className="text-[12px] font-mono tabular-nums text-[var(--text-secondary)]">{f.result?.alpha ?? "—"}</TableCell>
                    <TableCell className="text-[12px] font-mono tabular-nums text-[var(--text-secondary)]">{f.result?.D ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <StatusPill status={f.status} error={f.result?.error ?? f.parseError} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        {/* Help footer */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3">
          <div className="text-[11.5px] text-[var(--text-secondary)] flex items-start gap-2">
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[var(--text-secondary)]" />
            <div>
              <span className="text-[var(--text-secondary)] font-medium">CSV format:</span>{" "}
              Two columns separated by comma, semicolon, tab, or whitespace. First row is treated as a header and skipped.
              Each file must contain at least 10 valid data rows. Files that fail to parse are still listed but marked as parse-error.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ══ Status pill helper ═══════════════════════════════════════════════════════ */
function StatusPill({ status, error }: { status: FileStatus; error?: string }) {
  if (status === "analyzing") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
        <Loader2 className="h-3 w-3 animate-spin" />
        analyzing
      </span>
    );
  }
  if (status === "done") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
        <CheckCircle2 className="h-3 w-3" />
        done
      </span>
    );
  }
  if (status === "error") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md bg-[var(--danger)]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--danger)]"
        title={error}
      >
        <AlertCircle className="h-3 w-3" />
        error
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--border)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-secondary)]">
      pending
    </span>
  );
}
