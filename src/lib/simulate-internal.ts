import { NextRequest } from "next/server";
import { POST as simulatePOST } from "@/app/api/simulate/route";

/**
 * Run the CV simulator in-process. Routes that need several simulations
 * (multi-scan, with-noise) used to fetch http://localhost:3000/api/simulate,
 * which only exists on a dev machine: on Vercel every call failed and the
 * routes returned empty curves.
 */
export async function simulateInternal(body: Record<string, unknown>): Promise<Response> {
  const req = new NextRequest("http://internal/api/simulate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-electrosim-internal": "1" },
    body: JSON.stringify(body),
  });
  return simulatePOST(req);
}
