import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ASSIGNMENTS_ENABLED } from "@/lib/features";
import { assignmentsDisabled } from "@/lib/feature-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/grading - get all submissions across all assignments for grading */
export async function GET(req: NextRequest) {
  if (!ASSIGNMENTS_ENABLED) return assignmentsDisabled();
  try {
    const url = new URL(req.url);
    const professorId = url.searchParams.get("professorId");

    const assignments = await db.assignment.findMany({
      where: professorId ? { professorId } : {},
      include: {
        submissions: {
          orderBy: { submittedAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Build a summary: total submissions, average grade, pass rate
    const allSubmissions = assignments.flatMap((a) =>
      a.submissions.map((s) => ({
        ...s,
        assignmentTitle: a.title,
        expectedMechanism: a.expectedMechanism,
      }))
    );

    const totalSubs = allSubmissions.length;
    const avgGrade = totalSubs > 0
      ? allSubmissions.reduce((s, sub) => s + (sub.grade || 0), 0) / totalSubs
      : 0;
    const passRate = totalSubs > 0
      ? (allSubmissions.filter((s) => (s.grade || 0) >= 50).length / totalSubs) * 100
      : 0;

    // Mechanism breakdown (which mechanisms students struggle with)
    const mechanismStats: Record<string, { correct: number; total: number }> = {};
    for (const sub of allSubmissions) {
      const mech = sub.expectedMechanism || "Unknown";
      if (!mechanismStats[mech]) mechanismStats[mech] = { correct: 0, total: 0 };
      mechanismStats[mech].total++;
      if ((sub.grade || 0) >= 50) mechanismStats[mech].correct++;
    }

    return NextResponse.json({
      assignments,
      summary: {
        totalAssignments: assignments.length,
        totalSubmissions: totalSubs,
        averageGrade: Math.round(avgGrade * 10) / 10,
        passRate: Math.round(passRate * 10) / 10,
        mechanismStats: Object.entries(mechanismStats).map(([mechanism, stats]) => ({
          mechanism,
          correct: stats.correct,
          total: stats.total,
          accuracy: stats.total > 0 ? Math.round((stats.correct / stats.total) * 1000) / 10 : 0,
        })),
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to fetch grading data: ${msg}` }, { status: 500 });
  }
}
