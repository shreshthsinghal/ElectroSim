"use client";

import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Save,
  FolderOpen,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  FlaskConical,
  Activity,
  FileText,
  Plus,
  X,
  RotateCcw,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useElectrosimStore } from "@/lib/store";
import type { SimulationRequest, SimulationResponse } from "@/lib/electrosim-types";
import { T, SYS_FONT, Breadcrumb, usePrefersReducedMotion } from "../professor/shared";

/* ══ Palette ══════════════════════════════════════════════════════════════════ */
const C = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  accent: "var(--accent)",
  accent2: "var(--accent)",
  accent3: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
};

/* ══ Session shape (mirrors /api/workspace response) ═════════════════════════ */
interface SessionSummary {
  cvPoints?: number;
  scanRate?: number;
  kcat?: number;
  solver?: string;
  mechanism?: string;
  [k: string]: unknown;
}

interface SavedSession {
  id: string;
  name: string;
  userId: string;
  sessionType: string;
  summary: SessionSummary;
  createdAt: string;
}

interface SessionPayload {
  cvData?: { potential: number; current: number; currentRef?: number }[];
  simRequest?: SimulationRequest;
  simResult?: SimulationResponse;
  analysisResults?: unknown;
}

/* ══ Session type metadata ═══════════════════════════════════════════════════ */
const SESSION_TYPES: Record<string, { label: string; icon: typeof FlaskConical; color: string }> = {
  simulation: { label: "Simulation", icon: FlaskConical, color: "var(--accent)" },
  extraction: { label: "Extraction", icon: Activity, color: "var(--accent)" },
  fowa: { label: "FOWA", icon: Activity, color: "#10B981" },
  comparison: { label: "Comparison", icon: Database, color: "#F59E0B" },
  default: { label: "Session", icon: FileText, color: "var(--text-secondary)" },
};

function getSessionTypeMeta(t: string) {
  return SESSION_TYPES[t] || SESSION_TYPES.default;
}

/* ══ Helpers ═════════════════════════════════════════════════════════════════ */
function fmtDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function fmtTimeAgo(iso: string): string {
  try {
    const t = new Date(iso).getTime();
    const diff = Date.now() - t;
    const sec = Math.floor(diff / 1000);
    if (sec < 60) return `${sec}s ago`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const days = Math.floor(hr / 24);
    return `${days}d ago`;
  } catch {
    return "";
  }
}

/* ════════════════════════════════════════════════════════════════════════════
 * Workspace main component
 * ════════════════════════════════════════════════════════════════════════════ */
const DEFAULT_USER_ID = "default-researcher";

export function Workspace() {
  const store = useElectrosimStore();
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "success" | "error"; msg: string } | null>(null);

  // Save dialog state
  const [saveOpen, setSaveOpen] = useState(false);
  const [sessionName, setSessionName] = useState("");
  const [sessionType, setSessionType] = useState<string>("simulation");
  const [includeCv, setIncludeCv] = useState(true);
  const [includeParams, setIncludeParams] = useState(true);
  const [includeAnalysis, setIncludeAnalysis] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load state
  const [loadingId, setLoadingId] = useState<string | null>(null);
  // Confirm delete dialog
  const [deleteTarget, setDeleteTarget] = useState<SavedSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  const reduced = usePrefersReducedMotion();

  /* Fetch sessions list */
  const fetchSessions = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const resp = await fetch(`/api/workspace?userId=${encodeURIComponent(DEFAULT_USER_ID)}`, { cache: "no-store" });
      if (!resp.ok) {
        const t = await resp.text().catch(() => "");
        // Log the full technical error to console (monitoring), not the UI.
        console.error("[workspace] fetch sessions failed", resp.status, t);
        throw new Error("load-failed");
      }
      const json = (await resp.json()) as { sessions: SavedSession[] };
      setSessions(json.sessions || []);
    } catch (e) {
      // Log the actual error; show a generic, actionable message to the user.
      console.error("[workspace] fetch error", e);
      setError("load-failed");
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  /* Auto-dismiss toast */
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  /* Open the save dialog with a sensible default name */
  const openSaveDialog = useCallback(() => {
    const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
    setSessionName(`Session ${stamp}`);
    setSessionType("simulation");
    setIncludeCv(true);
    setIncludeParams(true);
    setIncludeAnalysis(true);
    setSaveOpen(true);
  }, []);

  /* Save the current session */
  const handleSave = useCallback(async () => {
    if (!sessionName.trim()) {
      setError("Session name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload: SessionPayload = {};
      if (includeParams && store.simRequest) {
        payload.simRequest = store.simRequest;
      }
      if (includeCv && store.simResult) {
        payload.cvData = store.simResult.curveData;
      }
      if (includeAnalysis && store.simResult) {
        // Save the full simResult as the analysis payload (curveData, peaks,
        // validation, lambda, regime, tafel, tof, etc.)
        payload.simResult = store.simResult;
      }
      // If nothing selected, refuse
      if (!payload.simRequest && !payload.cvData && !payload.simResult) {
        throw new Error("Nothing to save - select at least one of CV data / parameters / analysis.");
      }

      const resp = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: DEFAULT_USER_ID,
          name: sessionName.trim(),
          sessionType,
          payload,
        }),
        cache: "no-store",
      });
      if (!resp.ok) {
        const t = await resp.text().catch(() => "");
        throw new Error(`Save failed (${resp.status}): ${t.slice(0, 200)}`);
      }
      const json = (await resp.json()) as { session: SavedSession };
      setSessions((prev) => [json.session, ...prev]);
      setSaveOpen(false);
      setToast({ kind: "success", msg: `Saved "${json.session.name}"` });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [sessionName, sessionType, includeCv, includeParams, includeAnalysis, store]);

  /* Load a session - restore simRequest + simResult to the store and navigate to studio */
  const handleLoad = useCallback(
    async (s: SavedSession) => {
      setLoadingId(s.id);
      setError(null);
      try {
        const resp = await fetch(`/api/workspace/${s.id}`, { cache: "no-store" });
        if (!resp.ok) {
          const t = await resp.text().catch(() => "");
          throw new Error(`Load failed (${resp.status}): ${t.slice(0, 200)}`);
        }
        const json = (await resp.json()) as { session: { payload: SessionPayload } };
        const payload = json.session.payload || {};

        // Restore to store
        if (payload.simRequest) {
          store.setSimRequest(payload.simRequest);
        }
        if (payload.simResult) {
          store.setSimResult(payload.simResult);
        }
        store.setSimError(null);
        store.setSimLoading(false);
        // Navigate to studio so the user sees the restored data
        store.setView("studio");
        setToast({ kind: "success", msg: `Loaded "${s.name}" - opening Simulation Studio…` });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoadingId(null);
      }
    },
    [store]
  );

  /* Delete a session */
  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const resp = await fetch(`/api/workspace/${deleteTarget.id}`, {
        method: "DELETE",
        cache: "no-store",
      });
      if (!resp.ok) {
        const t = await resp.text().catch(() => "");
        throw new Error(`Delete failed (${resp.status}): ${t.slice(0, 200)}`);
      }
      setSessions((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setToast({ kind: "success", msg: `Deleted "${deleteTarget.name}"` });
      setDeleteTarget(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleting(false);
    }
  }, [deleteTarget]);

  /* Has anything to save? */
  const canSave = !!(store.simResult || store.simRequest);

  /* ══ Render ════════════════════════════════════════════════════════════════ */
  return (
    <div className="flex min-h-full flex-col" style={{ background: T.bg, color: T.text, fontFamily: SYS_FONT }}>
      {/* Header */}
      <header className="shrink-0 border-b" style={{ borderColor: T.border, background: T.surface }}>
        <div className="mx-auto max-w-6xl px-4 py-5 lg:px-8">
          <Breadcrumb icon={Save} label="Research" />
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${T.accent} 15%, transparent)`, border: `1px solid color-mix(in srgb, ${T.accent} 30%, transparent)` }}>
              <Save className="h-4.5 w-4.5" style={{ color: T.accent }} />
            </div>
            <h1 className="text-xl font-bold tracking-tight" style={{ color: T.text, fontFamily: SYS_FONT }}>Workspace</h1>
          </div>
          <p className="mt-1 ml-11 text-[13px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
            Save and reload analysis sessions · persist CV data, parameters, and results to the database · restore into the Simulation Studio
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 lg:px-8">
        {/* Current state + actions */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5">
          <div className="grid lg:grid-cols-2 gap-4">
            {/* Current session status */}
            <div>
              <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                Current Session State
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">Simulation parameters:</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {store.simRequest
                      ? `v=${store.simRequest.scanRate} · kcat=${store.simRequest.kcat} · ${store.simRequest.solver}`
                      : "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">CV data:</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {store.simResult ? `${store.simResult.curveData?.length ?? 0} points` : "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)]">Regime / λ:</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {store.simResult ? `${store.simResult.regime} · λ=${store.simResult.lambda?.toFixed(2)}` : "-"}
                  </span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-3">
              <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Actions
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={openSaveDialog}
                  disabled={!canSave}
                  className="gap-2 bg-[var(--accent)] hover:bg-[var(--accent)] text-white"
                >
                  <Save className="h-4 w-4" /> Save Current Session
                </Button>
                <Button
                  onClick={fetchSessions}
                  variant="outline"
                  className="gap-2 border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <RotateCcw className="h-4 w-4" /> Refresh
                </Button>
              </div>
              {!canSave && (
                <div className="rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/10 px-3 py-2 text-[11px] text-[var(--warning)] flex items-start gap-2">
                  <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  Run a simulation in the Simulation Studio first - there&apos;s nothing to save yet.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Error toast - Fix 1: user-friendly error with Retry */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={reduced ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              className="rounded-xl p-6 text-center"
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
                We couldn&apos;t load your saved sessions right now.
              </p>
              <p className="mx-auto mt-1.5 max-w-sm text-[12.5px]" style={{ color: T.textSec, fontFamily: SYS_FONT }}>
                Your sessions are still on the server - this is a temporary connection issue.
              </p>
              <button
                type="button"
                onClick={fetchSessions}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                style={{
                  background: T.accent,
                  color: T.accentContrast,
                  fontFamily: SYS_FONT,
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sessions list */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border)]">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">Saved Sessions</h2>
              <span className="text-[11px] text-[var(--text-secondary)]">
                <span className="font-mono text-[var(--accent)]">{error ? "-" : sessions.length}</span> stored
              </span>
            </div>
            <Button
              onClick={openSaveDialog}
              disabled={!canSave}
              size="sm"
              className="h-7 gap-1.5 bg-[var(--accent)]/15 hover:bg-[var(--accent)]/25 text-[var(--accent)] border border-[var(--accent)]/40 text-[11px] font-semibold"
            >
              <Plus className="h-3 w-3" /> New
            </Button>
          </div>

          {loadingList ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[12px] text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading sessions…
            </div>
          ) : sessions.length === 0 ? (
            <div className="py-10 px-5 text-center">
              <Database className="mx-auto h-7 w-7 text-[var(--text-secondary)]" />
              <p className="mt-2 text-[13px] text-[var(--text-secondary)]">No saved sessions yet.</p>
              <p className="mt-1 text-[11.5px] text-[var(--text-secondary)]">
                Run a simulation in the studio, then come back here and click <span className="text-[var(--accent)] font-semibold">Save Current Session</span>.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-[var(--border)] hover:bg-transparent">
                  <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">Name</TableHead>
                  <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">Type</TableHead>
                  <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">Summary</TableHead>
                  <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider">Created</TableHead>
                  <TableHead className="text-[var(--text-secondary)] text-[10.5px] uppercase tracking-wider text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((s) => {
                  const meta = getSessionTypeMeta(s.sessionType);
                  const Icon = meta.icon;
                  const isLoading = loadingId === s.id;
                  return (
                    <TableRow key={s.id} className="border-[var(--border)]">
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-md shrink-0" style={{ background: `${meta.color}15`, color: meta.color }}>
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate max-w-[200px]">{s.name}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span
                          className="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold"
                          style={{ color: meta.color, background: `${meta.color}15` }}
                        >
                          {meta.label}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] space-y-0.5">
                          {s.summary.cvPoints != null && (
                            <div>{s.summary.cvPoints} CV pts</div>
                          )}
                          {s.summary.scanRate != null && (
                            <div>v={s.summary.scanRate} · kcat={s.summary.kcat}</div>
                          )}
                          {s.summary.mechanism != null && (
                            <div>mech: {s.summary.mechanism}</div>
                          )}
                          {!s.summary.cvPoints && s.summary.scanRate == null && s.summary.mechanism == null && (
                            <div className="text-[var(--text-secondary)]">-</div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-[11px] text-[var(--text-secondary)]">{fmtDate(s.createdAt)}</div>
                        <div className="text-[10px] text-[var(--text-secondary)]">{fmtTimeAgo(s.createdAt)}</div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            onClick={() => handleLoad(s)}
                            disabled={isLoading}
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1.5 border-[var(--border)] bg-[var(--bg)] text-[var(--accent)] hover:bg-[var(--accent)]/10 hover:text-[var(--accent)] text-[10.5px] font-semibold"
                          >
                            {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                            Load
                          </Button>
                          <Button
                            onClick={() => setDeleteTarget(s)}
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1.5 border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--danger)] hover:border-[var(--danger)]/40 text-[10.5px] font-semibold"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>

        {/* Help card */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-5">
          <h3 className="text-[12.5px] font-semibold text-[var(--text-primary)] flex items-center gap-2 mb-2">
            <Activity className="h-4 w-4 text-[var(--accent)]" /> How workspaces work
          </h3>
          <ul className="text-[11.5px] text-[var(--text-secondary)] space-y-1.5 leading-relaxed">
            <li className="flex items-start gap-2">
              <span className="inline-block h-1 w-1 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
              <span>
                <strong className="text-[var(--text-primary)]">Save</strong> captures the current Simulation Studio state
                (CV curve, parameters, and analysis results) to the database.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="inline-block h-1 w-1 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
              <span>
                <strong className="text-[var(--text-primary)]">Load</strong> restores a saved session into the store and
                opens the Simulation Studio with the data pre-populated.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="inline-block h-1 w-1 rounded-full bg-[var(--danger)] mt-1.5 shrink-0" />
              <span>
                <strong className="text-[var(--text-primary)]">Delete</strong> permanently removes a session. The action
                asks for confirmation first.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="inline-block h-1 w-1 rounded-full bg-[var(--accent)] mt-1.5 shrink-0" />
              <span>
                Note: session saving is currently shared across all users of this preview - everyone sees the same saved sessions. Individual accounts are planned.
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* Save Dialog */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--text-primary)] sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-[var(--text-primary)] flex items-center gap-2">
              <Save className="h-4 w-4 text-[var(--accent)]" /> Save Current Session
            </DialogTitle>
            <DialogDescription className="text-[var(--text-secondary)] text-[12px]">
              Pick a name and choose what to include. Saved sessions are stored in the database and can be reloaded later. There are no accounts yet, so every visitor can see, load and delete saved sessions: don&apos;t save anything confidential.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="session-name" className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                Session name
              </Label>
              <Input
                id="session-name"
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="e.g. EC' kcat=50 v=100 baseline"
                className="bg-[var(--bg)] border-[var(--border)] text-[var(--text-primary)] font-mono text-[12.5px]"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Session type</Label>
              <div className="grid grid-cols-2 gap-1.5">
                {Object.entries(SESSION_TYPES).filter(([k]) => k !== "default").map(([k, m]) => {
                  const Icon = m.icon;
                  const active = sessionType === k;
                  return (
                    <button
                      key={k}
                      onClick={() => setSessionType(k)}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-all",
                        active ? "border-[var(--accent)]/60 bg-[var(--accent)]/10 text-[var(--accent)]" : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text-secondary)]"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" /> {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Include in save</Label>
              <div className="space-y-1.5">
                <IncludeCheckbox
                  checked={includeCv}
                  onChange={setIncludeCv}
                  label="CV data"
                  detail={store.simResult ? `${store.simResult.curveData?.length ?? 0} curve points` : "no CV data available"}
                  disabled={!store.simResult}
                />
                <IncludeCheckbox
                  checked={includeParams}
                  onChange={setIncludeParams}
                  label="Simulation parameters"
                  detail={store.simRequest ? `v=${store.simRequest.scanRate}, kcat=${store.simRequest.kcat}, ${store.simRequest.solver}` : "no parameters"}
                  disabled={!store.simRequest}
                />
                <IncludeCheckbox
                  checked={includeAnalysis}
                  onChange={setIncludeAnalysis}
                  label="Analysis results"
                  detail={store.simResult ? `regime=${store.simResult.regime}, λ=${store.simResult.lambda?.toFixed(2)}` : "no results"}
                  disabled={!store.simResult}
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              onClick={() => setSaveOpen(false)}
              variant="outline"
              className="border-[var(--border)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving || !sessionName.trim()}
              className="bg-[var(--accent)] hover:bg-[var(--accent)] text-white gap-2"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? "Saving…" : "Save Session"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--text-primary)] sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-[var(--text-primary)] flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-[var(--danger)]" /> Delete Session?
            </DialogTitle>
            <DialogDescription className="text-[var(--text-secondary)] text-[12px]">
              You&apos;re about to permanently delete{" "}
              <span className="font-semibold text-[var(--text-primary)]">&quot;{deleteTarget?.name}&quot;</span>. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              onClick={() => setDeleteTarget(null)}
              variant="outline"
              className="border-[var(--border)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </Button>
            <Button
              onClick={handleDelete}
              disabled={deleting}
              className="bg-[var(--danger)] hover:bg-[var(--danger)] text-white gap-2"
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Success toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 16, x: "-50%" }}
            className="fixed bottom-6 left-1/2 z-50 rounded-lg border px-4 py-2.5 text-[12px] font-medium flex items-center gap-2 shadow-xl"
            style={{
              background: C.surface,
              borderColor: toast.kind === "success" ? `${C.accent3}50` : `${C.danger}50`,
              color: toast.kind === "success" ? C.accent3 : C.danger,
            }}
          >
            {toast.kind === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ══ IncludeCheckbox - small sub-component for the save dialog ═══════════════ */
function IncludeCheckbox({
  checked,
  onChange,
  label,
  detail,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  detail: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className={cn(
        "w-full flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-all",
        disabled
          ? "border-[var(--border)] bg-[var(--bg)]/50 opacity-50 cursor-not-allowed"
          : checked
          ? "border-[var(--accent)]/50 bg-[var(--accent)]/10"
          : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border)]"
      )}
    >
      <span
        className={cn(
          "flex h-4 w-4 items-center justify-center rounded-[3px] border shrink-0",
          checked ? "bg-[var(--accent)] border-[var(--accent)] text-white" : "border-[var(--border)]"
        )}
      >
        {checked && (
          <svg viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="3">
            <path d="M3 8.5 L6.5 12 L13 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-[12px] font-semibold text-[var(--text-primary)]">{label}</div>
        <div className="text-[10.5px] text-[var(--text-secondary)] truncate">{detail}</div>
      </div>
    </button>
  );
}
