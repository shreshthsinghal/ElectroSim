// POST a whole scan-rate series to /api/extract (extraScans) and print the combined call.
import { readFileSync } from "fs";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/extract/route";
const sets = JSON.parse(readFileSync(process.argv[2], "utf8"));
(async () => {
  for (const [name, scans] of Object.entries<any[]>(sets)) {
    const [first, ...rest] = scans;
    const req = new NextRequest("http://x/api/extract", { method: "POST", body: JSON.stringify({ data: first.data, label: first.label, extraScans: rest }) });
    const r = await (await POST(req)).json();
    console.log(`${name.padEnd(24)} ${r.mechanismMode} → ${r.mechanisms[0].type} ${r.mechanisms[0].confidence}%, ${r.mechanisms[1].type} ${r.mechanisms[1].confidence}%`);
  }
})();
