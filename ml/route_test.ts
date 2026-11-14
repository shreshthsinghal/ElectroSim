import { readFileSync, readdirSync } from "fs";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/extract/route";
const dir = "/home/claude/electrosim/ml/realdata/";
async function run(name: string, data: { potential: number; current: number }[]) {
  const req = new NextRequest("http://x/api/extract", { method: "POST", body: JSON.stringify({ data, scanRate: 100 }) });
  const r = await (await POST(req)).json();
  if (r.error) return console.log(name, "ERROR", r.error);
  const m = r.mechanisms;
  console.log(`${name.padEnd(46)} → ${m[0].type} ${m[0].confidence}% | ${m[1].type} ${m[1].confidence}% | peaks: ${r.peaks.map((p: any) => p.type + "@" + p.potential).join(", ")}`);
  return r;
}
(async () => {
  for (const f of readdirSync(dir).filter((f) => f.includes("100mV")).sort()) {
    const rows = readFileSync(dir + f, "utf8").trim().split("\n").slice(1).map((l) => l.split(",").map(Number));
    const data = rows.map(([e, i]) => ({ potential: e, current: i * 1e6 }));
    const r = await run(f, data);
    if (f.startsWith("Ru")) {
      await run("  same, mirrored (oxidation-first)", data.map((d) => ({ potential: -d.potential, current: -d.current })));
      await run("  same, US sign convention", data.map((d) => ({ potential: d.potential, current: -d.current })));
      console.log("  reasoning:", r.mechanisms[0].reasoning);
    }
    if (f.startsWith("Fe") && f.includes("Pt")) console.log("  reasoning:", r.mechanisms[0].reasoning);
  }
  await run("too few points", [{ potential: 1, current: 1 }].concat(Array(15).fill({ potential: 2, current: 3 })));
})();
