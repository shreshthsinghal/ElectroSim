"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  TrendingUp,
  Trophy,
  Award,
  Flame,
  Target,
  BookOpen,
  HelpCircle,
  GitBranch,
  Sliders,
  Sparkles,
  Layers,
  CheckCircle2,
  Lock,
  Clock,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress as ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

/* ══ Palette ══════════════════════════════════════════════════════════════════ */
const C = {
  bg: "#0A0E1A",
  surface: "#0F1421",
  border: "#1F2937",
  text: "#E5E5E5",
  textSec: "#A3A3A3",
  textMuted: "#737373",
  textDim: "#525252",
  accent: "#06B6D4",
  accent2: "#8B5CF6",
  accent3: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
};

/* ══ Badge definitions ═══════════════════════════════════════════════════════ */
interface BadgeDef {
  id: string;
  name: string;
  description: string;
  icon: typeof Trophy;
  color: string;
}

const BADGES: BadgeDef[] = [
  { id: "first-steps", name: "First Steps", description: "Complete your first tutorial", icon: BookOpen, color: "#3B82F6" },
  { id: "curious-mind", name: "Curious Mind", description: "Complete all 3 tutorials", icon: Sparkles, color: "#8B5CF6" },
  { id: "quiz-novice", name: "Quiz Novice", description: "Take your first quiz", icon: HelpCircle, color: "#06B6D4" },
  { id: "quiz-master", name: "Quiz Master", description: "Get 5 correct answers in a row", icon: Trophy, color: "#F59E0B" },
  { id: "mechanism-expert", name: "Mechanism Expert", description: "Correctly identify all 8 mechanism types", icon: GitBranch, color: "#A855F7" },
  { id: "parameter-wizard", name: "Parameter Wizard", description: "Use the Parameter Explorer 10 times", icon: Sliders, color: "#10B981" },
  { id: "fowa-apprentice", name: "FOWA Apprentice", description: "Complete the guided FOWA exercise", icon: Sparkles, color: "#06B6D4" },
  { id: "scan-rate-scholar", name: "Scan Rate Scholar", description: "Complete the scan rate overlay exercise", icon: Layers, color: "#3B82F6" },
];

/* ══ Activity feed item ══════════════════════════════════════════════════════ */
interface Activity {
  id: string;
  ts: number;           // epoch ms
  type: "tutorial" | "quiz" | "explorer" | "fowa" | "scan-overlay" | "glossary" | "badge";
  title: string;
  detail?: string;
}

/* ══ Persisted progress state shape ══════════════════════════════════════════ */
interface ProgressState {
  tutorialsCompleted: number;       // 0–3
  quizzesTaken: number;
  quizzesPassed: number;
  totalCorrect: number;
  totalQuestions: number;
  bestStreak: number;
  currentStreak: number;
  explorerUses: number;
  mechanismsIdentified: string[];   // mechanism IDs the student has correctly identified
  fowaCompleted: boolean;
  scanOverlayCompleted: boolean;
  badges: string[];                 // badge IDs earned
  activities: Activity[];           // recent activity, newest first
}

const DEFAULT_STATE: ProgressState = {
  tutorialsCompleted: 0,
  quizzesTaken: 0,
  quizzesPassed: 0,
  totalCorrect: 0,
  totalQuestions: 0,
  bestStreak: 0,
  currentStreak: 0,
  explorerUses: 0,
  mechanismsIdentified: [],
  fowaCompleted: false,
  scanOverlayCompleted: false,
  badges: [],
  activities: [],
};

const STORAGE_KEY = "electrosim-progress-v1";
const ALL_MECHANISMS = ["E", "Quasi-E", "EC", "CE", "ECE", "EC'", "EE", "ECEC"];

/* ════════════════════════════════════════════════════════════════════════════
 * useStudentProgress — custom hook managing localStorage-persisted progress
 *
 * Exposes:
 *   - state:    the full progress state
 *   - recordTutorial, recordQuiz, recordExplorerUse, recordFowaComplete,
 *     recordScanOverlayComplete, recordMechanismIdentified, resetProgress
 *   - recomputeBadges: re-evaluates which badges are earned and updates state
 * ════════════════════════════════════════════════════════════════════════════ */
function useStudentProgress() {
  const [state, setState] = useState<ProgressState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate from localStorage on mount (client-only).
  // The setState-in-effect pattern is intentional here — we must defer the
  // localStorage read to the client to avoid SSR hydration mismatch.
  useEffect(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProgressState>;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setState({ ...DEFAULT_STATE, ...parsed });
      }
    } catch {
      // ignore — fall back to defaults
    }
    setHydrated(true);
  }, []);

  // Persist on every state change (after hydration)
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state, hydrated]);

  const pushActivity = useCallback((a: Omit<Activity, "id" | "ts">) => {
    setState((s) => ({
      ...s,
      activities: [
        { ...a, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ts: Date.now() },
        ...s.activities,
      ].slice(0, 50), // keep last 50
    }));
  }, []);

  const recomputeBadges = useCallback((s: ProgressState): string[] => {
    const earned = new Set<string>(s.badges);
    if (s.tutorialsCompleted >= 1) earned.add("first-steps");
    if (s.tutorialsCompleted >= 3) earned.add("curious-mind");
    if (s.quizzesTaken >= 1) earned.add("quiz-novice");
    if (s.bestStreak >= 5) earned.add("quiz-master");
    if (ALL_MECHANISMS.every((m) => s.mechanismsIdentified.includes(m))) earned.add("mechanism-expert");
    if (s.explorerUses >= 10) earned.add("parameter-wizard");
    if (s.fowaCompleted) earned.add("fowa-apprentice");
    if (s.scanOverlayCompleted) earned.add("scan-rate-scholar");
    return Array.from(earned);
  }, []);

  const wrapUpdate = useCallback(
    (updater: (s: ProgressState) => ProgressState, activity?: Omit<Activity, "id" | "ts">) => {
      setState((s) => {
        let next = updater(s);
        const newBadges = recomputeBadges(next);
        // Detect newly earned badges for activity log
        const newlyEarned = newBadges.filter((b) => !next.badges.includes(b));
        if (newlyEarned.length > 0) {
          next = { ...next, badges: newBadges };
          // Push badge activity
          for (const b of newlyEarned) {
            const def = BADGES.find((bd) => bd.id === b);
            if (def) {
              next.activities = [
                {
                  id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                  ts: Date.now(),
                  type: "badge" as const,
                  title: `Badge unlocked: ${def.name}`,
                  detail: def.description,
                },
                ...next.activities,
              ].slice(0, 50);
            }
          }
        }
        if (activity) {
          next.activities = [
            { ...activity, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ts: Date.now() },
            ...next.activities,
          ].slice(0, 50);
        }
        return next;
      });
    },
    [recomputeBadges]
  );

  const recordTutorial = useCallback(
    (lessonName: string) => {
      wrapUpdate(
        (s) => ({ ...s, tutorialsCompleted: Math.min(3, s.tutorialsCompleted + 1) }),
        { type: "tutorial", title: `Completed tutorial: ${lessonName}` }
      );
    },
    [wrapUpdate]
  );

  const recordQuiz = useCallback(
    (correct: number, total: number, mechanismId?: string) => {
      wrapUpdate(
        (s) => {
          const newCorrect = s.totalCorrect + correct;
          const newTotal = s.totalQuestions + total;
          const newStreak = correct > 0 ? s.currentStreak + correct : 0;
          const newBestStreak = Math.max(s.bestStreak, newStreak);
          const passed = correct / Math.max(1, total) >= 0.7;
          const mechs = mechanismId && correct > 0 && !s.mechanismsIdentified.includes(mechanismId)
            ? [...s.mechanismsIdentified, mechanismId]
            : s.mechanismsIdentified;
          return {
            ...s,
            quizzesTaken: s.quizzesTaken + 1,
            quizzesPassed: s.quizzesPassed + (passed ? 1 : 0),
            totalCorrect: newCorrect,
            totalQuestions: newTotal,
            currentStreak: newStreak,
            bestStreak: newBestStreak,
            mechanismsIdentified: mechs,
          };
        },
        { type: "quiz", title: `Took quiz: ${correct}/${total} correct`, detail: mechanismId ? `Mechanism: ${mechanismId}` : undefined }
      );
    },
    [wrapUpdate]
  );

  const recordExplorerUse = useCallback(() => {
    wrapUpdate(
      (s) => ({ ...s, explorerUses: s.explorerUses + 1 }),
      { type: "explorer", title: "Used Parameter Explorer" }
    );
  }, [wrapUpdate]);

  const recordFowaComplete = useCallback(() => {
    wrapUpdate(
      (s) => ({ ...s, fowaCompleted: true }),
      { type: "fowa", title: "Completed Guided FOWA Exercise" }
    );
  }, [wrapUpdate]);

  const recordScanOverlayComplete = useCallback(() => {
    wrapUpdate(
      (s) => ({ ...s, scanOverlayCompleted: true }),
      { type: "scan-overlay", title: "Completed Scan Rate Overlay" }
    );
  }, [wrapUpdate]);

  const recordMechanismIdentified = useCallback(
    (mechanismId: string) => {
      wrapUpdate(
        (s) =>
          s.mechanismsIdentified.includes(mechanismId)
            ? s
            : { ...s, mechanismsIdentified: [...s.mechanismsIdentified, mechanismId] },
        { type: "quiz", title: `Identified mechanism: ${mechanismId}` }
      );
    },
    [wrapUpdate]
  );

  const resetProgress = useCallback(() => {
    setState({ ...DEFAULT_STATE, activities: [] });
  }, []);

  return {
    state,
    hydrated,
    recordTutorial,
    recordQuiz,
    recordExplorerUse,
    recordFowaComplete,
    recordScanOverlayComplete,
    recordMechanismIdentified,
    resetProgress,
  };
}

/* ══ Helpers ═════════════════════════════════════════════════════════════════ */
function fmtTimeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

const ACTIVITY_META: Record<Activity["type"], { icon: typeof BookOpen; color: string; label: string }> = {
  tutorial: { icon: BookOpen, color: "#3B82F6", label: "Tutorial" },
  quiz: { icon: HelpCircle, color: "#8B5CF6", label: "Quiz" },
  explorer: { icon: Sliders, color: "#10B981", label: "Explorer" },
  fowa: { icon: Sparkles, color: "#06B6D4", label: "FOWA" },
  "scan-overlay": { icon: Layers, color: "#06B6D4", label: "Scan Overlay" },
  glossary: { icon: BookOpen, color: "#3B82F6", label: "Glossary" },
  badge: { icon: Trophy, color: "#F59E0B", label: "Badge" },
};

/* ════════════════════════════════════════════════════════════════════════════
 * Progress main component
 *
 * Note: the useStudentProgress hook above is exported via a re-export at the
 * bottom for callers (Quiz, Tutorials, etc.) to wire up. This component
 * itself consumes the hook and renders the dashboard.
 * ════════════════════════════════════════════════════════════════════════════ */
export function Progress() {
  const { state, hydrated, resetProgress } = useStudentProgress();
  const [now, setNow] = useState(Date.now());

  // Re-render every 30s so "x ago" timestamps stay fresh
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { /* touch now to satisfy linter */ setNow((n) => n); }, [now]);

  const avgScore = state.totalQuestions > 0 ? (state.totalCorrect / state.totalQuestions) * 100 : 0;
  const badgesEarnedCount = state.badges.length;
  const mechanismProgress = (state.mechanismsIdentified.length / ALL_MECHANISMS.length) * 100;

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0A0E1A] text-[#737373] text-[12px]">
        Loading progress…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-[#E5E5E5]">
      {/* Header */}
      <header className="border-b border-[#1F2937] bg-gradient-to-r from-[#10B981]/10 via-transparent to-[#06B6D4]/10 px-4 lg:px-8 py-5">
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#10B981]/15 border border-[#10B981]/30">
              <TrendingUp className="h-4.5 w-4.5 text-[#10B981]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">My Progress</h1>
            <Badge variant="outline" className="ml-1 border-[#1F2937] bg-[#0F1421] text-[10.5px] font-mono text-[#737373]">
              Phase 2.9
            </Badge>
            <button
              onClick={resetProgress}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#1F2937] bg-[#0F1421] px-2.5 py-1.5 text-[11px] font-medium text-[#737373] hover:text-[#EF4444] hover:border-[#EF4444]/40 transition-colors"
            >
              <Zap className="h-3 w-3" /> Reset
            </button>
          </div>
          <p className="text-[13px] text-[#737373] ml-11">
            Track tutorials completed, quiz performance, badges earned, and recent activity · stored locally on this device
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6">
        {/* Stats cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <StatCard
            icon={BookOpen}
            color="#3B82F6"
            label="Tutorials Completed"
            value={`${state.tutorialsCompleted}/3`}
            progress={(state.tutorialsCompleted / 3) * 100}
          />
          <StatCard
            icon={HelpCircle}
            color="#8B5CF6"
            label="Quizzes Taken"
            value={String(state.quizzesTaken)}
          />
          <StatCard
            icon={CheckCircle2}
            color="#10B981"
            label="Quizzes Passed"
            value={String(state.quizzesPassed)}
          />
          <StatCard
            icon={Target}
            color="#06B6D4"
            label="Average Score"
            value={`${avgScore.toFixed(0)}%`}
            progress={avgScore}
          />
          <StatCard
            icon={Flame}
            color="#F59E0B"
            label="Current Streak"
            value={String(state.currentStreak)}
            detail={`best: ${state.bestStreak}`}
          />
        </div>

        {/* Badges section */}
        <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[#F59E0B]" />
              <h2 className="text-[14px] font-semibold text-[#E5E5E5]">Badges</h2>
              <span className="text-[11.5px] text-[#737373]">
                <span className="font-mono text-[#F59E0B]">{badgesEarnedCount}</span> / {BADGES.length} earned
              </span>
            </div>
            <Award className="h-4 w-4 text-[#525252]" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {BADGES.map((b) => {
              const earned = state.badges.includes(b.id);
              const Icon = b.icon;
              return (
                <motion.div
                  key={b.id}
                  whileHover={{ scale: earned ? 1.02 : 1 }}
                  className={cn(
                    "rounded-xl border p-3.5 flex flex-col items-center text-center transition-all",
                    earned ? "bg-[#0A0E1A]" : "bg-[#0A0E1A]/50 opacity-60"
                  )}
                  style={{
                    borderColor: earned ? `${b.color}50` : C.border,
                    boxShadow: earned ? `0 0 16px ${b.color}20, inset 0 0 0 1px ${b.color}20` : "none",
                  }}
                >
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-full mb-2"
                    style={{
                      background: earned ? `${b.color}20` : "#0F1421",
                      color: earned ? b.color : C.textDim,
                      boxShadow: earned ? `inset 0 0 0 1.5px ${b.color}50` : "inset 0 0 0 1.5px #1F2937",
                    }}
                  >
                    {earned ? <Icon className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                  </div>
                  <div className="text-[12.5px] font-semibold" style={{ color: earned ? b.color : C.textMuted }}>
                    {b.name}
                  </div>
                  <div className="mt-0.5 text-[10.5px] leading-tight text-[#737373]">{b.description}</div>
                  {earned && (
                    <div className="mt-1.5 inline-flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-wider" style={{ color: b.color }}>
                      <CheckCircle2 className="h-2.5 w-2.5" /> Earned
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Mechanism mastery + Activity timeline */}
        <div className="grid gap-5 lg:grid-cols-[1fr_1.5fr]">
          {/* Mechanism mastery */}
          <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
            <div className="flex items-center gap-2 mb-3">
              <GitBranch className="h-4 w-4 text-[#A855F7]" />
              <h2 className="text-[14px] font-semibold text-[#E5E5E5]">Mechanism Mastery</h2>
            </div>
            <div className="text-[11.5px] text-[#737373] mb-3">
              {state.mechanismsIdentified.length} of {ALL_MECHANISMS.length} identified correctly
            </div>
            <ProgressBar value={mechanismProgress} className="h-2 bg-[#0A0E1A]" />
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {ALL_MECHANISMS.map((m) => {
                const found = state.mechanismsIdentified.includes(m);
                return (
                  <div
                    key={m}
                    className="rounded-md px-2 py-1 text-[10.5px] font-mono text-center transition-colors"
                    style={{
                      background: found ? "#A855F720" : "#0A0E1A",
                      color: found ? "#A855F7" : C.textDim,
                      boxShadow: `inset 0 0 0 1px ${found ? "#A855F740" : "#1F2937"}`,
                    }}
                  >
                    {m}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 text-[10.5px] text-[#525252]">
              Identify each mechanism in the Quiz to unlock the <span className="text-[#A855F7] font-semibold">Mechanism Expert</span> badge.
            </div>
          </div>

          {/* Activity timeline */}
          <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
            <div className="flex items-center gap-2 mb-3">
              <Clock className="h-4 w-4 text-[#06B6D4]" />
              <h2 className="text-[14px] font-semibold text-[#E5E5E5]">Recent Activity</h2>
              {state.activities.length > 0 && (
                <span className="ml-auto text-[11px] text-[#525252]">last {Math.min(state.activities.length, 50)} events</span>
              )}
            </div>
            {state.activities.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#1F2937] bg-[#0A0E1A]/50 p-6 text-center">
                <Clock className="mx-auto h-6 w-6 text-[#525252]" />
                <p className="mt-1.5 text-[12px] text-[#737373]">No activity yet.</p>
                <p className="mt-0.5 text-[10.5px] text-[#525252]">
                  Complete tutorials, take quizzes, or use the explorer to populate your timeline.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto custom-scroll pr-1">
                {state.activities.map((a) => {
                  const meta = ACTIVITY_META[a.type];
                  const Icon = meta.icon;
                  return (
                    <div
                      key={a.id}
                      className="flex items-start gap-3 rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-2.5"
                    >
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-lg shrink-0"
                        style={{ background: `${meta.color}15`, color: meta.color }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] text-[#E5E5E5] truncate">{a.title}</div>
                        {a.detail && <div className="text-[10.5px] text-[#737373] truncate">{a.detail}</div>}
                      </div>
                      <div className="text-[10px] font-mono text-[#525252] shrink-0 whitespace-nowrap">
                        {fmtTimeAgo(a.ts)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Quick links / how-to-earn */}
        <div className="rounded-2xl border border-[#1F2937] bg-[#0F1421] p-5">
          <h2 className="text-[14px] font-semibold text-[#E5E5E5] mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#8B5CF6]" /> How to earn more badges
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              { label: "Tutorials", count: `${state.tutorialsCompleted}/3`, hint: "Complete the 3 lessons in Tutorials" },
              { label: "Quiz", count: `${state.quizzesTaken} taken`, hint: "Take quizzes & get 5 correct in a row" },
              { label: "Parameter Explorer", count: `${state.explorerUses} uses`, hint: "Use it 10 times" },
              { label: "Guided FOWA", count: state.fowaCompleted ? "done" : "not done", hint: "Finish the FOWA walkthrough" },
            ].map((tip) => (
              <div key={tip.label} className="rounded-lg border border-[#1F2937] bg-[#0A0E1A] p-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11.5px] font-semibold text-[#E5E5E5]">{tip.label}</div>
                  <div className="text-[10.5px] font-mono text-[#06B6D4]">{tip.count}</div>
                </div>
                <div className="mt-1 text-[10.5px] text-[#737373]">{tip.hint}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ══ StatCard sub-component ══════════════════════════════════════════════════ */
function StatCard({
  icon: Icon,
  color,
  label,
  value,
  detail,
  progress,
}: {
  icon: typeof BookOpen;
  color: string;
  label: string;
  value: string;
  detail?: string;
  progress?: number;
}) {
  return (
    <div
      className="rounded-xl border bg-[#0F1421] p-3.5"
      style={{ borderColor: `${color}30` }}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] uppercase tracking-wider text-[#525252] font-semibold">{label}</span>
        <Icon className="h-3.5 w-3.5" style={{ color }} />
      </div>
      <div className="text-[20px] font-bold font-mono tabular-nums" style={{ color }}>
        {value}
      </div>
      {detail && <div className="mt-0.5 text-[10px] text-[#525252]">{detail}</div>}
      {progress !== undefined && (
        <ProgressBar value={progress} className="mt-2 h-1 bg-[#0A0E1A]" />
      )}
    </div>
  );
}

/* Re-export the hook for use by other components (Quiz, Tutorials, etc.) */
export { useStudentProgress };
export type { ProgressState, Activity };
