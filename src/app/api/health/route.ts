import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PY_PORT = "8000";

export async function GET() {
  try {
    const resp = await fetch(`http://localhost:${PY_PORT}/health`, { cache: "no-store" });
    if (!resp.ok) return NextResponse.json({ status: "degraded" }, { status: 503 });
    const data = await resp.json();
    return NextResponse.json({ status: "ok", backend: data });
  } catch {
    return NextResponse.json({ status: "offline" }, { status: 503 });
  }
}
