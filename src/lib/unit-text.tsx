import type { ReactNode } from "react";

/**
 * Labels are often styled `uppercase`, which turns units into wrong ones
 * (µA → ΜA, mV/s → MV/S). Render the trailing "(unit)" in normal case.
 */
export function UnitText({ text }: { text: ReactNode }) {
  if (typeof text !== "string") return <>{text}</>;
  const m = text.match(/^(.*?)(\s*\([^)]*(?:\([^)]*\)[^)]*)*\))$/);
  if (!m) return <>{text}</>;
  return (
    <>
      {m[1]}
      <span className="normal-case">{m[2]}</span>
    </>
  );
}
