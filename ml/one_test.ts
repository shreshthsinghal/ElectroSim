import { NextRequest } from "next/server";
import { POST } from "../src/app/api/simulate/route";
(async () => { const t=Date.now(); const r=await (await POST(new NextRequest("http://x",{method:"POST",headers:{"x-electrosim-internal":"1"},body:JSON.stringify({scanRate:100,kcat:0.001,solver:"implicit",nPoints:200})}))).json(); console.log(Date.now()-t,"ms", r.error ?? JSON.stringify(r.peakData)); })();
