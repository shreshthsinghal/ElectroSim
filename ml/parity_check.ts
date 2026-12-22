// Verifies the TypeScript engine matches the Python training pipeline
// across features, calibrated probabilities, and OOD scores.
import { readFileSync } from "fs";
import { classify, MECHANISM_CLASSES } from "../src/lib/mechanism/model";
const cases = JSON.parse(readFileSync(process.argv[2], "utf8"));
let maxF = 0, maxP = 0, maxOod = 0, agree = 0, oodAgree = 0, oodCount = 0;
for (const c of cases) {
  const r = classify(c.E, c.I);
  r.prepared.features.forEach((v: number, i: number) => (maxF = Math.max(maxF, Math.abs(v - c.x[i]))));
  const byType = Object.fromEntries(r.probabilities.map((p) => [p.type, p.probability]));
  MECHANISM_CLASSES.forEach((t, j) => (maxP = Math.max(maxP, Math.abs(byType[t] - c.p[j]))));
  const pyTop = MECHANISM_CLASSES[c.p.indexOf(Math.max(...c.p))];
  if (pyTop === r.probabilities[0].type) agree++;
  if (typeof c.ood === "number") {
    oodCount++;
    maxOod = Math.max(maxOod, Math.abs(r.ood.score - c.ood));
    if (r.ood.isOutOfDomain === (c.ood > 1.0)) oodAgree++;
  }
}
console.log(
  `cases=${cases.length} maxFeatureDiff=${maxF.toExponential(2)} maxProbDiff=${maxP.toExponential(2)} ` +
  `maxOodDiff=${maxOod.toExponential(2)} topClassAgree=${agree}/${cases.length} oodFlagAgree=${oodAgree}/${oodCount}`
);
if (maxF > 1e-4 || maxP > 1e-4 || maxOod > 1e-4 || agree !== cases.length || oodAgree !== oodCount) {
  process.exit(1);
}
