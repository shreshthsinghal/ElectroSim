import { NextRequest } from "next/server";
import { POST } from "../src/app/api/simulate/route";
(async () => { for (const solver of ["bdf","newton","rk4"]) { const r=await (await POST(new NextRequest("http://x",{method:"POST",headers:{"x-electrosim-internal":"1"},body:JSON.stringify({scanRate:100,kcat:0.001,solver,nPoints:200})}))).json(); console.log(solver, JSON.stringify(r.performance)); } })();
