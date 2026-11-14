import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureUser } from "@/lib/ensure-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/assignments — list all assignments */
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const professorId = url.searchParams.get("professorId");
    const publishedOnly = url.searchParams.get("published") === "true";

    const assignments = await db.assignment.findMany({
      where: {
        ...(professorId ? { professorId } : {}),
        ...(publishedOnly ? { published: true } : {}),
      },
      include: {
        _count: { select: { submissions: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ assignments });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to fetch assignments: ${msg}` }, { status: 500 });
  }
}

/** POST /api/assignments — create a new assignment */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body.title || typeof body.title !== "string") {
      return NextResponse.json({ error: "Missing required field: title" }, { status: 400 });
    }

    const professorId: string = body.professorId || "default-professor";
    await ensureUser(professorId, "professor");

    const assignment = await db.assignment.create({
      data: {
        title: body.title,
        description: body.description || "",
        professorId,
        cvData: JSON.stringify(body.cvData || []),
        expectedMechanism: body.expectedMechanism || "",
        expectedParams: body.expectedParams ? JSON.stringify(body.expectedParams) : null,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        published: body.published ?? false,
      },
    });

    return NextResponse.json({ assignment }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Failed to create assignment: ${msg}` }, { status: 500 });
  }
}
