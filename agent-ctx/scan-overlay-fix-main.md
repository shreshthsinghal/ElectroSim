# Task ID: scan-overlay-fix — Agent: main

## File modified
`src/components/electrosim/student/scan-rate-overlay.tsx`

## Summary
End-to-end rewrite implementing all 9 required fixes for the Scan Rate Overlay screen.

## Fixes applied
1. **CSS variables**: Replaced palette `C` (15 hex entries) with theme-token `T` (8 CSS-variable entries + `#F59E0B` warning + `#EF4444` danger kept as semantic constants). All 78 hardcoded hex references replaced. `CURVE_COLORS` array now uses `color-mix()` of `var(--accent)` against `var(--text-secondary)` / `var(--bg-subtle)` at varying percentages so the 6 overlay curves stay visually distinct while all deriving from the unified accent.
2. **Single accent for selected/active**: Both the solver picker and the n-Electrons picker now use `var(--accent)` for active state. Scan-rate checkboxes also use `var(--accent)`. No more teal-vs-purple split.
3. **No API endpoint in copy**: Removed the `<code>/api/simulate/multi-scan</code>` element entirely. Replaced surrounding `<div>` with plain text: "This will run simulations, one for each scan rate you've selected."
4. **Role-aware solvers**: Removed old `SOLVERS` array. Added `SOLVER_TECHNICAL` / `SOLVER_PLAIN` `Record<SolverId, { label; desc }>` maps (same content as `parameter-explorer.tsx`) + `SOLVER_ORDER`. Renderer: 2×2 grid of label+description buttons. Researchers see technical labels; students/professors see plain labels with a "Show technical details" toggle. Imported `useElectrosimStore` for role.
5. **No glow on selected**: Removed all `boxShadow: "inset 0 0 0 1px …50"` / `…40` patterns. Replaced with explicit `borderWidth: 1, borderStyle: "solid", borderColor: active ? "var(--accent)" : "transparent"` and `background: "color-mix(in srgb, var(--accent) 6–8%, transparent)"`.
6. **kcat=0 default**: `useState(50)` → `useState(0)`. Added comment explaining why this exercise requires diffusion-controlled reversible CVs.
7. **No font-mono**: Removed all 12 `font-mono` Tailwind classes. Added `const SANS = "system-ui, sans-serif"`. Applied via inline `style={{ fontFamily: SANS }}` on text-bearing elements and via `fontFamily={SANS}` attribute on SVG `<text>` elements. Kept `tabular-nums` for numeric alignment.
8. **Loading progress**: Replaced single-shot `/api/simulate/multi-scan` fetch with sequential `/api/simulate` calls, one per selected scan rate. Added `progress: { current; total; rate } | null` state. Loading skeleton now shows `Running N of M — solving at {rate} mV/s…` + animated progress bar (192px wide). Run button label becomes `Running N of M…` while in flight. Results aggregated client-side (ipVsSqrtV, linearFit, isDiffusionControlled) mirroring the server multi-scan route. `reqIdRef` abort pattern preserved for supersession safety.
9. **Motion**: Added `usePrefersReducedMotion()` hook (lazy initial read + live `matchMedia` listener). Wired motion throughout:
   - Checkbox toggle: `whileTap={{ scale: 0.96 }}` + `animate={{ scale: checked ? [1, 1.04, 1] : 1 }}` (180ms pulse).
   - Empty → loading → results: `<AnimatePresence mode="wait">` with opacity+Y cross-fade (0.25–0.3s).
   - Loading progress bar: `motion.div` animating width from `(current-1)/total` → `current/total`.
   - Run button: spinner + `Running N of M…` text.
   - When `reducedMotion === true`: `initial={false}` on motion components, `transition={{ duration: 0 }}` on progress bar, `exit={undefined}` on AnimatePresence children → all states snap instantly.

## Invariants preserved (per spec)
- Pre-run empty state copy: "Select 3–5 scan rates above and click Run Overlay to begin." + "You'll see overlaid CV curves, an iₚ vs √v scatter plot with linear fit, and a Randles-Ševčík table." — both intact.
- Explanatory captions under controls: "Higher k_cat → catalytic regime (EC'); lower → reversible", "Multi-electron transfer", "If iₚ/√v is constant, the process is diffusion-controlled." — all intact.
- Quick-select controls layout: "{N} selected · All · None" — intact (just re-styled with CSS variables).
- iₚ vs √v scatter plot (`IpVsSqrtVPlot`) preserved — points use `var(--accent)`, fit line uses `#F59E0B` warning amber.
- Randles-Ševčík table preserved (all 5 columns + footer with mean iₚ/√v and σ).
- "Diffusion Controlled?" badge preserved in summary banner (accent YES / warning NO).

## Lint + Dev Server
- `npx eslint src/components/electrosim/student/scan-rate-overlay.tsx`: 0 errors, 0 warnings.
- `bun run lint` (full project): exit 0.
- Dev server (`/home/z/my-project/dev.log`): `POST /api/simulate 200 in 5.0s` — confirms the new sequential single-scan fetch loop is executing end-to-end against the live Python backend. No compile errors.

## Reference files read
- `src/components/electrosim/student/parameter-explorer.tsx` — for the role-aware solver pattern.
- `src/components/electrosim/app-shell.tsx` — to confirm `--bg`, `--bg-subtle`, `--text-primary`, `--text-secondary`, `--border`, `--accent` CSS variables are defined on the wrapper for both light and dark themes.
- `src/components/electrosim/student/progress.tsx` — for the `usePrefersReducedMotion()` hook pattern.
- `src/lib/store.ts` — to confirm `useElectrosimStore((s) => s.role)` returns `"student" | "professor" | "researcher" | null`.
- `src/lib/electrosim-types.ts` — to confirm `SimulationResponse` shape for the new client-side aggregation logic.
- `src/app/api/simulate/multi-scan/route.ts` — to mirror the ipVsSqrtV + linearFit + isDiffusionControlled computation client-side.
