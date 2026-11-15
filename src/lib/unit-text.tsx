import type { ReactNode } from "react";

/**
 * Labels are often styled `uppercase`, which turns units into wrong ones
 * (µA → ΜA, mV/s → MV/S). Render the trailing "(unit)" in normal case.
 */
export function UnitText({ text }: { text: ReactNode }) {
  if (typeof text !== "string") return <>{text}</>;
  // Symbols (k_cat, i_pc, λ, ψ, α, E½) change meaning in capitals: keep them as written.
  if (/[_\u0370-\u03FF\u2080-\u209F½]/.test(text)) return <span className="normal-case">{text}</span>;
  const m = text.match(/^(.*?)(\s*\([^)]*(?:\([^)]*\)[^)]*)*\))$/);
  if (!m) return <>{text}</>;
  return (
    <>
      {m[1]}
      <span className="normal-case">{m[2]}</span>
    </>
  );
}
