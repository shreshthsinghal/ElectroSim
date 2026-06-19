import { NextRequest, NextResponse } from "next/server";
import { getBackendUrl } from "@/lib/backend-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Proxy to the Python backend /extract endpoint. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const resp = await fetch(`${getBackendUrl()}/extract`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      return NextResponse.json({ error: `Backend ${resp.status}: ${text || resp.statusText}` }, { status: resp.status });
    }
    const data = await resp.json();
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Extract proxy failed: ${msg}` }, { status: 502 });
  }
}
