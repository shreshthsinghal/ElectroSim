import sys, time, json, numpy as np
from sklearn.neural_network import MLPClassifier
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import confusion_matrix, accuracy_score
tr=np.load("data/Xtrain.npz"); te=np.load("data/Xtest.npz")
X,y,Xt,yt=tr["X"],tr["y"],te["X"],te["y"]; classes=list(tr["classes"])
def report(name,p):
    print(f"\n{name}: test accuracy {accuracy_score(yt,p)*100:.1f}%")
    cm=confusion_matrix(yt,p); print("rows=true, cols=pred  ", " ".join(f"{c[:5]:>5}" for c in classes))
    for c,r in zip(classes,cm): print(f"{c:>10} {r.sum():4d}  "+" ".join(f"{v:5d}" for v in r))
hgb=None

t=time.time(); mlp=MLPClassifier(hidden_layer_sizes=(256,128),alpha=1e-4,batch_size=256,learning_rate_init=1e-3,max_iter=200,early_stopping=True,n_iter_no_change=12,random_state=0).fit(X,y)
print("MLP train time %.0fs, iters %d"%(time.time()-t, mlp.n_iter_)); report("MLP",mlp.predict(Xt))
import pickle; pickle.dump({"mlp":mlp,"classes":classes},open("data/models.pkl","wb"))
