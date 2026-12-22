"use client";

import type {
  SimulationRequest,
  SimulationResponse,
  ExtractResponse,
} from "@/lib/electrosim-types";

/**
 * ElectroSim API client.
 *
 * Calls the Python FastAPI backend through Next.js API proxy routes
 * (/api/simulate, /api/extract). The proxy server-side fetches uvicorn on
 * port 8000. This works in both dev (localhost:3000) and gateway (port 81)
 * because the browser always calls /api/* on its own origin.
 */

export async function runSimulation(
  req: SimulationRequest
): Promise<SimulationResponse> {
  const resp = await fetch(`/api/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scanRate: req.scanRate,
      kcat: req.kcat,
      alpha: req.alpha,
      solver: req.solver,
      nPoints: req.nPoints ?? 200,
    }),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Simulation failed (${resp.status}): ${text.slice(0, 200)}`);
  }
  return (await resp.json()) as SimulationResponse;
}

export async function extractParameters(
  data: { potential: number; current: number }[],
  scanRate = 100,
  extraScans: { data: { potential: number; current: number }[]; label?: string }[] = [],
  label?: string
): Promise<ExtractResponse> {
  const resp = await fetch(`/api/extract`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data, scanRate, label, extraScans }),
  });
  if (!resp.ok) {
    const body = await resp.json().catch(() => null);
    throw new Error(body?.error || "We couldn't analyse this file right now - please try again.");
  }
  return (await resp.json()) as ExtractResponse;
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const resp = await fetch(`/api/health`, { cache: "no-store" });
    return resp.ok;
  } catch {
    return false;
  }
}
