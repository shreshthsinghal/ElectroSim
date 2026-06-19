import { NextResponse } from "next/server";
import { getBackendUrl } from "@/lib/backend-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const resp = await fetch(`${getBackendUrl()}/health`, { cache: "no-store" });
    if (!resp.ok) return NextResponse.json({ status: "degraded" }, { status: 503 });
    const data = await resp.json();
    return NextResponse.json({ status: "ok", backend: data });
  } catch {
    return NextResponse.json({ status: "offline" }, { status: 503 });
  }
}
