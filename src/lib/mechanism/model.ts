/**
 * Trained mechanism classifier: an ensemble of 3 multilayer perceptrons
 * (ReLU hidden layers, softmax output) with post-hoc temperature scaling and
 * a PCA + class-conditional Mahalanobis out-of-domain (OOD) detector trained
 * in ml/train_v2.py on simulated CVs from ml/sim.py. Weights live in
 * model-weights.json as base64 little-endian float32.
 */
import weights from "./model-weights.json";
import { featurize, type Featurized, type GridSpec } from "./features";

interface Layer {
  in: number;
  out: number;
  W: Float32Array;
  b: Float32Array;
}

interface RawOodSpec {
  mode?: string;
  nComponents: number;
  nClasses?: number;
  explainedVarianceRatio?: number;
  thrRecon: number;
  thrMaha: number;
  mean: string;
  components: string;
  classMeans?: string;
  classPrec?: string;
  eigvals?: string;
}

interface OodModel {
  mode: string;
  k: number;
  nFeatures: number;
  nClasses: number;
  thrRecon: number;
  thrMaha: number;
  mean: Float32Array;
  components: Float32Array;
  classMeans: Float32Array | null;
  classPrec: Float32Array | null;
  eigvals: Float32Array | null;
}

function decode(b64: string): Float32Array {
  const buf = Buffer.from(b64, "base64");
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}

const MODELS: Layer[][] = (weights.models as { layers: { in: number; out: number; W: string; b: string }[] }[]).map(
  (m) => m.layers.map((l) => ({ in: l.in, out: l.out, W: decode(l.W), b: decode(l.b) }))
);

export const MECHANISM_CLASSES: string[] = weights.classes;
export const MODEL_VERSION: string = weights.version;
export const GRID: GridSpec = weights.grid;
export const TEMPERATURE: number =
  typeof (weights as { temperature?: number }).temperature === "number"
    ? (weights as { temperature?: number }).temperature!
    : 1.0;
export const SYNTHETIC_TEST = weights.syntheticTest as { accuracy: number; n: number; confusion: number[][] };

const OOD_MODEL: OodModel | null = (() => {
  const raw = (weights as { ood?: RawOodSpec }).ood;
  if (!raw) return null;
  const mean = decode(raw.mean);
  return {
    mode: raw.mode ?? "pca_global",
    k: raw.nComponents,
    nFeatures: mean.length,
    nClasses: raw.nClasses ?? MECHANISM_CLASSES.length,
    thrRecon: raw.thrRecon,
    thrMaha: raw.thrMaha,
    mean,
    components: decode(raw.components),
    classMeans: raw.classMeans ? decode(raw.classMeans) : null,
    classPrec: raw.classPrec ? decode(raw.classPrec) : null,
    eigvals: raw.eigvals ? decode(raw.eigvals) : null,
  };
})();

function forward(layers: Layer[], x: Float32Array): Float64Array {
  let h: Float64Array = Float64Array.from(x);
  for (let li = 0; li < layers.length; li++) {
    const { in: nin, out: nout, W, b } = layers[li];
    const z = new Float64Array(nout);
    for (let j = 0; j < nout; j++) z[j] = b[j];
    for (let i = 0; i < nin; i++) {
      const hi = h[i];
      if (hi === 0) continue;
      const row = i * nout;
      for (let j = 0; j < nout; j++) z[j] += hi * W[row + j];
    }
    if (li < layers.length - 1) {
      for (let j = 0; j < nout; j++) if (z[j] < 0) z[j] = 0;
    } else {
      let mx = -Infinity;
      for (let j = 0; j < nout; j++) mx = Math.max(mx, z[j]);
      let s = 0;
      for (let j = 0; j < nout; j++) {
        z[j] = Math.exp(z[j] - mx);
        s += z[j];
      }
      for (let j = 0; j < nout; j++) z[j] /= s;
    }
    h = z;
  }
  return h;
}

export interface OodAssessment {
  /** Combined OOD score normalized so > 1.0 corresponds to the 99th-percentile validation threshold. */
  score: number;
  isOutOfDomain: boolean;
  /** PCA reconstruction MSE divided by its 99th-percentile validation threshold. */
  reconRatio: number;
  /** Nearest-class Mahalanobis distance in PCA space divided by its threshold. */
  mahaRatio: number;
}

export function scoreOod(features: Float32Array): OodAssessment {
  if (!OOD_MODEL) {
    return { score: 0, isOutOfDomain: false, reconRatio: 0, mahaRatio: 0 };
  }
  const { k, nFeatures, nClasses, thrRecon, thrMaha, mean, components, classMeans, classPrec, eigvals } = OOD_MODEL;
  const xc = new Float64Array(nFeatures);
  for (let j = 0; j < nFeatures; j++) xc[j] = features[j] - mean[j];

  // Project onto PCA subspace: proj = xc @ V^T
  const proj = new Float64Array(k);
  for (let a = 0; a < k; a++) {
    let s = 0;
    const row = a * nFeatures;
    for (let j = 0; j < nFeatures; j++) s += xc[j] * components[row + j];
    proj[a] = s;
  }

  // Reconstruct and compute residual MSE
  let mse = 0;
  for (let j = 0; j < nFeatures; j++) {
    let r = 0;
    for (let a = 0; a < k; a++) r += proj[a] * components[a * nFeatures + j];
    const diff = xc[j] - r;
    mse += diff * diff;
  }
  mse /= nFeatures;

  let maha = 0;
  if (classMeans && classPrec) {
    // Minimum class-conditional Mahalanobis distance across all mechanisms
    let best = Infinity;
    const d = new Float64Array(k);
    for (let c = 0; c < nClasses; c++) {
      const mOff = c * k;
      for (let a = 0; a < k; a++) d[a] = proj[a] - classMeans[mOff + a];
      const pOff = c * k * k;
      let dist = 0;
      for (let a = 0; a < k; a++) {
        let rowDot = 0;
        const rOff = pOff + a * k;
        for (let b = 0; b < k; b++) rowDot += d[b] * classPrec[rOff + b];
        dist += d[a] * rowDot;
      }
      if (dist < best) best = dist;
    }
    maha = best;
  } else if (eigvals) {
    let s = 0;
    for (let a = 0; a < k; a++) s += (proj[a] * proj[a]) / eigvals[a];
    maha = s / k;
  }

  const reconRatio = mse / thrRecon;
  const mahaRatio = maha / thrMaha;
  const score = Math.max(reconRatio, mahaRatio);
  return {
    score,
    isOutOfDomain: score > 1.0,
    reconRatio,
    mahaRatio,
  };
}

export interface Classification {
  probabilities: { type: string; probability: number }[];
  prepared: Featurized;
  ood: OodAssessment;
}

export function classify(potentialMv: number[], current: number[]): Classification {
  const prepared = featurize(potentialMv, current, GRID);
  const avg = new Float64Array(MECHANISM_CLASSES.length);
  for (const m of MODELS) {
    const p = forward(m, prepared.features);
    for (let j = 0; j < avg.length; j++) avg[j] += p[j] / MODELS.length;
  }
  // Post-hoc temperature scaling calibrated on disjoint validation set
  if (Math.abs(TEMPERATURE - 1.0) > 1e-9) {
    const logp = new Float64Array(avg.length);
    let mx = -Infinity;
    for (let j = 0; j < avg.length; j++) {
      const clipped = Math.min(1.0, Math.max(1e-12, avg[j]));
      const v = Math.log(clipped) / TEMPERATURE;
      logp[j] = v;
      if (v > mx) mx = v;
    }
    let s = 0;
    for (let j = 0; j < avg.length; j++) {
      logp[j] = Math.exp(logp[j] - mx);
      s += logp[j];
    }
    for (let j = 0; j < avg.length; j++) avg[j] = logp[j] / s;
  }
  const ood = scoreOod(prepared.features);
  const probabilities = MECHANISM_CLASSES.map((type, j) => ({ type, probability: avg[j] })).sort(
    (a, b) => b.probability - a.probability
  );
  return { probabilities, prepared, ood };
}
