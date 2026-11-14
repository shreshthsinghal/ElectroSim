import { parseCvText } from "../src/lib/mechanism/parse";
const cases: [string, string][] = [
  ["CHI style", "Potential/V, Current/A\n" + Array.from({length: 30}, (_, k) => `${(0.5 - k*0.02).toFixed(3)}, ${(-1e-6*k).toExponential(3)}`).join("\n")],
  ["EC-Lab (time first, tab, mA)", "time/s\tEwe/V\t<I>/mA\tcycle number\n" + Array.from({length: 30}, (_, k) => `${k}\t${(0.5 - k*0.02).toFixed(3)}\t${(-0.001*k).toFixed(4)}\t1`).join("\n")],
  ["European decimal comma", "E [V];I [µA]\n" + Array.from({length: 30}, (_, k) => `${(0.5 - k*0.02).toFixed(3).replace(".", ",")};${(-1.5*k).toFixed(2).replace(".", ",")}`).join("\n")],
  ["bare mV/uA", Array.from({length: 30}, (_, k) => `${500 - k*20} ${-1.5*k}`).join("\n")],
  ["bare V/A no header, 3 cols w/ time", Array.from({length: 30}, (_, k) => `${k*0.1} ${(0.5 - k*0.02).toFixed(3)} ${(-1e-6*k).toExponential(2)}`).join("\n")],
];
for (const [name, text] of cases) {
  const r = parseCvText(text);
  console.log(name.padEnd(36), "row5:", JSON.stringify(r.rows[5]), "|", r.notes.join(" "));
}
