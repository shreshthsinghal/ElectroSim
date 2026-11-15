"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  FlaskConical,
  Sparkles,
  Trophy,
  Zap,
  Activity,
  Clock,
  CheckCircle2,
  ArrowRight,
  BookOpen,
  Flame,
  Target,
  ClipboardList,
  Users,
  TrendingUp,
  Server,
  Database,
  AlertTriangle,
  Layers,
  Save,
} from "lucide-react";
import { useElectrosimStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const EASE = [0.25, 1, 0.5, 1] as const;

// Theme tokens — resolve via CSS custom properties on the root wrapper so the
// same value adapts to light/dark theme. Only ONE accent color exists.
const C = {
  bg: "var(--bg)",
  surface: "var(--bg-subtle)",
  surfaceAlt: "var(--bg-subtle)",
  border: "var(--border)",
  text: "var(--text-primary)",
  textSec: "var(--text-secondary)",
  textMuted: "var(--text-secondary)",
  accent: "var(--accent)",
  accent2: "var(--accent)",
  accent3: "var(--accent)",
  warning: "#F59E0B",
  danger: "#EF4444",
  success: "#10B981",
  purple: "var(--accent)",
};

/** Alpha-tint a color (works with hex or CSS var()). */
const tint = (color: string, pct: number) =>
  `color-mix(in srgb, ${color} ${pct}%, transparent)`;

type Stats = { simulations: number; catalysts: number; reports: number; sessions: number };
type ActivityItem = { id: string; name: string; status: string; time: string };
type SimChartItem = { day: string; simulations: number };
type CatChartItem = { catalyst: string; value: number };

const DEFAULT_STATS: Stats = { simulations: 0, catalysts: 0, reports: 0, sessions: 0 };
const DEFAULT_ACTIVITY: ActivityItem[] = [
  { id: "1", name: "NiFe-LDH CV simulation", status: "completed", time: "2 min ago" },
  { id: "2", name: "Fe-N-C reversible analysis", status: "completed", time: "14 min ago" },
  { id: "3", name: "CoP catalytic FOWA", status: "completed", time: "1 hr ago" },
  { id: "4", name: "Pt/C scan rate study", status: "completed", time: "3 hr ago" },
];
const DEFAULT_SIM_CHART: SimChartItem[] = [
  { day: "Mon", simulations: 2 }, { day: "Tue", simulations: 5 }, { day: "Wed", simulations: 3 },
  { day: "Thu", simulations: 8 }, { day: "Fri", simulations: 6 }, { day: "Sat", simulations: 4 }, { day: "Sun", simulations: 3 },
];
const DEFAULT_CAT_CHART: CatChartItem[] = [
  { catalyst: "Pt/C", value: 95 }, { catalyst: "RuO2", value: 72 }, { catalyst: "Fe-N-C", value: 18 }, { catalyst: "MoS2", value: 38 },
];

function useCountUp(target: number, duration = 1200) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (target === 0) return;
    let raf = 0; const start = performance.now();
    const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
    const step = (now: number) => { const p = Math.min((now - start) / duration, 1); setVal(Math.floor(easeOut(p) * target)); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

function StatCard({ label, target, suffix, delta, icon: Icon, accent, chartColor, chartData }: {
  label: string; target: number; suffix?: string; delta: string; icon: typeof FlaskConical; accent: string; chartColor: string; chartData: number[];
}) {
  const val = useCountUp(target);
  const W = 200, H = 50; const max = Math.max(...chartData), min = Math.min(...chartData);
  const pts = chartData.map((d, i) => ({ x: (i / (chartData.length - 1)) * W, y: H - ((d - min) / (max - min || 1)) * (H - 6) - 3 }));
  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${W} ${H} L 0 ${H} Z`;
  return (
    <motion.div initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.5, ease: EASE }} className="chart-ripple-hover rounded-2xl p-5 relative overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
      {chartData.length > 1 && <svg className="stat-chart-bg absolute bottom-0 left-0 right-0 w-full opacity-25 pointer-events-none" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: "60px" }}>
        <defs><linearGradient id={`sg-${label.replace(/\s/g, "")}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={chartColor} stopOpacity="0.4" /><stop offset="1" stopColor={chartColor} stopOpacity="0" /></linearGradient></defs>
        <path d={areaPath} fill={`url(#sg-${label.replace(/\s/g, "")})`} /><path d={linePath} fill="none" stroke={chartColor} strokeWidth="1.5" />
      </svg>}
      <div className="relative z-10">
        <div className="flex items-center justify-between mb-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: tint(accent, 12), border: `1px solid ${tint(accent, 22)}`, color: accent }}><Icon className="h-[18px] w-[18px]" /></div>
          {delta && <span className="text-[11px] font-semibold" style={{ color: C.success }}>{delta}</span>}
        </div>
        <div className="text-[28px] font-bold tabular-nums leading-none" style={{ color: C.text }}>{val.toLocaleString()}{suffix && <span className="text-[16px] font-semibold ml-0.5">{suffix}</span>}</div>
        <div className="text-[12px] mt-1.5" style={{ color: C.textMuted }}>{label}</div>
      </div>
    </motion.div>
  );
}

function RecentSimRow({ run, index }: { run: ActivityItem; index: number }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <motion.div initial={{ opacity: 0, x: -30, scale: 0.95 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ delay: index * 0.1, type: "spring", stiffness: 300, damping: 18 }} onMouseEnter={() => setExpanded(true)} onMouseLeave={() => setExpanded(false)} className={cn("sim-row rounded-xl px-5 flex items-center gap-4 cursor-default", expanded ? "py-6" : "py-4")} style={{ background: expanded ? C.surfaceAlt : C.surface, border: expanded ? `1px solid ${tint(C.accent, 25)}` : `1px solid ${C.border}`, boxShadow: expanded ? `0 8px 24px rgba(0,0,0,0.10)` : undefined }}>
      <div className="h-8 w-8 rounded-lg flex items-center justify-center text-[11px] font-bold text-white shrink-0 glass-lens" style={{ background: `linear-gradient(135deg, ${C.accent}, ${C.accent2})` }}>#{index + 1}</div>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold" style={{ color: C.text }}>{run.name}</div>
        <div className="text-[11px] mt-0.5" style={{ color: C.textMuted }}>{run.status}</div>
      </div>
      <div className="text-right shrink-0"><div className="text-[12px] flex items-center gap-1 justify-end" style={{ color: C.accent }}><CheckCircle2 className="h-3 w-3" /> {run.status}</div><div className="text-[10.5px] flex items-center gap-1 justify-end mt-0.5" style={{ color: C.textMuted }}><Clock className="h-2.5 w-2.5" /> {run.time}</div></div>
    </motion.div>
  );
}

function QuickAction({ icon: Icon, label, desc, onClick, color }: { icon: typeof FlaskConical; label: string; desc: string; onClick: () => void; color: string }) {
  const onMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty("--spot-x", `${e.clientX - r.left}px`); e.currentTarget.style.setProperty("--spot-y", `${e.clientY - r.top}px`); };
  return (
    <button onMouseMove={onMouseMove} onClick={onClick} className="spotlight-btn btn-click-glow w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors group" style={{ border: `1px solid ${C.border}`, background: C.surface, color }}>
      <span className="flex h-9 w-9 items-center justify-center rounded-lg shrink-0" style={{ background: tint(color, 10), border: `1px solid ${tint(color, 20)}` }}><Icon className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold" style={{ color: C.text }}>{label}</span><span className="block text-[11px]" style={{ color: C.textMuted }}>{desc}</span></span>
      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" style={{ color: C.textMuted }} />
    </button>
  );
}

/** Compact stat tile for student/professor dashboards (no chart, simpler). */
function MiniStat({ label, value, sub, icon: Icon, color }: { label: string; value: string; sub?: string; icon: typeof FlaskConical; color: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: EASE }}
      className="rounded-2xl p-5"
      style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: tint(color, 12), border: `1px solid ${tint(color, 22)}`, color }}><Icon className="h-[18px] w-[18px]" /></div>
      </div>
      <div className="text-[26px] font-bold tabular-nums leading-none" style={{ color: C.text }}>{value}</div>
      <div className="text-[12px] mt-1.5" style={{ color: C.textMuted }}>{label}</div>
      {sub && <div className="text-[10.5px] mt-1" style={{ color: C.textMuted }}>{sub}</div>}
    </motion.div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * STUDENT DASHBOARD
 * ════════════════════════════════════════════════════════════════════════════ */
const STUDENT_LESSONS = [
  { id: 0, title: "Lesson 1 — Cyclic Voltammetry Basics", view: "tutorials" as const },
  { id: 1, title: "Lesson 2 — Reversible vs. Catalytic Regimes", view: "tutorials" as const },
  { id: 2, title: "Lesson 3 — Reading a CV Like a Pro", view: "tutorials" as const },
];

const STUDENT_BADGES = [
  { id: "first-steps", name: "First Steps", desc: "Complete your first tutorial", icon: BookOpen },
  { id: "curious-mind", name: "Curious Mind", desc: "Complete all 3 tutorials", icon: Sparkles },
  { id: "quiz-novice", name: "Quiz Novice", desc: "Take your first quiz", icon: Target },
  { id: "quiz-master", name: "Quiz Master", desc: "5 correct answers in a row", icon: Trophy },
  { id: "mechanism-expert", name: "Mechanism Expert", desc: "Identify all 8 mechanism types", icon: Layers },
  { id: "parameter-wizard", name: "Parameter Wizard", desc: "Use the Parameter Explorer 10 times", icon: Zap },
  { id: "fowa-apprentice", name: "FOWA Apprentice", desc: "Complete the guided FOWA exercise", icon: Sparkles },
  { id: "scan-rate-scholar", name: "Scan Rate Scholar", desc: "Complete the scan rate overlay exercise", icon: Layers },
];

/** Populated example state — used by the "View: Populated" toggle to preview a
 * fully-stocked student dashboard without touching real localStorage data. */
const MOCK_PROGRESS = {
  tutorialsCompleted: 2,
  currentStreak: 3,
  badges: ["first-steps", "curious-mind", "quiz-novice"],
  mechanismsIdentified: ["E", "EC", "CE", "ECE"],
};

function StudentDashboard() {
  const setView = useElectrosimStore((s) => s.setView);
  // Read student progress from localStorage (mirrors useStudentProgress shape).
  const [storedProgress, setStoredProgress] = useState<{
    tutorialsCompleted: number;
    currentStreak: number;
    badges: string[];
    mechanismsIdentified: string[];
  }>({ tutorialsCompleted: 0, currentStreak: 0, badges: [], mechanismsIdentified: [] });

  // Preview toggle — switch between real localStorage data (Empty) and a
  // fully-populated mock state so both designs are reviewable in one click.
  const [useMock, setUseMock] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("electrosim-progress-v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- deferring the localStorage read to the client avoids SSR hydration mismatch
        setStoredProgress({
          tutorialsCompleted: parsed.tutorialsCompleted ?? 0,
          currentStreak: parsed.currentStreak ?? 0,
          badges: Array.isArray(parsed.badges) ? parsed.badges : [],
          mechanismsIdentified: Array.isArray(parsed.mechanismsIdentified) ? parsed.mechanismsIdentified : [],
        });
      }
    } catch { /* ignore */ }
  }, []);

  const progress = useMock ? MOCK_PROGRESS : storedProgress;

  // Animated count-up values for each stat card.
  const tutorialsCount = useCountUp(progress.tutorialsCompleted);
  const streakCount = useCountUp(progress.currentStreak);
  const badgeCount = useCountUp(progress.badges.length);
  const mechCount = useCountUp(progress.mechanismsIdentified.length);

  const tutorialPct = Math.min(100, (progress.tutorialsCompleted / 3) * 100);
  const nextLesson = STUDENT_LESSONS[progress.tutorialsCompleted] || null;
  const recentBadge = progress.badges.length > 0
    ? STUDENT_BADGES.find((b) => b.id === progress.badges[progress.badges.length - 1])
    : null;

  // SVG progress ring geometry
  const RING_R = 52;
  const RING_C = 2 * Math.PI * RING_R;
  const accent = "var(--accent)";

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8" style={{ background: C.bg, color: C.text }}>
      <div className="max-w-[1400px] mx-auto">
        <div className="mb-7">
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider mb-3" style={{ border: `1px solid ${C.border}`, background: C.surface, color: accent }}>
            <BookOpen className="h-3.5 w-3.5" /> Learning
          </div>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>Dashboard</h1>
              <p className="mt-1 text-[14px]" style={{ color: C.textSec }}>Track your progress through ElectroSim.</p>
            </div>
            <button
              type="button"
              onClick={() => setUseMock((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] font-semibold transition-colors"
              style={{ border: `1px solid ${C.border}`, background: C.surface, color: accent }}
              aria-pressed={useMock}
              aria-label={`Toggle preview data. Currently showing ${useMock ? "populated" : "empty"} state.`}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: useMock ? accent : C.textMuted }} />
              View: {useMock ? "Populated" : "Empty"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <MiniStat label="Tutorials Completed" value={`${tutorialsCount}/3`} icon={BookOpen} color={accent} />
          <MiniStat label="Quiz Streak" value={String(streakCount)} sub="Correct answers in a row" icon={Flame} color={accent} />
          <MiniStat label="Badges Earned" value={`${badgeCount}/${STUDENT_BADGES.length}`} icon={Trophy} color={accent} />
          <MiniStat label="Mechanisms ID'd" value={`${mechCount}/8`} icon={Layers} color={accent} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Progress ring */}
          <div className="rounded-2xl p-6 flex flex-col items-center text-center" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <h2 className="text-[15px] font-semibold mb-4 self-start" style={{ color: C.text }}>Tutorial Progress</h2>
            <div className="relative my-2" style={{ width: 140, height: 140 }}>
              <svg width="140" height="140" viewBox="0 0 140 140">
                <circle cx="70" cy="70" r={RING_R} fill="none" stroke={C.border} strokeWidth="8" />
                <motion.circle
                  cx="70" cy="70" r={RING_R} fill="none" stroke={accent} strokeWidth="8" strokeLinecap="round"
                  transform="rotate(-90 70 70)"
                  strokeDasharray={RING_C}
                  initial={{ strokeDashoffset: RING_C }}
                  animate={{ strokeDashoffset: RING_C - (tutorialPct / 100) * RING_C }}
                  transition={{ duration: 1, ease: EASE }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[24px] font-bold tabular-nums" style={{ color: C.text, fontFamily: "system-ui, sans-serif" }}>{progress.tutorialsCompleted}/3</span>
                <span className="text-[10.5px]" style={{ color: C.textMuted }}>tutorials</span>
              </div>
            </div>
            <p className="text-[12px] mt-3" style={{ color: C.textSec }}>
              {progress.tutorialsCompleted === 0
                ? "Start with Lesson 1 to begin your journey."
                : progress.tutorialsCompleted === 3
                ? "All tutorials complete — try the Mechanism Quiz next!"
                : `${3 - progress.tutorialsCompleted} lesson${3 - progress.tutorialsCompleted === 1 ? "" : "s"} to go.`}
            </p>
          </div>

          {/* Next suggested lesson */}
          <div className="rounded-2xl p-6" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <div className="flex items-center gap-2 mb-4">
              <Target className="h-4 w-4" style={{ color: accent }} />
              <h2 className="text-[15px] font-semibold" style={{ color: C.text }}>Next Suggested Lesson</h2>
            </div>
            {nextLesson ? (
              <>
                <div className="rounded-xl p-4 mb-4" style={{ background: C.surfaceAlt, border: `1px solid ${C.border}` }}>
                  <div className="text-[11px] font-semibold uppercase tracking-wider mb-1" style={{ color: accent }}>Up next</div>
                  <div className="text-[14px] font-semibold" style={{ color: C.text }}>{nextLesson.title}</div>
                </div>
                <button
                  onClick={() => setView(nextLesson.view)}
                  className="spotlight-btn btn-click-glow w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-semibold"
                  style={{ background: accent, color: "var(--accent-contrast)" }}
                >
                  Continue learning <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <div className="text-center py-6">
                <CheckCircle2 className="h-10 w-10 mx-auto mb-2" style={{ color: C.success }} />
                <p className="text-[13px] font-semibold" style={{ color: C.text }}>All tutorials complete!</p>
                <p className="text-[11.5px] mt-1" style={{ color: C.textMuted }}>Try the Mechanism Quiz to test your knowledge.</p>
                <button
                  onClick={() => setView("quiz")}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[12.5px] font-semibold"
                  style={{ background: accent, color: "var(--accent-contrast)" }}
                >
                  Take a quiz <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Recent badge earned */}
          <div className="rounded-2xl p-6" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
            <div className="flex items-center gap-2 mb-4">
              <Trophy className="h-4 w-4" style={{ color: accent }} />
              <h2 className="text-[15px] font-semibold" style={{ color: C.text }}>Recent Badge</h2>
            </div>
            {recentBadge ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.4, ease: EASE }}
                className="rounded-xl p-4"
                style={{ background: C.surfaceAlt, border: `1px solid ${tint(accent, 25)}` }}
              >
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: tint(accent, 12), border: `1px solid ${tint(accent, 22)}`, color: accent }}>
                    <recentBadge.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold truncate" style={{ color: C.text }}>{recentBadge.name}</div>
                    <div className="text-[10.5px]" style={{ color: C.textMuted }}>Badge unlocked</div>
                  </div>
                </div>
                <p className="text-[12px]" style={{ color: C.textSec }}>{recentBadge.desc}</p>
              </motion.div>
            ) : (
              <div className="text-center py-6">
                <Trophy className="h-10 w-10 mx-auto mb-2" style={{ color: C.textMuted, opacity: 0.5 }} />
                <p className="text-[13px] font-semibold" style={{ color: C.text }}>No badges yet</p>
                <p className="text-[11.5px] mt-1" style={{ color: C.textMuted }}>Complete a tutorial to earn your first badge.</p>
              </div>
            )}
          </div>
        </div>

        {/* Badge Collection — full grid of all 8 badges (earned + unearned) */}
        <div className="mt-5 rounded-2xl p-6" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4" style={{ color: accent }} />
              <h2 className="text-[15px] font-semibold" style={{ color: C.text }}>Badge Collection</h2>
            </div>
            <span className="text-[11.5px]" style={{ color: C.textMuted }}>
              {progress.badges.length} of {STUDENT_BADGES.length} unlocked
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {STUDENT_BADGES.map((badge, i) => {
              const earned = progress.badges.includes(badge.id);
              const Icon = badge.icon;
              return (
                <motion.div
                  key={badge.id}
                  initial={earned ? { opacity: 0, scale: 0.85, y: 6 } : false}
                  animate={{ opacity: earned ? 1 : 0.45, scale: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: EASE, delay: earned ? i * 0.05 : 0 }}
                  className="rounded-xl p-4 flex flex-col items-center text-center"
                  style={{
                    background: earned ? tint(accent, 8) : C.surfaceAlt,
                    border: `1px solid ${earned ? tint(accent, 35) : C.border}`,
                  }}
                >
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-lg mb-2"
                    style={{
                      background: earned ? tint(accent, 14) : "transparent",
                      border: `1px solid ${earned ? tint(accent, 30) : C.border}`,
                      color: earned ? accent : C.textMuted,
                    }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="text-[12.5px] font-semibold" style={{ color: earned ? C.text : C.textMuted }}>{badge.name}</div>
                  <div className="text-[10.5px] mt-0.5 leading-snug" style={{ color: C.textMuted }}>{badge.desc}</div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * PROFESSOR DASHBOARD
 * ════════════════════════════════════════════════════════════════════════════ */
interface AssignmentRow {
  id: string;
  title: string;
  published: boolean;
  dueDate: string | null;
  _count?: { submissions: number };
}

interface SubmissionSummary {
  id: string;
  assignmentTitle: string;
  studentId: string;
  detectedMechanism: string;
  grade: number | null;
  submittedAt: string;
}

function ProfessorDashboard() {
  const setView = useElectrosimStore((s) => s.setView);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [summary, setSummary] = useState<{ total: number; avgGrade: number; pending: number }>({ total: 0, avgGrade: 0, pending: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const prev = document.documentElement.style.backgroundColor; const prevBody = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = C.bg; document.body.style.backgroundColor = C.bg;
    return () => { document.documentElement.style.backgroundColor = prev; document.body.style.backgroundColor = prevBody; };
  }, []);

  useEffect(() => {
    Promise.all([
      fetch("/api/assignments").then((r) => r.json()).catch(() => ({ assignments: [] })),
      fetch("/api/grading").then((r) => r.json()).catch(() => ({ assignments: [], summary: { totalSubs: 0, avgGrade: 0, passRate: 0 } })),
    ]).then(([aRes, gRes]) => {
      const aList: AssignmentRow[] = Array.isArray(aRes?.assignments) ? aRes.assignments : [];
      setAssignments(aList);

      // Flatten submissions across assignments
      const allSubs: SubmissionSummary[] = (gRes?.assignments || []).flatMap((a: { title: string; submissions: any[] }) =>
        (a.submissions || []).map((s: any) => ({
          id: s.id,
          assignmentTitle: a.title,
          studentId: s.studentId,
          detectedMechanism: s.detectedMechanism,
          grade: s.grade,
          submittedAt: s.submittedAt,
        }))
      );
      setSubmissions(allSubs);

      const total = allSubs.length;
      const pending = allSubs.filter((s) => s.grade == null).length;
      const avgGrade = total > 0 ? allSubs.reduce((acc, s) => acc + (s.grade || 0), 0) / total : 0;
      setSummary({ total, avgGrade, pending });
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  // Assignments due within the next 7 days
  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const dueSoon = assignments.filter((a) => {
    if (!a.dueDate) return false;
    const d = new Date(a.dueDate);
    return d >= now && d <= weekAhead;
  });

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8" style={{ background: C.bg, color: C.text }}>
      <div className="max-w-[1400px] mx-auto">
        <div className="mb-7">
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider mb-3" style={{ border: `1px solid ${C.border}`, background: C.surface, color: C.accent }}>
            <ClipboardList className="h-3.5 w-3.5" /> Teaching
          </div>
          <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight" style={{ color: C.text, fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>Dashboard</h1>
          <p className="mt-1 text-[14px]" style={{ color: C.textSec }}>Manage your classroom and review submissions.</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <MiniStat label="Pending Submissions" value={String(summary.pending)} sub="Awaiting your grade" icon={ClipboardList} color={C.warning} />
          <MiniStat label="Assignments Due Soon" value={String(dueSoon.length)} sub="Next 7 days" icon={Clock} color={C.accent} />
          <MiniStat label="Class Average Grade" value={`${summary.avgGrade.toFixed(1)}%`} icon={TrendingUp} color={summary.avgGrade >= 70 ? C.accent3 : C.warning} />
          <MiniStat label="Total Students" value={String(new Set(submissions.map((s) => s.studentId)).size)} sub={`${summary.total} submissions`} icon={Users} color={C.purple} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Recent submissions to grade */}
          <div className="lg:col-span-2 rounded-2xl overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
            <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: `1px solid ${C.border}` }}>
              <h2 className="text-[15px] font-semibold" style={{ color: C.text }}>Recent Submissions</h2>
              <button onClick={() => setView("grading")} className="inline-flex items-center gap-1 text-[12px] font-medium" style={{ color: C.accent }}>Open grading <ArrowRight className="h-3 w-3" /></button>
            </div>
            <div className="p-4 space-y-2 max-h-96 overflow-y-auto custom-scroll">
              {loading ? (
                <div className="text-center py-8 text-[12px]" style={{ color: C.textMuted }}>Loading submissions…</div>
              ) : submissions.length === 0 ? (
                <div className="text-center py-8">
                  <ClipboardList className="h-10 w-10 mx-auto mb-2" style={{ color: C.textMuted, opacity: 0.5 }} />
                  <p className="text-[13px] font-semibold" style={{ color: C.text }}>No submissions yet</p>
                  <p className="text-[11.5px] mt-1" style={{ color: C.textMuted }}>Create and publish an assignment to collect student work.</p>
                </div>
              ) : (
                submissions.slice(0, 6).map((s, i) => (
                  <motion.div
                    key={s.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="rounded-xl px-4 py-3 flex items-center gap-3"
                    style={{ background: C.surfaceAlt, border: `1px solid ${C.border}` }}
                  >
                    <div className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: s.grade == null ? `${C.warning}15` : `${C.accent3}15`, border: `1px solid ${s.grade == null ? `${C.warning}30` : `${C.accent3}30`}` }}>
                      {s.grade == null ? <Clock className="h-4 w-4" style={{ color: C.warning }} /> : <CheckCircle2 className="h-4 w-4" style={{ color: C.accent3 }} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold truncate" style={{ color: C.text }}>{s.assignmentTitle}</div>
                      <div className="text-[11px] mt-0.5" style={{ color: C.textMuted }}>Student: {s.studentId} · {s.detectedMechanism || "—"}</div>
                    </div>
                    <div className="text-right shrink-0">
                      {s.grade == null ? (
                        <span className="text-[11px] font-semibold" style={{ color: C.warning }}>Pending</span>
                      ) : (
                        <span className="font-mono text-[13px] font-semibold" style={{ color: s.grade >= 50 ? C.accent3 : C.danger }}>{s.grade}%</span>
                      )}
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </div>

          {/* Quick action + assignments due */}
          <div className="space-y-5">
            <div className="rounded-2xl p-5" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
              <h2 className="text-[15px] font-semibold mb-4" style={{ color: C.text }}>Quick Actions</h2>
              <div className="space-y-2.5">
                <QuickAction icon={ClipboardList} label="Create assignment" desc="New CV analysis problem" onClick={() => setView("assignments")} color={C.accent} />
                <QuickAction icon={CheckCircle2} label="Grade submissions" desc="Review student work" onClick={() => setView("grading")} color={C.accent3} />
                <QuickAction icon={FlaskConical} label="Open Studio" desc="Run a demo simulation" onClick={() => setView("studio")} color={C.purple} />
              </div>
            </div>

            <div className="rounded-2xl p-5" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
              <h2 className="text-[15px] font-semibold mb-3" style={{ color: C.text }}>Due Soon</h2>
              {dueSoon.length === 0 ? (
                <p className="text-[12px]" style={{ color: C.textMuted }}>No assignments due in the next 7 days.</p>
              ) : (
                <div className="space-y-2">
                  {dueSoon.slice(0, 4).map((a) => (
                    <div key={a.id} className="text-[12px] flex items-center justify-between gap-2 py-1.5" style={{ color: C.textSec }}>
                      <span className="truncate">{a.title}</span>
                      <span className="font-mono text-[10.5px] shrink-0" style={{ color: C.warning }}>
                        {new Date(a.dueDate as string).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * RESEARCHER DASHBOARD (preserved from original, plus system status card)
 * ════════════════════════════════════════════════════════════════════════════ */
function ResearcherDashboard({ apiOnline, dbOnline }: { apiOnline: boolean; dbOnline: boolean }) {
  const setView = useElectrosimStore((s) => s.setView);
  const simResult = useElectrosimStore((s) => s.simResult);
  const [stats, setStats] = useState<Stats>(DEFAULT_STATS);
  const [liveActivity, setLiveActivity] = useState<ActivityItem[]>(DEFAULT_ACTIVITY);
  const [simChartData, setSimChartData] = useState<SimChartItem[]>(DEFAULT_SIM_CHART);
  const [catChartData, setCatChartData] = useState<CatChartItem[]>(DEFAULT_CAT_CHART);

  useEffect(() => {
    Promise.all([
      fetch("/api/dashboard/stats").then((r) => r.json()).catch(() => DEFAULT_STATS),
      fetch("/api/dashboard/activity").then((r) => r.json()).catch(() => []),
      fetch("/api/dashboard/charts").then((r) => r.json()).catch(() => ({ simActivity: [], catalystPerf: [] })),
    ]).then(([s, a, c]) => {
      if (s && typeof s.catalysts === "number") setStats(s);
      if (Array.isArray(a) && a.length) {
        setLiveActivity(a.map((log: { id?: string; name: string; status: string; createdAt: string }, i: number) => ({
          id: log.id ?? String(i), name: log.name, status: log.status, time: new Date(log.createdAt).toLocaleString(),
        })));
      }
      if (c?.simActivity?.length) setSimChartData(c.simActivity.map((d: { name: string; simulations: number }) => ({ day: d.name, simulations: d.simulations })));
      if (c?.catalystPerf?.length) setCatChartData(c.catalystPerf.map((d: { name: string; tof: number }) => ({ catalyst: d.name, value: Math.round(d.tof / 10) })));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const prev = document.documentElement.style.backgroundColor; const prevBody = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = C.bg; document.body.style.backgroundColor = C.bg;
    return () => { document.documentElement.style.backgroundColor = prev; document.body.style.backgroundColor = prevBody; };
  }, []);

  // Only real numbers: no invented deltas or trend lines.
  const simTrend = simChartData.map((d) => d.simulations);
  const liveStatCards = [
    { label: "Simulations Run", target: stats.simulations, suffix: "", delta: "", icon: FlaskConical, accent: C.accent, chartColor: C.accent, chartData: simTrend.some((v) => v > 0) ? simTrend : [] },
    { label: "Active Catalysts", target: stats.catalysts, suffix: "", delta: "", icon: Zap, accent: C.accent3, chartColor: C.accent3, chartData: [] },
    { label: "Reports Generated", target: stats.reports, suffix: "", delta: "", icon: Activity, accent: C.purple, chartColor: C.purple, chartData: [] },
    { label: "Saved Sessions", target: stats.sessions, suffix: "", delta: "", icon: CheckCircle2, accent: C.warning, chartColor: C.warning, chartData: [] },
  ];

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8" style={{ background: C.bg }}>
      <div className="max-w-[1400px] mx-auto">
        <div className="mb-7">
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11.5px] font-semibold uppercase tracking-wider mb-3" style={{ border: `1px solid ${C.border}`, background: C.surface, color: C.accent }}><Activity className="h-3.5 w-3.5" /> Telemetry</div>
          <h1 className="text-[1.75rem] sm:text-[2rem] font-semibold tracking-tight" style={{ color: C.text, fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}>Dashboard</h1>
          <p className="mt-1 text-[14px]" style={{ color: C.textSec }}>Overview of your simulation activity and validation outcomes.</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">{liveStatCards.map((s) => <StatCard key={s.label} {...s} />)}</div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl overflow-hidden" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
            <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: `1px solid ${C.border}` }}>
              <h2 className="text-[15px] font-semibold" style={{ color: C.text }}>Recent Simulations</h2>
              <button onClick={() => setView("studio")} className="inline-flex items-center gap-1 text-[12px] font-medium" style={{ color: C.accent }}>New simulation <ArrowRight className="h-3 w-3" /></button>
            </div>
            <div className="p-4 space-y-2 max-h-96 overflow-y-auto custom-scroll">{liveActivity.slice(0, 5).map((run, i) => <RecentSimRow key={run.id} run={run} index={i} />)}</div>
          </div>

          <div className="space-y-5">
            {/* System status — moved here from the sidebar footer, researcher-only */}
            <div className="rounded-2xl p-5" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
              <h2 className="text-[15px] font-semibold mb-3" style={{ color: C.text }}>System Status</h2>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-2" style={{ color: C.textSec }}>
                    <Server className="h-3.5 w-3.5" style={{ color: apiOnline ? C.accent3 : C.danger }} />
                    Python API
                  </span>
                  <span className="flex items-center gap-1.5 font-mono" style={{ color: apiOnline ? C.accent3 : C.danger }}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", apiOnline ? "bg-emerald-500 animate-pulse" : "bg-red-500")} />
                    {apiOnline ? "Online" : "Offline"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-2" style={{ color: C.textSec }}>
                    <Database className="h-3.5 w-3.5" style={{ color: dbOnline ? C.accent3 : C.danger }} />
                    Database
                  </span>
                  <span className="flex items-center gap-1.5 font-mono" style={{ color: dbOnline ? C.accent3 : C.danger }}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", dbOnline ? "bg-emerald-500" : "bg-red-500")} />
                    {dbOnline ? "Connected" : "Disconnected"}
                  </span>
                </div>
                {!apiOnline && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg px-2.5 py-2 text-[10.5px] leading-relaxed" style={{ background: `${C.warning}10`, border: `1px solid ${C.warning}30`, color: C.warning }}>
                    <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />
                    <span>Some advanced features (FOWA, batch processing) require the Python backend.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Quick links to Batch Processing and Workspace */}
            <div className="rounded-2xl p-5" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
              <h2 className="text-[15px] font-semibold mb-4" style={{ color: C.text }}>Quick Links</h2>
              <div className="space-y-2.5">
                <QuickAction icon={Layers} label="Batch Processing" desc="Analyze multiple CVs" onClick={() => setView("batch")} color={C.accent} />
                <QuickAction icon={Save} label="Workspace" desc="Save & reload sessions" onClick={() => setView("workspace")} color={C.purple} />
                <QuickAction icon={FlaskConical} label="Open Studio" desc="Run a simulation" onClick={() => setView("studio")} color={C.accent3} />
              </div>
            </div>

            {simResult ? (
              <div className="rounded-2xl p-5" style={{ background: C.surface, border: `1px solid ${C.border}`, boxShadow: "0 8px 30px rgba(255,255,255,0.04)" }}>
                <h2 className="text-[15px] font-semibold mb-4" style={{ color: C.text }}>Last Result</h2>
                <dl className="space-y-2.5">
                  <div className="flex items-center justify-between"><dt className="text-[12px]" style={{ color: C.textMuted }}>lambda</dt><dd className="scramble-decode text-[13px] font-semibold tabular-nums" style={{ color: C.accent }}>{simResult.lambda.toFixed(4)}</dd></div>
                  <div className="flex items-center justify-between"><dt className="text-[12px]" style={{ color: C.textMuted }}>Regime</dt><dd className="scramble-decode text-[13px] font-semibold" style={{ color: simResult.regime === "catalytic" ? C.warning : C.accent3 }}>{simResult.regime === "catalytic" ? "Catalytic" : "Reversible"}</dd></div>
                  <div className="flex items-center justify-between"><dt className="text-[12px]" style={{ color: C.textMuted }}>Validation</dt><dd className="scramble-decode text-[13px] font-semibold" style={{ color: C.purple }}>{simResult.validation.mode === "fowa" ? "FOWA" : "Randles-Sevcik"}</dd></div>
                  <div className="flex items-center justify-between"><dt className="text-[12px]" style={{ color: C.textMuted }}>Deviation</dt><dd className="scramble-decode text-[13px] font-semibold tabular-nums" style={{ color: (simResult.validation.deviation ?? 0) < 10 ? C.accent3 : C.warning }}>{(simResult.validation.deviation ?? 0).toFixed(2)}%</dd></div>
                </dl>
                <button onClick={() => setView("studio")} className="spotlight-btn btn-click-glow mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-semibold" style={{ background: C.surfaceAlt, color: C.text, border: `1px solid ${C.border}` }}>Open in Studio <ArrowRight className="h-3.5 w-3.5" /></button>
              </div>
            ) : (
              <div className="rounded-2xl p-5 text-center" style={{ background: C.surface, border: `1px solid ${C.border}` }}>
                <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-xl mb-3" style={{ background: `${C.accent}15`, border: `1px solid ${C.accent}20` }}><FlaskConical className="h-6 w-6" style={{ color: C.accent }} /></div>
                <div className="text-[13px] font-semibold" style={{ color: C.text }}>No simulations yet</div>
                <div className="text-[11.5px] mt-1" style={{ color: C.textMuted }}>Run a simulation in the Studio to see results here.</div>
                <button onClick={() => setView("studio")} className="mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[12.5px] font-semibold" style={{ background: C.accent, color: "#fff" }}>Go to Studio <ArrowRight className="h-3.5 w-3.5" /></button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
 * MAIN — role-aware dispatch
 * ════════════════════════════════════════════════════════════════════════════ */
export function DashboardHome({ apiOnline, dbOnline }: { apiOnline: boolean; dbOnline: boolean }) {
  const role = useElectrosimStore((s) => s.role) || "researcher";
  if (role === "student") return <StudentDashboard />;
  if (role === "professor") return <ProfessorDashboard />;
  return <ResearcherDashboard apiOnline={apiOnline} dbOnline={dbOnline} />;
}
