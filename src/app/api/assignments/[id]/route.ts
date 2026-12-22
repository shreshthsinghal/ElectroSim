import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ASSIGNMENTS_ENABLED } from "@/lib/features";
import { assignmentsDisabled } from "@/lib/feature-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/assignments/[id] - fetch a single assignment with submission count */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!ASSIGNMENTS_ENABLED) return assignmentsDisabled();
    const { id } = await params;
    const assignment = await db.assignment.findUnique({
      where: { id },
      include: { _count: { select: { submissions: true } } },
    });
    if (!assignment) {
      return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
    }
    return NextResponse.json({ assignment });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to fetch assignment: ${msg}` }, { status: 500 });
  }
}

/** PATCH /api/assignments/[id] - update an assignment (e.g. publish toggle, edit fields) */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!ASSIGNMENTS_ENABLED) return assignmentsDisabled();
    const { id } = await params;
    const body = await req.json();

    // Only allow known fields to be updated
    const data: Record<string, unknown> = {};
    if (typeof body.title === "string") data.title = body.title;
    if (typeof body.description === "string") data.description = body.description;
    if (typeof body.expectedMechanism === "string") data.expectedMechanism = body.expectedMechanism;
    if (typeof body.published === "boolean") data.published = body.published;
    if (body.cvData !== undefined) data.cvData = JSON.stringify(body.cvData);
    if (body.expectedParams !== undefined) data.expectedParams = JSON.stringify(body.expectedParams);
    if (body.dueDate !== undefined) {
      data.dueDate = body.dueDate ? new Date(body.dueDate) : null;
    }

    const assignment = await db.assignment.update({ where: { id }, data });
    return NextResponse.json({ assignment });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to update assignment: ${msg}` }, { status: 500 });
  }
}

/** DELETE /api/assignments/[id] - delete an assignment (cascades to submissions) */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!ASSIGNMENTS_ENABLED) return assignmentsDisabled();
    const { id } = await params;
    // Manually cascade-delete submissions (Prisma schema doesn't have onDelete: Cascade)
    await db.submission.deleteMany({ where: { assignmentId: id } });
    await db.assignment.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to delete assignment: ${msg}` }, { status: 500 });
  }
}
