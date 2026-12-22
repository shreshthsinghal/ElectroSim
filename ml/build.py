"""Featurize simulated curves with fresh lab artifacts.

python3 build.py <out.npz> <n_aug> <seed> <in1.npz> [in2.npz ...]
"""
import os
import sys
import numpy as np
from multiprocessing import Pool
from features import featurize, augment, theta_axis

def load(paths):
    labels, starts, switches, curves = [], [], [], []
    for p in paths:
        d = np.load(p, allow_pickle=True)
        labels += list(d["labels"]); starts += list(d["starts"])
        switches += list(d["switches"]); curves += list(d["curves"])
        classes = list(d["classes"])
    return labels, starts, switches, curves, classes

def work(args):
    idx, st, sw, cur, n_aug, seed = args
    rng = np.random.default_rng(seed * 1_000_003 + idx)
    th = theta_axis(st, sw, len(cur))
    out = []
    for _ in range(n_aug):
        E, i = augment(th, cur, rng)
        try:
            out.append(featurize(E, i))
        except Exception:
            pass
    return idx, out

def main():
    out, n_aug, seed = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    labels, starts, switches, curves, classes = load(sys.argv[4:])
    jobs = [(k, starts[k], switches[k], curves[k], n_aug, seed) for k in range(len(curves))]
    X, y, src = [], [], []
    n_workers = min(8, os.cpu_count() or 2)
    with Pool(n_workers) as pool:
        for idx, feats in pool.imap_unordered(work, jobs, chunksize=64):
            for f in feats:
                X.append(f); y.append(labels[idx]); src.append(idx)
    np.savez_compressed(out, X=np.array(X), y=np.array(y), src=np.array(src), classes=np.array(classes))
    print("saved", out, len(X))

if __name__ == "__main__":
    main()
