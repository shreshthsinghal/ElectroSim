import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/health
 *
 * Simulations run inside this app, so the only external dependency is the
 * Supabase database. A daily Vercel cron also calls this route, which keeps
 * the free Supabase project from being paused for inactivity.
 */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", database: "ok" });
  } catch (err) {
    console.error("[health] database check failed:", err);
    return NextResponse.json({ status: "degraded", database: "unreachable" }, { status: 503 });
  }
}
