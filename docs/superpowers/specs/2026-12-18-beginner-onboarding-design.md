# Beginner Onboarding (Welcome, Handbook, First Day Checklist & Tour) — Design

## Date
2026-12-18

## Intent

New players currently land straight on Tank #1 with the Breeder's Day Book, Water Log, roster, activity feed, and tool dock, but nothing explains what the tools do, what `TAN`/`NO2`/`NO3`/`pH`/`GH`/`KH` mean, or how the core loop fits together. This change adds a layered, local-first orientation system so a beginner can choose how much help they want at any moment.

## Goals

- Orient a brand-new player within their first minute without blocking play.
- Teach by reading (Handbook), by doing (First Day checklist), and by seeing the actual UI (Spotlight tour).
- Stay mobile-first, accessible, and fully reopenable later.
- Require zero server, database, or simulation changes.

## Non-Goals

- No server-side onboarding state or migrations.
- No forced tour or blocking modal chains.
- No changes to the core simulation, economy, or Day Book derivation.
- No tutorial popups that interrupt gameplay after the first login.

## Approaches Considered

- **A — Welcome + Breeder's Handbook:** One-time welcome sheet plus a reopenable tabbed guide.
- **B — First Day checklist:** Persistent checklist that auto-completes from real gameplay actions.
- **C — Spotlight tour:** Overlay that highlights real controls step by step.
- **D — Combined (chosen):** Build A + B + C together. The welcome sheet acts as the front door, the Handbook is the evergreen reference, the checklist teaches by doing, and the tour visually maps the room. Each layer can be skipped, collapsed, and reopened independently, so complexity stays optional.

## Design

### 1. First-Login Welcome Sheet

- **Component:** `client/src/components/WelcomeModal.tsx`, built on the existing `Modal` primitives so it gets focus trapping, Escape-to-close, and mobile bottom-sheet styling.
- **When:** Auto-opens once per browser per user id after authentication and the active tank has loaded, when the persisted `welcomeSeen` flag is false. Closing via any path marks `welcomeSeen = true`.
- **Content:**
  - Title: “Welcome to your shrimp room”.
  - Three short cards:
    1. **Tank #1 is ready** — pre-cycled starter tank with 4 Red Cherry shrimp.
    2. **Day Book = next steps** — up to 3 suggested actions; press a button to jump to the right tool.
    3. **Your tools live in the dock** — Net, Feed, Test, Water Prep, and Tools (Algae Scraper + Hardware & Scape).
  - Actions: primary **Take the 60-second tour** (marks seen, closes, starts Spotlight tour), secondary **Open Breeder's Handbook** (marks seen, closes, opens Handbook), tertiary **Start with my tank** (marks seen, closes).

### 2. Breeder's Handbook

- **Component:** `client/src/components/HandbookModal.tsx`, opened from:
  - A new **Guide** button in `TopBar` desktop actions.
  - A **Guide** entry in the mobile Room menu.
  - The welcome sheet.
- **Layout:** Existing `Modal` (`size="xl"`) with an accessible tab strip (`role="tablist"`, left/right/Home/End keyboard support, `aria-selected`) and scrollable tab panel. Six tabs:
  1. **Start Here** — core loop (Test → Maintain → Feed → Inspect/Breed → Grade/Cull → Sell → Expand), what Tank #1 includes, how the Day Book works, and reassurance that the player cannot permanently soft-lock (Starter Rescue + free basic tap water).
  2. **Tools** — one plain-language entry per tool: Net & Grading Cup, Water Test Kit, Water Prep & Cycle, Feed, Algae Scraper, Hardware & Scape, including where to click.
  3. **Water Chemistry** — jargon buster for TAN/NH3, NO2, NO3, pH, GH, KH, TDS, Salinity, Temp, Biofilm, and Soil Buffer; explains stale-until-tested readings and the simple responses (partial water change for toxins, stabilize GH/KH for molting trouble, pure RO top-off for evaporation).
  4. **Breeding & Grading** — sexing, saddle → molt/zoomies → berried → shrimplets, grade tiers, culling into a Cull Tank, a brief note on *Caridina* recessive lines, and cosmetic shrimp hats.
  5. **Species & Racks** — *Neocaridina*, *Caridina* (Bee/Taiwan Bee, Tiger, Pinto, Sulawesi), and brackish *Opae Ula*; why tanks are independent; how new tanks start uncycled and how to seed/cycle them.
  6. **Safety & FAQ** — WROD warning, toxin spikes, osmotic shock/drip acclimation, temperature extremes, dead shrimp, offline safety cap and login grace banner, Starter Rescue, where to buy gear/tanks.
- **Footer:** **Take the tour** (closes Handbook, starts tour) and **Close**.

### 3. First Day Checklist

- **Components:** `client/src/components/FirstDayChecklist.tsx` plus pure helper `client/src/utils/firstDayChecklist.ts`.
- **Placement:** Compact card directly below the Day Book and above the workbench; collapsible with Show/Hide.
- **Tasks (4):** Auto-complete from successful real actions, persisted per user id:
  1. `test-water` — Run a water test (successful `TEST_WATER`, `CHECK_TDS`, or `CHECK_SALINITY` action).
  2. `feed` — Drop food for your shrimp (successful `FEED` action).
  3. `inspect` — Inspect a shrimp with the Net (selecting a non-null shrimp via canvas or roster).
  4. `day-book` — Follow a Day Book suggestion (pressing any Day Book step action button).
- **Behavior:** Shows progress (`x / 4`), completed items get a check and are non-interactive; user can **Hide** the checklist forever. When the fourth task completes, a toast announces “First Day complete!” and the card switches to a celebratory completed state with a Dismiss button. Completed tasks remain idempotent.

### 4. Spotlight Tour

- **Components:** `client/src/components/SpotlightTour.tsx` plus pure step definition `client/src/utils/tourSteps.ts`.
- **Trigger:** Welcome primary CTA, Handbook “Take the tour” button, and a TopBar/Guide reopen path via Handbook. Completing or skipping marks `tourCompleted = true` but never blocks replay.
- **Steps (5):**
  1. **Shrimp Rack** — `[data-tour="rack"]` on the rack strip: independent tanks; `+ Add Tank` buys a new uncycled tank (up to 8).
  2. **Breeder's Day Book** — `[data-tour="daybook"]`: suggested next steps; buttons jump to the right tool.
  3. **Tank view** — `[data-tour="tank"]` on the canvas frame: select Net and click a shrimp, or select Feed and click the tank; quick actions and roster sit below.
  4. **Water Log** — `[data-tour="water-log"]` on the clipboard panel: readings stay stale/untested until tested; toxins trigger warnings.
  5. **Tool dock** — `[data-tour="tool-dock"]` placed on the desktop dock nav and mobile tool nav; the tour resolves the visible match automatically on the current screen size.
- **Overlay behavior:** Fixed dark backdrop with a cutout highlight around the target rect (recomputed on scroll/resize), and a responsive tooltip card with step count, title, body, **Skip**, **Back**, and **Next/Finish**. Targets are scrolled into view on step change (respecting `prefers-reduced-motion`). If a target is missing or hidden, the card falls back to a centered position without a cutout.
- **Accessibility:** Dialog semantics with announced step, Escape closes/skips, buttons are keyboard reachable, focus moves to the card heading/primary action on step change, and 44px touch targets on mobile.

### 5. Persistence & Pure Logic

- **Utility:** `client/src/utils/onboardingPrefs.ts` with a single versioned localStorage key per user (`shrimply.onboarding.v1.<userId>`), safe try/catch around storage access, and a default object:
  ```ts
  interface OnboardingState {
    welcomeSeen: boolean;
    tourCompleted: boolean;
    firstDay: {
      completedTaskIds: FirstDayTaskId[];
      checklistHidden: boolean;
    };
  }
  ```
- Pure helpers: `parseOnboardingState`, `markWelcomeSeen`, `markTourCompleted`, `completeFirstDayTask`, `hideFirstDayChecklist`; a hook-free API that reads/writes via an injectable `Storage`.
- `firstDayChecklist.ts` exports task definitions `{ id, title, detail }[]`, `isFirstDayComplete`, and `getNextFirstDayTask` (optional helper for display).
- `tourSteps.ts` exports step metadata `{ id, target, title, body, placement }[]`.

### 6. Integration Points

- `client/src/App.tsx`: state for `showWelcome`, `showHandbook`, `tourActive`, and `onboarding`; first-login effect; callbacks from welcome/handbook/tour; task completions in `handleAction`, `handleInspectShrimp`, and `handleRunNextStep`; renders checklist and tour.
- `client/src/components/TopBar.tsx`: add `onOpenGuide` prop, desktop **Guide** button, and mobile Room-menu **Guide** button.
- `client/src/components/DayBook.tsx`, `RackSwitcher.tsx`, `WaterLogClipboard.tsx`, `ToolDock.tsx`: add `data-tour` attributes only; no behavior changes.
- `client/src/styles.css`: styles for welcome cards, handbook tabs/panels, checklist card, tour overlay/cutout/tooltip, and mobile safe-area adjustments consistent with existing palette and bottom-sheet rules.
- `docs/DESIGN.md`: brief section documenting the onboarding entry points.

## Testing & Verification

- Vitest unit tests for `onboardingPrefs` (defaults, user-scoped keys, corrupt JSON fallback, idempotent task completion, hidden checklist, storage errors) and `firstDayChecklist` / `tourSteps` definitions.
- Run `npm test`, `npm run typecheck`, and `npm run build -w @shrimply/client`.
- Manual browser spot check on desktop and narrow mobile viewport: welcome shows once per user, replay works from Guide, checklist auto-checks from each action, and all tour steps resolve visible targets including mobile dock.
