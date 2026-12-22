"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { SimulationRequest, SimulationResponse, SolverId } from "@/lib/electrosim-types";

/** User role - determines which features are visible. */
export type UserRole = "student" | "professor" | "researcher";

/** Top-level view. "landing" = marketing page, "role-select" = role picker. */
export type AppView =
  | "landing"
  | "role-select"
  | "studio"
  | "dashboard"
  | "ai"
  | "benchmark"
  | "comparison"
  | "catalyst"
  // Student-specific
  | "tutorials"
  | "quiz"
  | "explorer"
  | "progress"
  | "scan-overlay"
  | "guided-fowa"
  | "glossary"
  // Professor-specific
  | "assignments"
  | "grading"
  | "lecture"
  // Researcher-specific
  | "batch"
  | "fowa"
  | "export"
  | "workspace";

interface AppState {
  /** Which top-level view is currently shown. */
  view: AppView;
  setView: (v: AppView) => void;

  /** Selected user role (persisted in localStorage). */
  role: UserRole | null;
  setRole: (r: UserRole) => void;
  clearRole: () => void;

  /** Last-run simulation inputs (so the studio can restore state). */
  simRequest: SimulationRequest;
  setSimRequest: (patch: Partial<SimulationRequest>) => void;

  /** Last-run simulation result. */
  simResult: SimulationResponse | null;
  setSimResult: (r: SimulationResponse | null) => void;

  /** Whether a simulation is in flight. */
  simLoading: boolean;
  setSimLoading: (b: boolean) => void;

  /** Last simulation error (string) or null. */
  simError: string | null;
  setSimError: (e: string | null) => void;
}

const DEFAULT_SOLVER: SolverId = "bdf";

export const useElectrosimStore = create<AppState>()(
  persist(
    (set) => ({
      view: "landing",
      setView: (v) => set({ view: v }),

      role: null,
      setRole: (r) => set({ role: r, view: "studio" }),
      clearRole: () => set({ role: null, view: "role-select" }),

      simRequest: {
        scanRate: 100,
        kcat: 50,
        alpha: 0.5,
        solver: DEFAULT_SOLVER,
        nPoints: 200,
      },
      setSimRequest: (patch) =>
        set((s) => ({ simRequest: { ...s.simRequest, ...patch } })),

      simResult: null,
      setSimResult: (r) => set({ simResult: r }),

      simLoading: false,
      setSimLoading: (b) => set({ simLoading: b }),

      simError: null,
      setSimError: (e) => set({ simError: e }),
    }),
    {
      name: "electrosim-store",
      // Only persist the role (not the view or sim state)
      partialize: (state) => ({ role: state.role }),
    }
  )
);
