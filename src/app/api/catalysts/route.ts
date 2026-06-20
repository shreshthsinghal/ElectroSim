import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalysts = await db.catalyst.findMany({
      where: { isActive: true },
      orderBy: { tier: "asc" },
    });
    return NextResponse.json(catalysts);
  } catch {
    return NextResponse.json([]);
  }
}
