import { NextResponse } from "next/server";
import { ensureBackend } from "@/lib/backend-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureBackend();
    return NextResponse.json({ status: "ok" });
  } catch {
    return NextResponse.json({ status: "offline" }, { status: 503 });
  }
}
