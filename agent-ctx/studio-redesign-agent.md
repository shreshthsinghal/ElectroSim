# Work Record — Task ID: studio-redesign

**Agent:** studio-redesign-agent
**Task:** Redesign AppShell + SimulationStudio — unified accent, custom logo, role-aware disclosure, motion.

## Files Modified
- `src/components/electrosim/app-shell.tsx` (rewritten, ~480 lines)
- `src/components/electrosim/simulation-studio.tsx` (rewritten, ~1060 lines)

No other files were touched (globals.css, store, logo.tsx all unchanged).

## Summary of Changes

### app-shell.tsx
1. Removed `import { Logo }` — replaced with inline `LogoMark` SVG (E-shaped waveform from landing page).
2. Added `DARK_THEME` constant with CSS custom properties (`--bg`, `--bg-subtle`, `--text-primary`, `--text-secondary`, `--border`, `--accent #3B82F6`, `--accent-contrast #0A0A0B`). Applied via `style` on root div.
3. Removed `color` field from `NavItem` interface and all nav arrays (SHARED_NAV + ROLE_NAV).
4. Renamed "AI Analysis" → "Mechanism Analysis".
5. Removed per-role colors from `ROLE_LABELS` — all roles use accent.
6. Deleted GitHub "Star on GitHub" link block from sidebar footer.
7. Role-aware status: Researcher sees API/DB indicators (accurate green/red); Student/Professor see only a friendly amber "Some advanced features are temporarily unavailable" message when degraded; mobile header shows "LIVE" only when online (never "OFFLINE").
8. Active nav item uses `var(--accent)` with 8% accent bg tint via `color-mix`.
9. Nav hover uses `transition-all duration-150`.

### simulation-studio.tsx
1. Added `usePrefersReducedMotion()` hook (lazy initial state, matchMedia listener).
2. Reads `role` from store; `simplified = role !== "researcher"`.
3. Two solver metadata maps: `SOLVER_TECHNICAL` (FIRM (BDF), Crank-Nicolson, EFD (RK4), FIRM (Adam)) and `SOLVER_PLAIN` (Fast (recommended), Classic method, Simple method, Fast (alternate)) with exact descriptions from spec.
4. "Show technical details" toggle link below solver cards (only for student/professor) — reveals technical name + desc inline.
5. SolverCard: 2px accent border + 7% accent bg tint (no glow); 150ms border/bg transition; magnetic + ripple skipped under reduced motion.
6. Empty state: FlaskConical icon at 30% opacity + "Run a simulation to see your voltammogram here" — shown when no result and not loading.
7. Loading state: waveform bars + "solving diffusion equations…" (kept from original, accent-colored).
8. Chart curve draw-in: stroke-dashoffset animates from full length → 0 over 1s; skipped under reduced motion; particle tracer also hidden under reduced motion.
9. Run button: accent fill + accent-contrast text; "Running…" + spinner + disabled while loading; "Done" + check briefly after success.
10. Accordion: 250ms height expand/collapse; chevron rotates -90° → 0°; both skip to instant under reduced motion.
11. Updated `C` palette: cyan (#06B6D4) → accent (#3B82F6); kept semantic colors (success/warning/danger).
12. Chart annotations: cathodic peak = accent solid; anodic peak = accent soft (#60A5FA); catalytic plateau = warning amber.
13. Removed the `document.documentElement.style.backgroundColor` override (parent now handles bg via CSS vars).
14. Kept disabled Transfer Coefficient slider with lock + explanation.
15. Kept analytics accordion structure (Peak Analysis, Validation, Kinetic Parameters, Solver Performance).
16. Kept sidebar IA (Core + role-specific section).
17. Kept descriptive subtitles under nav items.

## Lint + Runtime
- `bun run lint`: 0 errors, 0 warnings.
- Dev server: only HTTP 200 responses, no errors.
