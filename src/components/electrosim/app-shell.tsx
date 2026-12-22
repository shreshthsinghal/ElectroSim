"use client";

import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  FlaskConical,
  Sparkles,
  Trophy,
  ArrowLeft,
  Menu,
  X,
  Sun,
  Moon,
  GraduationCap,
  Presentation,
  Microscope,
  BookOpen,
  HelpCircle,
  TrendingUp,
  ClipboardList,
  CheckSquare,
  Monitor,
  Layers,
  Activity,
  Download,
  Repeat,
  Sliders,
  GitCompare,
  Save,
  BookMarked,
  Target,
} from "lucide-react";
import { useElectrosimStore, type AppView, type UserRole } from "@/lib/store";
import { useThemeStore } from "@/lib/theme";
import { SimulationStudio } from "./simulation-studio";
import { DashboardHome } from "./dashboard-home";
import { AiAnalysis } from "./ai-analysis";
import { CatalystBenchmark } from "./catalyst-benchmark";
import { Tutorials } from "./student/tutorials";
import { Quiz } from "./student/quiz";
import { ParameterExplorer } from "./student/parameter-explorer";
import { ScanRateOverlay } from "./student/scan-rate-overlay";
import { GuidedFowa } from "./student/guided-fowa";
import { Glossary } from "./student/glossary";
import { Progress as StudentProgress } from "./student/progress";
import { Assignments } from "./professor/assignments";
import { Grading } from "./professor/grading";
import { LectureMode } from "./professor/lecture-mode";
import { BatchProcessor } from "./researcher/batch-processor";
import { MultiScanFowa } from "./researcher/multi-scan-fowa";
import { PublicationExport } from "./researcher/publication-export";
import { CatalystComparison } from "./researcher/catalyst-comparison";
import { Workspace } from "./researcher/workspace";
import { ComingSoon } from "./coming-soon";
import { ASSIGNMENTS_ENABLED } from "@/lib/features";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════════════════
 * Inline ElectroSim logo - E-shaped waveform mark (matches landing page).
 * ════════════════════════════════════════════════════════════════════════════ */
function LogoMark({ size = 28, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path
        d="M8 10 L8 38 M8 10 L34 10 M8 24 L26 24 M8 38 L34 38"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M34 10 C36 10, 38 14, 40 24 C42 34, 44 38, 46 38"
        stroke={color}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
        opacity="0.7"
      />
    </svg>
  );
}

interface NavItem {
  id: AppView;
  label: string;
  icon: typeof LayoutDashboard;
  desc: string;
}

/** Top-level navigation - ungrouped, shown to ALL roles (max 2 items). */
const TOP_NAV: NavItem[] = [
  { id: "studio", label: "Simulation Studio", icon: FlaskConical, desc: "Run CV simulations" },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, desc: "Overview & recent runs" },
];

/** Role-specific grouped navigation. */
const ROLE_NAV: Record<UserRole, { section: string; items: NavItem[] }[]> = {
  student: [
    {
      section: "Learn",
      items: [
        { id: "tutorials", label: "Tutorials", icon: BookOpen, desc: "Interactive lessons" },
        { id: "glossary", label: "Glossary", icon: BookMarked, desc: "Reference terms" },
      ],
    },
    {
      section: "Practice",
      items: [
        { id: "explorer", label: "Parameter Explorer", icon: Sliders, desc: "Playground" },
        { id: "scan-overlay", label: "Scan Rate Overlay", icon: Layers, desc: "Randles-Ševčík test" },
        { id: "guided-fowa", label: "Guided FOWA", icon: Target, desc: "Extract k_cat step-by-step" },
        { id: "ai", label: "Mechanism Analysis", icon: Sparkles, desc: "Mechanism ID & extraction" },
        { id: "catalyst", label: "Catalyst", icon: Trophy, desc: "Community benchmarks" },
      ],
    },
    {
      section: "Test",
      items: [
        { id: "quiz", label: "Mechanism Quiz", icon: HelpCircle, desc: "Test your knowledge" },
      ],
    },
    {
      section: "Progress",
      items: [
        { id: "progress", label: "My Progress", icon: TrendingUp, desc: "Badges & stats" },
      ],
    },
  ],
  professor: [
    {
      section: "Teach",
      items: [
        { id: "assignments", label: "Assignments", icon: ClipboardList, desc: "Create & manage" },
        { id: "lecture", label: "Lecture Mode", icon: Monitor, desc: "Present with annotations" },
      ],
    },
    {
      section: "Assess",
      items: [
        { id: "grading", label: "Grading", icon: CheckSquare, desc: "Review submissions" },
        { id: "ai", label: "Mechanism Analysis", icon: Sparkles, desc: "Mechanism ID & extraction" },
      ],
    },
    {
      section: "Compare",
      items: [
        { id: "catalyst", label: "Catalyst", icon: Trophy, desc: "Community benchmarks" },
      ],
    },
  ],
  researcher: [
    {
      section: "Analyze",
      items: [
        { id: "ai", label: "Mechanism Analysis", icon: Sparkles, desc: "Mechanism ID & extraction" },
        { id: "batch", label: "Batch Processing", icon: Layers, desc: "Analyze multiple CVs" },
      ],
    },
    {
      section: "Simulate",
      items: [
        { id: "fowa", label: "Multi-Scan FOWA", icon: Activity, desc: "k_cat consistency check" },
      ],
    },
    {
      section: "Compare",
      items: [
        { id: "catalyst", label: "Catalyst", icon: GitCompare, desc: "Side-by-side report" },
      ],
    },
    {
      section: "Manage",
      items: [
        { id: "workspace", label: "Workspace", icon: Save, desc: "Save & reload sessions" },
        { id: "export", label: "Publication Export", icon: Download, desc: "Figures & reports" },
      ],
    },
  ],
};

const ROLE_LABELS: Record<UserRole, { label: string; icon: typeof GraduationCap }> = {
  student: { label: "Student", icon: GraduationCap },
  professor: { label: "Professor", icon: Presentation },
  researcher: { label: "Researcher", icon: Microscope },
};

/**
 * Theme tokens - applied as CSS custom properties on the root wrapper.
 * Children resolve `var(--accent)` etc. for a single unified accent system.
 */
const DARK_THEME = {
  "--bg": "#0A0A0B",
  "--bg-subtle": "#111113",
  "--text-primary": "#F5F5F5",
  "--text-secondary": "#9CA3AF",
  "--border": "#27272A",
  "--accent": "#3B82F6",
  "--accent-contrast": "#0A0A0B",
  background: "var(--bg)",
  color: "var(--text-primary)",
} as React.CSSProperties;

const LIGHT_THEME = {
  "--bg": "#FFFFFF",
  "--bg-subtle": "#FAFAFA",
  "--text-primary": "#0A0A0A",
  "--text-secondary": "#6B7280",
  "--border": "#E5E7EB",
  "--accent": "#2563EB",
  "--accent-contrast": "#FFFFFF",
  background: "var(--bg)",
  color: "var(--text-primary)",
} as React.CSSProperties;

export function AppShell() {
  const view = useElectrosimStore((s) => s.view);
  const setView = useElectrosimStore((s) => s.setView);
  const role = useElectrosimStore((s) => s.role);
  const clearRole = useElectrosimStore((s) => s.clearRole);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiOnline, setApiOnline] = useState(true);
  const [dbOnline, setDbOnline] = useState(true);
  // One shared theme for every page: light by default, the visitor's choice remembered.
  const theme = useThemeStore((st) => st.theme);
  const toggleTheme = useThemeStore((st) => st.toggleTheme);

  const themeVars = theme === "light" ? LIGHT_THEME : DARK_THEME;

  useEffect(() => {
    if (view === "landing" || view === "role-select") {
      if (!role) setView("role-select");
      else setView("studio");
    }
  }, [view, setView, role]);

  // Poll API + database health every 30 seconds
  useEffect(() => {
    const check = async () => {
      try {
        const r = await fetch("/api/health", { signal: AbortSignal.timeout(3000) });
        const data = await r.json().catch(() => null);
        // Simulations run inside this app, so any answer from /api/health
        // means the API is up; the database is reported separately.
        setApiOnline(true);
        setDbOnline(data?.database === "ok");
      } catch {
        setApiOnline(false);
        setDbOnline(false);
      }
    };
    check();
    const interval = setInterval(check, 30000);
    return () => clearInterval(interval);
  }, []);

  const activeView: AppView = view === "landing" || view === "role-select" ? "studio" : view;
  const currentRole: UserRole = role || "researcher"; // fallback
  const roleNav = ROLE_NAV[currentRole] || [];
  const roleInfo = ROLE_LABELS[currentRole];
  const RoleIcon = roleInfo.icon;
  const isResearcher = currentRole === "researcher";
  const degraded = !apiOnline || !dbOnline;

  // Render the active view
  const renderView = () => {
    switch (activeView) {
      case "studio": return <SimulationStudio />;
      case "ai": return <AiAnalysis />;
      case "dashboard": return <DashboardHome apiOnline={apiOnline} dbOnline={dbOnline} />;
      case "benchmark": return <CatalystBenchmark />;
      // Merged catalyst view: routes to the role-appropriate component
      case "catalyst": return isResearcher ? <CatalystComparison /> : <CatalystBenchmark />;
      // Student views
      case "tutorials": return <Tutorials />;
      case "explorer": return <ParameterExplorer />;
      case "quiz": return <Quiz />;
      case "scan-overlay": return <ScanRateOverlay />;
      case "guided-fowa": return <GuidedFowa />;
      case "glossary": return <Glossary />;
      case "progress": return <StudentProgress />;
      // Professor views
      // Off until instructor sign-in exists: without accounts anyone could read or edit them.
      case "assignments": return ASSIGNMENTS_ENABLED ? <Assignments /> : (
        <ComingSoon
          title="Assignments"
          phase="Instructor accounts"
          description="Assignments need instructor sign-in so that only you can create, edit and grade them. Until then, use Lecture Mode and the Mechanism Quiz with your class."
        />
      );
      case "grading": return ASSIGNMENTS_ENABLED ? <Grading /> : (
        <ComingSoon
          title="Grading"
          phase="Instructor accounts"
          description="Grading needs instructor and student sign-in so that submissions and grades stay private. It will return once accounts are available."
        />
      );
      case "lecture": return <LectureMode />;
      // Researcher views
      case "batch": return <BatchProcessor />;
      case "fowa": return <MultiScanFowa />;
      case "comparison": return <CatalystComparison />;
      case "workspace": return <Workspace />;
      case "export": return <PublicationExport />;
      default: return <SimulationStudio />;
    }
  };

  return (
    <div className="min-h-screen flex" style={{ ...themeVars, transition: "background 0.3s, color 0.3s" }}>
      <div aria-hidden className="pointer-events-none fixed inset-0 dot-grid opacity-20 z-0" />

      {/* ═══ Desktop sidebar ════════════════════════════════════════════════ */}
      <aside
        className="hidden md:flex w-64 shrink-0 flex-col border-r relative z-10"
        style={{ borderColor: "var(--border)", background: "var(--bg-subtle)" }}
      >
        <div className="h-16 flex items-center px-5 border-b" style={{ borderColor: "var(--border)" }}>
          <span className="flex items-center gap-2.5">
            <LogoMark size={28} color="var(--accent)" />
            <span className="text-[17px] font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
              Electro<span style={{ color: "var(--accent)" }}>Sim</span>
            </span>
          </span>
        </div>

        {/* Role badge - unified accent */}
        <div
          className="mx-3 mt-3 rounded-lg border px-3 py-2.5"
          style={{ borderColor: "var(--border)", background: "var(--bg-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)" }}
            >
              <RoleIcon className="h-4 w-4" style={{ color: "var(--accent)" }} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>Role</div>
              <div className="text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>{roleInfo.label}</div>
            </div>
            <button
              onClick={clearRole}
              className="transition-colors hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
              title="Switch role"
              aria-label="Switch role"
            >
              <Repeat className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          onClick={() => setView("role-select")}
          className="mx-3 mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition-all duration-150 hover:bg-[var(--bg-subtle)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <ArrowLeft className="h-4 w-4" /> Switch role
        </button>

        <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto custom-scroll">
          {/* Top-level ungrouped items - shown to ALL roles */}
          <div className="space-y-1">
            {TOP_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  className={cn(
                    "w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-all duration-150 border-l-2",
                    active ? "" : "border-transparent hover:bg-[var(--bg-subtle)]"
                  )}
                  style={
                    active
                      ? {
                          color: "var(--accent)",
                          borderColor: "var(--accent)",
                          background: "color-mix(in srgb, var(--accent) 8%, transparent)",
                        }
                      : { color: "var(--text-secondary)" }
                  }
                >
                  <Icon
                    className="h-[18px] w-[18px] mt-0.5 shrink-0"
                    style={active ? { color: "var(--accent)" } : undefined}
                  />
                  <span className="min-w-0">
                    <span
                      className="block text-[13.5px] font-semibold leading-tight"
                      style={active ? { color: "var(--accent)" } : { color: "var(--text-primary)" }}
                    >
                      {item.label}
                    </span>
                    <span className="block text-[11px] leading-tight mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      {item.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Divider between top-level and role-specific sections */}
          <div className="border-t" style={{ borderColor: "var(--border)" }} />

          {/* Role-specific grouped sections */}
          {roleNav.map((section) => (
            <div key={section.section}>
              <div className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                {section.section}
              </div>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setView(item.id)}
                      className={cn(
                        "w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-all duration-150 border-l-2",
                        active ? "" : "border-transparent hover:bg-[var(--bg-subtle)]"
                      )}
                      style={
                        active
                          ? {
                              color: "var(--accent)",
                              borderColor: "var(--accent)",
                              background: "color-mix(in srgb, var(--accent) 8%, transparent)",
                            }
                          : { color: "var(--text-secondary)" }
                      }
                    >
                      <Icon
                        className="h-[18px] w-[18px] mt-0.5 shrink-0"
                        style={active ? { color: "var(--accent)" } : undefined}
                      />
                      <span className="min-w-0">
                        <span
                          className="block text-[13.5px] font-semibold leading-tight"
                          style={active ? { color: "var(--accent)" } : { color: "var(--text-primary)" }}
                        >
                          {item.label}
                        </span>
                        <span className="block text-[11px] leading-tight mt-0.5" style={{ color: "var(--text-secondary)" }}>
                          {item.desc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer - minimal glossary shortcut (no version string, no persistent status indicators) */}
        <div className="px-4 py-2.5 border-t flex items-center justify-end" style={{ borderColor: "var(--border)" }}>
          <button
            onClick={() => setView("glossary")}
            className="p-1.5 rounded-lg transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ color: "var(--text-secondary)" }}
            title="Open glossary"
            aria-label="Open glossary"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>

      {/* ═══ Mobile sidebar ══════════════════════════════════════════════════ */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
              className="w-72 h-full border-r flex flex-col"
              style={{ background: "var(--bg)", borderColor: "var(--border)" }}
            >
              <div className="h-16 flex items-center justify-between px-5 border-b" style={{ borderColor: "var(--border)" }}>
                <span className="flex items-center gap-2">
                  <LogoMark size={26} color="var(--accent)" />
                  <span className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
                    Electro<span style={{ color: "var(--accent)" }}>Sim</span>
                  </span>
                </span>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" style={{ color: "var(--text-secondary)" }} />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
                {/* Top-level ungrouped items */}
                <div className="space-y-1">
                  {TOP_NAV.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setView(item.id);
                          setMobileOpen(false);
                        }}
                        className={cn(
                          "w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-all duration-150",
                          active ? "" : "hover:bg-[var(--bg-subtle)]"
                        )}
                        style={
                          active
                            ? {
                                color: "var(--accent)",
                                background: "color-mix(in srgb, var(--accent) 8%, transparent)",
                              }
                            : { color: "var(--text-secondary)" }
                        }
                      >
                        <Icon className="h-[18px] w-[18px]" style={active ? { color: "var(--accent)" } : undefined} />
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                <div className="border-t" style={{ borderColor: "var(--border)" }} />

                {/* Role-specific grouped sections */}
                {roleNav.map((section) => (
                  <div key={section.section}>
                    <div className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                      {section.section}
                    </div>
                    <div className="space-y-1">
                      {section.items.map((item) => {
                        const Icon = item.icon;
                        const active = activeView === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => {
                              setView(item.id);
                              setMobileOpen(false);
                            }}
                            className={cn(
                              "w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-all duration-150",
                              active ? "" : "hover:bg-[var(--bg-subtle)]"
                            )}
                            style={
                              active
                                ? {
                                    color: "var(--accent)",
                                    background: "color-mix(in srgb, var(--accent) 8%, transparent)",
                                  }
                                : { color: "var(--text-secondary)" }
                            }
                          >
                            <Icon className="h-[18px] w-[18px]" style={active ? { color: "var(--accent)" } : undefined} />
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </nav>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ Main ════════════════════════════════════════════════════════════ */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Desktop top bar - contains glossary + theme toggle */}
        <header
          className="hidden md:flex h-12 items-center justify-end gap-2 px-4 border-b"
          style={{ borderColor: "var(--border)", background: "var(--bg)" }}
        >
          <button
            onClick={() => setView("glossary")}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ color: "var(--text-secondary)" }}
            title="Open glossary"
            aria-label="Open glossary"
          >
            <HelpCircle className="h-4 w-4" />
            <span className="hidden lg:inline">Glossary</span>
          </button>
          {/* Theme toggle */}
          <button
            onClick={toggleTheme}
            className="relative h-9 w-9 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-subtle)]"
            aria-label="Toggle theme"
            style={{ border: "1px solid var(--border)" }}
          >
            <AnimatePresence mode="wait">
              {theme === "light" ? (
                <motion.div key="sun" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Sun className="h-4 w-4" style={{ color: "var(--text-primary)" }} />
                </motion.div>
              ) : (
                <motion.div key="moon" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Moon className="h-4 w-4" style={{ color: "var(--text-primary)" }} />
                </motion.div>
              )}
            </AnimatePresence>
          </button>
        </header>

        {/* Mobile header */}
        <header
          className="md:hidden h-14 flex items-center justify-between px-4 border-b"
          style={{ borderColor: "var(--border)", background: "var(--bg)" }}
        >
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" style={{ color: "var(--text-primary)" }} />
          </button>
          <span className="flex items-center gap-2">
            <LogoMark size={24} color="var(--accent)" />
            <span className="text-[15px] font-semibold" style={{ color: "var(--text-primary)" }}>
              Electro<span style={{ color: "var(--accent)" }}>Sim</span>
            </span>
          </span>
          <div className="flex items-center gap-2">
            {/* Glossary help button - available to ALL roles */}
            <button
              onClick={() => setView("glossary")}
              className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
              style={{ color: "var(--text-secondary)" }}
              title="Open glossary"
              aria-label="Open glossary"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-colors"
              aria-label="Toggle theme"
            >
              <AnimatePresence mode="wait">
                {theme === "light" ? (
                  <motion.div key="sun-m" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
                    <Sun className="h-4 w-4" style={{ color: "var(--text-primary)" }} />
                  </motion.div>
                ) : (
                  <motion.div key="moon-m" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.2 }}>
                    <Moon className="h-4 w-4" style={{ color: "var(--text-primary)" }} />
                  </motion.div>
                )}
              </AnimatePresence>
            </button>
            {/* Mobile status: only show "LIVE" when truly online - never a false "OFFLINE" */}
            {!degraded ? (
              <div className="flex items-center gap-1.5 text-[10px] font-medium" style={{ color: "#10B981" }}>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> LIVE
              </div>
            ) : (
              <div className="w-10" />
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto custom-scroll">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              {renderView()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
