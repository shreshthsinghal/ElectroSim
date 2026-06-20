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
} from "lucide-react";
import { useElectrosimStore, type AppView } from "@/lib/store";
import { Logo } from "./logo";
import { SimulationStudio } from "./simulation-studio";
import { DashboardHome } from "./dashboard-home";
import { AiAnalysis } from "./ai-analysis";
import { CatalystBenchmark } from "./catalyst-benchmark";
import { cn } from "@/lib/utils";

const NAV: { id: AppView; label: string; icon: typeof LayoutDashboard; desc: string; color: string }[] = [
  { id: "studio", label: "Simulation Studio", icon: FlaskConical, desc: "Run CV simulations", color: "#06B6D4" },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, desc: "Overview & recent runs", color: "#10B981" },
  { id: "ai", label: "AI Analysis", icon: Sparkles, desc: "Mechanism ID & extraction", color: "#8B5CF6" },
  { id: "benchmark", label: "Catalyst Benchmark", icon: Trophy, desc: "Compare catalysts", color: "#F59E0B" },
];

export function AppShell() {
  const view = useElectrosimStore((s) => s.view);
  const setView = useElectrosimStore((s) => s.setView);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiOnline, setApiOnline] = useState(true);
  const [dbOnline, setDbOnline] = useState(true);

  useEffect(() => {
    if (view === "landing") setView("studio");
  }, [view, setView]);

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

  const activeView: AppView = view === "landing" ? "studio" : view;
  // All views get the light glassmorphic sidebar.
  const isLight = false;

  return (
    <div className={cn("min-h-screen flex", isLight ? "bg-[#0A0A0A]" : "dark-bg")}>
      {!isLight && <div aria-hidden className="pointer-events-none fixed inset-0 dot-grid opacity-20 z-0" />}
      {isLight && <div aria-hidden className="pointer-events-none fixed inset-0 studio-mesh-bg opacity-40 z-0" />}

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden md:flex w-64 shrink-0 flex-col border-r backdrop-blur-xl relative z-10",
          isLight ? "studio-sidebar-dark border-[#2A2A2A]/60" : "border-[#1F2937] bg-[#0A0E1A]/80"
        )}
      >
        <div className={cn("h-16 flex items-center px-5 border-b", isLight ? "border-[#2A2A2A]/60" : "border-[#1F2937]")}>
          <Logo theme={isLight ? "light" : "dark"} size={32} />
        </div>
        <button
          onClick={() => setView("landing")}
          className={cn(
            "mx-3 mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
            isLight ? "text-[#A3A3A3] hover:bg-[#262626] hover:text-[#06B6D4]" : "text-[#525252] hover:bg-[#0F1421] hover:text-[#22D3EE]"
          )}
        >
          <ArrowLeft className="h-4 w-4" /> Back to landing
        </button>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={cn(
                  "w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-all border-l-2",
                  active
                    ? isLight
                      ? "bg-[#06B6D4]/8 text-[#06B6D4] border-[#06B6D4]"
                      : "nav-active"
                    : isLight
                    ? "text-[#A3A3A3] border-transparent hover:bg-[#262626] hover:text-[#E5E5E5]"
                    : "text-[#525252] border-transparent hover:bg-[#0F1421] hover:text-[#F0F6FC]"
                )}
                style={active ? { color: item.color, borderColor: item.color } : undefined}
              >
                <Icon className="h-[18px] w-[18px] mt-0.5 shrink-0" style={active ? { color: item.color } : undefined} />
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold leading-tight">{item.label}</span>
                  <span className={cn("block text-[11px] leading-tight mt-0.5", isLight ? "text-[#525252]" : "text-[#737373]")}>{item.desc}</span>
                </span>
              </button>
            );
          })}
        </nav>
        <div className={cn("p-3 border-t", isLight ? "border-[#2A2A2A]/60" : "border-[#1F2937]")}>
          <a
            href="https://github.com/shreshthsinghal/ElectroSim"
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors",
              isLight ? "border border-[#2A2A2A] bg-[#161616] text-[#A3A3A3] hover:border-[#06B6D4]/40 hover:text-[#06B6D4]" : "glass text-[#525252] hover:border-[#22D3EE]/40 hover:text-[#22D3EE]"
            )}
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
              className={cn("w-72 h-full border-r flex flex-col", isLight ? "studio-sidebar-dark border-[#2A2A2A]/60" : "bg-[#0A0E1A] border-[#1F2937]")}
            >
              <div className={cn("h-16 flex items-center justify-between px-5 border-b", isLight ? "border-[#2A2A2A]/60" : "border-[#1F2937]")}>
                <Logo theme={isLight ? "light" : "dark"} size={30} />
                <button onClick={() => setMobileOpen(false)} className={cn("p-1.5 rounded-lg", isLight ? "hover:bg-[#262626]" : "hover:bg-[#0F1421]")} aria-label="Close menu">
                  <X className={cn("h-5 w-5", isLight ? "text-[#A3A3A3]" : "text-[#525252]")} />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1">
                <button
                  onClick={() => {
                    setView("landing");
                    setMobileOpen(false);
                  }}
                  className={cn("w-full flex items-center gap-2 rounded-lg px-3 py-2.5 text-[13px] font-medium mb-2", isLight ? "text-[#A3A3A3] hover:bg-[#262626]" : "text-[#525252] hover:bg-[#0F1421]")}
                >
                  <ArrowLeft className="h-4 w-4" /> Back to landing
                </button>
                {NAV.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setView(item.id);
                        setMobileOpen(false);
                      }}
                      className={cn("w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors", active ? (isLight ? "bg-[#06B6D4]/8" : "nav-active") : isLight ? "text-[#A3A3A3] hover:bg-[#262626]" : "text-[#525252] hover:bg-[#0F1421]")}
                      style={active ? { color: item.color } : undefined}
                    >
                      <Icon className="h-[18px] w-[18px]" style={active ? { color: item.color } : undefined} />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className={cn("md:hidden h-14 flex items-center justify-between px-4 border-b backdrop-blur-xl", isLight ? "border-[#2A2A2A]/60 bg-[#161616]/72" : "border-[#1F2937] bg-[#0A0E1A]/80")}>
          <button onClick={() => setMobileOpen(true)} className={cn("p-2 rounded-lg", isLight ? "hover:bg-[#262626]" : "hover:bg-[#0F1421]")} aria-label="Open menu">
            <Menu className={cn("h-5 w-5", isLight ? "text-[#E5E5E5]" : "text-[#F0F6FC]")} />
          </button>
          <Logo theme={isLight ? "light" : "dark"} size={28} />
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#10B981]">
            <span className={cn("h-1.5 w-1.5 rounded-full", apiOnline ? "bg-[#10B981] animate-pulse" : "bg-[#EF4444]")} /> {apiOnline ? "LIVE" : "OFFLINE"}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto custom-scroll">
          <AnimatePresence mode="wait">
            <motion.div key={activeView} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
              {activeView === "studio" && <SimulationStudio />}
              {activeView === "dashboard" && <DashboardHome />}
              {activeView === "ai" && <AiAnalysis />}
              {activeView === "benchmark" && <CatalystBenchmark />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
