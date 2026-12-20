# Game Experience Sharpening — Design

## Date
2026-12-20

## Intent

The workbench now explains what to do next (Day Book, checklist, handbook, tour), preserves events (Tank Activity feed), and works on phones. The missing seam is the game's defining real-time rhythm: **leaving and returning**. This slice adds a skippable **Return Briefing** for the first return after an **Absence**, paired with a **Living Tank** support layer (state-linked shrimp behavior tells, procedural sound cues, and canvas action feedback) so returning feels rewarding and the tank visibly reacts to care.

No new simulation mechanics, economy tuning, or database migrations. Existing hidden-until-tested chemistry rules and the Offline Safety Cap stay intact.

## Goals

- Explain what happened while the player was away in one scannable, skippable card with one rack-wide next action.
- Make catch-up events accurately attributed to their tank and time when delivered to the client.
- Make the tank feel alive with cosmetic, snapshot-driven shrimp behaviors and tactile tool feedback.
- Keep the experience cozy, mobile-first, accessible, and reduced-motion safe.

## Non-Goals

- No server-persisted event log, cross-device briefing history, or schema changes.
- No new breeding, chemistry, economy, pest, or species mechanics.
- No forced modal chains; the Return Briefing is an inline card that never blocks urgent intervention.
- No external audio files, background music loops, or bundled third-party pixel art.
- No idle-game currencies, daily-login rewards, or streak mechanics.

## Constraints

- Shared simulation remains pure and deterministic; additive event metadata must not alter RNG or simulation outcomes.
- Never reveal untested raw water chemistry in client-derived briefing content.
- Keep `320 × 200` virtual canvas crispness, placeholder-first asset manifest, and existing 44px touch targets / ARIA semantics.
- Sound stays opt-in (`Sound` toggle default off), uses Web Audio synthesis only, and is silent while the tab is hidden or audio is disabled.
- Reduced motion disables drifting poses, startle movement, animated pour/ripple effects, and smooth scrolling; static state still reflects changes.

## Approaches Considered

1. **Return Briefing + Living Tank support (chosen).** Close the return-session seam with a frozen summary sourced from attributed catch-up events and current visible state, plus cosmetic behavior/audio/canvas cues.
2. **Pure visual juice pass.** Add ambient particles/lighting first; flashier but leaves the core check-in ritual unexplained.
3. **Persisted server event log + push recap.** Strong cross-device history, but requires schema work and wider product scope before the existing data contract is legible.

## Design

### 1. Return Briefing

- **Canonical name:** Return Briefing in code, docs, and glossary; UI heading **“While you were away”**.
- **Placement:** Inline collapsible card immediately above the Breeder's Day Book, auto-expanded for the qualifying return. Never a blocking modal; urgent warnings and the Offline Grace banner remain visible.
- **Absence clock (client-local):** Versioned per-user `localStorage` stamp tracking the player's last presence/interaction. Absence is the gap since that stamp while the tab is closed/hidden, or after a visible idle stretch when the player returns. First-ever session is suppressed. No server column.
- **Trigger rules:**
  - Away ≥ 30 minutes **and** notable: at least one catch-up event since the away start, **or** any active tank warning, **or** an active login grace window.
  - Away ≥ 8 hours: always show, even if quiet (calm summary).
  - Quick reloads/tab switches under 30 minutes do not show.
- **Frozen snapshot:** Captured once at return from events occurring during the Absence and current visible state; does not mutate as the player begins acting. **Got it** removes the card; reloading does not re-show the same Absence.
- **Content:**
  - Headline with formatted absence duration and counts (hatches/losses/warnings).
  - Per-tank sections grouped by **Colony**, **Tank**, and **Offline safety** items. Repeated events (e.g., several maturations) are aggregated into readable counts instead of a raw log dump.
  - Current visible-state flags for each tank (low water, stale tests, visible algae/clarity, exhausted soil, dead/stressed/WROD/uncycled warnings) without revealing untested chemical values.
  - When no losses or warnings occurred, a calm line (“No losses or warnings while you were away”) plus any visible drift info, even if item list is empty.
  - One primary CTA derived by ranking `deriveNextSteps` across every tank snapshot, preferring the active tank on ties. Label includes the target tank name and step title; activating it switches to that tank (if needed) and runs the existing next-step action. Per-tank section headers include an **Open Tank** button to switch tanks directly.
  - **View Tank Activity** button scrolls to and focuses the existing Tank Activity feed.
- **Notable event aggregation:** Group events by tank and event type; summarize counts with type-specific copy (e.g., “3 shrimplets matured into adults”), preserving single-event messages verbatim. Cap per-tank visible items to keep the card compact while headline counts still reflect everything.

### 2. Event Attribution & Additive Response Metadata

- Extend `SimulationEvent` with optional `tankId` and `occurredAt` (ISO). `simulateElapsedTime` stamps every event it emits with the tank id and step time, plus the end-of-catch-up offline safety event at `nowIso`. RNG/simulation rules unchanged.
- Extend `RackResponse` with optional `tankSnapshots?: TankSnapshot[]` (the already-loaded rack states server-side) and `catchUp?: TankCatchUpMeta[]`; extend `TankDetailResponse` with `catchUp?: TankCatchUpMeta[]`.
- `TankCatchUpMeta` carries `tankId`, `elapsedSeconds`, `offlineCatchup`, `offlineClamped`. `SimulationResult` exposes `offlineCatchup` alongside existing fields.
- Server services tag response events with their tank and return catch-up metadata. No Postgres migration; old optional payload fields keep compatibility.
- Client Activity feed prefers `event.occurredAt` for timestamps and `event.tankId` for attribution (resolving tank names from the current rack). Dedupe matches per-event timestamps so delayed catch-up events that share an old `occurredAt` do not duplicate.

### 3. Shrimp Behavior Tells (Cosmetic, Client-Only)

Derived from the existing snapshot; no new persisted simulation state. Static poses preserved under reduced motion.

1. **Grazing:** calm adults pause near substrate/decor and nibble with small bobs; pellet seeking still overrides when hungry.
2. **Resting:** brief stationary pauses with subtle antenna/leg wiggle.
3. **Startle dart:** pointer-down or tool action near a shrimp sends it darting a short clamped distance away, then resuming. Passive hover does not startle. Net selection hit-tests before the dart begins.
4. **Berried fanning:** berried females prefer lower cover targets and fan their egg clutch faster.
5. **Shrimplet clustering:** shrimplets select targets near decor or substrate cover rather than roaming the full water column.
6. **Stress retreat:** keep and sharpen the existing hide-near-hiding-spot/filter behavior.

### 4. Procedural Sound Cues

- Extend `cozyAudio` with synthesized one-shot cues (`playCue`) alongside existing ambient bubbles. Gate all cues on the existing Sound toggle, skip when document hidden, and soft-throttle repeated scrape ticks.
- **Core action cues:** feed plop, net swish on inspect, scrape tick, test vial clink, water pour, sale cash chime.
- **Event stings:** gentle positive sting for hatch / whimsical mutation / tank cycled; calm danger sting for existing danger events (WROD, death, dropped eggs, osmotic shock, offline safety clamp, ammonia stall). Pure `pickActionCue` / `pickEventSting` helpers with tests.

### 5. Canvas Action Feedback & Water Prep Auto-Close

- Extend canvas pulses/effects for crisp pixel feedback: ripple rings on taps (including feed drops), net scoop flash at a selected shrimp, existing feed/scrape pulses kept with small crumbs on scrub, and a brief pour/top-off stream on water maintenance. Pulse lifetimes are separate (shorter click ~0.5s; pour ~1.5s).
- On successful **WATER_CHANGE** or **TOP_OFF** from Water Prep, close the modal so the canvas pour/top-off stream is visible, then show the settled level + existing toast. Other water-prep actions keep the modal open.
- Reduced motion skips animated stream/ripples/pulses; the updated water level and toast still appear.

### 6. Accessibility & Responsive Behavior

- Return Briefing is a labelled region (`aria-label="Return briefing"`) with real buttons, visible focus, polite announcements, and mobile-first stacked layout matching existing palette. `Got it` and `Open Tank` controls meet 44px mobile touch targets.
- Activity feed section gains a focusable target id for the View Tank Activity jump without stealing focus on initial load.
- New sound/canvas effects never change keyboard operability or selection semantics.

## Testing & Verification

- Shared/server tests cover event `tankId`/`occurredAt` stamping during catch-up, `offlineCatchup` propagation, and rack/detail response metadata.
- Client Vitest tests cover visit persistence, Absence thresholds/notable logic, briefing aggregation/calm state/hidden-info rules, rack-wide primary action selection and tie-breaking, event attribution/occurredAt dedupe, audio cue/sting selection, and behavior helpers.
- Run `npm test`, `npm run typecheck`, and `npm run build`.
- Manual browser spot-check desktop + narrow mobile: briefing appears only for qualifying returns, Got it suppresses re-show, CTA switches tank/opens tool, View Tank Activity focuses feed, behavior tells/startle look lively under reduced motion off and static under reduced motion on, sound cues respect toggle, and Water Prep auto-closes only on water change/top-off with a visible pour.
