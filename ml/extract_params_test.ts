import { NextRequest } from "next/server";
import { POST as SIM } from "../src/app/api/simulate/route";
import { POST } from "../src/app/api/extract/route";
(async () => { for (const k of [0.001, 50]) { const s=await (await SIM(new NextRequest("http://x",{method:"POST",headers:{"x-electrosim-internal":"1"},body:JSON.stringify({scanRate:100,kcat:k,solver:"bdf",nPoints:300})}))).json();
  // simulate route uses A = 1 cm², C = 1 mM, D = 1e-5 cm²/s
  const r=await (await POST(new NextRequest("http://x",{method:"POST",body:JSON.stringify({data:s.curveData,scanRate:100,area:1,concentration:1})}))).json();
  console.log(k, r.mechanisms[0].type, JSON.stringify(r.parameters)); } })();
