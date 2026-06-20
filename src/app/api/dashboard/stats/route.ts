import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [simCount, catCount, reportCount] = await Promise.all([
      db.simulation.count(),
      db.catalyst.count({ where: { isActive: true } }),
      db.activityLog.count(),
    ]);
    return NextResponse.json({
      simulations: simCount,
      catalysts: catCount,
      reports: reportCount,
      papers: 24,
    });
  } catch {
    return NextResponse.json({
      simulations: 0,
      catalysts: 0,
      reports: 0,
      papers: 24,
    });
  }
}
