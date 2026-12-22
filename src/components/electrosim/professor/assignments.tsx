"use client";

import { UnitText } from "@/lib/unit-text";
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
import { CvChart, type CvPoint } from "../student/cv-chart";
import type { SimulationResponse, SolverId } from "@/lib/electrosim-types";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════════════════
 * Theme tokens - fully CSS-variable driven (AppShell injects --bg / --bg-subtle
 * / --border / --text-primary / --text-secondary / --accent / --accent-contrast
 * for both light & dark themes). Single accent color, no per-card hues.
 * ════════════════════════════════════════════════════════════════════════════ */
const T = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  surfaceAlt: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  accent: "var(--accent)",
  accentContrast: "var(--accent-contrast)",
  success: "#10B981",
  danger: "#EF4444",
  warning: "#F59E0B",
};

const SYS_FONT = "system-ui, sans-serif";
const EASE = [0.25, 1, 0.5, 1] as const;

/* ══ Reduced-motion detection ═══════════════════════════════════════════ */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/* ══ Count-up animation hook ═══════════════════════════════════════════ */
function useCountUp(value: number, duration = 600): number {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (reduced) {
      fromRef.current = value;
      return;
    }
    const from = fromRef.current;
    const to = value;
    if (from === to) return;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
    };
  }, [value, duration, reduced]);

  return reduced ? value : display;
}

/* ════════════════════════════════════════════════════════════════════════════
 * Mechanism options (must match quiz.tsx)
 * ════════════════════════════════════════════════════════════════════════════ */
const MECHANISMS = [
  { id: "E",        label: "E - Reversible electron transfer" },
  { id: "Quasi-E",  label: "Quasi-E - Sluggish electron transfer" },
  { id: "EC",       label: "EC - E followed by chemical step" },
  { id: "CE",       label: "CE - Chemical step then E" },
  { id: "ECE",      label: "ECE - E-C-E cascade" },
  { id: "EE",       label: "EE - Two successive electron transfers" },
  { id: "EC'",      label: "EC' - Catalytic regeneration" },
  { id: "ECEC",     label: "ECEC - E-C-E-C chain" },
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
 * Assignment type - matches Prisma schema
 * ════════════════════════════════════════════════════════════════════════════ */
interface AssignmentRow {
  id: string;
  title: string;
  description: string;
  professorId: string;
  cvData: string;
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
      if (!resp.ok) {
        // Log the technical error to console (monitoring), not the UI.
        const t = await resp.text().catch(() => "");
        console.error("[assignments] fetch failed", resp.status, t);
        throw new Error("load-failed");
      }
      const json = await resp.json();
      setAssignments(json.assignments ?? []);
    } catch (e) {
      // Log the actual error; show a generic, actionable message to the user.
      console.error("[assignments] fetch error", e);
      setError("load-failed");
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
        console.error("[assignments] preview sim failed", resp.status, t);
        throw new Error("Simulation failed. Try different parameters.");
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
        console.error("[assignments] create failed", resp.status, t);
        throw new Error("Couldn't create the assignment. Please try again.");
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
      if (!resp.ok) {
        console.error("[assignments] toggle publish failed", resp.status);
        throw new Error("Couldn't update the assignment. Please try again.");
      }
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
      if (!resp.ok) {
        console.error("[assignments] delete failed", resp.status);
        throw new Error("Couldn't delete the assignment. Please try again.");
      }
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
  const draftsCount = assignments.length - publishedCount;

  return (
    <div
      className="flex min-h-full flex-col"
      style={{ background: T.bg, color: T.text, fontFamily: SYS_FONT }}
    >
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
        {/* ══ Header ════════════════════════════════════════════════════ */}
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            {/* Neutral breadcrumb pill */}
            <div
              className="mb-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{
                background: T.surface,
                color: T.textSec,
                border: `1px solid ${T.border}`,
                fontFamily: SYS_FONT,
              }}
            >
              <ClipboardList className="h-3 w-3" style={{ color: T.textSec }} />
              Teaching
            </div>
            {/* Fix 4: page title uses var(--text-primary) - high contrast. */}
            <h1
              className="text-[22px] font-bold tracking-tight"
              style={{ color: T.text, fontFamily: SYS_FONT }}
            >
              Assignments
            </h1>
            <p className="mt-1 text-[13px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
              Create CV-analysis problems, choose the expected mechanism, and track student submissions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAssignments}
              disabled={loading}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{
                background: T.surface,
                color: T.textSec,
                border: `1px solid ${T.border}`,
                fontFamily: SYS_FONT,
              }}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              Refresh
            </Button>
            {/* Fix 5: New Assignment uses single --accent. */}
            <Button
              size="sm"
              onClick={openCreate}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{
                background: T.accent,
                color: T.accentContrast,
                fontFamily: SYS_FONT,
              }}
            >
              <Plus className="h-3.5 w-3.5" /> New Assignment
            </Button>
          </div>
        </div>

        {/* ══ Stats row - Fix 2: three-state logic (loading/loaded/error) ══ */}
        <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <StatCard
            icon={ClipboardList}
            label="Total assignments"
            value={assignments.length}
            state={loading ? "loading" : error ? "error" : "loaded"}
          />
          <StatCard
            icon={Eye}
            label="Published"
            value={publishedCount}
            state={loading ? "loading" : error ? "error" : "loaded"}
          />
          <StatCard
            icon={EyeOff}
            label="Drafts"
            value={draftsCount}
            state={loading ? "loading" : error ? "error" : "loaded"}
          />
          <StatCard
            icon={Users}
            label="Submissions"
            value={totalSubs}
            state={loading ? "loading" : error ? "error" : "loaded"}
          />
        </div>

        {/* ══ Content area - three distinct states ══════════════════════ */}
        <AnimatePresence mode="wait">
          {loading ? (
            // ── LOADING state: skeleton placeholders, not zeros ─────────
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <TableSkeleton />
            </motion.div>
          ) : error ? (
            // ── ERROR state: actionable copy + Retry button (Fix 1+2) ───
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: EASE }}
            >
              <ErrorState onRetry={fetchAssignments} reduced={false} />
            </motion.div>
          ) : assignments.length === 0 ? (
            // ── GENUINELY EMPTY state: fetch succeeded, zero assignments.
            //    Keep the existing good empty-state design (per audit). ──
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: EASE }}
            >
              <EmptyState onCreate={openCreate} />
            </motion.div>
          ) : (
            // ── POPULATED state: real data ──────────────────────────────
            <motion.div
              key="populated"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: EASE }}
            >
              <div
                className="overflow-hidden rounded-xl"
                style={{ background: T.surface, border: `1px solid ${T.border}` }}
              >
                <Table>
                  <TableHeader>
                    <TableRow style={{ borderColor: T.border }} className="hover:bg-transparent">
                      <TableHead className="h-9 px-3 text-[11px] uppercase tracking-wider" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>Title</TableHead>
                      <TableHead className="h-9 px-3 text-[11px] uppercase tracking-wider" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>Mechanism</TableHead>
                      <TableHead className="h-9 px-3 text-right text-[11px] uppercase tracking-wider" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>Subs</TableHead>
                      <TableHead className="h-9 px-3 text-[11px] uppercase tracking-wider" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>Status</TableHead>
                      <TableHead className="h-9 px-3 text-[11px] uppercase tracking-wider" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>Due</TableHead>
                      <TableHead className="h-9 px-3 text-right text-[11px] uppercase tracking-wider" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignments.map((a, idx) => {
                      const mechColor = MECH_COLOR[a.expectedMechanism] ?? T.textSec;
                      const subs = a._count?.submissions ?? 0;
                      return (
                        <motion.tr
                          key={a.id}
                          initial={false}
                          animate={{ opacity: 1 }}
                          style={{ borderColor: T.border }}
                          className="hover:bg-[var(--bg)]"
                        >
                          <TableCell className="px-3 py-2.5">
                            <div className="max-w-[280px] truncate text-[13px] font-medium" style={{ color: T.text, fontFamily: SYS_FONT }}>
                              {a.title}
                            </div>
                            {a.description && (
                              <div className="mt-0.5 max-w-[280px] truncate text-[11px]" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>
                                {a.description}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            <Badge
                              variant="outline"
                              className="border text-[11px] font-semibold"
                              style={{
                                color: mechColor,
                                borderColor: `${mechColor}50`,
                                background: `${mechColor}10`,
                                fontFamily: SYS_FONT,
                              }}
                            >
                              {a.expectedMechanism || "-"}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right text-[13px] tabular-nums" style={{ color: T.text, fontFamily: SYS_FONT }}>
                            {subs}
                          </TableCell>
                          <TableCell className="px-3 py-2.5">
                            {a.published ? (
                              <span
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold"
                                style={{
                                  color: T.success,
                                  border: `1px solid ${T.success}66`,
                                  background: `${T.success}15`,
                                  fontFamily: SYS_FONT,
                                }}
                              >
                                <Eye className="h-3 w-3" /> Published
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold"
                                style={{
                                  color: T.textSec,
                                  border: `1px solid ${T.border}`,
                                  background: T.surface,
                                  fontFamily: SYS_FONT,
                                }}
                              >
                                <EyeOff className="h-3 w-3" /> Draft
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-[11.5px] tabular-nums" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                            {a.dueDate ? formatDate(a.dueDate) : <span style={{ color: T.textMuted }}>-</span>}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={actioningId === a.id}
                                onClick={() => handleTogglePublish(a)}
                                className="h-7 px-2 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                                style={{ color: T.textSec, fontFamily: SYS_FONT }}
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
                                className="h-7 px-2 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                                style={{ color: T.danger, fontFamily: SYS_FONT }}
                                title="Delete assignment"
                              >
                                {actioningId === a.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                              </Button>
                            </div>
                          </TableCell>
                        </motion.tr>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ══ Create dialog ════════════════════════════════════════════════ */}
      <Dialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (!o) resetForm(); }}>
        <DialogContent
          className="max-h-[92vh] max-w-3xl overflow-y-auto"
          style={{ background: T.surface, border: `1px solid ${T.border}`, color: T.text, fontFamily: SYS_FONT }}
        >
          <DialogHeader>
            <DialogTitle className="text-[16px] font-bold" style={{ color: T.text, fontFamily: SYS_FONT }}>
              New Assignment
            </DialogTitle>
            <DialogDescription style={{ color: T.textSec, fontFamily: SYS_FONT }}>
              Choose an expected mechanism and provide a CV dataset. Students will see this CV and try to identify the mechanism.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
            {/* Left column: form fields */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-[12px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                  Title <span style={{ color: T.danger }}>*</span>
                </Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Lab 4 - Identify the catalytic mechanism"
                  className="outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  style={{ background: T.bg, color: T.text, border: `1px solid ${T.border}`, fontFamily: SYS_FONT }}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                  Description
                </Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Instructions for students…"
                  rows={3}
                  className="resize-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  style={{ background: T.bg, color: T.text, border: `1px solid ${T.border}`, fontFamily: SYS_FONT }}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[12px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                  Expected mechanism <span style={{ color: T.danger }}>*</span>
                </Label>
                <Select
                  value={form.expectedMechanism}
                  onValueChange={(v) => setForm({ ...form, expectedMechanism: v })}
                >
                  <SelectTrigger
                    className="h-9 w-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    style={{ background: T.bg, color: T.text, border: `1px solid ${T.border}`, fontFamily: SYS_FONT }}
                  >
                    <SelectValue placeholder="Pick mechanism" />
                  </SelectTrigger>
                  <SelectContent style={{ background: T.surface, color: T.text, border: `1px solid ${T.border}`, fontFamily: SYS_FONT }}>
                    {MECHANISMS.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        <span className="mr-1.5 font-semibold" style={{ color: MECH_COLOR[m.id] }}>{m.id}</span>
                        <span className="text-[12px]" style={{ color: T.textSec }}>{m.label.split("-")[1]?.trim()}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* CV source toggle */}
              <div className="space-y-1.5">
                <Label className="text-[12px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                  CV data source
                </Label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, cvSource: "simulate" })}
                    className="rounded-lg border px-2.5 py-2 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    style={{
                      borderColor: form.cvSource === "simulate" ? T.accent : T.border,
                      background: form.cvSource === "simulate" ? `color-mix(in srgb, ${T.accent} 10%, transparent)` : T.surface,
                      fontFamily: SYS_FONT,
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <Beaker className="h-3.5 w-3.5" style={{ color: form.cvSource === "simulate" ? T.accent : T.textSec }} />
                      <span className="text-[12px] font-semibold" style={{ color: form.cvSource === "simulate" ? T.accent : T.textSec }}>
                        Generate
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px]" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>
                      From simulation
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, cvSource: "csv" })}
                    className="rounded-lg border px-2.5 py-2 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    style={{
                      borderColor: form.cvSource === "csv" ? T.accent : T.border,
                      background: form.cvSource === "csv" ? `color-mix(in srgb, ${T.accent} 10%, transparent)` : T.surface,
                      fontFamily: SYS_FONT,
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5" style={{ color: form.cvSource === "csv" ? T.accent : T.textSec }} />
                      <span className="text-[12px] font-semibold" style={{ color: form.cvSource === "csv" ? T.accent : T.textSec }}>
                        Paste CSV
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px]" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>
                      potential,current pairs
                    </div>
                  </button>
                </div>
              </div>

              {/* Simulate params */}
              {form.cvSource === "simulate" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="space-y-2.5 rounded-lg p-3"
                  style={{ background: T.bg, border: `1px solid ${T.border}` }}
                >
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>Scan rate (mV/s)</label>
                      <Input
                        type="number"
                        value={form.scanRate}
                        min={1}
                        max={1000}
                        onChange={(e) => setForm({ ...form, scanRate: Number(e.target.value) })}
                        className="h-8 text-[12px]"
                        style={{ background: T.surface, color: T.text, border: `1px solid ${T.border}`, fontFamily: SYS_FONT }}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>k_cat (s⁻¹)</label>
                      <Input
                        type="number"
                        value={form.kcat}
                        min={0}
                        max={500}
                        onChange={(e) => setForm({ ...form, kcat: Number(e.target.value) })}
                        className="h-8 text-[12px]"
                        style={{ background: T.surface, color: T.text, border: `1px solid ${T.border}`, fontFamily: SYS_FONT }}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>Solver</label>
                      <Select
                        value={form.solver}
                        onValueChange={(v) => setForm({ ...form, solver: v as SolverId })}
                      >
                        <SelectTrigger className="h-8 w-full text-[12px]" style={{ background: T.surface, color: T.text, border: `1px solid ${T.border}` }}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent style={{ background: T.surface, color: T.text, border: `1px solid ${T.border}` }}>
                          {SOLVERS.map((s) => (
                            <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="text-[10.5px]" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>
                    Live preview updates shortly after you stop typing.
                  </div>
                </motion.div>
              )}

              {/* CSV paste */}
              {form.cvSource === "csv" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="space-y-1.5"
                >
                  <label className="text-[11px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                    Paste CSV (one point per line: <code style={{ color: T.accent }}>potential,current</code>)
                  </label>
                  <Textarea
                    value={form.csvText}
                    onChange={(e) => setForm({ ...form, csvText: e.target.value })}
                    placeholder={"-500,-2.1\n-450,-3.4\n-400,-5.8\n…"}
                    rows={5}
                    className="resize-none text-[11.5px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    style={{ background: T.bg, color: T.text, border: `1px solid ${T.border}`, fontFamily: SYS_FONT }}
                  />
                </motion.div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                    Due date (optional)
                  </Label>
                  <Input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="h-8 text-[12px]"
                    style={{ background: T.bg, color: T.text, border: `1px solid ${T.border}`, fontFamily: SYS_FONT }}
                  />
                </div>
                <div className="flex flex-col justify-end space-y-1">
                  <Label className="text-[11px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                    Publish immediately
                  </Label>
                  <div className="flex h-8 items-center gap-2">
                    <Switch
                      checked={form.published}
                      onCheckedChange={(v) => setForm({ ...form, published: v })}
                      style={{ background: form.published ? T.accent : undefined }}
                    />
                    <span className="text-[11.5px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                      {form.published ? "Visible to students" : "Saved as draft"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right column: preview chart */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[12px] font-medium" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                  CV preview
                </Label>
                <span className="text-[10.5px]" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>
                  {previewCv.length} points
                </span>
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
                <div
                  className="flex items-start gap-1.5 rounded-md px-2 py-1.5 text-[10.5px]"
                  style={{
                    color: T.warning,
                    border: `1px solid ${T.warning}4d`,
                    background: `${T.warning}1a`,
                    fontFamily: SYS_FONT,
                  }}
                >
                  <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" /> {previewError}
                </div>
              )}
              {submitError && (
                <div
                  className="flex items-start gap-1.5 rounded-md px-2 py-1.5 text-[10.5px]"
                  style={{
                    color: T.danger,
                    border: `1px solid ${T.danger}4d`,
                    background: `${T.danger}1a`,
                    fontFamily: SYS_FONT,
                  }}
                >
                  <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" /> {submitError}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="mt-2 gap-2">
            <DialogClose asChild>
              <Button
                variant="outline"
                className="outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                style={{ background: T.surface, color: T.textSec, border: `1px solid ${T.border}`, fontFamily: SYS_FONT }}
              >
                Cancel
              </Button>
            </DialogClose>
            <Button
              onClick={handleCreate}
              disabled={submitting || previewLoading || previewCv.length < 5}
              className="outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{ background: T.accent, color: T.accentContrast, fontFamily: SYS_FONT }}
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Create Assignment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══ Toast ════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-5 left-1/2 z-50 inline-flex -translate-x-1/2 items-center gap-2 rounded-lg px-3.5 py-2 text-[12px] font-medium shadow-xl"
            style={{
              background: T.surface,
              color: T.text,
              border: `1px solid ${T.border}`,
              fontFamily: SYS_FONT,
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5" style={{ color: T.success }} />
            {toast}
            <ChevronRight className="h-3 w-3" style={{ color: T.textMuted }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * StatCard - neutral treatment (Fix 5: no per-card color variation).
 * Three-state: loading (skeleton), loaded (count-up number), error (-).
 * ════════════════════════════════════════════════════════════════════════════ */
function StatCard({
  icon: Icon,
  label,
  value,
  state,
}: {
  icon: typeof ClipboardList;
  label: string;
  value: number;
  state: "loading" | "loaded" | "error";
}) {
  const displayValue = useCountUp(value);

  return (
    <div
      className="rounded-xl p-3"
      style={{
        background: T.surface,
        border: `1px solid ${T.border}`,
        fontFamily: SYS_FONT,
      }}
    >
      <div className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" style={{ color: T.textMuted }} />
        <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: T.textMuted, fontFamily: SYS_FONT }}>
          <UnitText text={label} />
        </span>
      </div>
      <div className="mt-1 text-[20px] font-bold tabular-nums" style={{ color: T.text, fontFamily: SYS_FONT }}>
        {state === "loading" ? (
          <span
            className="inline-block h-5 w-10 animate-pulse rounded"
            style={{ background: T.surfaceAlt }}
          />
        ) : state === "error" ? (
          <span style={{ color: T.textMuted }}>-</span>
        ) : (
          displayValue
        )}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * TableSkeleton - loading state for the table (Fix 2: skeleton, not zeros).
 * ════════════════════════════════════════════════════════════════════════════ */
function TableSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-xl"
      style={{ background: T.surface, border: `1px solid ${T.border}` }}
    >
      <div className="flex items-center gap-2 px-3 py-2.5" style={{ borderBottom: `1px solid ${T.border}` }}>
        {["Title", "Mechanism", "Subs", "Status", "Due", "Actions"].map((h, i) => (
          <div
            key={h}
            className={cn("h-3 rounded animate-pulse", i === 2 || i === 5 ? "ml-auto" : "")}
            style={{ background: T.surfaceAlt, width: i === 0 ? 120 : i === 1 ? 60 : i === 2 ? 30 : i === 3 ? 70 : i === 4 ? 60 : 80, fontFamily: SYS_FONT }}
          />
        ))}
      </div>
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex items-center gap-2 px-3 py-3" style={{ borderBottom: `1px solid ${T.border}` }}>
          {[120, 60, 30, 70, 60, 80].map((w, i) => (
            <div
              key={i}
              className={cn("h-4 animate-pulse rounded", i === 2 || i === 5 ? "ml-auto" : "")}
              style={{ background: T.surfaceAlt, width: w }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * ErrorState - actionable copy + Retry button (Fix 1).
 * Never shows the raw HTTP status code to the user.
 * ════════════════════════════════════════════════════════════════════════════ */
function ErrorState({ onRetry, reduced }: { onRetry: () => void; reduced: boolean }) {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    setRetrying(true);
    // The parent's fetchAssignments will flip `loading` to true, which
    // swaps this whole card out for the skeleton. But we also keep a local
    // spinning state for immediate visual feedback.
    try {
      await new Promise((r) => setTimeout(r, 100));
      onRetry();
    } finally {
      // Reset after a short delay so the parent state transition is visible.
      setTimeout(() => setRetrying(false), 400);
    }
  };

  return (
    <div
      className="rounded-xl p-8 text-center"
      style={{
        background: T.surface,
        border: `1px solid ${T.danger}40`,
        fontFamily: SYS_FONT,
      }}
    >
      <div
        className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full"
        style={{
          background: `${T.danger}15`,
          border: `1px solid ${T.danger}40`,
        }}
      >
        <AlertCircle className="h-5 w-5" style={{ color: T.danger }} />
      </div>
      <p className="text-[14px] font-semibold" style={{ color: T.text, fontFamily: SYS_FONT }}>
        We couldn&apos;t load your assignments right now.
      </p>
      <p className="mx-auto mt-1.5 max-w-sm text-[12.5px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
        Your assignments and submissions are still on the server - this is a temporary connection issue.
      </p>
      <button
        type="button"
        onClick={handleRetry}
        disabled={retrying}
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        style={{
          background: T.accent,
          color: T.accentContrast,
          fontFamily: SYS_FONT,
          opacity: retrying ? 0.7 : 1,
        }}
      >
        {retrying ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
        {retrying ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * EmptyState - genuine empty case (fetch succeeded, zero assignments).
 * Kept as-is per audit (clipboard icon + "No assignments yet" + next action).
 * ════════════════════════════════════════════════════════════════════════════ */
function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div
      className="rounded-xl p-10 text-center"
      style={{
        background: T.surface,
        border: `1px solid ${T.border}`,
        fontFamily: SYS_FONT,
      }}
    >
      <div
        className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full"
        style={{
          background: T.surfaceAlt,
          border: `1px solid ${T.border}`,
        }}
      >
        <ClipboardList className="h-5 w-5" style={{ color: T.textMuted }} />
      </div>
      <p className="text-[14px] font-semibold" style={{ color: T.text, fontFamily: SYS_FONT }}>
        No assignments yet
      </p>
      <p className="mx-auto mt-1.5 max-w-sm text-[12.5px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
        Click &quot;New Assignment&quot; to create your first CV-analysis problem.
      </p>
      <button
        type="button"
        onClick={onCreate}
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        style={{
          background: T.accent,
          color: T.accentContrast,
          fontFamily: SYS_FONT,
        }}
      >
        <Plus className="h-3.5 w-3.5" />
        New Assignment
      </button>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * CSV parser - accepts "potential,current" per line (comma, semicolon, or whitespace)
 * ────────────────────────────────────────────────────────────────────────── */
function parseCsvCv(text: string): CvPoint[] {
  if (!text.trim()) return [];
  const lines = text.trim().split(/\r?\n/);
  const out: CvPoint[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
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
