import { NextRequest } from "next/server";
import { POST } from "../src/app/api/process/route";
(async () => { const data=Array.from({length:9},(_,i)=>({potential:i,current:i+1})); const r=await (await POST(new NextRequest("http://x",{method:"POST",body:JSON.stringify({data})}))).json(); console.log(r.processedData.map((d:any)=>d.current).join(",")); })();
