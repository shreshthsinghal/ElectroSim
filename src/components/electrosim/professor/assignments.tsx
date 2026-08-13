"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ClipboardList,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Users,
  FileText,
  Beaker,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CvChart, CV_CHART_COLORS as C, type CvPoint } from "../student/cv-chart";
import type { SimulationResponse, SolverId } from "@/lib/electrosim-types";

/* ════════════════════════════════════════════════════════════════════════════
 * Mechanism options (must match quiz.tsx)
 * ════════════════════════════════════════════════════════════════════════════ */
const MECHANISMS = [
  { id: "E",        label: "E — Reversible electron transfer" },
  { id: "Quasi-E",  label: "Quasi-E — Sluggish electron transfer" },
  { id: "EC",       label: "EC — E followed by chemical step" },
  { id: "CE",       label: "CE — Chemical step then E" },
  { id: "ECE",      label: "ECE — E-C-E cascade" },
  { id: "EE",       label: "EE — Two successive electron transfers" },
  { id: "EC'",      label: "EC' — Catalytic regeneration" },
  { id: "ECEC",     label: "ECEC — E-C-E-C chain" },
] as const;

const MECH_COLOR: Record<string, string> = {
  "E": "#10B981",
  "Quasi-E": "#06B6D4",
  "EC": "#3B82F6",
  "CE": "#8B5CF6",
  "ECE": "#A855F7",
  "EE": "#22D3EE",
  "EC'": "#F59E0B",
  "ECEC": "#EC4899",
};

const SOLVERS: { id: SolverId; label: string; short: string }[] = [
  { id: "newton", label: "Crank-Nicolson", short: "CN" },
  { id: "rk4",    label: "EFD (RK4)",       short: "EFD" },
  { id: "bdf",    label: "FIRM (BDF)",      short: "FIRM-BDF" },
  { id: "adam",   label: "FIRM (Adam)",     short: "FIRM-Adam" },
];

/* ════════════════════════════════════════════════════════════════════════════
 * Assignment type — matches Prisma schema (camelCase fields, JSON-stringified cvData)
 * ════════════════════════════════════════════════════════════════════════════ */
interface AssignmentRow {
  id: string;
  title: string;
  description: string;
  professorId: string;
  cvData: string;            // JSON string of {potential, current}[]
  expectedMechanism: string;
  expectedParams: string | null;
  dueDate: string | null;
  published: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { submissions: number };
}

interface CreateFormState {
  title: string;
  description: string;
  expectedMechanism: string;
  cvSource: "simulate" | "csv";
  scanRate: number;
  kcat: number;
  solver: SolverId;
  csvText: string;
  dueDate: string;
  published: boolean;
}

const EMPTY_FORM: CreateFormState = {
  title: "",
  description: "",
  expectedMechanism: "EC'",
  cvSource: "simulate",
  scanRate: 100,
  kcat: 50,
  solver: "bdf",
  csvText: "",
  dueDate: "",
  published: false,
};

/* ════════════════════════════════════════════════════════════════════════════
 * Assignments page
 * ════════════════════════════════════════════════════════════════════════════ */
export function Assignments() {
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<CreateFormState>(EMPTY_FORM);
  const [previewCv, setPreviewCv] = useState<CvPoint[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [actioningId, setActioningId] = useState<string | null>(null);

  const previewReqId = useRef(0);
  const previewDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchAssignments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/assignments", { cache: "no-store" });
      if (!resp.ok) throw new Error(`Failed (${resp.status})`);
      const json = await resp.json();
      setAssignments(json.assignments ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAssignments();
  }, [fetchAssignments]);

  // ── Preview CV generation: simulate source ──────────────────────────────
  const runPreviewSim = useCallback(async (params: {
    scanRate: number; kcat: number; solver: SolverId;
  }) => {
    const id = ++previewReqId.current;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const resp = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scanRate: params.scanRate,
          kcat: params.kcat,
          alpha: 0.5,
          solver: params.solver,
          nPoints: 200,
        }),
        cache: "no-store",
      });
      if (!resp.ok) {
        const t = await resp.text().catch(() => "");
        throw new Error(`Sim failed (${resp.status}): ${t.slice(0, 140)}`);
      }
      const json = (await resp.json()) as SimulationResponse;
      if (id === previewReqId.current) {
        setPreviewCv(
          (json.curveData ?? []).map((d) => ({
            potential: d.potential,
            current: d.current,
          }))
        );
      }
    } catch (e) {
      if (id === previewReqId.current) {
        setPreviewError(e instanceof Error ? e.message : String(e));
        setPreviewCv([]);
      }
    } finally {
      if (id === previewReqId.current) setPreviewLoading(false);
    }
  }, []);

  // Debounced preview when in simulate mode
  useEffect(() => {
    if (!dialogOpen) return;
    if (form.cvSource !== "simulate") return;
    if (previewDebounce.current) clearTimeout(previewDebounce.current);
    previewDebounce.current = setTimeout(() => {
      runPreviewSim({ scanRate: form.scanRate, kcat: form.kcat, solver: form.solver });
    }, 350);
    return () => {
      if (previewDebounce.current) clearTimeout(previewDebounce.current);
    };
  }, [dialogOpen, form.cvSource, form.scanRate, form.kcat, form.solver, runPreviewSim]);

  // Parse CSV when in csv mode
  useEffect(() => {
    if (!dialogOpen) return;
    if (form.cvSource !== "csv") return;
    try {
      const points = parseCsvCv(form.csvText);
      setPreviewCv(points);
      setPreviewError(points.length === 0 ? "No valid rows yet." : null);
    } catch (e) {
      setPreviewError(e instanceof Error ? e.message : String(e));
      setPreviewCv([]);
    }
  }, [dialogOpen, form.cvSource, form.csvText]);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setPreviewCv([]);
    setPreviewError(null);
    setSubmitError(null);
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const handleCreate = async () => {
    setSubmitError(null);
    if (!form.title.trim()) {
      setSubmitError("Title is required.");
      return;
    }
    if (!form.expectedMechanism) {
      setSubmitError("Pick an expected mechanism.");
      return;
    }
    if (previewCv.length < 5) {
      setSubmitError("CV data must have at least 5 points (generate or paste valid CSV).");
      return;
    }
    setSubmitting(true);
    try {
      const body = {
        title: form.title.trim(),
        description: form.description.trim(),
        professorId: "default-professor",
        expectedMechanism: form.expectedMechanism,
        cvData: previewCv.map((p) => ({ potential: p.potential, current: p.current })),
        dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : null,
        published: form.published,
      };
      const resp = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      if (!resp.ok) {
        const t = await resp.text().catch(() => "");
        throw new Error(`Create failed (${resp.status}): ${t.slice(0, 160)}`);
      }
      await resp.json();
      setToast(`Created "${body.title}"`);
      setDialogOpen(false);
      resetForm();
      fetchAssignments();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePublish = async (a: AssignmentRow) => {
    setActioningId(a.id);
    try {
      const resp = await fetch(`/api/assignments/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: !a.published }),
        cache: "no-store",
      });
      if (!resp.ok) throw new Error(`Failed (${resp.status})`);
      setToast(a.published ? "Unpublished" : "Published");
      fetchAssignments();
    } catch (e) {
      setToast(e instanceof Error ? e.message : String(e));
    } finally {
      setActioningId(null);
    }
  };

  const handleDelete = async (a: AssignmentRow) => {
    if (!confirm(`Delete "${a.title}"? This also removes all submissions.`)) return;
    setActioningId(a.id);
    try {
      const resp = await fetch(`/api/assignments/${a.id}`, {
        method: "DELETE",
        cache: "no-store",
      });
      if (!resp.ok) throw new Error(`Failed (${resp.status})`);
      setToast(`Deleted "${a.title}"`);
      fetchAssignments();
    } catch (e) {
      setToast(e instanceof Error ? e.message : String(e));
    } finally {
      setActioningId(null);
    }
  };

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  // Aggregate stats
  const totalSubs = assignments.reduce(
    (n, a) => n + (a._count?.submissions ?? 0),
    0
  );
  const publishedCount = assignments.filter((a) => a.published).length;

  return (
    <div className="min-h-screen px-4 py-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[#1F2937] bg-[#0F1421] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A3A3A3]">
              <ClipboardList className="h-3 w-3" style={{ color: C.secondary }} />
              Teaching
            </div>
            <h1 className="text-[22px] font-bold text-[#E5E5E5]">Assignments</h1>
            <p className="mt-1 text-[13px] text-[#737373]">
              Create CV-analysis problems, choose the expected mechanism, and track student submissions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAssignments}
              className="border-[#1F2937] bg-[#0F1421] text-[#A3A3A3] hover:text-[#E5E5E5] hover:border-[#06B6D4]/40"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button
              size="sm"
              onClick={openCreate}
              className="bg-[#8B5CF6] hover:bg-[#8B5CF6]/90 text-white"
            >
              <Plus className="h-3.5 w-3.5" /> New Assignment
            </Button>
          </div>
        </div>

        {/* Stats row */}
        <div className="mb-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <StatCard icon={ClipboardList} label="Total assignments" value={assignments.length.toString()} color={C.secondary} />
          <StatCard icon={Eye}            label="Published"        value={publishedCount.toString()}        color={C.ref} />
          <StatCard icon={EyeOff}         label="Drafts"           value={(assignments.length - publishedCount).toString()} color={C.textDim} />
          <StatCard icon={Users}          label="Submissions"      value={totalSubs.toString()}            color={C.primary} />
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[11.5px] text-[#EF4444]">
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
          </div>
        )}

        {/* Table */}
        <div className="rounded-xl border border-[#1F2937] bg-[#0F1421] overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="border-[#1F2937] hover:bg-transparent">
                <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider h-9 px-3">Title</TableHead>
                <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider h-9 px-3">Mechanism</TableHead>
                <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider h-9 px-3 text-right">Subs</TableHead>
                <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider h-9 px-3">Status</TableHead>
                <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider h-9 px-3">Due</TableHead>
                <TableHead className="text-[#737373] text-[11px] uppercase tracking-wider h-9 px-3 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && (
                <TableRow className="border-[#1F2937]">
                  <TableCell colSpan={6} className="text-center text-[12.5px] text-[#525252] py-10">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Loading assignments…
                  </TableCell>
                </TableRow>
              )}
              {!loading && assignments.length === 0 && (
                <TableRow className="border-[#1F2937]">
                  <TableCell colSpan={6} className="text-center py-10">
                    <div className="flex flex-col items-center gap-2 text-[#525252]">
                      <ClipboardList className="h-8 w-8" />
                      <div className="text-[13px] font-medium text-[#A3A3A3]">No assignments yet</div>
                      <div className="text-[11.5px]">Click &quot;New Assignment&quot; to create your first CV-analysis problem.</div>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!loading && assignments.map((a) => {
                const mechColor = MECH_COLOR[a.expectedMechanism] ?? C.textSec;
                const subs = a._count?.submissions ?? 0;
                return (
                  <TableRow key={a.id} className="border-[#1F2937] hover:bg-[#0A0E1A]/40">
                    <TableCell className="px-3 py-2.5">
                      <div className="font-medium text-[13px] text-[#E5E5E5] truncate max-w-[280px]">{a.title}</div>
                      {a.description && (
                        <div className="text-[11px] text-[#525252] truncate max-w-[280px] mt-0.5">{a.description}</div>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge
                        variant="outline"
                        className="border font-mono text-[11px] font-semibold"
                        style={{ color: mechColor, borderColor: `${mechColor}50`, background: `${mechColor}10` }}
                      >
                        {a.expectedMechanism || "—"}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right tabular-nums text-[13px] text-[#E5E5E5]">{subs}</TableCell>
                    <TableCell className="px-3 py-2.5">
                      {a.published ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#10B981]/40 bg-[#10B981]/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#10B981]">
                          <Eye className="h-3 w-3" /> Published
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#525252]/40 bg-[#0A0E1A] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#737373]">
                          <EyeOff className="h-3 w-3" /> Draft
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-[11.5px] text-[#A3A3A3] tabular-nums">
                      {a.dueDate ? formatDate(a.dueDate) : <span className="text-[#525252]">—</span>}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={actioningId === a.id}
                          onClick={() => handleTogglePublish(a)}
                          className="h-7 px-2 text-[11px] text-[#A3A3A3] hover:text-[#E5E5E5] hover:bg-[#0A0E1A]"
                          title={a.published ? "Unpublish" : "Publish"}
                        >
                          {a.published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          <span className="hidden sm:inline">{a.published ? "Unpublish" : "Publish"}</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={actioningId === a.id}
                          onClick={() => handleDelete(a)}
                          className="h-7 px-2 text-[11px] text-[#EF4444]/80 hover:text-[#EF4444] hover:bg-[#EF4444]/10"
                          title="Delete assignment"
                        >
                          {actioningId === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Create dialog */}
      <Dialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (!o) resetForm(); }}>
        <DialogContent className="max-w-3xl !bg-[#0F1421] !border-[#1F2937] text-[#E5E5E5] max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-[16px] font-bold text-[#E5E5E5]">New Assignment</DialogTitle>
            <DialogDescription className="text-[12px] text-[#737373]">
              Choose an expected mechanism and provide a CV dataset. Students will see this CV and try to identify the mechanism.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
            {/* Left column: form fields */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-[12px] font-medium text-[#A3A3A3]">Title <span className="text-[#EF4444]">*</span></Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Lab 4 — Identify the catalytic mechanism"
                  className="bg-[#0A0E1A] border-[#1F2937] text-[#E5E5E5] placeholder:text-[#525252] focus-visible:border-[#06B6D4] focus-visible:ring-[#06B6D4]/20"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px] font-medium text-[#A3A3A3]">Description</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Instructions for students…"
                  rows={3}
                  className="bg-[#0A0E1A] border-[#1F2937] text-[#E5E5E5] placeholder:text-[#525252] focus-visible:border-[#06B6D4] focus-visible:ring-[#06B6D4]/20 resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px] font-medium text-[#A3A3A3]">Expected mechanism <span className="text-[#EF4444]">*</span></Label>
                <Select
                  value={form.expectedMechanism}
                  onValueChange={(v) => setForm({ ...form, expectedMechanism: v })}
                >
                  <SelectTrigger className="bg-[#0A0E1A] border-[#1F2937] text-[#E5E5E5] w-full h-9">
                    <SelectValue placeholder="Pick mechanism" />
                  </SelectTrigger>
                  <SelectContent className="!bg-[#0F1421] !border-[#1F2937] text-[#E5E5E5]">
                    {MECHANISMS.map((m) => (
                      <SelectItem key={m.id} value={m.id} className="!text-[#E5E5E5] focus:!bg-[#1F2937] focus:!text-white">
                        <span className="font-mono font-semibold mr-1.5" style={{ color: MECH_COLOR[m.id] }}>{m.id}</span>
                        <span className="text-[12px] text-[#A3A3A3]">{m.label.split("—")[1]?.trim()}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* CV source toggle */}
              <div className="space-y-1.5">
                <Label className="text-[12px] font-medium text-[#A3A3A3]">CV data source</Label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, cvSource: "simulate" })}
                    className="rounded-lg border px-2.5 py-2 text-left transition-all"
                    style={{
                      borderColor: form.cvSource === "simulate" ? C.primary : C.border,
                      background: form.cvSource === "simulate" ? `${C.primary}12` : "#0A0E1A",
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <Beaker className="h-3.5 w-3.5" style={{ color: form.cvSource === "simulate" ? C.primary : C.textSec }} />
                      <span className="text-[12px] font-semibold" style={{ color: form.cvSource === "simulate" ? C.primary : C.textSec }}>Generate</span>
                    </div>
                    <div className="text-[10px] text-[#525252] mt-0.5">From /api/simulate</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, cvSource: "csv" })}
                    className="rounded-lg border px-2.5 py-2 text-left transition-all"
                    style={{
                      borderColor: form.cvSource === "csv" ? C.warning : C.border,
                      background: form.cvSource === "csv" ? `${C.warning}12` : "#0A0E1A",
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5" style={{ color: form.cvSource === "csv" ? C.warning : C.textSec }} />
                      <span className="text-[12px] font-semibold" style={{ color: form.cvSource === "csv" ? C.warning : C.textSec }}>Paste CSV</span>
                    </div>
                    <div className="text-[10px] text-[#525252] mt-0.5">potential,current pairs</div>
                  </button>
                </div>
              </div>

              {/* Simulate params */}
              {form.cvSource === "simulate" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="space-y-2.5 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3"
                >
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#A3A3A3]">Scan rate (mV/s)</label>
                      <Input
                        type="number"
                        value={form.scanRate}
                        min={1}
                        max={1000}
                        onChange={(e) => setForm({ ...form, scanRate: Number(e.target.value) })}
                        className="bg-[#0F1421] border-[#1F2937] text-[#E5E5E5] h-8 text-[12px]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#A3A3A3]">k_cat (s⁻¹)</label>
                      <Input
                        type="number"
                        value={form.kcat}
                        min={0}
                        max={500}
                        onChange={(e) => setForm({ ...form, kcat: Number(e.target.value) })}
                        className="bg-[#0F1421] border-[#1F2937] text-[#E5E5E5] h-8 text-[12px]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#A3A3A3]">Solver</label>
                      <Select
                        value={form.solver}
                        onValueChange={(v) => setForm({ ...form, solver: v as SolverId })}
                      >
                        <SelectTrigger className="bg-[#0F1421] border-[#1F2937] text-[#E5E5E5] w-full h-8 text-[12px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="!bg-[#0F1421] !border-[#1F2937]">
                          {SOLVERS.map((s) => (
                            <SelectItem key={s.id} value={s.id} className="!text-[#E5E5E5] focus:!bg-[#1F2937]">{s.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="text-[10.5px] text-[#525252]">Live preview updates 350 ms after you stop typing.</div>
                </motion.div>
              )}

              {/* CSV paste */}
              {form.cvSource === "csv" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="space-y-1.5"
                >
                  <label className="text-[11px] font-medium text-[#A3A3A3]">Paste CSV (one point per line: <code className="text-[#06B6D4]">potential,current</code>)</label>
                  <Textarea
                    value={form.csvText}
                    onChange={(e) => setForm({ ...form, csvText: e.target.value })}
                    placeholder={"-500,-2.1\n-450,-3.4\n-400,-5.8\n…"}
                    rows={5}
                    className="bg-[#0A0E1A] border-[#1F2937] text-[#E5E5E5] placeholder:text-[#525252] focus-visible:border-[#06B6D4] focus-visible:ring-[#06B6D4]/20 resize-none font-mono text-[11.5px]"
                  />
                </motion.div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium text-[#A3A3A3]">Due date (optional)</Label>
                  <Input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="bg-[#0A0E1A] border-[#1F2937] text-[#E5E5E5] h-8 text-[12px] [color-scheme:dark]"
                  />
                </div>
                <div className="space-y-1 flex flex-col justify-end">
                  <Label className="text-[11px] font-medium text-[#A3A3A3]">Publish immediately</Label>
                  <div className="flex items-center gap-2 h-8">
                    <Switch
                      checked={form.published}
                      onCheckedChange={(v) => setForm({ ...form, published: v })}
                      className="data-[state=checked]:bg-[#10B981]"
                    />
                    <span className="text-[11.5px] text-[#A3A3A3]">
                      {form.published ? "Visible to students" : "Saved as draft"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right column: preview chart */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[12px] font-medium text-[#A3A3A3]">CV preview</Label>
                <span className="text-[10.5px] text-[#525252]">{previewCv.length} points</span>
              </div>
              <CvChart
                data={previewCv}
                loading={previewLoading}
                height={260}
                caption={form.cvSource === "simulate"
                  ? `${SOLVERS.find((s) => s.id === form.solver)?.label} · v=${form.scanRate} mV/s · k=${form.kcat} s⁻¹`
                  : "Pasted CSV data"}
              />
              {previewError && (
                <div className="flex items-start gap-1.5 rounded-md border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2 py-1.5 text-[10.5px] text-[#F59E0B]">
                  <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" /> {previewError}
                </div>
              )}
              {submitError && (
                <div className="flex items-start gap-1.5 rounded-md border border-[#EF4444]/30 bg-[#EF4444]/10 px-2 py-1.5 text-[10.5px] text-[#EF4444]">
                  <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" /> {submitError}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 mt-2">
            <DialogClose asChild>
              <Button variant="outline" className="border-[#1F2937] bg-[#0A0E1A] text-[#A3A3A3] hover:text-[#E5E5E5] hover:border-[#1F2937]">
                Cancel
              </Button>
            </DialogClose>
            <Button
              onClick={handleCreate}
              disabled={submitting || previewLoading || previewCv.length < 5}
              className="bg-[#8B5CF6] hover:bg-[#8B5CF6]/90 text-white"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Create Assignment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#0F1421] px-3.5 py-2 text-[12px] font-medium text-[#E5E5E5] shadow-xl"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
            {toast}
            <ChevronRight className="h-3 w-3 text-[#525252]" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Sub-components
 * ────────────────────────────────────────────────────────────────────────── */
function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: typeof ClipboardList;
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div
      className="rounded-xl border p-3"
      style={{ borderColor: `${color}30`, background: `${color}08` }}
    >
      <div className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" style={{ color }} />
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#525252]">{label}</span>
      </div>
      <div className="mt-1 text-[20px] font-bold tabular-nums" style={{ color }}>{value}</div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * CSV parser — accepts "potential,current" per line (comma, semicolon, or whitespace)
 * ────────────────────────────────────────────────────────────────────────── */
function parseCsvCv(text: string): CvPoint[] {
  if (!text.trim()) return [];
  const lines = text.trim().split(/\r?\n/);
  const out: CvPoint[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    // Allow comma, semicolon, or whitespace as delimiter
    const parts = trimmed.split(/[,;\s]+/).filter(Boolean);
    if (parts.length < 2) continue;
    const potential = Number(parts[0]);
    const current = Number(parts[1]);
    if (!Number.isFinite(potential) || !Number.isFinite(current)) continue;
    out.push({ potential, current });
  }
  return out;
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return iso;
  }
}
