/**
 * Trained mechanism classifier: an ensemble of 3 multilayer perceptrons
 * (ReLU hidden layers, softmax output) trained in ml/train_final.py on
 * simulated CVs from ml/sim.py. Weights live in model-weights.json as
 * base64 little-endian float32.
 */
import weights from "./model-weights.json";
import { featurize, type Featurized, type GridSpec } from "./features";

interface Layer {
  in: number;
  out: number;
  W: Float32Array;
  b: Float32Array;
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
export const SYNTHETIC_TEST = weights.syntheticTest as { accuracy: number; n: number; confusion: number[][] };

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

export interface Classification {
  probabilities: { type: string; probability: number }[];
  prepared: Featurized;
}

export function classify(potentialMv: number[], current: number[]): Classification {
  const prepared = featurize(potentialMv, current, GRID);
  const avg = new Float64Array(MECHANISM_CLASSES.length);
  for (const m of MODELS) {
    const p = forward(m, prepared.features);
    for (let j = 0; j < avg.length; j++) avg[j] += p[j] / MODELS.length;
  }
  const probabilities = MECHANISM_CLASSES.map((type, j) => ({ type, probability: avg[j] })).sort(
    (a, b) => b.probability - a.probability
  );
  return { probabilities, prepared };
}
