import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ASSIGNMENTS_ENABLED } from "@/lib/features";
import { assignmentsDisabled } from "@/lib/feature-guard";
import { ensureUser } from "@/lib/ensure-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/assignments/[id]/submissions — list all submissions for an assignment */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!ASSIGNMENTS_ENABLED) return assignmentsDisabled();
    const { id } = await params;
    const submissions = await db.submission.findMany({
      where: { assignmentId: id },
      orderBy: { submittedAt: "desc" },
    });

    return NextResponse.json({ submissions });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to fetch submissions: ${msg}` }, { status: 500 });
  }
}

/** POST /api/assignments/[id]/submissions — submit a student's analysis */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!ASSIGNMENTS_ENABLED) return assignmentsDisabled();
    const { id } = await params;
    const body = await req.json();

    // Auto-grade: compare detected mechanism with expected mechanism
    const assignment = await db.assignment.findUnique({ where: { id } });
    if (!assignment) {
      return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
    }

    const detected = body.detectedMechanism || "";
    const expected = assignment.expectedMechanism || "";
    const isCorrect = detected.toLowerCase() === expected.toLowerCase();
    const grade = isCorrect ? 100 : 0;

    const feedback = isCorrect
      ? `Correct! The mechanism is ${expected}.`
      : `Incorrect. The expected mechanism is ${expected}, but you identified ${detected}.`;

    const studentId: string = body.studentId || "anonymous-student";
    await ensureUser(studentId, "student");

    const submission = await db.submission.create({
      data: {
        assignmentId: id,
        studentId,
        detectedMechanism: detected,
        extractedParams: JSON.stringify(body.extractedParams || {}),
        notes: body.notes || null,
        grade,
        feedback,
      },
    });

    return NextResponse.json({ submission }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to submit: ${msg}` }, { status: 500 });
  }
}
