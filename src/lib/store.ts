"use client";

import { create } from "zustand";
import type { SimulationRequest, SimulationResponse, SolverId } from "@/lib/electrosim-types";

export type AppView = "landing" | "studio" | "dashboard" | "ai" | "benchmark";

interface AppState {
  /** Which top-level view is currently shown. Landing is the marketing page. */
  view: AppView;
  setView: (v: AppView) => void;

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

export const useElectrosimStore = create<AppState>((set) => ({
  view: "landing",
  setView: (v) => set({ view: v }),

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
}));
