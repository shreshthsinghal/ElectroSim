"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  FlaskConical,
  Sparkles,
  Trophy,
  ArrowLeft,
  Menu,
  X,
  Github,
  Star,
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
import { Logo } from "./logo";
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
import { cn } from "@/lib/utils";

interface NavItem {
  id: AppView;
  label: string;
  icon: typeof LayoutDashboard;
  desc: string;
  color: string;
}

/** Shared navigation — available to all roles. */
const SHARED_NAV: NavItem[] = [
  { id: "studio", label: "Simulation Studio", icon: FlaskConical, desc: "Run CV simulations", color: "#06B6D4" },
  { id: "ai", label: "AI Analysis", icon: Sparkles, desc: "Mechanism ID & extraction", color: "#8B5CF6" },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, desc: "Overview & recent runs", color: "#10B981" },
  { id: "benchmark", label: "Catalyst Benchmark", icon: Trophy, desc: "Compare catalysts", color: "#F59E0B" },
];

/** Role-specific navigation. */
const ROLE_NAV: Record<UserRole, { section: string; items: NavItem[] }[]> = {
  student: [
    {
      section: "Learning",
      items: [
        { id: "tutorials", label: "Tutorials", icon: BookOpen, desc: "Interactive lessons", color: "#3B82F6" },
        { id: "explorer", label: "Parameter Explorer", icon: Sliders, desc: "Playground", color: "#06B6D4" },
        { id: "scan-overlay", label: "Scan Rate Overlay", icon: Layers, desc: "Randles-Ševčík test", color: "#06B6D4" },
        { id: "guided-fowa", label: "Guided FOWA", icon: Target, desc: "Extract k_cat step-by-step", color: "#8B5CF6" },
        { id: "quiz", label: "Mechanism Quiz", icon: HelpCircle, desc: "Test your knowledge", color: "#8B5CF6" },
        { id: "glossary", label: "Glossary", icon: BookMarked, desc: "Reference terms", color: "#3B82F6" },
        { id: "progress", label: "My Progress", icon: TrendingUp, desc: "Badges & stats", color: "#10B981" },
      ],
    },
  ],
  professor: [
    {
      section: "Teaching",
      items: [
        { id: "assignments", label: "Assignments", icon: ClipboardList, desc: "Create & manage", color: "#8B5CF6" },
        { id: "grading", label: "Grading", icon: CheckSquare, desc: "Review submissions", color: "#F59E0B" },
        { id: "lecture", label: "Lecture Mode", icon: Monitor, desc: "Present with annotations", color: "#06B6D4" },
      ],
    },
  ],
  researcher: [
    {
      section: "Research Tools",
      items: [
        { id: "batch", label: "Batch Processing", icon: Layers, desc: "Analyze multiple CVs", color: "#10B981" },
        { id: "fowa", label: "Multi-Scan FOWA", icon: Activity, desc: "k_cat consistency check", color: "#06B6D4" },
        { id: "comparison", label: "Catalyst Comparison", icon: GitCompare, desc: "Side-by-side report", color: "#F59E0B" },
        { id: "workspace", label: "Workspace", icon: Save, desc: "Save & reload sessions", color: "#10B981" },
        { id: "export", label: "Publication Export", icon: Download, desc: "Figures & reports", color: "#8B5CF6" },
      ],
    },
  ],
};

const ROLE_LABELS: Record<UserRole, { label: string; icon: typeof GraduationCap; color: string }> = {
  student: { label: "Student", icon: GraduationCap, color: "#3B82F6" },
  professor: { label: "Professor", icon: Presentation, color: "#8B5CF6" },
  researcher: { label: "Researcher", icon: Microscope, color: "#10B981" },
};

export function AppShell() {
  const view = useElectrosimStore((s) => s.view);
  const setView = useElectrosimStore((s) => s.setView);
  const role = useElectrosimStore((s) => s.role);
  const clearRole = useElectrosimStore((s) => s.clearRole);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiOnline, setApiOnline] = useState(true);
  const [dbOnline, setDbOnline] = useState(true);

  useEffect(() => {
    if (view === "landing" || view === "role-select") {
      if (!role) setView("role-select");
      else setView("studio");
    }
  }, [view, setView, role]);

  // Poll backend + DB health every 10 seconds
  useEffect(() => {
    const check = async () => {
      try {
        const r = await fetch("/api/health", { signal: AbortSignal.timeout(3000) });
        const data = await r.json();
        setApiOnline(data?.backend?.status === "ok");
        setDbOnline(r.ok);
      } catch {
        setApiOnline(false);
        setDbOnline(false);
      }
    };
    check();
    const interval = setInterval(check, 10000);
    return () => clearInterval(interval);
  }, []);

  const activeView: AppView = view === "landing" || view === "role-select" ? "studio" : view;
  const currentRole = role || "researcher"; // fallback
  const roleNav = ROLE_NAV[currentRole] || [];
  const roleInfo = ROLE_LABELS[currentRole];
  const RoleIcon = roleInfo.icon;

  // Combine shared + role-specific nav
  const allNavItems: { section: string; items: NavItem[] }[] = [
    { section: "Core", items: SHARED_NAV },
    ...roleNav,
  ];

  // Render the active view
  const renderView = () => {
    switch (activeView) {
      case "studio": return <SimulationStudio />;
      case "ai": return <AiAnalysis />;
      case "dashboard": return <DashboardHome />;
      case "benchmark": return <CatalystBenchmark />;
      // Student views
      case "tutorials": return <Tutorials />;
      case "explorer": return <ParameterExplorer />;
      case "quiz": return <Quiz />;
      case "scan-overlay": return <ScanRateOverlay />;
      case "guided-fowa": return <GuidedFowa />;
      case "glossary": return <Glossary />;
      case "progress": return <StudentProgress />;
      // Professor views
      case "assignments": return <Assignments />;
      case "grading": return <Grading />;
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
    <div className="dark-bg min-h-screen flex">
      <div aria-hidden className="pointer-events-none fixed inset-0 dot-grid opacity-20 z-0" />

      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-[#1F2937] bg-[#0A0E1A]/80 backdrop-blur-xl relative z-10">
        <div className="h-16 flex items-center px-5 border-b border-[#1F2937]">
          <Logo theme="dark" size={32} />
        </div>

        {/* Role badge */}
        <div className="mx-3 mt-3 rounded-lg border border-[#1F2937] bg-[#0F1421] px-3 py-2.5">
          <div className="flex items-center gap-2">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: `${roleInfo.color}15` }}
            >
              <RoleIcon className="h-4 w-4" style={{ color: roleInfo.color }} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] text-[#525252] uppercase tracking-wide">Role</div>
              <div className="text-[13px] font-semibold text-[#E5E5E5]">{roleInfo.label}</div>
            </div>
            <button
              onClick={clearRole}
              className="text-[#525252] hover:text-[#22D3EE] transition-colors"
              title="Switch role"
            >
              <Repeat className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          onClick={() => setView("role-select")}
          className="mx-3 mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-[#525252] hover:bg-[#0F1421] hover:text-[#22D3EE] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Switch role
        </button>

        <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto custom-scroll">
          {allNavItems.map((section) => (
            <div key={section.section}>
              <div className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#525252]">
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
                        "w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-all border-l-2",
                        active
                          ? "nav-active"
                          : "text-[#525252] border-transparent hover:bg-[#0F1421] hover:text-[#F0F6FC]"
                      )}
                      style={active ? { color: item.color, borderColor: item.color } : undefined}
                    >
                      <Icon className="h-[18px] w-[18px] mt-0.5 shrink-0" style={active ? { color: item.color } : undefined} />
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-semibold leading-tight">{item.label}</span>
                        <span className="block text-[11px] leading-tight mt-0.5 text-[#737373]">{item.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[#1F2937]">
          <a
            href="https://github.com/shreshthsinghal/ElectroSim"
            target="_blank"
            rel="noopener noreferrer"
            className="glass flex items-center gap-2 rounded-lg px-3 py-2 text-[12.5px] font-medium text-[#525252] hover:border-[#22D3EE]/40 hover:text-[#22D3EE] transition-colors"
          >
            <Github className="h-4 w-4" />
            <span className="flex items-center gap-1">
              <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" /> Star on GitHub
            </span>
          </a>
          <div className="mt-2 space-y-1">
            <div className="flex items-center gap-2 text-[10.5px]">
              <span className={cn("h-1.5 w-1.5 rounded-full", apiOnline ? "bg-[#10B981] animate-pulse" : "bg-[#EF4444]")} />
              <span style={{ color: apiOnline ? "#10B981" : "#EF4444" }}>Python API: {apiOnline ? "Online" : "Offline"}</span>
            </div>
            <div className="flex items-center gap-2 text-[10.5px]">
              <span className={cn("h-1.5 w-1.5 rounded-full", dbOnline ? "bg-[#10B981]" : "bg-[#EF4444]")} />
              <span style={{ color: dbOnline ? "#737373" : "#EF4444" }}>Database: {dbOnline ? "Connected" : "Disconnected"}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile sidebar */}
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
              className="w-72 h-full border-r flex flex-col bg-[#0A0E1A] border-[#1F2937]"
            >
              <div className="h-16 flex items-center justify-between px-5 border-b border-[#1F2937]">
                <Logo theme="dark" size={30} />
                <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-[#0F1421]" aria-label="Close menu">
                  <X className="h-5 w-5 text-[#525252]" />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
                {allNavItems.map((section) => (
                  <div key={section.section}>
                    <div className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#525252]">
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
                            className={cn("w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors", active ? "nav-active" : "text-[#525252] hover:bg-[#0F1421]")}
                            style={active ? { color: item.color } : undefined}
                          >
                            <Icon className="h-[18px] w-[18px]" style={active ? { color: item.color } : undefined} />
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

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className="md:hidden h-14 flex items-center justify-between px-4 border-b border-[#1F2937] bg-[#0A0E1A]/80 backdrop-blur-xl">
          <button onClick={() => setMobileOpen(true)} className="p-2 rounded-lg hover:bg-[#0F1421]" aria-label="Open menu">
            <Menu className="h-5 w-5 text-[#F0F6FC]" />
          </button>
          <Logo theme="dark" size={28} />
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#10B981]">
            <span className={cn("h-1.5 w-1.5 rounded-full", apiOnline ? "bg-[#10B981] animate-pulse" : "bg-[#EF4444]")} /> {apiOnline ? "LIVE" : "OFFLINE"}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto custom-scroll">
          <AnimatePresence mode="wait">
            <motion.div key={activeView} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
              {renderView()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
