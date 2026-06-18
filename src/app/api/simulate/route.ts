import { NextRequest, NextResponse } from "next/server";
import type { SimulationRequest } from "@/lib/electrosim-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Proxy to the Python backend /simulate endpoint (uvicorn on port 8000).
 * Works in both dev (browser → localhost:3000/api/simulate → uvicorn:8000)
 * and gateway (browser → gateway:81 → :3000/api/simulate → uvicorn:8000).
 */
const PY_PORT = "8000";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as SimulationRequest;
    const resp = await fetch(`http://localhost:${PY_PORT}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scanRate: body.scanRate,
        kcat: body.kcat,
        alpha: body.alpha,
        solver: body.solver,
        nPoints: body.nPoints ?? 200,
      }),
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      return NextResponse.json({ error: `Backend ${resp.status}: ${text || resp.statusText}` }, { status: resp.status });
    }
    const data = await resp.json();
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Simulation proxy failed: ${msg}` }, { status: 502 });
  }
}
