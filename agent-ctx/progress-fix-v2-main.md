# Task ID: progress-fix-v2
## Agent: main

### Summary
Re-fixed the "My Progress" screen (`src/components/electrosim/student/progress.tsx`) per the v2 spec — full CSS-variable migration, neutral stat cards, reset confirmation modal, 5th tip card for Scan Rate Overlay, count-up + stagger + reduced-motion animations, Sparkles→Lightbulb, font-mono→system-ui. Removed the Phase tag UI from progress.tsx (and verified the 7 sibling files cleaned in the prior `progress-fix` task remain Phase-free).

### Files Modified
1. `src/components/electrosim/student/progress.tsx` — full rewrite (823 lines)
2. (Verified clean — already Phase-free from prior `progress-fix` task:)
   - `src/components/electrosim/student/scan-rate-overlay.tsx`
   - `src/components/electrosim/student/guided-fowa.tsx`
   - `src/components/electrosim/researcher/catalyst-comparison.tsx`
   - `src/components/electrosim/researcher/workspace.tsx`
   - `src/components/electrosim/researcher/multi-scan-fowa.tsx`
   - `src/components/electrosim/researcher/publication-export.tsx`
   - `src/components/electrosim/researcher/batch-processor.tsx`

### Step-by-Step Compliance

**STEP 1 — Phase tag removal (all 8 files)**
- Ran `grep -rn "Phase [0-9]" src/components/electrosim/` — only `progress.tsx:362` had a visible Phase tag remaining (the other 7 files were already cleaned in the prior `progress-fix` task; verified their `Badge variant="outline"` containing "Phase X.X" elements are gone, and unused `Badge` imports were stripped where applicable — 5 files; `catalyst-comparison.tsx` + `multi-scan-fowa.tsx` still use `Badge` elsewhere, kept their import).
- Removed the `<Badge variant="outline">Phase 2.9</Badge>` element from `progress.tsx` header (and removed the unused `Badge` import).
- The two `// Phase 1:` / `// Phase 2:` *code comments* in `ai-analysis.tsx` are intentional commentary on the loading animation phases — left untouched per spec ("Do NOT remove code comments that mention Phase").

**STEP 2 — Hardcoded color migration in `progress.tsx`**
- Replaced the `C` palette with CSS-variable tokens:
  - `bg: "var(--bg)"`, `surface: "var(--bg-subtle)"`, `surfaceAlt: "var(--bg-subtle)"`, `border: "var(--border)"`
  - `text: "var(--text-primary)"`, `textSec/textMuted/textDim: "var(--text-secondary)"`
  - `accent/accent2/accent3/purple: "var(--accent)"` (single-accent system)
  - `warning: "#F59E0B"`, `danger: "#EF4444"`, `success: "#10B981"` (semantic — kept per spec; only `danger` is actually used in the rendering, for the Reset modal)
- Replaced ALL inline hardcoded hex (`#0A0E1A`, `#0F1421`, `#1F2937`, `#E5E5E5`, `#A3A3A3`, `#737373`, `#525252`, `#06B6D4`, `#8B5CF6`, `#3B82F6`, `#10B981`, `#A855F7`) with `C.*` references.
- Removed `color` field from `BadgeDef` interface and all 8 `BADGES` array entries.
- Removed per-type `color` field from `ACTIVITY_META`; replaced `${meta.color}15`/`${meta.color}` references in the activity timeline with `tint(C.accent, 12)` / `C.accent`.
- Replaced `${b.color}50`/`${b.color}20`/`b.color` in badge rendering with `tint(C.accent, N)` and `C.accent`.
- Added a `tint(color, pct)` helper using `color-mix(in srgb, ${color} ${pct}%, transparent)` so alpha tints work with both hex and CSS `var()`.

**STEP 3 — Neutral stat cards**
- `StatCard` icon badge background: `C.surface` (= `var(--bg-subtle)`) — matches spec.
- Icon badge border: `C.border` (= `var(--border)`).
- Icon color: `C.textSec` (= `var(--text-secondary)`).
- Number color: `C.text` (= `var(--text-primary)`).
- Label color: `C.textSec` (= `var(--text-secondary)`).
- Card border: `C.border`. Card background: `C.surface`.
- No colored icons or numbers anywhere. The only colored element inside a stat card is the progress bar (which uses `C.accent`) — explicitly permitted by the spec.

**STEP 4 — Reset confirmation modal**
- Added `showConfirm` state; the Reset button now opens the modal instead of calling `resetProgress()` directly.
- Modal structure (Framer Motion + `AnimatePresence`):
  - Backdrop: `fixed inset-0 z-50`, `background: rgba(0,0,0,0.55)`, `backdrop-filter: blur(4px)`. Click outside the dialog closes.
  - Dialog box: `max-w-md`, rounded-2xl, `background: C.surface`, `border: 1px solid var(--border)`. `onClick={e => e.stopPropagation()}` prevents backdrop close when interacting inside.
  - Title (h3, `id="reset-confirm-title"`): "Reset all progress?" — wired to `aria-labelledby`.
  - Body: "This will permanently delete your tutorials, quizzes, badges, and streak progress on this device. This can't be undone."
  - Cancel button: neutral style (transparent bg, `var(--border)` border, `var(--text-secondary)` text).
  - Reset button: `background: #EF4444`, white text, `hover:opacity-90` — calls `resetProgress()` then closes modal.
  - AlertTriangle icon in red-tinted badge (`rgba(239,68,68,0.12)` bg, `rgba(239,68,68,0.3)` border, `#EF4444` color) for visual emphasis.
  - Animations: backdrop fades (opacity 0→1, 180ms), dialog fades + scales (opacity 0→1, scale 0.92→1, 220ms, eased). Exit: opacity 0, scale 0.95.
  - `role="dialog"`, `aria-modal="true"`, `aria-labelledby="reset-confirm-title"` for accessibility.

**STEP 5 — Scan Rate Overlay tip card + clickable tip buttons**
- Tip array now has 5 entries: Tutorials, Quiz, Parameter Explorer, Guided FOWA, Scan Rate Overlay.
- Each tip is a `<motion.button type="button">` with `onClick={() => setView(tip.view)}` — navigates to the corresponding `AppView` ("tutorials" / "quiz" / "explorer" / "guided-fowa" / "scan-overlay") via the existing `useElectrosimStore`.
- Grid: `sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5` — 5 cards fit one row at `lg`, 2 cols at `sm`.
- Hover state: border color shifts to `tint(C.accent, 40)` on enter, back to `C.border` on leave.

**STEP 6 — Sparkles → Lightbulb**
- Removed `Sparkles` from the lucide-react import.
- Added `Lightbulb` to the import.
- Replaced `Sparkles` icon usages in `BADGES` (Curious Mind + FOWA Apprentice) and `ACTIVITY_META` (fowa entry) with `Lightbulb`.
- "How to earn more badges" section header icon: `Lightbulb` (was `Sparkles`).

**STEP 7 — font-mono removal**
- Removed the `font-mono` class from every place it appeared in the original file: header Phase badge (now gone), badges-earned-count span, mechanism grid items, activity timestamp, tip count, StatCard value.
- Defined `const SYS_FONT = "system-ui, sans-serif"` and applied it via `style={{ fontFamily: SYS_FONT }}` on all elements that previously had `font-mono`.
- Kept `tabular-nums` for numeric alignment.

**STEP 8 — Motion**
- **Count-up**: added `useCountUp(target, duration)` hook (cubic ease-out, 900ms). StatCard now accepts `countTarget` and `countSuffix` props; the displayed value animates from 0 to `countTarget` with `countSuffix` appended. Falls back to the raw `value` string when `countTarget === 0` (e.g. "0/3", "0%").
  - Tutorials Completed: count up numerator, suffix "/3".
  - Quizzes Taken / Quizzes Passed / Current Streak: count up to the integer.
  - Average Score: count up `Math.round(avgScore)`, suffix "%".
- **Progress bars**: replaced shadcn `ProgressBar` with a custom `motion.div` whose `width` animates from `0%` → `${progress}%` over 800ms with eased transition. Applies to both the StatCard progress bar and the Mechanism Mastery progress bar.
- **Badge cards**: each badge is a `motion.div` with `initial={{ opacity: 0, scale: 0.85, y: 6 }}`, `animate={{ opacity: earned ? 1 : 0.55, scale: 1, y: 0 }}`, `transition={{ delay: i * 0.05, duration: 0.35 }}` — staggered scale-in for earned badges; unearned badges fade in dimmed.
- **StatCard entrance**: `initial={{ opacity: 0, y: 14 }}` → `animate={{ opacity: 1, y: 0 }}` (400ms).
- **Tip cards**: `initial={{ opacity: 0, y: 8 }}` → `animate={{ opacity: 1, y: 0 }}` with stagger `i * 0.05` (300ms).
- **Reset modal**: fade + scale-in (see STEP 4).
- **prefers-reduced-motion**: added `usePrefersReducedMotion()` hook (lazy initial read + live `matchMedia` listener). When `reduced === true`:
  - `initial={false}` on motion components (skips entrance animation, renders at `animate` target instantly).
  - Count-up hook calls `setVal(target)` directly instead of running the rAF loop.
  - Progress bar `initial` width = final width (no width animation).
  - Modal transition durations set to 0.

### Invariants Preserved
- All 8 badge names + criteria EXACTLY as in the original (First Steps, Curious Mind, Quiz Novice, Quiz Master, Mechanism Expert, Parameter Wizard, FOWA Apprentice, Scan Rate Scholar).
- "Stored locally on this device" text preserved in the header subtitle.
- Mechanism mastery grid retains all 8 types: ["E", "Quasi-E", "EC", "CE", "ECE", "EC'", "EE", "ECEC"].
- `useStudentProgress` hook logic (localStorage persistence, `recordTutorial`/`recordQuiz`/`recordExplorerUse`/`recordFowaComplete`/`recordScanOverlayComplete`/`recordMechanismIdentified`/`resetProgress`/`recomputeBadges`) is byte-for-byte unchanged from the original.
- Badge unlocking logic in `recomputeBadges` is unchanged.
- `STORAGE_KEY = "electrosim-progress-v1"` unchanged — no migration needed for existing users.

### Lint + Type Check
- `bunx eslint` on all 8 modified files: **0 errors, 0 warnings**.
- `bun run lint` (full project): **exit 0**.
- `bunx tsc --noEmit --skipLibCheck`: **0 errors** in any of the 8 modified files (pre-existing errors in `src/app/page.tsx` and `examples/` / `skills/` are unrelated to this task).
- Dev server: HTTP 200 OK, no compile errors. Fast Refresh flagged one full-reload warning during the rewrite — expected when large files change rapidly.

### Detailed worklog
See `/home/z/my-project/worklog.md` — appended entry under Task ID `progress-fix-v2`.
