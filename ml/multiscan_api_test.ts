// Measures /api/simulate/multi-scan with the UI's default request.
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/simulate/multi-scan/route";
(async () => {
  const t = Date.now();
  const req = new NextRequest("http://x/api/simulate/multi-scan", { method: "POST", body: JSON.stringify({ scanRates: [10, 25, 50, 100, 200, 500], kcat: 50, solver: "bdf", nPoints: 100, nElectrons: 1, catalystConc: 1 }) });
  const res = await POST(req);
  const txt = await res.text();
  const j = JSON.parse(txt);
  console.log("status", res.status, "ms", Date.now() - t, "bytes", txt.length);
  console.log("results", j.results?.length, "points per curve", j.results?.map((r: any) => r.curveData?.length));
  console.log(Object.keys(j));
})();
