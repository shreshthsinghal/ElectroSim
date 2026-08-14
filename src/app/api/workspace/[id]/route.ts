import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * Workspace API (Phase 4.9) — single-session handlers
 * ════════════════════════════════════════════════════════════════════════════
 *
 *   GET    /api/workspace/[id]  — fetch a single session (full payload)
 *   DELETE /api/workspace/[id]  — delete a session
 * ════════════════════════════════════════════════════════════════════════════
 */

/** GET /api/workspace/[id] — fetch a single session with the full payload decoded. */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await db.savedAnalysis.findUnique({ where: { id } });
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    let payload: Record<string, unknown> = {};
    let sessionType = "simulation";
    let summary: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(session.cvData || "{}");
      payload = parsed;
      sessionType = parsed?.sessionType || parsed?.type || "simulation";
      summary = parsed?.summary || {};
    } catch {
      // legacy record — payload stays empty
    }

    return NextResponse.json({
      session: {
        id: session.id,
        name: session.name,
        userId: session.userId,
        sessionType,
        summary,
        payload,
        createdAt: session.createdAt,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to fetch session: ${msg}` }, { status: 500 });
  }
}

/** DELETE /api/workspace/[id] — delete a session. */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    // findUnique first so we can return a 404 if missing
    const existing = await db.savedAnalysis.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    await db.savedAnalysis.delete({ where: { id } });
    return NextResponse.json({ success: true, id });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to delete session: ${msg}` }, { status: 500 });
  }
}
