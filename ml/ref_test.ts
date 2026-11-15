import { NextRequest } from "next/server";
import { POST } from "../src/app/api/simulate/route";
(async () => { for (const [v,k] of [[100,50],[100,0.001],[500,50]]) { const r=await (await POST(new NextRequest("http://x",{method:"POST",headers:{"x-electrosim-internal":"1"},body:JSON.stringify({scanRate:v,kcat:k,solver:"bdf",nPoints:200})}))).json(); const ref=r.curveData.map((d:any)=>d.currentRef); console.log(v,k,"ref min",Math.min(...ref).toFixed(1),"max",Math.max(...ref).toFixed(1),"pts",ref.length); } })();
