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
  Activity,
} from "lucide-react";
import { useElectrosimStore, type AppView } from "@/lib/store";
import { Logo } from "./logo";
import { SimulationStudio } from "./simulation-studio";
import { DashboardHome } from "./dashboard-home";
import { AiAnalysis } from "./ai-analysis";
import { CatalystBenchmark } from "./catalyst-benchmark";
import { cn } from "@/lib/utils";

const NAV: { id: AppView; label: string; icon: typeof LayoutDashboard; desc: string; color: string }[] = [
  { id: "studio", label: "Simulation Studio", icon: FlaskConical, desc: "Run CV simulations", color: "#00F5C4" },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, desc: "Overview & recent runs", color: "#4ADE80" },
  { id: "ai", label: "AI Analysis", icon: Sparkles, desc: "Mechanism ID & extraction", color: "#818CF8" },
  { id: "benchmark", label: "Catalyst Benchmark", icon: Trophy, desc: "Compare catalysts", color: "#FBD24D" },
];

export function AppShell() {
  const view = useElectrosimStore((s) => s.view);
  const setView = useElectrosimStore((s) => s.setView);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => { if (view === "landing") setView("studio"); }, [view, setView]);
  const activeView: AppView = view === "landing" ? "studio" : view;

  return (
    <div className="min-h-screen flex bg-cosmos">
      <div aria-hidden className="pointer-events-none fixed inset-0 grid-science opacity-20 z-0" />

      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-[#1F2937] bg-[#0A0E1A]/80 backdrop-blur-xl relative z-10">
        <div className="h-16 flex items-center px-5 border-b border-[#1F2937]">
          <Logo theme="dark" size={32} />
        </div>
        <button onClick={() => setView("landing")} className="mx-3 mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-[#94A3B8] hover:bg-[#0F1421] hover:text-[#22D3EE] transition-colors">
          <ArrowLeft className="h-4 w-4" />Back to landing
        </button>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button key={item.id} onClick={() => setView(item.id)} className={cn("w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-all border-l-2", active ? "nav-active" : "text-[#94A3B8] border-transparent hover:bg-[#0F1421] hover:text-[#F0F6FC]")} style={active ? { color: item.color, borderColor: item.color, boxShadow: `inset 0 0 20px ${item.color}15` } : undefined}>
                <Icon className="h-[18px] w-[18px] mt-0.5 shrink-0" style={active ? { color: item.color, filter: `drop-shadow(0 0 4px ${item.color})` } : undefined} />
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold leading-tight">{item.label}</span>
                  <span className="block text-[11px] text-[#64748B] leading-tight mt-0.5">{item.desc}</span>
                </span>
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-[#1F2937]">
          <a href="https://github.com/shreshthsinghal/ElectroSim" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg glass px-3 py-2 text-[12.5px] font-medium text-[#94A3B8] hover:border-[#22D3EE]/40 hover:text-[#22D3EE] transition-colors">
            <Github className="h-4 w-4" />
            <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-[#FBBF24] text-[#FBBF24]" />Star on GitHub</span>
          </a>
          <div className="mt-2 flex items-center gap-1.5 px-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00FF94] animate-glow-pulse" style={{ color: "#00FF94" }} />
            <span className="text-[10.5px] text-[#64748B] readout">ElectroSim v2.4 · online</span>
          </div>
        </div>
      </aside>

      {/* Mobile sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)}>
            <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: "spring", stiffness: 380, damping: 36 }} onClick={(e) => e.stopPropagation()} className="w-72 h-full bg-[#0A0E1A] border-r border-[#1F2937] flex flex-col">
              <div className="h-16 flex items-center justify-between px-5 border-b border-[#1F2937]">
                <Logo theme="dark" size={30} />
                <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg hover:bg-[#0F1421]" aria-label="Close menu"><X className="h-5 w-5 text-[#94A3B8]" /></button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1">
                <button onClick={() => { setView("landing"); setMobileOpen(false); }} className="w-full flex items-center gap-2 rounded-lg px-3 py-2.5 text-[13px] font-medium text-[#94A3B8] hover:bg-[#0F1421] mb-2"><ArrowLeft className="h-4 w-4" />Back to landing</button>
                {NAV.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button key={item.id} onClick={() => { setView(item.id); setMobileOpen(false); }} className={cn("w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors", active ? "nav-active" : "text-[#94A3B8] hover:bg-[#0F1421]")} style={active ? { color: item.color } : undefined}>
                      <Icon className="h-[18px] w-[18px]" style={active ? { color: item.color } : undefined} />{item.label}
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
        <header className="md:hidden h-14 flex items-center justify-between px-4 border-b border-[#1F2937] bg-[#0A0E1A]/80 backdrop-blur-xl">
          <button onClick={() => setMobileOpen(true)} className="p-2 rounded-lg hover:bg-[#0F1421]" aria-label="Open menu"><Menu className="h-5 w-5 text-[#F0F6FC]" /></button>
          <Logo theme="dark" size={28} />
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#00FF94]"><span className="h-1.5 w-1.5 rounded-full bg-[#00FF94] animate-glow-pulse" style={{ color: "#00FF94" }} />LIVE</div>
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
