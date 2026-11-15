import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [simCount, catCount, reportCount, sessionCount] = await Promise.all([
      db.activityLog.count({ where: { name: { startsWith: "Simulation" } } }),
      db.catalyst.count({ where: { isActive: true } }),
      db.activityLog.count({ where: { NOT: { name: { startsWith: "Simulation" } } } }),
      db.savedAnalysis.count(),
    ]);
    return NextResponse.json({
      simulations: simCount,
      catalysts: catCount,
      reports: reportCount,
      sessions: sessionCount,
    });
  } catch {
    return NextResponse.json({
      simulations: 0,
      catalysts: 0,
      reports: 0,
      sessions: 0,
    });
  }
}
