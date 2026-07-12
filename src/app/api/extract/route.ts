import { NextRequest, NextResponse } from "next/server";
import { backendFetch } from "@/lib/backend-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Proxy to the Python backend /extract endpoint (auto-restarts backend if down). */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const resp = await backendFetch("/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // @ts-expect-error - Next.js fetch supports this
      cache: "no-store",
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      return NextResponse.json({ error: `Backend ${resp.status}: ${text || resp.statusText}` }, { status: resp.status });
    }
    const data = await resp.json();
    // No-cache headers so the browser never serves a stale analysis result
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        "Pragma": "no-cache",
        "Expires": "0",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Extract proxy failed: ${msg}` }, { status: 502 });
  }
}
