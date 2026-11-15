// What current scale does /api/simulate return? Compare with the physical value.
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/simulate/route";
(async () => {
  for (const [kcat, solver] of [[0, "bdf"], [50, "bdf"]] as const) {
    const r = await (await POST(new NextRequest("http://x", { method: "POST", body: JSON.stringify({ scanRate: 100, kcat, solver, nPoints: 200 }) }))).json();
    const cur = r.curveData.map((d: any) => d.current), ref = r.curveData.map((d: any) => d.currentRef);
    console.log(`kcat=${kcat} ${solver}: current min ${Math.min(...cur).toFixed(2)} max ${Math.max(...cur).toFixed(2)} | currentRef min ${Math.min(...ref).toFixed(2)} max ${Math.max(...ref).toFixed(2)} | peakData`, JSON.stringify(r.peakData), "validation", JSON.stringify(r.validation).slice(0, 250));
  }
})();
