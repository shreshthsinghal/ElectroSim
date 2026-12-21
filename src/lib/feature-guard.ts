import { NextResponse } from "next/server";

/** Response for assignment/grading endpoints while the feature is switched off. */
export function assignmentsDisabled() {
  return NextResponse.json(
    {
      error: "Assignments and grading are disabled until instructor sign-in is available.",
      disabled: true,
    },
    { status: 403 }
  );
}
