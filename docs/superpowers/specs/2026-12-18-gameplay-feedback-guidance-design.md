# Gameplay Feedback & Guidance — Design

## Intent & Why

Shrimply Awesome already has a deep hardcore simulation, tested backend actions, and an accessibility-audited workbench. The remaining barrier to a good play session is comprehension and responsiveness: new breeders land in a dense workbench with no clear next step, events disappear in a single short-lived toast, routine canvas actions lack visible confirmation, disabled controls point to the Shop without taking the player there, and an actively watched tank only refreshes every 45 seconds.

This slice makes the existing simulation explain itself and react immediately. It adds no new simulation mechanics.

## Goals

- Give a new or returning player 1–3 concrete, state-derived next steps with one-click access to the relevant tool/modal.
- Preserve every simulation event in a visible, timestamped Tank Activity feed instead of only the last toast message.
- Provide immediate feedback and in-flight protection for player actions, including canvas feed/scrape/net interactions.
- Keep an actively watched tank feeling alive with a faster refresh cadence while the player is active.
- Remove dead-end disabled prompts by linking directly to the Shop where appropriate.

## Non-Goals

- No new breeding, chemistry, economy, or species mechanics.
- No new backend schema or authoritative simulation changes; existing events and snapshots drive the UI.
- No custom pixel-art or audio asset pipeline changes.
- No social/friend-visit features.

## Constraints

- Follow existing monorepo boundaries: pure simulation remains in `shared/`, API in `server/`, UI in `client/`.
- Preserve existing accessibility semantics (keyboard access, ARIA live regions, reduced-motion behavior, touch targets).
- Active-play timers must respect the existing "user is active" definition so idle/hidden tabs still use the server offline safety cap.
- Keep the workbench usable on narrow screens and avoid adding a persistent wall of text.

## Approaches Considered

1. **Breeder's Day Book + Activity Feed + action feedback (chosen).** Combine a collapsible state-derived Next Steps strip, a persistent Tank Activity feed, immediate action feedback/pending states, faster active-tab sync, and Shop links. Directly addresses comprehension and responsiveness using existing simulation data.
2. **Pure visual/game-feel polish.** Add particles, sounds, and animations first. Flashier, but does not solve new-player confusion or lost events.
3. **New breeding/economy content.** Expand planners, lineage views, or orders first. Adds depth before the existing depth is discoverable.

Approach 1 is chosen because the simulation already has depth; making it legible and responsive gives the highest gameplay return without expanding scope or risk.

## Design

### 1. Breeder's Day Book — Next Steps Strip

Place a compact collapsible strip above the workbench, below the rack switcher/offline banner. It derives up to three prioritized tasks from the active tank snapshot and user profile. Tasks have:

- a short title, optional one-line reason, and an action button that selects a tool or opens the relevant modal;
- an automatic completion check derived from current state (no separately persisted checkboxes required for transient state; any dismissed/completed memory can remain client-local);
- calm empty/completed state when the tank is stable.

Initial task candidates (priority ordered, only shown when relevant):

- **Test stale/untested water** → open Test Kit (when key readings are missing or older than the stale threshold).
- **Feed hungry shrimp** → select Feed tool (when living shrimp are hungry and food is owned; if out of food, link to Shop).
- **Stabilize water** → open Water Prep (when tested readings or warnings indicate a needed water change/top-off; avoid leaking untested chemistry).
- **Inspect breeding-ready shrimp** → open/inspect a saddled or berried shrimp or highlight the Net tool.
- **Check a warning** → focus the tank warning/roster when shrimp are stressed/WROD or tank is uncycled/cycling.
- **Grow the rack / sell stock** → open Market or Shop when cash/low-stock conditions make that the natural next step.

The strip is dismissible/collapsible with an accessible toggle and remembers collapse state client-side.

### 2. Persistent Tank Activity Feed

- Replace the "only last event" behavior with an accumulating per-tank/rack activity log in the client, seeded/appended from all server `events` returned by load, actions, market, and sync responses.
- Show the latest 3–5 entries in a compact panel near the Water Log/stage, with timestamp, event kind icon/color, and message; provide a way to view/clear older entries.
- Keep the existing toast for the newest important event, but stop relying on it as the sole record.
- Dedupe events when the same response/event arrives more than once; cap stored entries to a reasonable bound.

### 3. Immediate Action Feedback & Pending States

- Add a shared action-in-flight state in the app so controls can disable or show busy while their request is pending, preventing accidental double-submits.
- For actions that produce no server event (e.g. feeding, scraping, naming, installing), show a brief contextual confirmation toast or inline status on success.
- Add lightweight canvas feedback: clicking to feed shows a drop indicator/pellet confirmation; scrubbing algae shows immediate visual progress (already partially local) and feedback when the server sync clears cells; selecting/netting a shrimp gives clear selection/hover feedback.
- Preserve reduced-motion behavior (static frame still reflects selection/hover/scrape changes).

### 4. Active-Tank Sync Cadence & Shop Links

- While the player is active, refresh the active tank more often than 45 seconds (target roughly 10–15 seconds) without overlapping requests; fall back to the existing 45-second cadence when idle/hidden so offline safety semantics are unchanged.
- When tests/actions require gear or water treatments the player doesn't own, provide an enabled “Open Shop” action (opening the Shop at the relevant tab where practical) instead of only a disabled button with text.
- Ensure stale timestamps in the Water Log refresh periodically so “2m ago” does not freeze between server responses.

### 5. Accessibility & Responsive Behavior

- Next Steps is a labelled region with real buttons and clear focus order; collapse toggle exposes `aria-expanded`.
- Activity feed updates are announced politely without stealing focus; newest error/danger events keep assertive alert semantics where already present.
- Ensure new panels wrap and stack cleanly on narrow screens and meet existing 44px touch-target rules.

## What's Left to the Builder

- Choose exact priority/scoring details for state-derived tasks from available snapshot fields and constants (stale threshold, food level, warning flags, tank summary data).
- Decide client-local persistence keys and caps for activity entries and collapsed state.
- Determine exact event icon/label mapping and how existing `SimulationEvent.type` values plus client-synthesized confirmations are normalized.
- Implement tests where behavior is pure/testable (task derivation, event accumulation/dedupe, stale timestamp helpers) and verify existing suite, typecheck, build, and manual browser play.
