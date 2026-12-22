"use client";

import { UnitText } from "@/lib/unit-text";
import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
  Lightbulb,
  Layers,
  CheckCircle2,
  Lock,
  Clock,
  Zap,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useElectrosimStore, type AppView } from "@/lib/store";

/* ══ Palette ══════════════════════════════════════════════════════════════════
 * Theme tokens - resolved via CSS custom properties on the root wrapper so
 * the same values adapt to light/dark theme. Only ONE accent color exists.
 * ══════════════════════════════════════════════════════════════════════════ */
const C = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  surfaceAlt: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  textDim: "var(--text-secondary)",
  accent: "var(--accent)",
  accent2: "var(--accent)",
  accent3: "var(--accent)",
  warning: "#F59E0B",
  danger: "#EF4444",
  success: "#10B981",
  purple: "var(--accent)",
};

const SYS_FONT = "system-ui, sans-serif";
const EASE = [0.25, 1, 0.5, 1] as const;

/** Alpha-tint a color (works with hex or CSS var()). */
const tint = (color: string, pct: number) =>
  `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/* ══ Badge definitions ═══════════════════════════════════════════════════════
 * All badges render with the unified accent treatment - no per-badge color.
 * ══════════════════════════════════════════════════════════════════════════ */
interface BadgeDef {
  id: string;
  name: string;
  description: string;
  icon: typeof Trophy;
}

const BADGES: BadgeDef[] = [
  { id: "first-steps", name: "First Steps", description: "Complete your first tutorial", icon: BookOpen },
  { id: "curious-mind", name: "Curious Mind", description: "Complete all 3 tutorials", icon: Lightbulb },
  { id: "quiz-novice", name: "Quiz Novice", description: "Take your first quiz", icon: HelpCircle },
  { id: "quiz-master", name: "Quiz Master", description: "Get 5 correct answers in a row", icon: Trophy },
  { id: "mechanism-expert", name: "Mechanism Expert", description: "Correctly identify all 8 mechanism types", icon: GitBranch },
  { id: "parameter-wizard", name: "Parameter Wizard", description: "Use the Parameter Explorer 10 times", icon: Sliders },
  { id: "fowa-apprentice", name: "FOWA Apprentice", description: "Complete the guided FOWA exercise", icon: Lightbulb },
  { id: "scan-rate-scholar", name: "Scan Rate Scholar", description: "Complete the scan rate overlay exercise", icon: Layers },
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
 * useStudentProgress - custom hook managing localStorage-persisted progress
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
  // The setState-in-effect pattern is intentional here - we must defer the
  // localStorage read to the client to avoid SSR hydration mismatch.
  useEffect(() => {
    try {
      const raw = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProgressState>;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- deferring localStorage read to client
        setState({ ...DEFAULT_STATE, ...parsed });
      }
    } catch {
      // ignore - fall back to defaults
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

const ACTIVITY_META: Record<Activity["type"], { icon: typeof BookOpen; label: string }> = {
  tutorial: { icon: BookOpen, label: "Tutorial" },
  quiz: { icon: HelpCircle, label: "Quiz" },
  explorer: { icon: Sliders, label: "Explorer" },
  fowa: { icon: Lightbulb, label: "FOWA" },
  "scan-overlay": { icon: Layers, label: "ScanOverlay" },
  glossary: { icon: BookOpen, label: "Glossary" },
  badge: { icon: Trophy, label: "Badge" },
};

/* ════════════════════════════════════════════════════════════════════════════
 * usePrefersReducedMotion - lazy initial read + live listener.
 * Returns true when the user has requested reduced motion.
 * ════════════════════════════════════════════════════════════════════════════ */
function usePrefersReducedMotion(): boolean {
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
 * useCountUp - eased count-up animation for numeric stat values.
 * Returns 0 → target over `duration` ms using cubic ease-out.
 * Respects prefers-reduced-motion (jumps to target instantly).
 * ════════════════════════════════════════════════════════════════════════════ */
function useCountUp(target: number, duration = 900): number {
  const reduced = usePrefersReducedMotion();
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (target === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resetting to 0 when target clears
      setVal(0);
      return;
    }
    if (reduced) {
      setVal(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      setVal(Math.floor(easeOut(p) * target));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, reduced]);
  return val;
}

/* ════════════════════════════════════════════════════════════════════════════
 * Progress main component
 *
 * Note: the useStudentProgress hook above is exported via a re-export at the
 * bottom for callers (Quiz, Tutorials, etc.) to wire up. This component
 * itself consumes the hook and renders the dashboard.
 * ════════════════════════════════════════════════════════════════════════════ */
export function Progress() {
  const { state, hydrated, resetProgress } = useStudentProgress();
  const setView = useElectrosimStore((s) => s.setView);
  const [now, setNow] = useState(Date.now());
  const [showConfirm, setShowConfirm] = useState(false);
  const reduced = usePrefersReducedMotion();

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
      <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg, color: C.textMuted, fontSize: "12px" }}>
        Loading progress…
      </div>
    );
  }

  const tips: { label: string; count: string; hint: string; view: AppView }[] = [
    { label: "Tutorials", count: `${state.tutorialsCompleted}/3`, hint: "Complete the 3 lessons in Tutorials", view: "tutorials" },
    { label: "Quiz", count: `${state.quizzesTaken} taken`, hint: "Take quizzes & get 5 correct in a row", view: "quiz" },
    { label: "Parameter Explorer", count: `${state.explorerUses} uses`, hint: "Use it 10 times", view: "explorer" },
    { label: "Guided FOWA", count: state.fowaCompleted ? "done" : "not done", hint: "Finish the FOWA walkthrough", view: "guided-fowa" },
    { label: "Scan Rate Overlay", count: state.scanOverlayCompleted ? "done" : "not done", hint: "Complete the overlay exercise", view: "scan-overlay" },
  ];

  return (
    <div className="min-h-screen" style={{ background: C.bg, color: C.text }}>
      {/* Header */}
      <header
        className="border-b px-4 lg:px-8 py-5"
        style={{
          borderColor: C.border,
          backgroundImage: `linear-gradient(to right, ${tint(C.accent, 8)}, transparent 50%, ${tint(C.accent, 8)})`,
        }}
      >
        <div className="mx-auto max-w-7xl">
          <div className="flex items-center gap-2.5 mb-1.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg"
              style={{ background: tint(C.accent, 12), border: `1px solid ${tint(C.accent, 24)}` }}
            >
              <TrendingUp className="h-4.5 w-4.5" style={{ color: C.accent }} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">My Progress</h1>
            <button
              onClick={() => setShowConfirm(true)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors"
              style={{ border: `1px solid ${C.border}`, background: C.surface, color: C.textSec }}
              onMouseEnter={(e) => { e.currentTarget.style.color = C.danger; e.currentTarget.style.borderColor = tint(C.danger, 40); }}
              onMouseLeave={(e) => { e.currentTarget.style.color = C.textSec; e.currentTarget.style.borderColor = C.border; }}
            >
              <Zap className="h-3 w-3" /> Reset
            </button>
          </div>
          <p className="text-[13px] ml-11" style={{ color: C.textMuted }}>
            Track tutorials completed, quiz performance, badges earned, and recent activity · stored locally on this device
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 lg:px-8 py-6 space-y-6">
        {/* Stats cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <StatCard
            icon={BookOpen}
            label="Tutorials Completed"
            value={`${state.tutorialsCompleted}/3`}
            countTarget={state.tutorialsCompleted}
            countSuffix="/3"
            progress={(state.tutorialsCompleted / 3) * 100}
            reduced={reduced}
          />
          <StatCard
            icon={HelpCircle}
            label="Quizzes Taken"
            value={String(state.quizzesTaken)}
            countTarget={state.quizzesTaken}
            reduced={reduced}
          />
          <StatCard
            icon={CheckCircle2}
            label="Quizzes Passed"
            value={String(state.quizzesPassed)}
            countTarget={state.quizzesPassed}
            reduced={reduced}
          />
          <StatCard
            icon={Target}
            label="Average Score"
            value={`${avgScore.toFixed(0)}%`}
            countTarget={Math.round(avgScore)}
            countSuffix="%"
            progress={avgScore}
            reduced={reduced}
          />
          <StatCard
            icon={Flame}
            label="Current Streak"
            value={String(state.currentStreak)}
            countTarget={state.currentStreak}
            detail={`best: ${state.bestStreak}`}
            reduced={reduced}
          />
        </div>

        {/* Badges section */}
        <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4" style={{ color: C.accent }} />
              <h2 className="text-[14px] font-semibold" style={{ color: C.text }}>Badges</h2>
              <span className="text-[11.5px]" style={{ color: C.textMuted }}>
                <span className="tabular-nums" style={{ color: C.accent, fontFamily: SYS_FONT }}>{badgesEarnedCount}</span> / {BADGES.length} earned
              </span>
            </div>
            <Award className="h-4 w-4" style={{ color: C.textDim }} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {BADGES.map((b, i) => {
              const earned = state.badges.includes(b.id);
              const Icon = b.icon;
              return (
                <motion.div
                  key={b.id}
                  initial={reduced ? false : { opacity: 0, scale: 0.85, y: 6 }}
                  animate={{ opacity: earned ? 1 : 0.55, scale: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: reduced ? 0 : i * 0.05, ease: EASE }}
                  whileHover={{ scale: earned ? 1.02 : 1 }}
                  className={cn("rounded-xl border p-3.5 flex flex-col items-center text-center transition-colors")}
                  style={{
                    borderColor: earned ? tint(C.accent, 35) : C.border,
                    background: C.bg,
                    boxShadow: earned ? `0 0 16px ${tint(C.accent, 16)}, inset 0 0 0 1px ${tint(C.accent, 18)}` : "none",
                  }}
                >
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-full mb-2"
                    style={{
                      background: earned ? tint(C.accent, 18) : C.surface,
                      color: earned ? C.accent : C.textDim,
                      boxShadow: earned ? `inset 0 0 0 1.5px ${tint(C.accent, 50)}` : `inset 0 0 0 1.5px ${C.border}`,
                    }}
                  >
                    {earned ? <Icon className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                  </div>
                  <div className="text-[12.5px] font-semibold" style={{ color: earned ? C.accent : C.textMuted }}>
                    {b.name}
                  </div>
                  <div className="mt-0.5 text-[10.5px] leading-tight" style={{ color: C.textMuted }}>{b.description}</div>
                  {earned && (
                    <div className="mt-1.5 inline-flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-wider" style={{ color: C.accent }}>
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
          <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
            <div className="flex items-center gap-2 mb-3">
              <GitBranch className="h-4 w-4" style={{ color: C.accent }} />
              <h2 className="text-[14px] font-semibold" style={{ color: C.text }}>Mechanism Mastery</h2>
            </div>
            <div className="text-[11.5px] mb-3" style={{ color: C.textMuted }}>
              {state.mechanismsIdentified.length} of {ALL_MECHANISMS.length} identified correctly
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: C.bg }}>
              <motion.div
                className="h-full rounded-full"
                style={{ background: C.accent }}
                initial={{ width: reduced ? `${mechanismProgress}%` : "0%" }}
                animate={{ width: `${mechanismProgress}%` }}
                transition={{ duration: reduced ? 0 : 0.9, ease: EASE }}
              />
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {ALL_MECHANISMS.map((m) => {
                const found = state.mechanismsIdentified.includes(m);
                return (
                  <div
                    key={m}
                    className="rounded-md px-2 py-1 text-[10.5px] text-center tabular-nums transition-colors"
                    style={{
                      background: found ? tint(C.accent, 18) : C.bg,
                      color: found ? C.accent : C.textDim,
                      boxShadow: `inset 0 0 0 1px ${found ? tint(C.accent, 30) : C.border}`,
                      fontFamily: SYS_FONT,
                    }}
                  >
                    {m}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 text-[10.5px]" style={{ color: C.textDim }}>
              Identify each mechanism in the Quiz to unlock the <span className="font-semibold" style={{ color: C.accent }}>Mechanism Expert</span> badge.
            </div>
          </div>

          {/* Activity timeline */}
          <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
            <div className="flex items-center gap-2 mb-3">
              <Clock className="h-4 w-4" style={{ color: C.accent }} />
              <h2 className="text-[14px] font-semibold" style={{ color: C.text }}>Recent Activity</h2>
              {state.activities.length > 0 && (
                <span className="ml-auto text-[11px]" style={{ color: C.textDim }}>last {Math.min(state.activities.length, 50)} events</span>
              )}
            </div>
            {state.activities.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center" style={{ borderColor: C.border, background: tint(C.bg, 50) }}>
                <Clock className="mx-auto h-6 w-6" style={{ color: C.textDim }} />
                <p className="mt-1.5 text-[12px]" style={{ color: C.textMuted }}>No activity yet.</p>
                <p className="mt-0.5 text-[10.5px]" style={{ color: C.textDim }}>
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
                      className="flex items-start gap-3 rounded-lg border p-2.5"
                      style={{ borderColor: C.border, background: C.bg }}
                    >
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded-lg shrink-0"
                        style={{ background: tint(C.accent, 12), color: C.accent }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] truncate" style={{ color: C.text }}>{a.title}</div>
                        {a.detail && <div className="text-[10.5px] truncate" style={{ color: C.textMuted }}>{a.detail}</div>}
                      </div>
                      <div className="text-[10px] shrink-0 whitespace-nowrap tabular-nums" style={{ color: C.textDim, fontFamily: SYS_FONT }}>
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
        <div className="rounded-2xl border p-5" style={{ borderColor: C.border, background: C.surface }}>
          <h2 className="text-[14px] font-semibold mb-3 flex items-center gap-2" style={{ color: C.text }}>
            <Lightbulb className="h-4 w-4" style={{ color: C.accent }} /> How to earn more badges
          </h2>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {tips.map((tip, i) => (
              <motion.button
                key={tip.label}
                type="button"
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: reduced ? 0 : i * 0.05, ease: EASE }}
                onClick={() => setView(tip.view)}
                className="text-left rounded-lg border transition-colors"
                style={{ borderColor: C.border, background: C.bg }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = tint(C.accent, 40); }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = C.border; }}
              >
                <div className="p-3">
                  <div className="flex items-center justify-between">
                    <div className="text-[11.5px] font-semibold" style={{ color: C.text }}>{tip.label}</div>
                    <div className="text-[10.5px] tabular-nums" style={{ color: C.accent, fontFamily: SYS_FONT }}>{tip.count}</div>
                  </div>
                  <div className="mt-1 text-[10.5px]" style={{ color: C.textMuted }}>{tip.hint}</div>
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      </div>

      {/* Reset confirmation modal */}
      <AnimatePresence>
        {showConfirm && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.18 }}
            onClick={() => setShowConfirm(false)}
          >
            <motion.div
              className="rounded-2xl max-w-md w-full"
              style={{ background: C.surface, border: `1px solid ${C.border}` }}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: reduced ? 0 : 0.22, ease: EASE }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-confirm-title"
            >
              <div className="p-6">
                <div className="flex items-start gap-3 mb-3">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0"
                    style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)", color: "#EF4444" }}
                  >
                    <AlertTriangle className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 id="reset-confirm-title" className="text-[15px] font-semibold" style={{ color: C.text }}>Reset all progress?</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed" style={{ color: C.textMuted }}>
                      This will permanently delete your tutorials, quizzes, badges, and streak progress on this device. This can&apos;t be undone.
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowConfirm(false)}
                    className="rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors"
                    style={{ border: `1px solid ${C.border}`, background: "transparent", color: C.textSec }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => { resetProgress(); setShowConfirm(false); }}
                    className="rounded-lg px-3 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                    style={{ background: "#EF4444" }}
                  >
                    Reset
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ══ StatCard sub-component ══════════════════════════════════════════════════
 * All 5 stat cards use NEUTRAL styling:
 *   - Icon badge background: var(--bg-subtle), border: var(--border),
 *     icon color: var(--text-secondary)
 *   - Number: var(--text-primary)
 *   - Label: var(--text-secondary)
 * NO colored icons or numbers anywhere - only the progress bar uses accent.
 * ══════════════════════════════════════════════════════════════════════════ */
function StatCard({
  icon: Icon,
  label,
  value,
  detail,
  progress,
  countTarget,
  countSuffix = "",
  reduced,
}: {
  icon: typeof BookOpen;
  label: string;
  value: string;
  detail?: string;
  progress?: number;
  countTarget: number;
  countSuffix?: string;
  reduced: boolean;
}) {
  const animated = useCountUp(countTarget);
  // When countTarget is 0, the count-up stays at 0 - fall back to the raw
  // `value` string (which already formats the 0 case correctly, e.g. "0/3").
  const displayVal = countTarget > 0 ? `${animated}${countSuffix}` : value;
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE }}
      className="rounded-xl border p-3.5"
      style={{ borderColor: C.border, background: C.surface }}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: C.textSec }}><UnitText text={label} /></span>
        <div
          className="flex h-6 w-6 items-center justify-center rounded-md"
          style={{ background: C.surface, border: `1px solid ${C.border}` }}
        >
          <Icon className="h-3 w-3" style={{ color: C.textSec }} />
        </div>
      </div>
      <div className="text-[20px] font-bold tabular-nums" style={{ color: C.text, fontFamily: SYS_FONT }}>
        {displayVal}
      </div>
      {detail && <div className="mt-0.5 text-[10px]" style={{ color: C.textSec }}>{detail}</div>}
      {progress !== undefined && (
        <div className="mt-2 h-1 rounded-full overflow-hidden" style={{ background: C.bg }}>
          <motion.div
            className="h-full rounded-full"
            style={{ background: C.accent }}
            initial={{ width: reduced ? `${progress}%` : "0%" }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: reduced ? 0 : 0.8, ease: EASE }}
          />
        </div>
      )}
    </motion.div>
  );
}

/* Re-export the hook for use by other components (Quiz, Tutorials, etc.) */
export { useStudentProgress };
export type { ProgressState, Activity };
