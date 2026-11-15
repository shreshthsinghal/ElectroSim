import { NextRequest } from "next/server";
import { POST } from "../src/app/api/simulate/route";
// Reference values: reversible ψp = 0.4463 → ip(RS); ΔEp ≈ 57 mV; Nicholson ratio ≈ 1.
// Catalytic EC′ plateau ψ = √λ (pure kinetic) → i = ψ·scale.
(async () => { for (const solver of ["bdf","newton","rk4","adam"]) for (const [v,k] of [[100,0.001],[100,50],[10,50],[500,50],[100,500]]) { const t=Date.now(); const r=await (await POST(new NextRequest("http://x",{method:"POST",headers:{"x-electrosim-internal":"1"},body:JSON.stringify({scanRate:v,kcat:k,solver,nPoints:200})}))).json(); const pd=r.peakData; const lam=r.lambda; console.log(solver.padEnd(6),String(v).padStart(3),String(k).padStart(5),(Date.now()-t+"ms").padStart(7), pd.regime, "ipc",pd.ipc,"ΔEp",pd.deltaEp,"ratio",pd.ipRatio,"psiPeak",r.psiPeak?.toFixed?.(4),"√λ",Math.sqrt(lam).toFixed(4),"kcatX",r.kCatExtracted, "RSdev", r.validation?.deviation); } })();
