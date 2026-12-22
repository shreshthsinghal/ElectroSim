"use client";

import { UnitText } from "@/lib/unit-text";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckSquare,
  RefreshCw,
  Loader2,
  AlertCircle,
  Download,
  ClipboardList,
  Users,
  TrendingUp,
  Target,
  Award,
  Inbox,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CV_CHART_COLORS as C } from "../student/cv-chart";

/* ════════════════════════════════════════════════════════════════════════════
 * Types - mirrors the /api/grading response contract
 * ════════════════════════════════════════════════════════════════════════════ */
interface SubmissionRow {
  id: string;
  assignmentId: string;
  studentId: string;
  detectedMechanism: string;
  extractedParams: string;
  notes: string | null;
  grade: number | null;
  feedback: string | null;
  submittedAt: string;
  // joined fields (added by /api/grading)
  assignmentTitle?: string;
  expectedMechanism?: string;
}

interface AssignmentWithSubs {
  id: string;
  title: string;
  expectedMechanism: string;
  submissions: SubmissionRow[];
}

interface MechanismStat {
  mechanism: string;
  correct: number;
  total: number;
  accuracy: number;
}

interface GradingSummary {
  totalAssignments: number;
  totalSubmissions: number;
  averageGrade: number;
  passRate: number;
  mechanismStats: MechanismStat[];
}

interface GradingResponse {
  assignments: AssignmentWithSubs[];
  summary: GradingSummary;
}

const MECH_COLOR: Record<string, string> = {
  "E": "var(--accent)",
  "Quasi-E": "var(--accent)",
  "EC": "#3B82F6",
  "CE": "var(--accent)",
  "ECE": "#A855F7",
  "EE": "var(--accent)",
  "EC'": "var(--warning)",
  "ECEC": "#EC4899",
};

/* ════════════════════════════════════════════════════════════════════════════
 * Grading dashboard
 * ════════════════════════════════════════════════════════════════════════════ */
export function Grading() {
  const [data, setData] = useState<GradingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fetchGrading = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch("/api/grading", { cache: "no-store" });
      if (!resp.ok) throw new Error(`Failed (${resp.status})`);
      const json = (await resp.json()) as GradingResponse;
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGrading();
  }, [fetchGrading]);

  // Flatten all submissions across assignments
  const allSubs = useMemo<SubmissionRow[]>(() => {
    if (!data) return [];
    return data.assignments.flatMap((a) =>
      a.submissions.map((s) => ({
        ...s,
        assignmentTitle: a.title,
        expectedMechanism: a.expectedMechanism,
      }))
    );
  }, [data]);

  const summary = data?.summary ?? null;

  const handleExportCsv = () => {
    if (!allSubs.length) {
      setToast("No submissions to export.");
      return;
    }
    const rows: string[][] = [
      ["Student ID", "Assignment", "Detected Mechanism", "Expected Mechanism", "Grade", "Correct", "Feedback", "Submitted At"],
      ...allSubs.map((s) => {
        const expected = s.expectedMechanism ?? "";
        const detected = s.detectedMechanism ?? "";
        const correct = detected.toLowerCase() === expected.toLowerCase() ? "Yes" : "No";
        const grade = s.grade != null ? s.grade.toFixed(1) : "";
        return [
          s.studentId,
          s.assignmentTitle ?? "",
          detected,
          expected,
          grade,
          correct,
          (s.feedback ?? "").replace(/"/g, "'"),
          formatDate(s.submittedAt),
        ].map(csvCell);
      }),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `electrosim-grading-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setToast(`Exported ${allSubs.length} submissions to CSV.`);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="min-h-full px-4 py-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <CheckSquare className="h-3 w-3" style={{ color: C.warning }} />
              Teaching
            </div>
            <h1 className="text-[22px] font-bold text-[var(--text-primary)]">Grading Dashboard</h1>
            <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
              Auto-graded mechanism classifications across all assignments. Export to CSV for your gradebook.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchGrading}
              className="border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/40"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button
              size="sm"
              onClick={handleExportCsv}
              disabled={loading || allSubs.length === 0}
              className="bg-[var(--warning)] hover:bg-[var(--warning)]/90 text-[var(--bg)]"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/10 px-3 py-2 text-[11.5px] text-[var(--danger)]">
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {error}
          </div>
        )}

        {/* Summary cards */}
        <div className="mb-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <SummaryCard
            icon={ClipboardList}
            label="Total assignments"
            value={summary?.totalAssignments?.toString() ?? "-"}
            color={C.secondary}
            loading={loading}
          />
          <SummaryCard
            icon={Users}
            label="Total submissions"
            value={summary?.totalSubmissions?.toString() ?? "-"}
            color={C.primary}
            loading={loading}
          />
          <SummaryCard
            icon={TrendingUp}
            label="Average grade"
            value={summary ? `${summary.averageGrade.toFixed(1)}%` : "-"}
            color={gradeColor(summary?.averageGrade ?? null)}
            loading={loading}
          />
          <SummaryCard
            icon={Target}
            label="Pass rate"
            value={summary ? `${summary.passRate.toFixed(1)}%` : "-"}
            color={summary && summary.passRate >= 70 ? C.ref : C.warning}
            loading={loading}
            hint={summary ? `pass = grade ≥ 50` : undefined}
          />
        </div>

        {/* Mechanism breakdown */}
        <div className="mb-5 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2.5">
            <Award className="h-4 w-4 text-[var(--warning)]" />
            <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">Mechanism Breakdown</h2>
            <span className="ml-auto text-[10.5px] text-[var(--text-secondary)]">
              Which mechanisms do students struggle with?
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="border-[var(--border)] hover:bg-transparent">
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-4">Mechanism</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-4 text-right">Submissions</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-4 text-right">Correct</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-4 text-right">Incorrect</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-4">Accuracy</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && (
                <TableRow className="border-[var(--border)]">
                  <TableCell colSpan={5} className="text-center text-[12.5px] text-[var(--text-secondary)] py-8">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Loading…
                  </TableCell>
                </TableRow>
              )}
              {!loading && (!summary?.mechanismStats || summary.mechanismStats.length === 0) && (
                <TableRow className="border-[var(--border)]">
                  <TableCell colSpan={5} className="text-center text-[12px] text-[var(--text-secondary)] py-8">
                    No submissions yet - mechanism stats will appear here once students start submitting.
                  </TableCell>
                </TableRow>
              )}
              {!loading && summary?.mechanismStats.map((m) => {
                const color = MECH_COLOR[m.mechanism] ?? C.textSec;
                const incorrect = m.total - m.correct;
                return (
                  <TableRow key={m.mechanism} className="border-[var(--border)] hover:bg-[var(--bg)]/40">
                    <TableCell className="px-4 py-2.5">
                      <Badge
                        variant="outline"
                        className="border font-mono text-[11.5px] font-semibold"
                        style={{ color, borderColor: `${color}50`, background: `${color}10` }}
                      >
                        {m.mechanism || "Unknown"}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-right tabular-nums text-[13px] text-[var(--text-primary)]">{m.total}</TableCell>
                    <TableCell className="px-4 py-2.5 text-right tabular-nums text-[13px] text-[var(--accent)]">{m.correct}</TableCell>
                    <TableCell className="px-4 py-2.5 text-right tabular-nums text-[13px] text-[var(--danger)]">{incorrect}</TableCell>
                    <TableCell className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1 h-1.5 rounded-full bg-[var(--bg)] overflow-hidden max-w-[180px]">
                          <div
                            className="absolute inset-y-0 left-0 rounded-full"
                            style={{
                              width: `${m.accuracy}%`,
                              background: `linear-gradient(90deg, ${color}80, ${color})`,
                            }}
                          />
                        </div>
                        <span
                          className="text-[12px] font-semibold tabular-nums"
                          style={{ color: gradeColor(m.accuracy) }}
                        >
                          {m.accuracy.toFixed(1)}%
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Submissions table */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-2.5">
            <Inbox className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">All Submissions</h2>
            <span className="ml-auto text-[10.5px] text-[var(--text-secondary)]">
              {allSubs.length} submission{allSubs.length === 1 ? "" : "s"}
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="border-[var(--border)] hover:bg-transparent">
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-3">Student</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-3">Assignment</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-3">Detected</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-3">Expected</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-3 text-right">Grade</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-3">Feedback</TableHead>
                <TableHead className="text-[var(--text-secondary)] text-[11px] uppercase tracking-wider h-9 px-3">Submitted</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && (
                <TableRow className="border-[var(--border)]">
                  <TableCell colSpan={7} className="text-center text-[12.5px] text-[var(--text-secondary)] py-10">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Loading submissions…
                  </TableCell>
                </TableRow>
              )}
              {!loading && allSubs.length === 0 && (
                <TableRow className="border-[var(--border)]">
                  <TableCell colSpan={7} className="text-center py-10">
                    <div className="flex flex-col items-center gap-2 text-[var(--text-secondary)]">
                      <Inbox className="h-8 w-8" />
                      <div className="text-[13px] font-medium text-[var(--text-secondary)]">No submissions yet</div>
                      <div className="text-[11.5px]">Submissions appear here once students start submitting to your assignments.</div>
                    </div>
                  </TableCell>
                </TableRow>
              )}
              {!loading && allSubs.map((s) => {
                const expected = s.expectedMechanism ?? "";
                const detected = s.detectedMechanism ?? "";
                const isCorrect = detected.toLowerCase() === expected.toLowerCase();
                const grade = s.grade ?? null;
                const gradeClr = gradeColor(grade);
                const expectedColor = MECH_COLOR[expected] ?? C.textSec;
                const detectedColor = MECH_COLOR[detected] ?? C.textSec;
                return (
                  <TableRow key={s.id} className="border-[var(--border)] hover:bg-[var(--bg)]/40">
                    <TableCell className="px-3 py-2.5">
                      <span className="font-mono text-[11.5px] text-[var(--text-primary)]">{s.studentId}</span>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <span className="text-[12.5px] text-[var(--text-secondary)] truncate block max-w-[200px]">{s.assignmentTitle ?? "-"}</span>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge
                        variant="outline"
                        className="border font-mono text-[11px] font-semibold"
                        style={{
                          color: detectedColor,
                          borderColor: `${detectedColor}50`,
                          background: `${detectedColor}10`,
                        }}
                      >
                        {detected || "-"}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <Badge
                        variant="outline"
                        className="border font-mono text-[11px] font-semibold"
                        style={{
                          color: expectedColor,
                          borderColor: `${expectedColor}50`,
                          background: `${expectedColor}10`,
                        }}
                      >
                        {expected || "-"}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className="text-[13px] font-bold tabular-nums"
                          style={{ color: gradeClr }}
                        >
                          {grade != null ? `${grade.toFixed(0)}%` : "-"}
                        </span>
                        {isCorrect ? (
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--accent)]" title="Correct" />
                        ) : (
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--danger)]" title="Incorrect" />
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 max-w-[260px]">
                      <span className="text-[11.5px] text-[var(--text-secondary)] block truncate" title={s.feedback ?? ""}>
                        {s.feedback ?? "-"}
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-[11px] text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                      {formatDate(s.submittedAt, true)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2 text-[12px] font-medium text-[var(--text-primary)] shadow-xl"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Sub-components
 * ────────────────────────────────────────────────────────────────────────── */
function SummaryCard({
  icon: Icon,
  label,
  value,
  color,
  hint,
  loading,
}: {
  icon: typeof CheckSquare;
  label: string;
  value: string;
  color: string;
  hint?: string;
  loading?: boolean;
}) {
  return (
    <div
      className="rounded-xl border p-3.5 relative overflow-hidden"
      style={{ borderColor: `${color}30`, background: `${color}08` }}
    >
      <div className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" style={{ color }} />
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"><UnitText text={label} /></span>
      </div>
      <div className="mt-1 text-[22px] font-bold tabular-nums" style={{ color }}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin inline" /> : value}
      </div>
      {hint && <div className="mt-0.5 text-[9.5px] text-[var(--text-secondary)]">{hint}</div>}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Helpers
 * ────────────────────────────────────────────────────────────────────────── */
function gradeColor(grade: number | null): string {
  if (grade == null) return C.textDim;
  if (grade >= 80) return C.ref;       // emerald
  if (grade >= 50) return C.warning;   // amber
  return C.danger;                     // red
}

function csvCell(s: string): string {
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function formatDate(iso: string, withTime = false): string {
  try {
    const d = new Date(iso);
    const date = d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    if (!withTime) return date;
    const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    return `${date} ${time}`;
  } catch {
    return iso;
  }
}
