import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * Workspace API (Phase 4.9)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Persistent session storage for researchers. Uses the existing SavedAnalysis
 * Prisma model — the `name` field carries the session name, and `cvData`
 * carries a JSON-stringified payload that may include CV data, simulation
 * parameters, and analysis results. The remaining JSON columns (peaks,
 * mechanisms, parameters, confidence) are kept for backward compatibility
 * with the Batch Processor / Extract endpoint but are unused here.
 *
 *   GET  /api/workspace?userId=xxx  — list a user's saved sessions
 *   POST /api/workspace             — save a new session
 * ════════════════════════════════════════════════════════════════════════════
 */

interface SaveSessionBody {
  userId: string;
  name: string;
  /** Free-form session type label (e.g. "simulation", "extraction", "fowa"). */
  sessionType?: string;
  /** Payload — JSON-serializable object containing CV / params / results. */
  payload?: Record<string, unknown>;
}

/** GET /api/workspace?userId=xxx — list saved sessions for a user. */
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const userId = url.searchParams.get("userId") || "default-researcher";

    const sessions = await db.savedAnalysis.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        userId: true,
        cvData: true,
        peaks: true,
        mechanisms: true,
        parameters: true,
        confidence: true,
        createdAt: true,
      },
    });

    // Decode the cvData JSON payload for each session to expose sessionType +
    // summary stats to the client without forcing it to parse the full blob.
    const decoded = sessions.map((s) => {
      let payload: any = null;
      let sessionType = "simulation";
      let summary: Record<string, unknown> = {};
      try {
        payload = JSON.parse(s.cvData || "{}");
        sessionType = payload?.sessionType || payload?.type || "simulation";
        summary = payload?.summary || {};
      } catch {
        // ignore parse errors — older records may not be valid JSON
      }
      return {
        id: s.id,
        name: s.name,
        userId: s.userId,
        sessionType,
        summary,
        createdAt: s.createdAt,
      };
    });

    return NextResponse.json({ sessions: decoded });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to list sessions: ${msg}` }, { status: 500 });
  }
}

/** POST /api/workspace — save a new session. */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as SaveSessionBody;

    if (!body.name || typeof body.name !== "string") {
      return NextResponse.json({ error: "Missing required field: name" }, { status: 400 });
    }

    const userId = body.userId || "default-researcher";
    const sessionType = body.sessionType || "simulation";
    const payload = body.payload || {};

    // Pack the payload into the cvData column (JSON-stringified).
    // Include sessionType + a summary for fast listing without full decode.
    const summary: Record<string, unknown> = {};
    if (payload.cvData && Array.isArray(payload.cvData)) {
      summary.cvPoints = (payload.cvData as unknown[]).length;
    }
    if (payload.simRequest) {
      summary.scanRate = (payload.simRequest as any).scanRate;
      summary.kcat = (payload.simRequest as any).kcat;
      summary.solver = (payload.simRequest as any).solver;
    }
    if (payload.analysisResults) {
      summary.mechanism = (payload.analysisResults as any)?.mechanisms?.[0]?.type;
    }

    const cvDataJson = JSON.stringify({ sessionType, summary, ...payload });

    // Ensure the user exists (the SavedAnalysis.userId column has a FK
    // constraint → User.id). We upsert so repeated saves don't fail.
    await db.user.upsert({
      where: { id: userId },
      update: {},
      create: {
        id: userId,
        email: `${userId}@electrosim.local`,
        name: userId,
        role: "researcher",
      },
    });

    const session = await db.savedAnalysis.create({
      data: {
        userId,
        name: body.name.slice(0, 200), // cap name length
        cvData: cvDataJson,
        // Leave the legacy JSON columns as empty arrays — they're unused by the
        // workspace feature but required NOT NULL by the schema.
        peaks: "[]",
        mechanisms: "[]",
        parameters: "[]",
        confidence: "{}",
      },
    });

    return NextResponse.json(
      {
        session: {
          id: session.id,
          name: session.name,
          userId: session.userId,
          sessionType,
          summary,
          createdAt: session.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to save session: ${msg}` }, { status: 500 });
  }
}
