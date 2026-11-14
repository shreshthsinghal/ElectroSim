import time, numpy as np
from sim import *
def peaks(th, i):
    n=len(th)//2
    ic=np.argmin(i[:n]); ia=n+np.argmax(i[n:])
    return th[ic], i[ic], th[ia], i[ia]
t=time.time(); th,i=simulate(mech_E(1e4),15,-15); dt=time.time()-t
Epc,ipc,Epa,ipa=peaks(th,i)
print(f"Reversible: ipc={-ipc:.4f} (theory 0.4463)  dEp={(Epa-Epc)*F_RT_mV:.1f} mV (theory ~57-58)  Epc={Epc*F_RT_mV:.1f} mV (theory -28.5)  time={dt:.2f}s  ")
th,i=simulate(mech_E(1e-4,0.5),20,-40)
Epc,ipc,_,_=peaks(th,i); print(f"Irreversible a=0.5: ipc={-ipc:.4f} (theory 0.4958*sqrt(.5)=0.3506)")
for K in [100,1000]:
    t=time.time(); th,i=simulate(mech_ECcat(1e4,K),10,-15); dt=time.time()-t
    print(f"EC' K={K}: plateau={-i[len(i)//2-1]:.3f} (theory sqrt(K)={K**.5:.3f})  time={dt:.2f}s")
th,i=simulate(mech_EC(1e4,100),15,-15); Epc,ipc,_,ipa=peaks(th,i)
print(f"EC fast K=100: ipc={-ipc:.4f} (theory 0.4958), Epc={Epc*F_RT_mV:.1f}mV (theory -0.78RT/F + (RT/2F)ln K -> {(-0.78+0.5*np.log(100))*F_RT_mV:.1f})")
th,i=simulate(mech_EE(1e4,1e4,-8),15,-20); n=len(i)//2
print("EE two cathodic peaks at", [round(th[k]*F_RT_mV) for k in range(1,n-1) if i[k]<i[k-1] and i[k]<i[k+1]], "mV (expect ~-28 and ~-234)")
for name,m in [("CE",mech_CE(1e4,0.01,1e4)),("ECE",mech_ECE(1e4,1,1e4,5)),("ECEC",mech_ECEC(1e4,10,1e4,5,10))]:
    t=time.time(); th,i=simulate(m,15,-15); print(name, f"min={i.min():.3f} max={i.max():.3f} time={time.time()-t:.2f}s")
