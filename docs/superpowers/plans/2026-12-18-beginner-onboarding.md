# Beginner Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a layered, local-first beginner onboarding experience: a one-time Welcome sheet, a reopenable tabbed Breeder's Handbook, a First Day checklist driven by real actions, and a skippable Spotlight tour of the live UI.

**Architecture:** Pure client-side utilities own task/step metadata and user-scoped `localStorage` persistence. React components render the Welcome sheet, Handbook, checklist, and tour over existing modal/tab patterns. `App.tsx` composes state, auto-opens the welcome once per user, and reports successful gameplay actions to the checklist. No server, database, or simulation changes.

**Tech Stack:** React 19 + TypeScript (strict, `noUncheckedIndexedAccess`), Vite, Vitest, existing CSS design tokens.

**Spec:** `docs/superpowers/specs/2026-12-18-beginner-onboarding-design.md`

## Global Constraints

- No server, database, or `shared/src/sim` changes.
- Persist onboarding state only in `localStorage`, safely wrapped in `try/catch`, keyed per user.
- Keep all existing `Modal` focus-trap, Escape, and mobile bottom-sheet behavior; new overlays must be keyboard/escape accessible and touch-friendly.
- Do not break or alter existing Day Book behavior; only add `data-tour` attributes to existing elements.
- Strict TypeScript with `noUncheckedIndexedAccess`; avoid `any`.

## Review Focus

- Existing users with corrupt/partial stored onboarding JSON should get safe defaults instead of crashing or re-showing a broken welcome.
- A returning user on the same browser should not have the welcome re-open once dismissed, including when storage writes fail.
- Tour targets hidden at the current breakpoint (desktop dock vs. mobile dock) must resolve the visible element or fall back gracefully.
- First Day tasks must complete only after successful actions, be idempotent across repeated actions/pages, and never overwrite another user's state.
- Modals/tour must not stack or leave background controls keyboard-reachable: opening the Handbook from Welcome closes Welcome, starting the tour closes Welcome/Handbook.

---

### Task 1: Pure onboarding utilities and tests

**Files:**
- Create: `client/src/utils/firstDayChecklist.ts`
- Create: `client/src/utils/tourSteps.ts`
- Create: `client/src/utils/onboardingPrefs.ts`
- Test: `client/src/utils/firstDayChecklist.test.ts`, `client/src/utils/tourSteps.test.ts`, `client/src/utils/onboardingPrefs.test.ts`

**Interfaces:**
- Consumes: existing Vitest setup and `Storage`-like patterns from `dayBookPrefs.test.ts`.
- Produces:
  - `FIRST_DAY_TASKS` (`readonly { id, title, detail }[]`), `FirstDayTaskId`, `isFirstDayTaskId`, `isFirstDayComplete`.
  - `TOUR_STEPS` (`readonly { id, target, title, body }[]`).
  - `OnboardingState`, `createDefaultOnboardingState`, `onboardingStorageKey`, `parseOnboardingState`, `loadOnboardingState`, `saveOnboardingState`, `markWelcomeSeen`, `markTourCompleted`, `completeFirstDayTask`, `hideFirstDayChecklist`.

- [ ] **Step 1: Write failing tests** for the three utilities: task definitions/complete logic; five unique tour targets; defaults, user-keyed round-trip, corrupt JSON fallback, idempotent task completion/hide, and storage failure safety.
- [ ] **Step 2: Run tests** (`npx vitest run client/src/utils/onboardingPrefs.test.ts client/src/utils/firstDayChecklist.test.ts client/src/utils/tourSteps.test.ts`) and confirm failure due to missing modules.
- [ ] **Step 3: Implement utilities** with safe injectable storage, canonical task-ID sanitization, and pure state updaters returning the same reference when unchanged.
- [ ] **Step 4: Run tests** and confirm pass.
- [ ] **Step 5: Commit** utilities + tests.

### Task 2: Welcome sheet, Handbook and Guide entry points

**Files:**
- Create: `client/src/utils/handbookContent.ts`
- Create: `client/src/components/WelcomeModal.tsx`
- Create: `client/src/components/HandbookModal.tsx`
- Modify: `client/src/components/TopBar.tsx`
- Modify: `client/src/styles.css`

**Interfaces:**
- Produces: `HANDBOOK_TABS` data (`id`, `label`, `sections` with `heading`, `paragraphs`, `bullets`, `terms`, `callout`); `WelcomeModal({ onStartTour, onOpenHandbook, onClose })`; `HandbookModal({ onStartTour, onClose })`; `TopBar` receives `onOpenGuide`.
- Consumes: existing `Modal` component and `.btn-small` / `.btn-accent` / `.panel-section` / `.tab-strip` styles.

- [ ] **Step 1: Add handbook content** across six tabs (Start Here, Tools, Water Chemistry, Breeding & Grading, Species & Racks, Safety & FAQ) using accurate game terms and thresholds.
- [ ] **Step 2: Build `WelcomeModal`** on `Modal` with three orientation cards and CTA buttons.
- [ ] **Step 3: Build `HandbookModal`** on `Modal size="xl"` with accessible tablist (Arrow/Home/End + roving tabIndex) and footer tour button.
- [ ] **Step 4: Add `onOpenGuide` to `TopBar`**, desktop Guide button, and mobile Room-menu Guide button.
- [ ] **Step 5: Add responsive styles** for Welcome cards/actions and Handbook tabs/terms/callouts; run typecheck.
- [ ] **Step 6: Commit** Welcome, Handbook, content, TopBar entry, styles.

### Task 3: First Day checklist and Spotlight tour UI

**Files:**
- Create: `client/src/components/FirstDayChecklist.tsx`
- Create: `client/src/components/SpotlightTour.tsx`
- Modify: `client/src/components/DayBook.tsx` (`data-tour="daybook"`)
- Modify: `client/src/components/RackSwitcher.tsx` (`data-tour="rack"`)
- Modify: `client/src/components/WaterLogClipboard.tsx` (`data-tour="water-log"`)
- Modify: `client/src/components/ToolDock.tsx` (`data-tour="tool-dock"` on desktop nav and mobile tool nav)
- Modify: `client/src/styles.css`

**Interfaces:**
- Produces: `FirstDayChecklist({ completedTaskIds, hidden, onDismiss })`; `SpotlightTour({ onClose })` where `onClose(completed: boolean)` is called on Finish (`true`) or Skip/Escape (`false`).
- Consumes: `FIRST_DAY_TASKS`, `isFirstDayComplete`, `TOUR_STEPS`.

- [ ] **Step 1: Build `FirstDayChecklist`** with progress, checkmarks, Show/Hide collapse, completed state, Dismiss action; return null when hidden.
- [ ] **Step 2: Build `SpotlightTour`** with visible-target resolution, scrollIntoView (reduced-motion aware), resized/scroll-tracked cutout, clamped card placement, focus handling, Tab trap, Escape skip, Back/Next/Finish controls.
- [ ] **Step 3: Add `data-tour` attributes** to the five existing targets without behavior changes.
- [ ] **Step 4: Add responsive styles** for checklist and tour overlay/card/cutout; run typecheck.
- [ ] **Step 5: Commit** checklist, tour, data-tour attributes, styles.

### Task 4: App wiring, docs, and full verification

**Files:**
- Modify: `client/src/App.tsx`
- Modify: `docs/DESIGN.md`

**Interfaces:**
- Consumes: Task 1 utilities, Task 2 modal components/TopBar prop, Task 3 components.
- Produces: full user-facing onboarding flow.

- [ ] **Step 1: Wire onboarding state in `App.tsx`**: load per user, auto-open Welcome once when active tank loads, apply-and-persist helper, Welcome/Handbook/Tour handlers, close everything on logout, mark `welcomeSeen` on any dismissal.
- [ ] **Step 2: Hook task completion** to successful `handleAction` (`TEST_WATER`/`CHECK_TDS`/`CHECK_SALINITY` → `test-water`; `FEED` → `feed`), non-null `handleInspectShrimp` → `inspect`, and `handleRunNextStep` → `day-book`; show completion toast once when fourth task finishes and checklist is visible.
- [ ] **Step 3: Render** `WelcomeModal`, `HandbookModal`, `FirstDayChecklist` below Day Book, `SpotlightTour`, and pass `onOpenGuide` to `TopBar`; add `data-tour="tank"` on canvas frame.
- [ ] **Step 4: Update `docs/DESIGN.md`** with a short onboarding section.
- [ ] **Step 5: Verify**: run `npm test`, `npm run typecheck`, `npm run build -w @shrimply/client`; confirm all pass.
- [ ] **Step 6: Commit** App wiring, docs, and any fixes.

## Post-implementation checks

- Manual spot check in browser at desktop + narrow mobile widths: welcome appears once, handbook tabs/buttons work, checklist checks from test/feed/inspect/daybook, tour advances through all 5 visible targets and closes on Escape/Skip.
- Remove scratch artifacts if any; leave the branch ready for user review.
