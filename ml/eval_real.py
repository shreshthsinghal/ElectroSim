"""Real-data check. First run:
    git clone --depth 1 https://github.com/nmerovingian/ECINN.git /tmp/ECINN
(GPL-3.0 data from Chen & Compton, Oxford; not redistributed here.)"""
import pickle, glob, numpy as np, pandas as pd
from features import featurize
M=pickle.load(open("data/ensemble.pkl","rb")); classes=M["classes"]
class _E:
    def predict_proba(self,x): return np.mean([m.predict_proba(x) for m in M["models"]],0)
mlp=_E()
sets=[("/tmp/ECINN/**/0.96 mM RuHex on GCE.xlsx","Reversible","Ru(NH3)6 3+ / GCE"),
      ("/tmp/ECINN/**/RuHex Experiment Jake Aug 7.xlsx","Reversible","Ru(NH3)6 3+ / GCE (rep.)"),
      ("/tmp/ECINN/**/5 mM Fe(3) 1 M H2SO4 on PtE.xlsx","Quasi-E","Fe3+/Fe2+ / Pt"),
      ("/tmp/ECINN/**/5 mM Fe(3) 1 M H2SO4 on GCE.xlsx","Quasi-E","Fe3+/Fe2+ / GCE")]
rows=[]
for pat,label,name in sets:
    f=glob.glob(pat,recursive=True)[0]
    for s in pd.ExcelFile(f).sheet_names:
        d=pd.read_excel(f,sheet_name=s).apply(pd.to_numeric,errors="coerce").dropna()
        E=d.iloc[:,0].values*1000; I=d.iloc[:,1].values
        pd.DataFrame({"potential_mV":E,"current_A":I}).to_csv(f"realdata/{name.split()[0].replace('/','_')}_{name.split('/')[-1].strip().replace(' ','_')}_{s.replace(' ','')}.csv".replace("__","_"),index=False)
        x=featurize(E,I)[None]
        p=mlp.predict_proba(x)[0]; k=p.argmax()
        n=len(E)//2; dEp=E[n+np.argmax(I[n:])]-E[np.argmin(I[:n])] if I[:n].min()<0 else float('nan')
        rows.append((name,s,label,classes[k],p[k],"-",dEp))
ok=0
for r in rows:
    ok+= r[2]==r[3]
    print(f"{r[0]:<26}{r[1]:<12} true={r[2]:<11} MLP={r[3]:<11}{r[4]*100:5.1f}%  HGB={r[5]:<11} ΔEp={r[6]:6.1f} mV")
print(f"\nMLP real-data accuracy: {ok}/{len(rows)}")
