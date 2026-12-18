# Gameplay Feedback & Guidance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a state-derived Breeder's Day Book, persistent Tank Activity feed, immediate action feedback/pending states, Shop deep links, faster active-tank sync, and stale-reading/canvas feedback polish.

**Architecture:** Keep derivation, event-log, action-gate, preference, and timestamp logic as pure client utilities with Vitest coverage. `client/src/App.tsx` remains the composition point for session state, event capture, and tool/modal routing. Existing shared catalogs, constants, and tested-reading helpers drive thresholds and labels; no server schema or simulation changes.

**Tech Stack:** React 19 + TypeScript (strict, `noUncheckedIndexedAccess`) + Vite; Vitest at repo root; `@shrimply/shared` workspace.

**Spec:** `docs/superpowers/specs/2026-12-18-gameplay-feedback-guidance-design.md`

## Global Constraints

- Do not change `shared/src/sim` simulation logic; only reuse existing shared catalogs/constants/helpers.
- Never expose untested raw chemistry in UI derivation; use `TankSnapshot` fields including `lastTestedReadings` only, and only alert on fresh tested readings.
- Preserve accessibility: labelled regions, real buttons, `aria-expanded`, existing modal focus trap/Escape behavior, reduced-motion behavior, and existing 44px touch-target rules.
- Active-tab polling must respect `isUserActive()`, never overlap requests, and keep hidden/idle tabs on the slower 45s cadence / offline safety semantics.
- No `any`; strict TypeScript must pass across all workspaces.

## Review Focus

- Duplicate event delivery (StrictMode/double fetch/retried response) must not duplicate Activity feed entries, while a genuinely new repeat after the dedupe window still appends. Tested in Task 2.
- Day Book must not show stale/untested chemistry as a current toxin alert and must not tell the player to buy something they already own or can test. Tested in Task 1.
- Action double-click must not consume two reagents/pellets, while rapid background `EAT_PELLET`/`SCRAPE_ALGAE` calls still proceed. Tested in Task 6 (`actionGate`).
- Opening Shop from inside another modal must close that modal so focus trap/backdrop never stack two dialogs. Verified in Task 3 (manual browser check; no DOM test harness in repo).
- Invalid/missing localStorage JSON and unknown timestamps must not crash preferences or Water Log/Activity rendering. Tested in Tasks 4 and 7.

## File Structure

- Create `client/src/utils/shopTabs.ts` — shared shop tab labels/type for `ShopModal`, `App`, and Day Book actions.
- Create `client/src/utils/nextSteps.ts` — pure Day Book task derivation from tank/user state.
- Create `client/src/utils/activityLog.ts` — pure event/confirmation normalization, kind mapping, dedupe/cap.
- Create `client/src/utils/actionGate.ts` — pure foreground-lock/background-exempt action gate.
- Create `client/src/utils/dayBookPrefs.ts` — safe localStorage helpers for collapse + inspected-tank memory.
- Create `client/src/utils/time.ts` — pure elapsed-time and stale-reading helpers.
- Create `client/src/components/DayBook.tsx` — collapsible Next Steps strip.
- Create `client/src/components/TankActivityFeed.tsx` — persistent Activity panel.
- Modify `client/src/App.tsx` — state wiring, event capture, Shop opener, polling, action gate, clock.
- Modify `client/src/components/ShopModal.tsx`, `TestKitModal.tsx`, `WaterPrepModal.tsx`, `HardwareModal.tsx`, `GradingCupModal.tsx`, `TankRosterPanel.tsx`, `WaterLogClipboard.tsx` — deep links, pending states, live clock.
- Modify `client/src/hooks/useTankCanvas.ts`, `client/src/game/renderer.ts` — click feedback pulses.
- Modify `client/src/styles.css` — Day Book, Activity feed, workbench side-column visuals.
- Tests colocated: `client/src/utils/nextSteps.test.ts`, `activityLog.test.ts`, `actionGate.test.ts`, `dayBookPrefs.test.ts`, `time.test.ts`.

---

### Task 1: Day Book Derivation & Shop Tab Type

**Files:**
- Create: `client/src/utils/shopTabs.ts`
- Create: `client/src/utils/nextSteps.ts`
- Test: `client/src/utils/nextSteps.test.ts`

**Interfaces:**
- Consumes: `TankSnapshot`, `UserProfile`, `ShopTab`-free shared helpers from `@shrimply/shared`: `STALE_TEST_HOURS`, `RESCUE_CASH_THRESHOLD_CENTS`, `RESCUE_COOLDOWN_HOURS`, `CONSUMABLE_CATALOG`, `EQUIPMENT_CATALOG`, `WATER_MIX_PROFILES`, `getConsumableDef`, `getRequiredTestParams`, `isTestReadingFresh`, `isMarketplaceBrackish`.
- Produces:
  ```ts
  // client/src/utils/shopTabs.ts
  export const SHOP_TABS = [
    ['broodstock', 'Broodstock'], ['hardware', 'Hardware'], ['substrates', 'Substrates'],
    ['chem', 'Test & Water Chem'], ['food', 'Food, Botanicals & Ship'],
    ['vessels', 'Vessels'], ['decor', 'Plants, Decor & Hats'],
  ] as const;
  export type ShopTab = (typeof SHOP_TABS)[number][0];

  // client/src/utils/nextSteps.ts
  export const DAY_BOOK_MAX_STEPS = 3;
  export const HUNGRY_FOOD_THRESHOLD = 40;
  export const LOW_WATER_LEVEL_PCT = 92;
  export const SURPLUS_SHRIMP_COUNT = 8;
  export const TEST_AMMONIA_ALERT_PPM = 0.25;
  export const TEST_NITRITE_ALERT_PPM = 0.25;
  export const TEST_NITRATE_ALERT_PPM = 40;
  export type NextStepAction =
    | { kind: 'open_test_kit' } | { kind: 'open_water_prep' } | { kind: 'open_hardware' }
    | { kind: 'open_market' } | { kind: 'open_shop'; tab?: ShopTab }
    | { kind: 'select_tool'; tool: 'feed' | 'net' } | { kind: 'inspect_shrimp'; shrimpId: string };
  export interface NextStep {
    id: string; title: string; detail: string;
    tone: 'danger' | 'warning' | 'info';
    actionLabel: string; action: NextStepAction;
  }
  export interface NextStepsInput {
    tank: TankSnapshot; user: UserProfile; selectedFoodId: string;
    nowMs: number; hasInspectedColony: boolean; rackLivingCount?: number;
  }
  export function deriveNextSteps(input: NextStepsInput): NextStep[];
  ```

- [ ] **Step 1: Create `shopTabs.ts`** with `SHOP_TABS` and `ShopTab` exactly as above.

- [ ] **Step 2: Write failing tests in `nextSteps.test.ts`**

Use local `makeTank(overrides)` / `makeUser(overrides)` fixture builders (complete `TankSnapshot`/`UserProfile` via typed overrides; avoid `any`). Cover these tests:
1. `returns meet-colony task for an uninspected stable tank and none once inspected/stable` — stable tank, `hasInspectedColony:false` → first id `'meet-colony'`, action `{kind:'select_tool',tool:'net'}`; `true` → `[]`. Set `lastTestedReadings` all fresh at `nowMs - 60_000`.
2. `prioritizes WROD, dead shrimp, and fresh toxic readings and caps at three` — tank with WROD shrimp + dead shrimp + fresh `ammonia: {value:0.6, testedAt: nowIso}` + more tasks → length 3, ids `['wrod','remove-dead','water-quality']`, tones include `danger`, `remove-dead` action `inspect_shrimp` with dead id.
3. `ignores stale toxin readings and asks for fresh tests instead` — fresh params except `ammonia` value `2.0` tested 25h ago; all kits in inventory → contains id `'water-tests'`, action `{kind:'open_test_kit'}`, title `'Test your water'`, and no `'water-quality'`.
4. `routes stale tests to shop when no test reagents or meters exist` — fresh-except-missing readings, inventory all 0 + `hasTdsPen/hasRefractometer:false` → `'water-tests'` action `{kind:'open_shop', tab:'chem'}`.
5. `checks brackish salinity reading` — living `opae_ula` with missing `salinity` and fresh `tds` → stale test task present.
6. `handles uncycled tanks through filter ownership branches` — `isCycled:false`, no filter installed: filter in inventory → action `open_hardware`; no filter anywhere → action `{kind:'open_shop', tab:'hardware'}`; filter installed → action `open_water_prep`.
7. `offers feed, top-off, breeding inspect, and shop fallbacks` — food `foodLevel: 30` with selected food owned → action `{kind:'select_tool',tool:'feed'}`; no food owned → `{kind:'open_shop',tab:'food'}`; `waterVolumePct: 90` → id `'top-off'`; adult saddled shrimp → `inspect_shrimp`; `livingCount >= 8` → id `'sell-surplus'`, open_market.
8. `handles empty tank rescue vs broodstock shop` — zero living, cash 500, no last rescue, `rackLivingCount:0` → id `'restock-colony'` action `open_market`; cash 5000 → action `{kind:'open_shop',tab:'broodstock'}`.

- [ ] **Step 3: Run failing tests**

Run: `npx vitest run client/src/utils/nextSteps.test.ts`
Expected: FAIL — module/function `deriveNextSteps` not found.

- [ ] **Step 4: Implement `nextSteps.ts`**

Rules (collect candidates, sort by priority, slice to `DAY_BOOK_MAX_STEPS`):
- `'wrod'` priority 10: living `status === 'wrod_warning'` → tone `danger`, title `Stabilize a molting shrimp`, detail `` `${name} shows a White Ring of Death warning — test GH/KH and stabilize the water immediately.` ``, actionLabel `Open Water Prep`, `open_water_prep`.
- `'restock-colony'` priority 25 when no living shrimp: if `rackLivingCount ?? living.length === 0`, `user.cashCents < RESCUE_CASH_THRESHOLD_CENTS`, and cooldown elapsed (`lastRescueAt` null or `nowMs - Date.parse(lastRescueAt) >= RESCUE_COOLDOWN_HOURS * 3_600_000`) → tone `warning`, title `Claim a Starter Rescue`, detail `No living shrimp and cash is low — open the Market to claim a free LFS Starter Rescue.`, actionLabel `Open Market`, `open_market`; else title `Restock this tank`, detail `No living shrimp here — buy broodstock for this tank in the Shop.`, actionLabel `Open Shop`, `{kind:'open_shop', tab:'broodstock'}`.
- `'remove-dead'` priority 20: any dead shrimp → tone `danger`, title `Remove dead shrimp`, singular/plural detail (`A dead shrimp is fouling the water — inspect and remove it to prevent an ammonia spike.` / `${n} dead shrimp are fouling the water — inspect and remove them to prevent an ammonia spike.`), actionLabel `Inspect Dead Shrimp`, `inspect_shrimp` first dead id.
- `'water-quality'` priority 30: only fresh readings (`isTestReadingFresh(r,param,nowMs)`): ammonia ≥ 0.25, nitrite ≥ 0.25, nitrate ≥ 40. Build parts like `TAN 0.6 ppm`, `NO2 0.5 ppm`, `NO3 45 ppm`; detail `` `Latest tests show ${parts.join(', ')}. A partial water change dilutes them.` ``; tone `danger` if ammonia ≥ 0.5 or nitrite ≥ 0.5 else `warning`; title `Dilute water toxins`, actionLabel `Open Water Prep`, `open_water_prep`.
- Uncycled priority 40 when `!tank.isCycled`:
  - no filter installed & inventory has any `EQUIPMENT_CATALOG` entry with `slot === 'filter'` qty > 0 → id `'install-filter'`, title `Install a filter`, detail uses that filter's `displayName`, tone `warning`, actionLabel `Open Hardware & Scape`, `open_hardware`.
  - no filter installed & none in inventory → id `'buy-filter'`, title `Buy a filter for this tank`, detail `New tanks need a filter installed before they can cycle — pick up a Sponge Filter in the Shop.`, tone `warning`, actionLabel `Open Shop`, `{kind:'open_shop',tab:'hardware'}`.
  - filter installed → id `'cycle-tank'`, title `Cycle this tank`, detail `Dose bottled bacteria or seed a mature sponge, then wait for TAN and NO2 to clear before adding shrimp.`, tone `warning`, actionLabel `Open Cycling Tools`, `open_water_prep`.
- `'water-tests'` priority 50: `const brackish = isMarketplaceBrackish(living, r); const required = getRequiredTestParams(brackish);` any required param not fresh (`!isTestReadingFresh(r,param,nowMs)`): if no test capability (`tool_liquid_test_kit` qty >0 || `tool_gh_kh_kit` qty >0 || `user.hasTdsPen` || `user.hasRefractometer`) → title `Restock water tests`, detail `Water Log readings are missing or stale and no test reagents are left — pick up a Master Kit or GH/KH refill in the Shop.`, tone `warning`, actionLabel `Open Shop`, `{kind:'open_shop',tab:'chem'}`; else title `Test your water`, detail `Water Log readings are missing or stale (>24h). Test to reveal exact parameters and free NH3.`, tone `warning`, actionLabel `Open Test Kit`, `open_test_kit`.
- `'top-off'` priority 60: `tank.waterVolumePct < LOW_WATER_LEVEL_PCT` → tone `tank.waterVolumePct < 88 ? 'warning' : 'info'`, title `Top off evaporation`, detail `` `Water level is ${Math.round(tank.waterVolumePct)}% — evaporation concentrates TDS, GH, and KH.` ``, actionLabel `Open Water Prep`, `open_water_prep`.
- `'feed-hungry'` priority 70: living with `foodLevel < HUNGRY_FOOD_THRESHOLD` (`n` count). If any `CONSUMABLE_CATALOG` category `'food'` has qty > 0 → tone `info`, title `Feed hungry shrimp`, actionLabel `Select Feed`, `select_tool` `feed`; detail `${n} shrimp ${n===1?'is':'are'} below ${HUNGRY_FOOD_THRESHOLD}% food. ` + (selected food qty > 0 ? `` `Drop ${selectedFoodDef?.displayName ?? 'food'} by selecting Feed and clicking the tank.` `` : `Your selected food is empty — pick another food in the Feed selector.`). If no food owned → tone `warning`, title `Restock shrimp food`, detail `Shrimp are getting hungry and no food is left — pick up pellets or snowflake in the Shop.`, actionLabel `Open Shop`, `{kind:'open_shop',tab:'food'}`.
- `'inspect-breeding'` priority 80: first living adult with `isSaddled || isBerried` → tone `info`, title `Inspect breeding stock`, detail `${name} is ${isBerried ? 'berried with eggs' : 'saddled and ready to molt'}. Open the Grading Cup to check lineage and plan your line.`, actionLabel `Inspect`, `inspect_shrimp` id.
- `'meet-colony'` priority 90: `!hasInspectedColony && living.length > 0` → tone `info`, title `Meet your colony`, detail `Click a shrimp in the tank or pick one from the roster to open its Grading Cup and check sex, grade, and lineage.`, actionLabel `Select Net`, `select_tool` `net`.
- `'sell-surplus'` priority 100: `living.length >= SURPLUS_SHRIMP_COUNT` → tone `info`, title `Turn surplus shrimp into cash`, detail `` `This tank has ${living.length} living shrimp. Select culls or a graded pack in the Market to sell.` ``, actionLabel `Open Market`, `open_market`.

Name = `shrimp.nickname?.trim() || getSpeciesDef(...)?.displayName || speciesId` (import `getSpeciesDef` from shared).

- [ ] **Step 5: Run tests + client typecheck**

Run: `npx vitest run client/src/utils/nextSteps.test.ts && npm run typecheck -w @shrimply/client`
Expected: all tests PASS, typecheck clean.

- [ ] **Step 6: Commit**

```bash
git add client/src/utils/shopTabs.ts client/src/utils/nextSteps.ts client/src/utils/nextSteps.test.ts
git commit -m "feat(client): derive day book next steps from tank state"
```

---

### Task 2: Activity Log & Action Confirmation Utilities

**Files:**
- Create: `client/src/utils/activityLog.ts`
- Test: `client/src/utils/activityLog.test.ts`

**Interfaces:**
- Consumes: `SimulationEvent`, `SimulationEventType`, `TankAction`, catalog getters/catalogs (`getConsumableDef`, `getDecorItem`, `getEquipmentDef`, `getSubstrateDef`, `getHatItem`, `WATER_MIX_PROFILES`) from `@shrimply/shared`.
- Produces:
  ```ts
  export const MAX_ACTIVITY_ENTRIES = 80;
  export const ACTIVITY_DEDUPE_WINDOW_MS = 5_000;
  export type ActivityKind = 'success' | 'warning' | 'danger' | 'info';
  export interface ActivityEntry {
    id: string; type: SimulationEventType | 'CLIENT_CONFIRM';
    kind: ActivityKind; message: string; timestamp: string;
    tankId?: string; tankName?: string; fingerprint: string;
  }
  export interface ActivityContext {
    tankId?: string | null; tankName?: string | null;
    timestamp: string; maxEntries?: number;
  }
  export function activityKindForEvent(type: SimulationEventType): ActivityKind;
  export function appendSimulationEvents(
    existing: readonly ActivityEntry[], events: readonly SimulationEvent[], context: ActivityContext,
  ): ActivityEntry[];
  export function appendClientConfirmation(
    existing: readonly ActivityEntry[],
    params: { message: string; kind?: ActivityKind; tankId?: string | null;
      tankName?: string | null; timestamp: string; maxEntries?: number },
  ): ActivityEntry[];
  export function describeActionConfirmation(action: TankAction): string | null;
  ```

- [ ] **Step 1: Write failing tests in `activityLog.test.ts`**
1. `maps event types to activity kinds` — assert samples: `SHRIMP_DIED` danger, `WROD_WARNING` danger, `SOIL_EXHAUSTED` warning, `TANK_CYCLED` success, `SHRIMP_HATCHED` success, `TANK_COMMISSIONED` success, `CULL_TANK_SET` success, fallback info for e.g. `SHRIMP_MATURED` if not mapped (choose explicit mapping below).
2. `appends events in order with context and timestamp` — two events with `tankId:'t1', tankName:'Tank #1', timestamp:'2026-01-01T00:00:00.000Z'`; length 2; fields copied; ids unique; empty events array returns existing unchanged.
3. `dedupes repeated tail batch within window but preserves same-batch duplicates and later repeats` — append batch `[A]` at `t0`, append `[A]` at `t0+1000ms` → still length 1; append batch `[A, A]` at `t0+2000ms` → length 3; append `[A]` at `t0+8000ms` → length 4.
4. `caps entries retaining newest` — `maxEntries: 3`, append 5 events → length 3 and messages match last 3.
5. `appends client confirmations with kind and context` — default kind `info`, explicit `success` honored, message stored, cap respected.
6. `describes confirmations for actions without server events` — `FEED` with `food_basic_pellet` contains `Basic Pellet` (or catalog displayName); `TEST_WATER` master contains `TAN`; `TOP_OFF` RO mentions pure RO; `SCRAPE_ALGAE` returns string; `EAT_PELLET`, `SEED_SPONGE`, `HOT_SWAP_UGF`, `SET_CULL_TANK` return `null`.

- [ ] **Step 2: Run failing tests**

Run: `npx vitest run client/src/utils/activityLog.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `activityLog.ts`**

Mapping:
- danger: `SHRIMP_DIED`, `WROD_WARNING`, `EGGS_DROPPED`, `OSMOTIC_SHOCK`, `OFFLINE_SAFETY_CLAMPED`, `AMMONIA_STALL`
- warning: `SOIL_EXHAUSTED`
- success: `TANK_COMMISSIONED`, `TANK_CYCLED`, `SPONGE_SEEDED`, `SPONGE_RINSED`, `SULAWESI_85_PREP_STARTED`, `UGF_HOT_SWAPPED`, `STARTER_RESCUE`, `SHRIMP_BERRIED`, `SHRIMP_HATCHED`, `WHIMSICAL_MUTATION`, `SHRIMP_MATURED`, `CULL_TANK_SET`
- info: everything else (including `SHRIMP_DIED`? no it's danger; default info)

Fingerprint format: `${event.type}|${event.message}|${event.shrimpId ?? ''}|${event.speciesId ?? ''}`. Dedupe: if `events.length > 0` and existing length ≥ events length and the tail `events.length` entries' fingerprints equal incoming fingerprints in order and `Math.abs(Date.parse(context.timestamp) - Date.parse(existingTail[0].timestamp)) <= ACTIVITY_DEDUPE_WINDOW_MS`, return existing (same reference). Otherwise append each incoming as entry with `id = `${context.timestamp}-${existing.length + i}-${event.type}``, `timestamp = context.timestamp`, `tankId: context.tankId ?? undefined`, `tankName: context.tankName ?? undefined`, `fingerprint`; cap to `context.maxEntries ?? MAX_ACTIVITY_ENTRIES` (slice newest). For client confirmation: fingerprint `CLIENT_CONFIRM|${message}`, `id = `${timestamp}-${existing.length}-CLIENT_CONFIRM``, type `'CLIENT_CONFIRM'`, kind default `info`, cap newest.

`describeActionConfirmation` exact messages:
- `TEST_WATER`: master → `Water test complete — TAN, NO2, NO3, and pH updated.`; gh_kh → `GH/KH test complete — readings updated.`
- `CHECK_TDS` → `TDS check complete — reading updated.`; `CHECK_SALINITY` → `Refractometer reading complete — salinity updated.`
- `WATER_CHANGE` → `` `Performed ${action.percent}% water change (${WATER_MIX_PROFILES[action.waterMix]?.displayName ?? action.waterMix}).` ``
- `TOP_OFF` → `Topped off evaporation with pure RO water.` / `Topped off evaporation with dechlorinated tap water.`
- `DOSE_AMMONIA` → `Dosed liquid ammonia (+2.0 ppm TAN).`; `DOSE_BACTERIA` → `Dosed bottled nitrifying bacteria.`
- `FEED` → `` `Dropped ${getConsumableDef(action.foodItemId)?.displayName ?? 'food'} into the tank.` ``
- `SCRAPE_ALGAE` → `Scrubbed algae from the glass.`
- `INSTALL_EQUIPMENT` → `` `${getEquipmentDef(action.itemId)?.displayName ?? 'Equipment'} installed.` ``
- `SET_TEMP` → `` `Thermostat target set to ${action.targetTemp}°C.` ``
- `ADD_BOTANICAL` → `` `${getConsumableDef(action.itemId)?.displayName ?? 'Botanical'} added to the tank.` ``
- `RESET_SUBSTRATE` → `` `Substrate reset to ${getSubstrateDef(action.substrateId)?.displayName ?? action.substrateId}.` ``
- `TRANSFER_SHRIMP` → `Shrimp transferred with drip acclimation.` / `Shrimp transferred.`
- `REMOVE_DEAD_SHRIMP` → `Removed dead shrimp from the tank.`
- `RENAME_TANK` → `` `Tank renamed to ${action.name}.` ``; `RENAME_SHRIMP` → `Shrimp nickname saved.`
- `PLACE_DECOR` → `` `Placed ${getDecorItem(action.itemId)?.displayName ?? 'decor'} in the tank.` ``; `MOVE_DECOR` → `Decor moved.`; `FLIP_DECOR` → `Decor flipped.`; `REMOVE_DECOR` → `Decor returned to inventory.`
- `EQUIP_HAT` → `action.hatId === null ? 'Shrimp hat removed.' : `` `Equipped ${getHatItem(action.hatId)?.displayName ?? 'hat'}.` ``
- `EAT_PELLET`, `PREP_SULAWESI_85`, `SEED_SPONGE`, `RINSE_SPONGE`, `HOT_SWAP_UGF`, `SET_CULL_TANK` → `null`.

- [ ] **Step 4: Run tests + client typecheck**

Run: `npx vitest run client/src/utils/activityLog.test.ts && npm run typecheck -w @shrimply/client`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add client/src/utils/activityLog.ts client/src/utils/activityLog.test.ts
git commit -m "feat(client): add activity log helpers and action confirmations"
```

---

### Task 3: Shop Deep Links & Dead-End Control Fixes

**Files:**
- Modify: `client/src/components/ShopModal.tsx`, `client/src/App.tsx`, `client/src/components/TestKitModal.tsx`, `client/src/components/WaterPrepModal.tsx`, `client/src/components/GradingCupModal.tsx`

**Interfaces:**
- Consumes: `SHOP_TABS`, `ShopTab` from `../utils/shopTabs`.
- Produces:
  - `ShopModalProps.initialTab?: ShopTab`
  - `TestKitModalProps.onOpenShop: (tab?: ShopTab) => void`
  - `WaterPrepModalProps.onOpenShop: (tab?: ShopTab) => void`
  - `GradingCupModalProps.onOpenShop?: (tab?: ShopTab) => void`
  - App `openShop(tab?: ShopTab): void` closes other action modals before opening Shop.

- [ ] **Step 1: Update `ShopModal.tsx`** — remove local `SHOP_TABS`/`ShopTab`, import them from `../utils/shopTabs`; add optional `initialTab?: ShopTab`; initialize `useState<ShopTab>(initialTab ?? 'broodstock')`.

- [ ] **Step 2: Wire Shop opening in `App.tsx`** — add `const [shopTab, setShopTab] = useState<ShopTab | undefined>(undefined);` and callback `openShop(tab?)` that sets `showTestKit=false`, `showWaterPrep=false`, `showHardware=false`, `selectedShrimpId=null`, `shopTab=tab`, `showShop=true`. Pass `onOpenShop={() => openShop()}` to `TopBar`; pass `initialTab={shopTab}` to `ShopModal` and reset `showShop`/`shopTab` on close; pass `onOpenShop={openShop}` to `TestKitModal`, `WaterPrepModal`, `GradingCupModal`.

- [ ] **Step 3: Fix `TestKitModal.tsx` dead ends** — add `onOpenShop` prop. Keep test buttons disabled when reagent count is 0, and render enabled `<button type="button" className="btn-small" onClick={() => onOpenShop('chem')}>Restock Master Kit in Shop</button>` when `masterLeft <= 0` (and analogous `Restock GH/KH Kit in Shop` when `ghKhLeft <= 0`). Make TDS Pen and Refractometer buttons enabled when unowned: label stays `Buy TDS Pen in Shop` / `Buy Refractometer in Shop`, click calls `onOpenShop('chem')`; when owned, click runs the existing check action.

- [ ] **Step 4: Fix `WaterPrepModal.tsx` dead ends** — add `onOpenShop` prop. When `!canUseMix && mixDisabledReason`, keep the explanation and add an enabled `Open Shop` button calling `onOpenShop('chem')`. In the Top-Off section when `!user.hasRodiUnit`, add a muted note and enabled `Get RO/DI Unit in Shop` button calling `onOpenShop('chem')` alongside the existing disabled RO button. In the Sulawesi 8.5 section when `!user.hasRodiUnit || (user.inventory['min_sulawesi_85'] ?? 0) <= 0`, add an enabled `Open Shop` button calling `onOpenShop('chem')`. In the substrate section when selected `resetSubId` inventory is 0, add an enabled `Open Substrate Shop` button calling `onOpenShop('substrates')`.

- [ ] **Step 5: Fix `GradingCupModal.tsx` dead end** — add optional `onOpenShop` prop; when `!user.hasDripKit`, render an enabled `Open Shop` button next to the unavailable drip-kit note that calls `onOpenShop('chem')`.

- [ ] **Step 6: Verify**

Run: `npm run typecheck -w @shrimply/client`
Expected: clean. Manual browser check (against running dev server `http://localhost:5173`): open Test Kit, click `Buy TDS Pen in Shop` → Test Kit closes, Shop opens on `Test & Water Chem` tab, only one dialog/backdrop is present; open Water Prep with a mix requiring RO/DI → `Open Shop` closes Water Prep and opens Shop on `Test & Water Chem`.

- [ ] **Step 7: Commit**

```bash
git add client/src/components/ShopModal.tsx client/src/App.tsx client/src/components/TestKitModal.tsx client/src/components/WaterPrepModal.tsx client/src/components/GradingCupModal.tsx
git commit -m "feat(client): add shop deep links to unavailable gear prompts"
```

---

### Task 4: Day Book Preferences, Component & App Integration

**Files:**
- Create: `client/src/utils/dayBookPrefs.ts`
- Test: `client/src/utils/dayBookPrefs.test.ts`
- Create: `client/src/components/DayBook.tsx`
- Modify: `client/src/App.tsx`, `client/src/styles.css`

**Interfaces:**
- Consumes: `deriveNextSteps`, `NextStep`, `NextStepAction` from `../utils/nextSteps`.
- Produces:
  ```ts
  // dayBookPrefs.ts
  export const DAY_BOOK_COLLAPSED_KEY = 'shrimply.daybook.collapsed';
  export const DAY_BOOK_INSPECTED_KEY = 'shrimply.daybook.inspectedTankIds';
  export function loadDayBookCollapsed(): boolean;
  export function saveDayBookCollapsed(collapsed: boolean): void;
  export function loadInspectedTankIds(): string[];
  export function saveInspectedTankIds(tankIds: readonly string[]): void;

  // DayBook.tsx
  export interface DayBookProps {
    steps: readonly NextStep[];
    collapsed: boolean;
    onToggleCollapsed: () => void;
    onRunStep: (step: NextStep) => void;
  }
  export function DayBook(props: DayBookProps): JSX.Element;
  ```

- [ ] **Step 1: Write failing tests in `dayBookPrefs.test.ts`**
1. `falls back safely when window/localStorage are unavailable` — with no `window`, loaders return `false` and `[]`, savers do not throw.
2. `round-trips collapsed flag and inspected tank ids` — use `vi.stubGlobal('window', { localStorage: memoryStorage })` with an in-memory `getItem/setItem/removeItem` map; save/load both values; assert keys used.
3. `ignores corrupt stored values` — invalid JSON in inspected key returns `[]`; array containing non-strings filters to strings.
Clean up with `vi.unstubAllGlobals()`.

- [ ] **Step 2: Run failing tests**

Run: `npx vitest run client/src/utils/dayBookPrefs.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `dayBookPrefs.ts`** with `try/catch` around `typeof window === 'undefined'` and `window.localStorage` access; `loadDayBookCollapsed` returns `localStorage.getItem(KEY) === '1'`; `saveDayBookCollapsed` writes `'1'`/`'0'`; inspected ids parse `JSON.parse`, keep only strings, return `[]` on error; save writes `JSON.stringify(tankIds)`.

- [ ] **Step 4: Build `DayBook.tsx`** — use `useId` for panel id; render `<section className="day-book" aria-label="Breeder's Day Book next steps">`; header row with title `BREEDER'S DAY BOOK`, summary `steps.length === 0 ? 'All calm' : `${steps.length} next step${steps.length === 1 ? '' : 's'}``, and toggle button `aria-expanded={!collapsed}` `aria-controls={panelId}` labelled `Hide`/`Show`. When expanded: if `steps.length === 0`, render `<p className="muted-note">Tank is stable — no urgent next steps. Keep an eye on the Water Log and enjoy the colony.</p>`; else `<ol id={panelId} className="day-book-list">` with each `<li className={`day-book-step tone-${step.tone}`}>` showing `<strong>{step.title}</strong>`, `<p className="muted-note">{step.detail}</p>`, and action button with class `btn-small btn-warning` when `step.tone === 'danger'` else `btn-small btn-accent`, `onClick={() => onRunStep(step)}` labelled `{step.actionLabel}`.

- [ ] **Step 5: Add CSS in `styles.css`** for `.day-book`, `.day-book-header`, `.day-book-title`, `.day-book-summary`, `.day-book-list` (grid `repeat(auto-fit, minmax(210px, 1fr))`), `.day-book-step` (cream-dark card, left border 4px sage-dark), `.tone-warning` border-left terracotta, `.tone-danger` border-left danger; ensure wrapping on narrow screens.

- [ ] **Step 6: Wire `App.tsx`**
- Add state `dayBookCollapsed` initialized `loadDayBookCollapsed()`, `inspectedTankIds` initialized `new Set(loadInspectedTankIds())`, and clock `nowMs` initialized `Date.now()` with a 30s `setInterval` updating it (cleanup on unmount).
- `toggleDayBook` flips state and calls `saveDayBookCollapsed(next)`.
- `handleInspectShrimp(shrimpId: string | null)` sets selected shrimp; when non-null and active tank exists, add active tank id to `inspectedTankIds`, persist via `saveInspectedTankIds([...next])`; replace non-null `setSelectedShrimpId` uses from canvas `onSelectShrimp`, `TankRosterPanel.onInspect`, and Day Book inspect action with this handler; clear/close uses can remain null setter.
- Compute `rackLivingCount = tanks.reduce((sum, t) => sum + t.livingCount, 0)`; `const nextSteps = useMemo(() => activeTank && user ? deriveNextSteps({ tank: activeTank, user, selectedFoodId, nowMs, hasInspectedColony: inspectedTankIds.has(activeTank.id), rackLivingCount }) : [], [activeTank, user, selectedFoodId, nowMs, inspectedTankIds, rackLivingCount]);`
- `handleRunNextStep(step: NextStep)`: switch on `step.action.kind` — `open_test_kit` → `setShowTestKit(true)`; `open_water_prep` → `setShowWaterPrep(true)`; `open_hardware` → `setShowHardware(true)`; `open_market` → `void handleOpenMarket()`; `open_shop` → `openShop(step.action.tab)`; `select_tool` → `setActiveTool(step.action.tool)`; `inspect_shrimp` → `handleInspectShrimp(step.action.shrimpId)`.
- Render `<DayBook steps={nextSteps} collapsed={dayBookCollapsed} onToggleCollapsed={toggleDayBook} onRunStep={handleRunNextStep} />` inside the `activeTank` branch between `<OfflineGraceBanner ... />` and `.workbench-layout`.

- [ ] **Step 7: Verify**

Run: `npx vitest run client/src/utils/dayBookPrefs.test.ts && npm run typecheck -w @shrimply/client`
Manual browser: fresh account shows `Meet your colony`; clicking `Select Net` and then a shrimp clears it on re-render; Hide persists collapsed state after reload; each action button opens the matching tool/modal.

- [ ] **Step 8: Commit**

```bash
git add client/src/utils/dayBookPrefs.ts client/src/utils/dayBookPrefs.test.ts client/src/components/DayBook.tsx client/src/App.tsx client/src/styles.css
git commit -m "feat(client): add collapsible Breeder's Day Book next steps"
```

---

### Task 5: Tank Activity Feed & Event Capture

**Files:**
- Create: `client/src/components/TankActivityFeed.tsx`
- Modify: `client/src/App.tsx`, `client/src/styles.css`

**Interfaces:**
- Consumes: `appendSimulationEvents`, `appendClientConfirmation`, `ActivityEntry`, `ActivityKind` from `../utils/activityLog`.
- Produces:
  ```ts
  export interface TankActivityFeedProps {
    entries: readonly ActivityEntry[];
    onClear: () => void;
  }
  export function TankActivityFeed(props: TankActivityFeedProps): JSX.Element;
  ```

- [ ] **Step 1: Build `TankActivityFeed.tsx`** — section `<section className="activity-panel" aria-label="Tank activity feed">`; header `TANK ACTIVITY`, local `expanded` state and `PREVIEW_ACTIVITY_COUNT = 4`; `entries.length > 0` renders Clear button (`onClear`) and list newest-first (`entries.slice().reverse()` then slice to 4 unless expanded); each `<li className={`activity-item activity-kind-${entry.kind}`}>` with `<span className="activity-badge" aria-hidden="true">{icon}</span>` where icon map `{ success: '✓', warning: '▲', danger: '!', info: '•' }`, message text, and a temporary static `<time dateTime={entry.timestamp}>{new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>` (Task 7 replaces this with `formatElapsedAgo` using `nowMs`), plus optional `<span className="activity-tank">{entry.tankName}</span>` when present. When more than 4 entries render button toggling `View all (${entries.length})` / `Show latest`. Empty state muted text `Tank is quiet — events will appear here.`

- [ ] **Step 2: Add CSS** for `.activity-panel` matching `.clipboard-panel` look, header row, `.activity-list` (list-style none, gap 6px, max-height ~260px overflow-y auto), `.activity-item` two-column grid with 18px badge, `.activity-badge`, `.activity-kind-success/warning/danger/info` colors, `.activity-meta`/`.activity-tank`, and `.workbench-side` flex column with gap 14px.

- [ ] **Step 3: Wire event capture in `App.tsx`**
- Add `const [activityEntries, setActivityEntries] = useState<ActivityEntry[]>([]);`
- Add `recordEvents(events, context?)` appending via `appendSimulationEvents` with fresh `new Date().toISOString()`; add `recordConfirmation(message, kind='info', context?)` appending via `appendClientConfirmation`; add `notifyEvents(events?)` that notifies last event message with suffix ` (+${n} more in Tank Activity)` when multiple; remove `notifyLastEvent`.
- Route every server event source through these: `loadRackAndSelect` (rack events without tank context; detail events with `{tankId, tankName}`; toast combined list last), 1Hz tick refetch (`detail.events` with tank context), periodic sync fetch (`detail.events` with tank context), `handleSelectTank` (detail events with context), `handleAction` (detail events with detail tank context, rack events without context; toast combined list last), `handleCommissionTank` (detail events with new tank context; toast server event if present else existing message), `handleOpenMarket` (`m.events`), `handleRescue` (`res.events` with tank context).
- Add client confirmations: `handleBuy` after success calls `recordConfirmation(res.message, 'success', res.tank ? { tankId: res.tank.id, tankName: res.tank.name } : undefined)` and existing `notify(res.message)`; `handleSell` computes sale message once, records confirmation kind `success` with `res.tank` context, and notifies it; `handleLogout` calls `setActivityEntries([])`.
- Replace direct `<WaterLogClipboard ... />` child of `.workbench-layout` with `<div className="workbench-side"><WaterLogClipboard ... /><TankActivityFeed entries={activityEntries} onClear={() => setActivityEntries([])} /></div>`.

- [ ] **Step 4: Verify**

Run: `npx vitest run client/src/utils/activityLog.test.ts && npm run typecheck -w @shrimply/client`
Manual browser: after a multi-event action/catch-up all messages appear in Activity newest-first; Clear empties; duplicate initial load events do not double up; purchase/sale messages appear.

- [ ] **Step 5: Commit**

```bash
git add client/src/components/TankActivityFeed.tsx client/src/App.tsx client/src/styles.css
git commit -m "feat(client): add persistent tank activity feed"
```

---

### Task 6: Action Gate, Confirmations & Pending States

**Files:**
- Create: `client/src/utils/actionGate.ts`
- Test: `client/src/utils/actionGate.test.ts`
- Modify: `client/src/App.tsx`, `client/src/components/TestKitModal.tsx`, `client/src/components/WaterPrepModal.tsx`, `client/src/components/HardwareModal.tsx`, `client/src/components/GradingCupModal.tsx`, `client/src/components/TankRosterPanel.tsx`

**Interfaces:**
- Consumes: `describeActionConfirmation` from `../utils/activityLog`; `recordConfirmation` inside `App.tsx`.
- Produces:
  ```ts
  // actionGate.ts
  export interface ActionGate {
    isPending(): boolean;
    tryBegin(background: boolean): boolean;
    end(background: boolean): void;
  }
  export function createActionGate(): ActionGate;
  ```
  Component prop additions: `actionPending: boolean` on `TestKitModal`, `WaterPrepModal`, `HardwareModal`, `GradingCupModal`, `TankRosterPanel`. App `handleAction(action: TankAction, options?: { background?: boolean }): Promise<boolean>`.

- [ ] **Step 1: Write failing tests in `actionGate.test.ts`**
1. `blocks a second foreground action while one is pending` — first `tryBegin(false)` true, second false; `end(false)` then next true.
2. `allows background actions while foreground pending without clearing lock on background end` — foreground begin; `tryBegin(true)` true; `end(true)`; `isPending()` still true; second foreground still false.
3. `background begin/end never sets pending state` — fresh gate `tryBegin(true)` true, `isPending()` false, `end(true)` still false.

- [ ] **Step 2: Run failing tests**

Run: `npx vitest run client/src/utils/actionGate.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `actionGate.ts`** as a closure with `let pending = false`; `tryBegin(background)` returns true immediately if `background`, otherwise false if pending else sets pending true and returns true; `end(background)` clears pending only when `!background`.

- [ ] **Step 4: Wire gate + confirmations in `App.tsx`**
- Add `const actionGateRef = useRef(createActionGate()); const [actionPending, setActionPending] = useState(false); const lastScrapeConfirmRef = useRef(0);`
- Change `handleAction` to accept optional `{ background?: boolean }`: if no activeTank return false; `const background = options?.background === true; if (!actionGateRef.current.tryBegin(background)) return false; if (!background) setActionPending(true);` then in `try` keep existing request/state/event updates; if neither detail events nor rack events were present, `const confirmation = describeActionConfirmation(action);` for `SCRAPE_ALGAE` only notify/record when `Date.now() - lastScrapeConfirmRef.current >= 5000` (update ref), otherwise record confirmation `info` with `{tankId: detail.tank.id, tankName: detail.tank.name}` and `notify(confirmation)` (skip when null). In `finally`: `if (!background) { actionGateRef.current.end(false); setActionPending(false); }`. Error path remains existing error toast and returns false.
- Update canvas callbacks in App: `onEatPellet` calls `void handleAction({type:'EAT_PELLET',...}, { background: true })`; `onScrapeAlgae` calls `void handleAction({type:'SCRAPE_ALGAE', amount:12}, { background: true })`; `onFeedAt` stays foreground.
- Add pending hint in stage caption: append `{actionPending ? ' · Syncing…' : ''}`.
- Pass `actionPending={actionPending}` to `TankRosterPanel`, `TestKitModal`, `WaterPrepModal`, `HardwareModal`, `GradingCupModal`. In each component add prop and include `actionPending` in `disabled` for every button whose click invokes `onAction`/`onFeed`/`onScrape` (keep close/shop-link buttons usable). In `TankRosterPanel`, disable the Drop Food and Scrape Algae quick buttons; in `GradingCupModal`, disable remove-dead, save name, move, cull, and hat-equip buttons; in `HardwareModal`, disable rename/cull/install/add-botanical/move/flip/remove/place buttons; in modals keep existing disabled conditions combined with `|| actionPending`.

- [ ] **Step 5: Verify**

Run: `npx vitest run client/src/utils/actionGate.test.ts && npm run typecheck -w @shrimply/client`
Manual browser: double-click a test reagent button quickly → only one test is consumed; feed double-click drops one pellet; while request is pending relevant buttons are disabled and caption shows `Syncing…`; shrimp eating pellets still happens automatically during drag/feed; scrape drag still works with at most one toast/activity confirmation per 5s.

- [ ] **Step 6: Commit**

```bash
git add client/src/utils/actionGate.ts client/src/utils/actionGate.test.ts client/src/App.tsx client/src/components/TestKitModal.tsx client/src/components/WaterPrepModal.tsx client/src/components/HardwareModal.tsx client/src/components/GradingCupModal.tsx client/src/components/TankRosterPanel.tsx
git commit -m "feat(client): guard in-flight actions and confirm quiet actions"
```

---

### Task 7: Time Helper, Live Stale Timestamps & Active Poll Cadence

**Files:**
- Create: `client/src/utils/time.ts`
- Test: `client/src/utils/time.test.ts`
- Modify: `client/src/components/WaterLogClipboard.tsx`, `client/src/components/TankActivityFeed.tsx`, `client/src/App.tsx`

**Interfaces:**
- Consumes: `STALE_TEST_HOURS` from `@shrimply/shared`.
- Produces:
  ```ts
  export function formatElapsedAgo(iso: string, nowMs: number): string;
  export function isTestReadingStale(iso: string, nowMs: number): boolean;
  ```
  `WaterLogClipboardProps` gains `nowMs: number`; `TankActivityFeedProps` gains `nowMs: number`.

- [ ] **Step 1: Write failing tests in `time.test.ts`**
1. `formats elapsed time buckets` — 30s → `just now`, 5m → `5m ago`, 3h → `3h ago`, 50h → `2d ago`.
2. `future and invalid timestamps are safe` — future → `just now`; invalid string → `unknown`.
3. `flags readings stale at 24h` — 23h ago false, exactly 24h ago true, invalid false.

- [ ] **Step 2: Run failing tests**

Run: `npx vitest run client/src/utils/time.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `time.ts`** — parse timestamp; if NaN return `'unknown'` / `false`; `formatElapsedAgo` replicates existing Water Log buckets (`<2m` just now, `<60m` `${floor(mins)}m ago`, `<48h` `${floor(hours)}h ago`, else `${floor(hours/24)}d ago`) with future clamped to now; `isTestReadingStale` returns `nowMs - parsed >= STALE_TEST_HOURS * 3_600_000`.

- [ ] **Step 4: Use helper for live timestamps**
- `WaterLogClipboard.tsx`: remove local `formatAgo`; add `nowMs` prop; use `formatElapsedAgo(reading.testedAt, nowMs)` and `isTestReadingStale(reading.testedAt, nowMs)` for stale row class; pass `nowMs={nowMs}` from App.
- `TankActivityFeed.tsx`: add `nowMs` prop; replace `toLocaleTimeString` usage with `<time dateTime={entry.timestamp}>{formatElapsedAgo(entry.timestamp, nowMs)}</time>`; pass `nowMs={nowMs}` from App.

- [ ] **Step 5: Faster active-tab polling in `App.tsx`**
Replace the 45s `setInterval` sync effect with chained `setTimeout` polling using constants `ACTIVE_TANK_POLL_MS = 12_000` and `IDLE_TANK_POLL_MS = 45_000`. On each tick compute `const active = isUserActive(); const delay = active ? ACTIVE_TANK_POLL_MS : IDLE_TANK_POLL_MS;` skip fetch if `pollInFlightRef.current` is true; fetch `api.getTank(activeTankId, { active })`, update user/tank and record/notify detail events with tank context, ignore errors, then schedule next timeout. Use a `cancelled` flag and clear timeout on cleanup; key effect deps on `user?.id`, `activeTank?.id`, `isUserActive`, and stable event callbacks (not the full `user`/`activeTank` objects) so actions do not postpone the next poll. Add `const pollInFlightRef = useRef(false);`.

- [ ] **Step 6: Verify**

Run: `npx vitest run client/src/utils/time.test.ts && npm run typecheck -w @shrimply/client`
Manual browser: Water Log relative timestamps update without a server action after 2 minutes; Activity timestamps update; active tab polls ~12s (visible in network tab), hidden/idle waits ~45s.

- [ ] **Step 7: Commit**

```bash
git add client/src/utils/time.ts client/src/utils/time.test.ts client/src/App.tsx client/src/components/WaterLogClipboard.tsx client/src/components/TankActivityFeed.tsx
git commit -m "feat(client): refresh stale timestamps and speed up active tank polling"
```

---

### Task 8: Canvas Click Feedback Pulses & Final Verification

**Files:**
- Modify: `client/src/game/renderer.ts`, `client/src/hooks/useTankCanvas.ts`

**Interfaces:**
- Consumes: existing `renderTankCanvas` state in `renderer.ts`; `useTankCanvas` pointer handlers.
- Produces:
  ```ts
  // renderer.ts
  export interface ClickPulse { x: number; y: number; kind: 'feed' | 'scrape'; ageSec: number; }
  // RenderContextState gains optional: pulses?: readonly ClickPulse[]
  ```
- No renderer changes needed to assets or shared logic.

- [ ] **Step 1: Add pulse rendering in `renderer.ts`** — export `ClickPulse`; add optional `pulses` to `RenderContextState`; call `drawClickPulses(ctx, pulses ?? [])` after `drawAlgaeAndGlass` and before `drawDripCup`. Implement `const PULSE_DURATION_SEC = 0.5`: for each pulse with `ageSec < PULSE_DURATION_SEC`, `const progress = ageSec / PULSE_DURATION_SEC; const radius = 2 + Math.floor(progress * 7); const x = Math.round(pulse.x); const y = Math.round(pulse.y);` draw 1px ring points at cardinal directions plus corners when progress > 0.25 using `rgba(233, 196, 106, ${1 - progress})` for feed (gold) and `rgba(255, 255, 255, ${0.8 * (1 - progress)})` for scrape.

- [ ] **Step 2: Emit/age pulses in `useTankCanvas.ts`** — import `ClickPulse` type; add `const pulsesRef = useRef<ClickPulse[]>([]);`; clear on tank switch effect (`pulsesRef.current.length = 0`). In the animation loop when `dt > 0`, increment each pulse `ageSec += dt` and splice pulses with `ageSec >= 0.5`; when reduced motion (`dt <= 0` path) clear pulses. Pass `pulses: pulsesRef.current` to both `renderTankCanvas` calls. In `handlePointerDown` feed branch, if `!reducedMotionRef.current`, push `{ x: pt.x, y: pt.y, kind: 'feed', ageSec: 0 }` (cap 8 by shifting oldest) before `onFeedAt`. In `scrubAlgaeAt`, when `newlyScrubbed && !reducedMotionRef.current`, push `{ x, y, kind: 'scrape', ageSec: 0 }` (cap 12 by shifting oldest). Do not emit pulses when `reducedMotionRef.current` is true.

- [ ] **Step 3: Final verification**

Run: `npm test && npm run typecheck && npm run build`
Expected: all Vitest files pass (existing 5 + 5 new client test files), strict typecheck clean across shared/server/client, production build succeeds.

Manual browser check: feeding shows gold click ripple and pellet; scraping shows white pixel ripples while cells vanish; `prefers-reduced-motion` emulation keeps static rendering with no ripples; all earlier Day Book/Activity/Shop/pending flows still work.

- [ ] **Step 4: Commit**

```bash
git add client/src/game/renderer.ts client/src/hooks/useTankCanvas.ts
git commit -m "feat(client): add canvas click feedback pulses for feeding and scraping"
```
