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

const NAV: { id: AppView; label: string; icon: typeof LayoutDashboard; desc: string }[] = [
  { id: "studio", label: "Simulation Studio", icon: FlaskConical, desc: "Run CV simulations" },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, desc: "Overview & recent runs" },
  { id: "ai", label: "AI Analysis", icon: Sparkles, desc: "Mechanism ID & extraction" },
  { id: "benchmark", label: "Catalyst Benchmark", icon: Trophy, desc: "Compare catalysts" },
];

export function AppShell() {
  const view = useElectrosimStore((s) => s.view);
  const setView = useElectrosimStore((s) => s.setView);
  const [mobileOpen, setMobileOpen] = useState(false);

  // If somehow view is "landing", bounce to studio.
  useEffect(() => {
    if (view === "landing") setView("studio");
  }, [view, setView]);

  const activeView: AppView = view === "landing" ? "studio" : view;

  return (
    <div className="min-h-screen flex bg-[#F7F9FC]">
      {/* ── Sidebar (desktop) ─────────────────────────────────────────────── */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-[#E2E8F0] bg-white">
        <div className="h-16 flex items-center px-5 border-b border-[#E2E8F0]">
          <Logo theme="light" size={32} />
        </div>

        <button
          onClick={() => setView("landing")}
          className="mx-3 mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-[#475569] hover:bg-[#EEF2F7] hover:text-[#0F172A] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to landing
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
                    ? "bg-[#EFF8FA] text-[#0891A8] border-[#0891A8]"
                    : "text-[#475569] border-transparent hover:bg-[#EEF2F7] hover:text-[#0F172A]"
                )}
              >
                <Icon className="h-[18px] w-[18px] mt-0.5 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold leading-tight">
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-[#94A3B8] leading-tight mt-0.5">
                    {item.desc}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E2E8F0]">
          <a
            href="https://github.com/shreshthsinghal/ElectroSim"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[12.5px] font-medium text-[#475569] hover:border-[#0891A8]/40 hover:text-[#0891A8] transition-colors"
          >
            <Github className="h-4 w-4" />
            <span className="flex items-center gap-1">
              <Star className="h-3 w-3 fill-[#C2780A] text-[#C2780A]" />
              Star on GitHub
            </span>
          </a>
          <p className="mt-2 px-1 text-[10.5px] text-[#94A3B8] leading-relaxed">
            ElectroSim v2.4 · MIT licensed · open science
          </p>
        </div>
      </aside>

      {/* ── Mobile sidebar ────────────────────────────────────────────────── */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="md:hidden fixed inset-0 z-50 bg-black/30"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
              className="w-72 h-full bg-white border-r border-[#E2E8F0] flex flex-col"
            >
              <div className="h-16 flex items-center justify-between px-5 border-b border-[#E2E8F0]">
                <Logo theme="light" size={30} />
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-[#EEF2F7]"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5 text-[#475569]" />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1">
                <button
                  onClick={() => {
                    setView("landing");
                    setMobileOpen(false);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-3 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-[#EEF2F7] mb-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to landing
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
                      className={cn(
                        "w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                        active
                          ? "bg-[#EFF8FA] text-[#0891A8] font-semibold"
                          : "text-[#475569] hover:bg-[#EEF2F7]"
                      )}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Main content ──────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile top bar */}
        <header className="md:hidden h-14 flex items-center justify-between px-4 border-b border-[#E2E8F0] bg-white">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg hover:bg-[#EEF2F7]"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5 text-[#0F172A]" />
          </button>
          <Logo theme="light" size={28} />
          <div className="w-9" />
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
