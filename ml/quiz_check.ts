import { readFileSync } from "fs";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/extract/route";
// Does the trained engine agree with each pre-computed quiz curve's label?
(async () => {
  const cases = JSON.parse(readFileSync(__dirname + "/../src/lib/quiz-cvs.json", "utf8"));
  const map: Record<string, string> = { E: "Reversible" };
  for (const c of cases) {
    const r = await (await POST(new NextRequest("http://x/api/extract", { method: "POST", body: JSON.stringify({ data: c.curve, scanRate: c.scanRate }) }))).json();
    const top = r.mechanisms?.[0];
    const want = map[c.mechanism] ?? c.mechanism;
    console.log(`${top?.type === want ? "OK  " : "MISS"} ${c.mechanism.padEnd(8)} ${c.label.padEnd(32)} → ${top?.type} ${top?.confidence}% | ${r.mechanisms?.[1]?.type} ${r.mechanisms?.[1]?.confidence}%`);
  }
})();
