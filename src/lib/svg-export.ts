/**
 * SVGs on screen use theme variables (var(--accent), var(--text-primary) …).
 * Once serialized into a file or an <img> they lose the page's CSS, so every
 * var() would resolve to nothing. Replace each with its current computed value.
 */
export function resolveCssVars(svgString: string, from: Element): string {
  const cs = getComputedStyle(from);
  return svgString.replace(/var\((--[\w-]+)(?:\s*,\s*([^)]+))?\)/g, (_m, name: string, fallback?: string) => {
    const v = cs.getPropertyValue(name).trim();
    return v || (fallback ? fallback.trim() : "#000000");
  });
}

/** Current page background colour (theme-aware), for PNG backgrounds. */
export function themeBackground(from: Element): string {
  return getComputedStyle(from).getPropertyValue("--bg").trim() || "#FFFFFF";
}
