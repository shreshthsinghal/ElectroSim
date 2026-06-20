import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Sim activity: last 7 days (mock grouped by day from activity logs)
    const logs = await db.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
    const dayMap: Record<string, number> = {};
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const key = d.toLocaleDateString("en-US", { weekday: "short" });
      dayMap[key] = 0;
    }
    for (const log of logs) {
      const key = log.createdAt.toLocaleDateString("en-US", { weekday: "short" });
      if (key in dayMap) dayMap[key]++;
    }
    const simActivity = Object.entries(dayMap).map(([name, simulations]) => ({ name, simulations }));

    // Catalyst performance
    const cats = await db.catalyst.findMany({ where: { isActive: true } });
    const catalystPerf = cats.map((c) => ({ name: c.name, tof: c.tof }));

    return NextResponse.json({ simActivity, catalystPerf });
  } catch {
    return NextResponse.json({ simActivity: [], catalystPerf: [] });
  }
}
