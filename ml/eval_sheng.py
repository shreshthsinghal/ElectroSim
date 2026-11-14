"""Real EC test: Sheng et al., Nat. Commun. 15, 2781 (2024), Source Data
(Zenodo 10.5281/zenodo.10587576). CoTPP in DMF with n-BuBr (Fig. 2a) and
Cl(CH2)3CN (Fig. 4c). Usage: python3 eval_sheng.py <dir with Fig. 2.xlsx>"""
import sys, re, pickle, numpy as np, pandas as pd
from features import featurize
d = sys.argv[1]
M = pickle.load(open("data/ensemble.pkl", "rb")); classes = M["classes"]
def predict(E, I):
    p = np.mean([m.predict_proba(featurize(E, I)[None])[0] for m in M["models"]], 0)
    o = np.argsort(p)[::-1]; return classes[o[0]], p[o[0]], classes[o[1]], p[o[1]], p
def ratio(E, I):
    """ipa/ipc with the reverse peak measured from the extrapolated forward
    tail is overkill here; use Nicholson's empirical formula (switch current)."""
    n = int(np.argmin(E)); ipc0 = I[:n+1].min(); kpc = int(np.argmin(I[:n+1]))
    ipa0 = I[n:].max(); isp = I[n]
    ipc = ipc0 - I[0]; ipa = ipa0 - isp*0  # relative to zero line
    # Nicholson (1966): ipa/ipc = (ipa)0/ipc + 0.485 (isp)0/ipc + 0.086
    return (ipa0 / abs(ipc)) + 0.485 * (isp / abs(ipc)) + 0.086
rows = []
x = pd.ExcelFile(f"{d}/Fig. 2.xlsx")
for s in [s for s in x.sheet_names if s.startswith("Fig. 2a")]:
    conc = float(re.search(r"\((\d+) mM", s).group(1))
    t = x.parse(s).apply(pd.to_numeric, errors="coerce").dropna()
    E = t.iloc[:, 0].values * 1000
    for c in t.columns[1:]:
        v = float(re.search(r"([\d.]+) V/s", c).group(1)); I = t[c].values
        rows.append(("n-BuBr", conc, v, ratio(E, I), *predict(E, I)[:4]))
x4 = pd.ExcelFile(f"{d}/Fig. 4.xlsx"); t = x4.parse("Fig. 4c").apply(pd.to_numeric, errors="coerce").dropna()
E = t.iloc[:, 0].values * 1000
for c in t.columns[1:]:
    eq = float(re.search(r"under ([\d.]+) equiv", c).group(1))
    rows.append(("Cl(CH2)3CN equiv", eq, 0.01, ratio(E, t[c].values), *predict(E, t[c].values)[:4]))
LABEL = {0: "E", 5: "E", 10: "E", 15: "EC", 20: "EC"}  # paper's multi-scan DL: 0, 0, 27, 65, 88 % EC
fam = lambda c: "E" if c in ("Reversible", "Quasi-E") else c
df = pd.DataFrame(rows, columns=["reagent", "amount", "v_Vs", "ipa_ipc", "pred", "p", "second", "p2"])
df = df[df.reagent == "n-BuBr"].copy()
df["truth"] = df.amount.map(LABEL); df["ok"] = df.pred.map(fam) == df.truth
pd.set_option("display.width", 200)
print(df[["amount","v_Vs","truth","pred","p","second","p2","ok"]].round(3).to_string(index=False))
print(f"\nper-CV: {df.ok.sum()}/{len(df)}")
# per-set: average class probabilities over the 6 scan rates
x = pd.ExcelFile(f"{d}/Fig. 2.xlsx"); okset = 0
for s_ in [s_ for s_ in x.sheet_names if s_.startswith("Fig. 2a")]:
    conc = float(re.search(r"\((\d+) mM", s_).group(1)); t = x.parse(s_).apply(pd.to_numeric, errors="coerce").dropna()
    E = t.iloc[:, 0].values * 1000
    P = np.mean([predict(E, t[c].values)[4] for c in t.columns[1:]], 0)
    eP = P[classes.index("Reversible")] + P[classes.index("Quasi-E")]
    top = "E" if eP >= P.max() else classes[int(P.argmax())]
    okset += top == LABEL[conc]
    print(f"set {conc:>4} mM: truth={LABEL[conc]:<3} pred={top:<4} (E-family {eP*100:.0f}%, EC {P[classes.index('EC')]*100:.0f}%)")
print(f"per-set: {okset}/5")
df.to_csv("data/sheng_results.csv", index=False)
