import { NextRequest } from "next/server";
import { POST } from "../src/app/api/simulate/route";
(async () => { for (const solver of ["implicit","newton","bdf","rk4"]) for (const kcat of [0.001,50]) { const t=Date.now(); const r=await (await POST(new NextRequest("http://x",{method:"POST",headers:{"x-electrosim-internal":"1"},body:JSON.stringify({scanRate:100,kcat,solver,nPoints:200})}))).json(); console.log(solver,kcat,Date.now()-t,"ms", r.error ?? r.peakData?.ipc); } })();
