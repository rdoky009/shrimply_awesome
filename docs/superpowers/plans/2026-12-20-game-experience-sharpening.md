# Game Experience Sharpening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add a skippable Return Briefing for qualifying returns after an Absence, attributed catch-up event metadata, cosmetic shrimp behavior tells, procedural sound cues, and responsive canvas action feedback.

**Architecture:** Extend shared event/response types additively (optional `tankId`/`occurredAt`, `TankCatchUpMeta`, `tankSnapshots` on rack responses, `offlineCatchup` on simulation results). Server services stamp/tag catch-up events and return metadata without schema changes. Client keeps visit stamps and briefing derivation/audio/behavior helpers pure and unit-tested; `App.tsx` composes Return Briefing, sound cues, and water-prep modal auto-close; `useTankCanvas` + `renderer.ts` own cosmetic behavior and effects.

**Tech Stack:** React 19 + TypeScript (strict, `noUncheckedIndexedAccess`) + Vite; Node/Express + PostgreSQL server (no migration); Vitest at repo root; `@shrimply/shared` workspace.

**Spec:** `docs/superpowers/specs/2026-12-20-game-experience-sharpening-design.md`

**ADR:** `docs/adr/0001-return-briefing-local-absence-and-event-metadata.md`

## Global Constraints

- Do not create git commits; leave existing uncommitted onboarding/mobile changes intact.
- Do not alter simulation RNG, chemistry, economy, mortality, or Offline Safety Cap rules. Event metadata is additive only.
- Never expose untested raw chemistry in Return Briefing content; use visible snapshot state and existing tested-reading staleness flags only.
- Preserve accessibility: labelled regions, real buttons, focusable Activity jump target, 44px mobile touch targets, reduced-motion static behavior, and Sound opt-in default off.
- No `any`; strict TypeScript must pass across all workspaces. Keep placeholder-first assets and `320 × 200` pixel canvas semantics.

## Review Focus

- Briefing must not duplicate events across rack/detail responses despite old `occurredAt` timestamps; dedupe logic needs tests.
- First-ever session must never show a briefing; quick reloads/tab switches under 30 minutes must not; ≥ 8h quiet returns must show calm summary.
- Rack-wide CTA must use ranked `deriveNextSteps` output and switch tank before running the step, without duplicating priority rules.
- Sound cues and canvas effects must respect Sound toggle, document hidden, and reduced motion.
- Water Prep must auto-close only after successful `WATER_CHANGE` / `TOP_OFF`; all other water-prep actions keep the modal open.

## File Structure

- Modify `shared/src/types/actions.ts`, `shared/src/types/domain.ts` — additive event/response metadata types.
- Modify `shared/src/sim/catchup.ts` — stamp catch-up event `tankId`/`occurredAt`, expose `offlineCatchup`.
- Modify `server/src/services/tankService.ts`, `server/src/services/actions/index.ts`, `server/src/services/marketService.ts` — tank tagging, catch-up metadata, rack snapshots.
- Create `client/src/utils/visitPrefs.ts` + test — per-user visit storage + absence constants.
- Create `client/src/utils/returnBriefing.ts` + test — pure briefing aggregation/trigger/rack CTA.
- Modify `client/src/utils/nextSteps.ts` + test — ranked next steps helper for rack CTA.
- Modify `client/src/utils/activityLog.ts` + test — `occurredAt`/`tankId` preference and dedupe.
- Modify `client/src/utils/time.ts` + test — `formatAwayDuration`.
- Create `client/src/audio/audioCues.ts` + test — pure action cue and event sting selectors.
- Modify `client/src/audio/cozyAudio.ts` — synthesized one-shot cues.
- Create `client/src/components/ReturnBriefing.tsx`.
- Modify `client/src/App.tsx`, `client/src/components/TankActivityFeed.tsx`, `client/src/components/WaterPrepModal.tsx` — briefing wiring, modal auto-close, activity focus target.
- Create `client/src/game/shrimpBehavior.ts` + test; modify `client/src/hooks/useTankCanvas.ts`, `client/src/game/renderer.ts` — behavior tells and canvas effects.
- Modify `client/src/styles.css` — Return Briefing, water prep/mobile polish etc.
- Update `docs/DESIGN.md`, `docs/ARCHITECTURE.md` briefly.

---

### Task 1: Shared Event & Response Metadata + Catch-up Stamping

- [x] Add optional `tankId?`/`occurredAt?` to `SimulationEvent`; add `TankCatchUpMeta`; extend `RackResponse` (`tankSnapshots?`, `catchUp?`) and `TankDetailResponse` (`catchUp?`).
- [x] Add `offlineCatchup` to `SimulationResult` and every `simulateElapsedTime` return; keep RNG/order identical.
- [x] Stamp all events produced during `simulateElapsedTime` with `tankId` and `occurredAt` (step time; offline safety event at `nowIso`) via a local helper; map health events similarly.
- [x] Tests in `shared/src/sim/sim.test.ts` verify stamped metadata, event ordering/count unchanged, and `offlineCatchup` flag for active vs offline options.

### Task 2: Server Response Attribution & Rack Snapshots

- [x] `tankService.catchUpUserTanks` collects per-tank `TankCatchUpMeta`, tags events with `tankId`, returns metadata; `listUserTanks` returns `tankSnapshots` + `catchUp`; `getTankDetail` returns tagged events + `catchUp`; `commissionNewTank` tags its event.
- [x] `executeTankAction` tags all returned events with `tankId` and includes catch-up metadata; `marketService.getMarketState` events already tagged by catch-up; `triggerStarterRescue` tags rescue event.
- [x] Update existing server test mock return shapes where needed; add/extend tests for metadata/tagging if practical.

### Task 3: Client Activity Log Attribution, Timestamp & Dedupe

- [x] `activityLog.ts` uses `event.tankId ?? context.tankId`, resolves tank name from context map/fallback, timestamps entries with `event.occurredAt ?? context.timestamp`.
- [x] Update dedupe matching to compare existing/incoming entries by per-event timestamp so delayed historically timestamped duplicates dedupe while same-batch duplicates and repeats after window still work.
- [x] `App.tsx` passes rack tank name resolver when recording rack events; refs/state keep rack snapshots map.
- [x] Tests cover `occurredAt`, `tankId`, cross-tank attribution, delayed duplicate dedupe.

### Task 4: Audio Cues & Canvas/Modal Feedback

- [x] Create `audioCues.ts` pure `pickActionCue(action)` and `pickEventSting(events)` with tests.
- [x] Extend `cozyAudio.ts` with `playCue(cue)` synthesized cues (feed, net, scrape, vial, pour, cash, positive, danger), disabled/hidden guards, scrape throttle.
- [x] Wire cues in `App.tsx`: action success cues, inspect net cue, sale cash, event stings in `notifyEvents`.
- [x] `WaterPrepModal.tsx`: async handler for WATER_CHANGE/TOP_OFF closes on successful action; other buttons unchanged. Add toast/pour state trigger from App on success.
- [x] Extend canvas pulses/effects: ripple, net scoop flash, scrape crumbs, pour stream (~1.5s), reduced-motion behavior.

### Task 5: Visit Prefs, Briefing Derivation & Rack CTA

- [x] Create `visitPrefs.ts` (versioned per-user localStorage, parse/save resilient) + test constants `BRIEFING_MIN_ABSENCE_MS = 30m`, `BRIEFING_LONG_ABSENCE_MS = 8h`.
- [x] Refactor `nextSteps.ts` to export ranked derivation (`deriveRankedNextSteps`) while preserving `deriveNextSteps` behavior + tests.
- [x] Create `returnBriefing.ts` pure derivation: filter away events, group/aggregate per tank, visible-state flags, calm/headline counts, trigger `shouldShowReturnBriefing`, `deriveRackPrimaryAction` (ranked across snapshots, active-tank tie preference, Open Tank meta), tests.
- [x] Create `ReturnBriefing.tsx` inline card (heading “While you were away”, headline, per-tank sections with Open Tank, items, calm state, primary CTA, View Tank Activity, Got it) and CSS responsive/mobile.

### Task 6: App Wiring for Absence Clock & Briefing

- [x] Load per-user visit stamp, detect absence on initial rack load/auth, hidden→visible returns, and visible-idle interaction returns; suppress first visit and <30m; update/persist presence throttled + on hidden/pagehide.
- [x] Generate frozen briefing snapshot when qualified (≥30m notable or ≥8h always); Got it clears card; reload doesn't re-show same absence; reset on logout.
- [x] Rack-wide CTA switches tank then runs existing `handleRunNextStep`; Open Tank switches; View Tank Activity scrolls/focuses feed (`id` + `tabIndex=-1`).
- [x] Verify no conflict with Welcome modal; refs hold latest rack snapshots/tanks/inspected/food.

### Task 7: Cosmetic Shrimp Behavior Tells

- [x] Create `shrimpBehavior.ts` pure helpers (idle mode choice, startle target clamp, shrimplet/berried target hints) + tests.
- [x] Extend `ShrimpVisualPose` and `updateVisualPoses` for roam/graze/rest/zoom/hide/startle; pellet seeking overrides; berried lower cover; shrimplet clustering; stressed hide; startle on pointer down/tool action after hit-testing; passive hover no startle.
- [x] Renderer draws graze/rest subtle pixel motion, faster berried fanning, and respects reduced-motion static frame.
- [x] Existing reduced-motion dirty check still updates when pose modes/state change without animation.

### Task 8: Verification & Docs

- [x] Update `docs/DESIGN.md` (Return Briefing, behavior tells, sound/canvas feedback) and `docs/ARCHITECTURE.md` (additive events/response metadata) briefly.
- [x] Run `npm test`, `npm run typecheck`, `npm run build`; fix all failures.
- [x] Manual browser spot-check desktop + narrow mobile if environment/DB permits: briefing triggers/suppresses, CTA, Activity jump, behaviors/reduced motion, sound toggle, water-prep auto-close/pour.
