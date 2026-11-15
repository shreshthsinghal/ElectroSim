import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const logs = await db.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    return NextResponse.json(logs);
  } catch {
    return NextResponse.json([]);
  }
}

/** Record an exported figure/report so the dashboard can count it. */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { name?: unknown };
    const name = typeof body.name === "string" ? body.name.slice(0, 120) : "Export";
    const log = await db.activityLog.create({ data: { name: `Report · ${name}` } });
    return NextResponse.json(log, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not record activity" }, { status: 500 });
  }
}
