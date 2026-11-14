import json, time, base64, pickle, numpy as np
from sklearn.neural_network import MLPClassifier
from sklearn.metrics import accuracy_score, confusion_matrix
from features import GRID, HALF_BIN, RT_F_MV, N_FEATURES
tr=np.load("data/Xtrain.npz"); te=np.load("data/Xtest.npz")
X,y,Xt,yt=tr["X"],tr["y"],te["X"],te["y"]; classes=[str(c) for c in tr["classes"]]
models=[]
for seed in [0,1,2]:
    t=time.time()
    m=MLPClassifier(hidden_layer_sizes=(256,128),alpha=1e-4,batch_size=256,max_iter=200,early_stopping=True,n_iter_no_change=12,random_state=seed).fit(X,y)
    print(f"seed {seed}: {time.time()-t:.0f}s, test acc {accuracy_score(yt,m.predict(Xt))*100:.1f}%",flush=True); models.append(m)
P=np.mean([m.predict_proba(Xt) for m in models],0); pred=P.argmax(1)
print(f"ensemble test acc {accuracy_score(yt,pred)*100:.2f}%")
cm=confusion_matrix(yt,pred)
pickle.dump({"models":models,"classes":classes},open("data/ensemble.pkl","wb"))
def b64(a): return base64.b64encode(np.ascontiguousarray(a,dtype="<f4").tobytes()).decode()
out={"version":"es-mech-v1.1","classes":classes,"grid":{"start":float(GRID[0]),"end":float(GRID[-1]),"n":len(GRID),"halfBin":HALF_BIN},
     "rtfMv":RT_F_MV,"nFeatures":N_FEATURES,
     "models":[{"layers":[{"in":int(W.shape[0]),"out":int(W.shape[1]),"W":b64(W),"b":b64(b)} for W,b in zip(m.coefs_,m.intercepts_)]} for m in models],
     "syntheticTest":{"accuracy":float(accuracy_score(yt,pred)),"n":int(len(yt)),"confusion":cm.tolist()}}
json.dump(out,open("../src/lib/mechanism/model-weights.json","w"))
print("exported", round(len(json.dumps(out))/1e6,2),"MB")
