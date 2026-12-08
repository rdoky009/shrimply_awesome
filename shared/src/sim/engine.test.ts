import { describe, expect, it } from 'vitest';
import {
  DECOR_CATALOG,
  HAT_CATALOG,
  JAR_CATALOG,
  SHRIMP_CATALOG,
  SIM_CONFIG,
  TANK_WATER_BOUNDS,
  applyPlayerAction,
  applyShopPurchase,
  clampCollectiblePosition,
  clampPlacedDecorList,
  computeAlgaeHealth,
  computeComfortScore,
  computeFoodSatisfaction,
  createStarterTank,
  getEligibleWhimsicalSpecies,
  getPelletAgeSeconds,
  simulateElapsedTime,
} from '../index.js';

const BASE_TIME = '2026-01-01T00:00:00.000Z';

function addSeconds(iso: string, seconds: number): string {
  return new Date(Date.parse(iso) + seconds * 1000).toISOString();
}

describe('catalog integrity', () => {
  it('contains all 12 shrimp species, 12 decor items, 4 jar tiers, and 7 shrimp hats', () => {
    expect(SHRIMP_CATALOG).toHaveLength(12);
    expect(DECOR_CATALOG).toHaveLength(12);
    expect(JAR_CATALOG).toHaveLength(4);
    expect(HAT_CATALOG).toHaveLength(7);
  });
});

describe('pure simulation engine', () => {
  it('simulates a 1-minute tick smoothly and deterministically', () => {
    const starter = createStarterTank({ id: 'tank-1', nowIso: BASE_TIME });
    const later = addSeconds(BASE_TIME, 60);

    const resA = simulateElapsedTime(starter, later, 42);
    const resB = simulateElapsedTime(starter, later, 42);

    expect(resA).toEqual(resB);
    expect(resA.elapsedSeconds).toBe(60);
    expect(resA.state.shrimp.every((s, i) => s.foodLevel < starter.shrimp[i]!.foodLevel)).toBe(true);
    expect(resA.state.stats.waterClarity).toBeLessThan(starter.stats.waterClarity);
    expect(resA.state.stats.algaeLevel).toBeGreaterThan(starter.stats.algaeLevel);
    expect(resA.state.tankMood).toBe('thriving');
  });

  it('handles 7-day offline catch-up with sulking, algae clamping, and zero deaths', () => {
    const starter = createStarterTank({ id: 'tank-7d', nowIso: BASE_TIME });
    const sevenDaysLater = addSeconds(BASE_TIME, 7 * 24 * 3600);

    const { state, elapsedSeconds } = simulateElapsedTime(starter, sevenDaysLater, 123);

    expect(elapsedSeconds).toBe(7 * 24 * 3600);
    // Zero-death invariant: all 3 starter shrimp still exist
    expect(state.shrimp.length).toBeGreaterThanOrEqual(starter.shrimp.length);
    expect(state.shrimp.every((s) => s.foodLevel === 0)).toBe(true);
    expect(state.pellets).toHaveLength(0);
    expect(state.stats.algaeLevel).toBe(100);
    expect(state.stats.waterClarity).toBe(SIM_CONFIG.MIN_WATER_CLARITY);
    expect(state.tankMood).toBe('sulking');
    expect(state.wasSulking).toBe(true);
    expect(state.hadThickAlgae).toBe(true);
    expect(state.shrimp.every((s) => s.mood === 'sulking')).toBe(true);
    expect(state.collectibles.length).toBeLessThanOrEqual(SIM_CONFIG.MAX_COLLECTIBLES);
  });

  it('fast-forwards >30 day absences safely without killing shrimp', () => {
    const starter = createStarterTank({ id: 'tank-60d', nowIso: BASE_TIME });
    const sixtyDaysLater = addSeconds(BASE_TIME, 60 * 24 * 3600);

    const { state } = simulateElapsedTime(starter, sixtyDaysLater, 999);

    expect(state.shrimp.length).toBeGreaterThanOrEqual(3);
    expect(state.shrimp.every((s) => s.foodLevel === 0)).toBe(true);
    expect(state.pellets).toHaveLength(0);
    expect(state.stats.algaeLevel).toBe(100);
    expect(state.stats.waterClarity).toBe(SIM_CONFIG.MIN_WATER_CLARITY);
    expect(state.tankMood).toBe('sulking');
  });

  it('recovers a neglected sulking tank back to thriving and awards restoration bonus', () => {
    const starter = createStarterTank({ id: 'tank-recover', nowIso: BASE_TIME });
    const sevenDaysLater = addSeconds(BASE_TIME, 7 * 24 * 3600);
    let { state } = simulateElapsedTime(starter, sevenDaysLater, 77);
    expect(state.tankMood).toBe('sulking');

    const pearlsBefore = state.pearls;
    // Scrape algae down to sweet spot
    const scrapeRes = applyPlayerAction(state, { type: 'SCRAPE_ALGAE', amount: 80 }, sevenDaysLater);
    state = scrapeRes.state;
    expect(scrapeRes.events.some((e) => e.type === 'algae_scrape_bonus')).toBe(true);

    // Drop pellets and let hungry shrimp eat them into sweet spot (after brief sink window)
    for (let i = 0; i < 6; i++) {
      state = applyPlayerAction(state, { type: 'FEED', x: 140 + i * 5 }, sevenDaysLater).state;
    }
    const afterSink = addSeconds(sevenDaysLater, 2);
    const shrimpIds = state.shrimp.map((s) => s.id);
    for (const shrimpId of shrimpIds) {
      while (
        (state.shrimp.find((s) => s.id === shrimpId)?.foodLevel ?? 100) < 60 &&
        state.pellets.length > 0
      ) {
        const pelletId = state.pellets[0]!.id;
        state = applyPlayerAction(
          state,
          { type: 'EAT_PELLET', pelletId, shrimpId },
          afterSink,
        ).state;
      }
    }

    // Perform water refreshes spaced past cooldown
    let t = sevenDaysLater;
    let restorationTriggered = false;
    for (let i = 0; i < 4; i++) {
      t = addSeconds(t, SIM_CONFIG.WATER_REFRESH_COOLDOWN_SECONDS + 1);
      const res = applyPlayerAction(state, { type: 'REFRESH_WATER' }, t);
      state = res.state;
      if (res.events.some((e) => e.type === 'restoration_bonus')) {
        restorationTriggered = true;
      }
    }

    expect(state.tankMood).toBe('thriving');
    expect(restorationTriggered).toBe(true);
    expect(state.pearls).toBeGreaterThan(pearlsBefore);
    // Moss-Back whimsical variant is now eligible!
    expect(getEligibleWhimsicalSpecies(state)).toContain('moss_back');
  });

  it('spoils uneaten pellets after 2 hours, lowering water clarity and raising algae', () => {
    const clean = createStarterTank({ id: 'tank-clean', nowIso: BASE_TIME });
    const withPellets = createStarterTank({ id: 'tank-pellets', nowIso: BASE_TIME });
    // Make all shrimp full so they ignore the dropped pellets
    for (const s of clean.shrimp) s.foodLevel = 95;
    for (const s of withPellets.shrimp) s.foodLevel = 95;

    let fed = withPellets;
    for (let i = 0; i < 3; i++) {
      fed = applyPlayerAction(fed, { type: 'FEED', x: 140 + i * 10 }, BASE_TIME).state;
    }
    expect(fed.pellets).toHaveLength(3);

    const afterSpoil = addSeconds(BASE_TIME, SIM_CONFIG.PELLET_SPOIL_SECONDS + 120);
    const cleanRes = simulateElapsedTime(clean, afterSpoil, 10);
    const spoiledRes = simulateElapsedTime(fed, afterSpoil, 10);

    expect(spoiledRes.state.pellets).toHaveLength(0);
    expect(spoiledRes.state.stats.waterClarity).toBeLessThan(cleanRes.state.stats.waterClarity);
    expect(spoiledRes.state.stats.algaeLevel).toBeGreaterThan(cleanRes.state.stats.algaeLevel);
  });

  it('decays shrimplet hunger faster than adult hunger', () => {
    const state = createStarterTank({ id: 'tank-decay', nowIso: BASE_TIME });
    state.shrimp.push({
      id: 'baby-1',
      speciesId: 'red_cherry',
      lifeStage: 'shrimplet',
      ageSeconds: 0,
      foodLevel: SIM_CONFIG.STARTING_SHRIMP_FOOD_LEVEL,
      mood: 'thriving',
      isBerried: false,
      berriedRemainingSeconds: 0,
      x: 150,
      y: 130,
      facing: 'right',
    });

    const twoHoursLater = addSeconds(BASE_TIME, 2 * 3600);
    const res = simulateElapsedTime(state, twoHoursLater, 1);
    const adult = res.state.shrimp[0]!;
    const baby = res.state.shrimp.find((s) => s.id === 'baby-1')!;
    expect(adult.foodLevel).toBeCloseTo(65 - 2 * SIM_CONFIG.ADULT_FOOD_DECAY_PER_HOUR, 3);
    expect(baby.foodLevel).toBeCloseTo(65 - 2 * SIM_CONFIG.SHRIMPLET_FOOD_DECAY_PER_HOUR, 3);
  });

  it('handles FEED, EAT_PELLET mid-pellet sharing, and live vs offline pellet behavior', () => {
    const starter = createStarterTank({ id: 'tank-pellet-share', nowIso: BASE_TIME });
    starter.shrimp[0]!.foodLevel = 80; // hungry (< 85), needs 2 bites to hit 100
    starter.shrimp[1]!.foodLevel = 50; // hungry (< 85)
    starter.shrimp[2]!.foodLevel = 90; // full (>= 85)

    // Drop 1 pellet (3 bites)
    let state = applyPlayerAction(starter, { type: 'FEED', x: 150, pelletId: 'p1' }, BASE_TIME).state;
    expect(state.pellets).toHaveLength(1);
    expect(state.pellets[0]!.bitesRemaining).toBe(3);

    // Live mode (autoEatPellets: false) does NOT auto-eat the fresh pellet even over a 10-minute gap
    const liveRes = simulateElapsedTime(state, addSeconds(BASE_TIME, 600), {
      seed: 1,
      autoEatPellets: false,
    });
    expect(liveRes.state.pellets).toHaveLength(1);
    expect(liveRes.state.pellets[0]!.bitesRemaining).toBe(3);

    const eatTime = addSeconds(BASE_TIME, 1);

    // Shrimp 0 takes 2 bites to reach 100, leaving 1 bite
    state = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p1', shrimpId: state.shrimp[0]!.id },
      eatTime,
    ).state;
    expect(state.shrimp[0]!.foodLevel).toBe(90);
    expect(state.pellets[0]!.bitesRemaining).toBe(2);

    state = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p1', shrimpId: state.shrimp[0]!.id },
      eatTime,
    ).state;
    expect(state.shrimp[0]!.foodLevel).toBe(100);
    expect(state.pellets).toHaveLength(1);
    expect(state.pellets[0]!.bitesRemaining).toBe(1);

    // Already full (100) shrimp cannot eat the remaining bite
    const fullAttempt = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p1', shrimpId: state.shrimp[0]!.id },
      eatTime,
    ).state;
    expect(fullAttempt.pellets).toHaveLength(1);
    expect(fullAttempt.pellets[0]!.bitesRemaining).toBe(1);

    // Shrimp 1 finishes the remaining 1 bite
    state = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p1', shrimpId: state.shrimp[1]!.id },
      eatTime,
    ).state;
    expect(state.shrimp[1]!.foodLevel).toBe(60);
    expect(state.pellets).toHaveLength(0);

    // Offline catch-up (autoEatPellets: true, default) deterministically feeds hungriest (< 85) shrimp first, even over 10s
    const offlineStart = createStarterTank({ id: 'tank-offline-eat', nowIso: BASE_TIME });
    offlineStart.shrimp[0]!.foodLevel = 80;
    offlineStart.shrimp[1]!.foodLevel = 40;
    offlineStart.shrimp[2]!.foodLevel = 92; // full, ignores pellet
    const withOnePellet = applyPlayerAction(
      offlineStart,
      { type: 'FEED', x: 150, pelletId: 'p_off' },
      BASE_TIME,
    ).state;
    const offlineRes = simulateElapsedTime(withOnePellet, addSeconds(BASE_TIME, 10), {
      seed: 1,
      autoEatPellets: true,
    });
    expect(offlineRes.state.pellets).toHaveLength(0);
    // Shrimp 1 (40) was hungriest and got all 3 bites (+30 -> ~70)
    expect(offlineRes.state.shrimp[1]!.foodLevel).toBeGreaterThan(69);
    // Shrimp 2 (92) stayed full and did not eat
    expect(offlineRes.state.shrimp[2]!.foodLevel).toBeLessThan(92);
  });

  it('rejects EAT_PELLET from full shrimp (>= 85) on untouched or others partly-eaten pellets, and enforces min/max pellet age', () => {
    const starter = createStarterTank({ id: 'tank-full-gate', nowIso: BASE_TIME });
    starter.shrimp[0]!.foodLevel = 85;
    starter.shrimp[1]!.foodLevel = 90;
    starter.shrimp[2]!.foodLevel = 80;

    let state = applyPlayerAction(starter, { type: 'FEED', x: 150, pelletId: 'p_fresh' }, BASE_TIME).state;
    const eatTime = addSeconds(BASE_TIME, 1);

    // Instant bite at age 0 (< PELLET_MIN_EAT_AGE_SECONDS) is rejected even for a hungry shrimp
    const tooEarly = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p_fresh', shrimpId: state.shrimp[2]!.id },
      BASE_TIME,
    ).state;
    expect(tooEarly.shrimp[2]!.foodLevel).toBe(80);
    expect(tooEarly.pellets[0]!.bitesRemaining).toBe(3);

    // Full shrimp (>= 85) cannot eat an untouched pellet
    state = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p_fresh', shrimpId: state.shrimp[0]!.id },
      eatTime,
    ).state;
    state = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p_fresh', shrimpId: state.shrimp[1]!.id },
      eatTime,
    ).state;
    expect(state.shrimp[0]!.foodLevel).toBe(85);
    expect(state.shrimp[1]!.foodLevel).toBe(90);
    expect(state.pellets[0]!.bitesRemaining).toBe(3);

    // Hungry shrimp (80) takes bite 1 -> 90 (bitesRemaining: 2, lastEatenByShrimpId = shrimp[2])
    state = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p_fresh', shrimpId: state.shrimp[2]!.id },
      eatTime,
    ).state;
    expect(state.shrimp[2]!.foodLevel).toBe(90);
    expect(state.pellets[0]!.bitesRemaining).toBe(2);
    expect(state.pellets[0]!.lastEatenByShrimpId).toBe(state.shrimp[2]!.id);

    // Another full shrimp (90) CANNOT steal a bite from the partly eaten pellet
    state = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p_fresh', shrimpId: state.shrimp[1]!.id },
      eatTime,
    ).state;
    expect(state.shrimp[1]!.foodLevel).toBe(90);
    expect(state.pellets[0]!.bitesRemaining).toBe(2);

    // Shrimp 2 (who started the pellet) CAN continue to 100
    state = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p_fresh', shrimpId: state.shrimp[2]!.id },
      eatTime,
    ).state;
    expect(state.shrimp[2]!.foodLevel).toBe(100);
    expect(state.pellets[0]!.bitesRemaining).toBe(1);

    // Once at 100, further bites are rejected
    state = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p_fresh', shrimpId: state.shrimp[2]!.id },
      eatTime,
    ).state;
    expect(state.pellets[0]!.bitesRemaining).toBe(1);

    // Already-spoiled pellet (>= PELLET_SPOIL_SECONDS) cannot be eaten directly
    const spoiledAttempt = applyPlayerAction(
      state,
      { type: 'EAT_PELLET', pelletId: 'p_fresh', shrimpId: state.shrimp[2]!.id },
      addSeconds(BASE_TIME, SIM_CONFIG.PELLET_SPOIL_SECONDS),
    ).state;
    expect(spoiledAttempt.pellets[0]!.bitesRemaining).toBe(1);
  });

  it('applies pellet spoilage before clearing pellets during >30-day analytical fast-forward', () => {
    const clean = createStarterTank({ id: 'tank-ff-clean', nowIso: BASE_TIME });
    const withPellet = createStarterTank({ id: 'tank-ff-pellet', nowIso: BASE_TIME });
    for (const s of clean.shrimp) s.foodLevel = 95;
    for (const s of withPellet.shrimp) s.foodLevel = 95;

    const fed = applyPlayerAction(withPellet, { type: 'FEED', x: 150, pelletId: 'p_ff' }, BASE_TIME).state;
    const fortyDaysLater = addSeconds(BASE_TIME, 40 * 24 * 3600);
    const res = simulateElapsedTime(fed, fortyDaysLater, 42);

    expect(res.state.pellets).toHaveLength(0);
    expect(res.state.stats.waterClarity).toBe(SIM_CONFIG.MIN_WATER_CLARITY);
    expect(res.state.stats.algaeLevel).toBe(100);
  });

  it('computes getPelletAgeSeconds safely for valid, future, and invalid timestamps', () => {
    const baseMs = Date.parse(BASE_TIME);
    expect(getPelletAgeSeconds({ spawnedAt: BASE_TIME }, baseMs + 45_000)).toBe(45);
    expect(getPelletAgeSeconds({ spawnedAt: BASE_TIME }, baseMs - 10_000)).toBe(0);
    expect(getPelletAgeSeconds({ spawnedAt: 'not-a-date' }, baseMs)).toBe(0);
    expect(getPelletAgeSeconds({ spawnedAt: BASE_TIME }, Number.NaN)).toBe(0);
  });

  it('evaluates algae and food sweet spots accurately', () => {
    expect(computeAlgaeHealth(20)).toBe(100);
    expect(computeAlgaeHealth(0)).toBe(85);
    expect(computeAlgaeHealth(100)).toBe(0);

    expect(computeFoodSatisfaction(60)).toBe(100);
    expect(computeFoodSatisfaction(0)).toBe(0);
    expect(computeFoodSatisfaction(100)).toBe(100);
  });

  it('reduces comfort score when overcrowded beyond jar capacity', () => {
    const starter = createStarterTank({ id: 'tank-crowd', nowIso: BASE_TIME });
    const normalComfort = computeComfortScore(starter.placedDecor, 6, 'mason_jar');
    const crowdedComfort = computeComfortScore(starter.placedDecor, 9, 'mason_jar');
    expect(crowdedComfort).toBeLessThan(normalComfort);
  });

  it('detects whimsical unlock conditions accurately', () => {
    const state = createStarterTank({ id: 'tank-whim', nowIso: BASE_TIME });
    state.stats.waterClarity = 95;
    state.placedDecor.push(
      { id: 'd2', decorId: 'java_moss_clump', x: 100, y: 160, layer: 'midground', flipped: false },
      { id: 'd3', decorId: 'anubias_nana', x: 140, y: 150, layer: 'background', flipped: false },
      { id: 'd4', decorId: 'teacup_hide', x: 180, y: 165, layer: 'midground', flipped: false },
      { id: 'd5', decorId: 'moon_pebble', x: 200, y: 168, layer: 'midground', flipped: false },
    );
    state.shrimp.push({
      id: 'blue-1',
      speciesId: 'blue_dream',
      lifeStage: 'adult',
      ageSeconds: 99999,
      foodLevel: 65,
      mood: 'thriving',
      isBerried: false,
      berriedRemainingSeconds: 0,
      x: 150,
      y: 130,
      facing: 'right',
    });
    state.stats.comfortScore = computeComfortScore(
      state.placedDecor,
      state.shrimp.length,
      'apothecary_jar',
    );
    state.jarId = 'apothecary_jar';

    const eligible = getEligibleWhimsicalSpecies(state);
    expect(eligible).toContain('matcha');
    expect(eligible).toContain('boba_pearl');
    expect(eligible).toContain('starlight');

    // If any shrimp drops below 40 food, boba_pearl is no longer eligible
    state.shrimp[0]!.foodLevel = 30;
    expect(getEligibleWhimsicalSpecies(state)).not.toContain('boba_pearl');
  });

  it('hatches berried shrimp and matures shrimplets over time', () => {
    const state = createStarterTank({ id: 'tank-breed', nowIso: BASE_TIME });
    state.shrimp[0]!.isBerried = true;
    state.shrimp[0]!.berriedRemainingSeconds = SIM_CONFIG.BERRIED_INCUBATION_SECONDS;

    const afterIncubation = addSeconds(BASE_TIME, SIM_CONFIG.BERRIED_INCUBATION_SECONDS + 120);
    const hatchRes = simulateElapsedTime(state, afterIncubation, 55);

    expect(hatchRes.events.some((e) => e.type === 'shrimplet_hatched')).toBe(true);
    const shrimplets = hatchRes.state.shrimp.filter((s) => s.lifeStage === 'shrimplet');
    expect(shrimplets.length).toBeGreaterThanOrEqual(1);
  });

  it('equips, swaps, and unequips hats cleanly between wardrobe and shrimp', () => {
    const starter = createStarterTank({ id: 'tank-hats', nowIso: BASE_TIME });
    starter.ownedHats = { hat_top_hat: 1, hat_mini_crown: 1 };
    const shrimpId = starter.shrimp[0]!.id;

    // Equip top hat
    const equipped = applyPlayerAction(
      starter,
      { type: 'EQUIP_HAT', shrimpId, hatId: 'hat_top_hat' },
      BASE_TIME,
    ).state;
    expect(equipped.shrimp[0]!.hatId).toBe('hat_top_hat');
    expect(equipped.ownedHats.hat_top_hat).toBeUndefined();
    expect(equipped.ownedHats.hat_mini_crown).toBe(1);

    // Swap to mini crown — top hat returns to wardrobe
    const swapped = applyPlayerAction(
      equipped,
      { type: 'EQUIP_HAT', shrimpId, hatId: 'hat_mini_crown' },
      BASE_TIME,
    ).state;
    expect(swapped.shrimp[0]!.hatId).toBe('hat_mini_crown');
    expect(swapped.ownedHats.hat_top_hat).toBe(1);
    expect(swapped.ownedHats.hat_mini_crown).toBeUndefined();

    // Unequip — crown returns to wardrobe
    const unequipped = applyPlayerAction(
      swapped,
      { type: 'EQUIP_HAT', shrimpId, hatId: null },
      BASE_TIME,
    ).state;
    expect(unequipped.shrimp[0]!.hatId).toBeNull();
    expect(unequipped.ownedHats.hat_mini_crown).toBe(1);

    // Ignoring unowned hats leaves state unchanged
    const invalid = applyPlayerAction(
      unequipped,
      { type: 'EQUIP_HAT', shrimpId, hatId: 'hat_wizard_cap' },
      BASE_TIME,
    ).state;
    expect(invalid.shrimp[0]!.hatId).toBeNull();
  });

  it('initializes starter tank with 50 pearls, owned decor, and red_cherry discovery timestamp', () => {
    const starter = createStarterTank({ id: 'tank-init', nowIso: BASE_TIME });
    expect(starter.pearls).toBe(50);
    expect(starter.ownedDecor).toEqual({ java_moss_clump: 1 });
    expect(starter.discoveredAt.red_cherry).toBe(BASE_TIME);
  });

  it('enforces ownedDecor inventory on PLACE_DECOR, MOVE_DECOR, FLIP_DECOR, and REMOVE_DECOR', () => {
    const starter = createStarterTank({ id: 'tank-decor', nowIso: BASE_TIME });
    const baseComfort = starter.stats.comfortScore;

    // Cannot place unowned decor
    const unowned = applyPlayerAction(
      starter,
      { type: 'PLACE_DECOR', decorId: 'mini_torii', x: 100, y: 120 },
      BASE_TIME,
    ).state;
    expect(unowned.placedDecor).toHaveLength(starter.placedDecor.length);

    // Place owned java_moss_clump
    const placed = applyPlayerAction(
      starter,
      { type: 'PLACE_DECOR', decorId: 'java_moss_clump', x: 110, y: 130, placedDecorId: 'd_new' },
      BASE_TIME,
    ).state;
    expect(placed.ownedDecor.java_moss_clump).toBeUndefined();
    expect(placed.placedDecor.some((d) => d.id === 'd_new')).toBe(true);
    expect(placed.stats.comfortScore).toBeGreaterThan(baseComfort);

    // Move & flip
    const moved = applyPlayerAction(
      placed,
      { type: 'MOVE_DECOR', placedDecorId: 'd_new', x: 145, y: 128 },
      BASE_TIME,
    ).state;
    const flipped = applyPlayerAction(
      moved,
      { type: 'FLIP_DECOR', placedDecorId: 'd_new' },
      BASE_TIME,
    ).state;
    const item = flipped.placedDecor.find((d) => d.id === 'd_new')!;
    expect(item.x).toBe(145);
    expect(item.y).toBe(128);
    expect(item.flipped).toBe(true);

    // Stow back into inventory
    const removed = applyPlayerAction(
      flipped,
      { type: 'REMOVE_DECOR', placedDecorId: 'd_new' },
      BASE_TIME,
    ).state;
    expect(removed.placedDecor.some((d) => d.id === 'd_new')).toBe(false);
    expect(removed.ownedDecor.java_moss_clump).toBe(1);
    expect(removed.stats.comfortScore).toBe(baseComfort);
  });

  it('applies shop purchases cleanly and awards one-time shrimp discovery bonus', () => {
    const starter = createStarterTank({ id: 'tank-shop', nowIso: BASE_TIME });
    starter.pearls = 500;

    // Shrimp purchase awards discovery bonus once and records discoveredAt
    const buyYellow = applyShopPurchase(
      starter,
      { kind: 'shrimp', itemId: 'yellow_neon' },
      BASE_TIME,
    );
    expect(buyYellow.ok).toBe(true);
    if (!buyYellow.ok) return;
    expect(buyYellow.events.some((e) => e.type === 'species_discovered')).toBe(true);
    expect(buyYellow.state.discoveredAt.yellow_neon).toBe(BASE_TIME);
    // Yellow Neon costs 35 and awards +15 discovery bonus
    expect(buyYellow.state.pearls).toBe(500 - 35 + 15);

    // Buying a second Yellow Neon does NOT award discovery bonus again
    const buyYellow2 = applyShopPurchase(
      buyYellow.state,
      { kind: 'shrimp', itemId: 'yellow_neon' },
      addSeconds(BASE_TIME, 10),
    );
    expect(buyYellow2.ok).toBe(true);
    if (!buyYellow2.ok) return;
    expect(buyYellow2.events.some((e) => e.type === 'species_discovered')).toBe(false);
    expect(buyYellow2.state.pearls).toBe(buyYellow.state.pearls - 35);

    // Enforces jar tier requirement
    const buyCrystal = applyShopPurchase(
      buyYellow2.state,
      { kind: 'shrimp', itemId: 'crystal_red' },
      BASE_TIME,
    );
    expect(buyCrystal.ok).toBe(false);

    // Decor, hat, and jar purchases
    const buyDecor = applyShopPurchase(buyYellow2.state, { kind: 'decor', itemId: 'mini_torii' }, BASE_TIME);
    expect(buyDecor.ok).toBe(true);
    if (!buyDecor.ok) return;
    expect(buyDecor.state.ownedDecor.mini_torii).toBe(1);

    const buyHat = applyShopPurchase(buyDecor.state, { kind: 'hat', itemId: 'hat_top_hat' }, BASE_TIME);
    expect(buyHat.ok).toBe(true);
    if (!buyHat.ok) return;
    expect(buyHat.state.ownedHats.hat_top_hat).toBe(1);

    const buyJar = applyShopPurchase(buyHat.state, { kind: 'jar', itemId: 'apothecary_jar' }, BASE_TIME);
    expect(buyJar.ok).toBe(true);
    if (!buyJar.ok) return;
    expect(buyJar.state.jarId).toBe('apothecary_jar');
  });

  it('clamps decor placement/movement within jar bounds and guards against non-finite inputs and colliding IDs', () => {
    const starter = createStarterTank({ id: 'tank-bounds', nowIso: BASE_TIME });
    starter.ownedDecor = { java_moss_clump: 2, duckweed_float: 1 };

    // Non-finite coords do not place or mutate inventory
    const badPlace = applyPlayerAction(
      starter,
      { type: 'PLACE_DECOR', decorId: 'java_moss_clump', x: Number.NaN, y: 100 },
      BASE_TIME,
    ).state;
    expect(badPlace.placedDecor).toHaveLength(starter.placedDecor.length);
    expect(badPlace.ownedDecor.java_moss_clump).toBe(2);

    // Out-of-bounds placement clamps into jar bounds; colliding placedDecorId is ignored
    const existingId = starter.placedDecor[0]!.id;
    const clampedPlace = applyPlayerAction(
      starter,
      { type: 'PLACE_DECOR', decorId: 'java_moss_clump', x: -500, y: 9999, placedDecorId: existingId },
      BASE_TIME,
    ).state;
    expect(clampedPlace.placedDecor).toHaveLength(starter.placedDecor.length + 1);
    const addedMoss = clampedPlace.placedDecor[clampedPlace.placedDecor.length - 1]!;
    expect(addedMoss.id).not.toBe(existingId);
    expect(addedMoss.x).toBe(TANK_WATER_BOUNDS.waterX + 2);
    expect(addedMoss.y).toBe(TANK_WATER_BOUNDS.substrateY - 12 + 2);

    // Surface decor (duckweed_float) clamps to surface layer bounds
    const surfacePlace = applyPlayerAction(
      clampedPlace,
      { type: 'PLACE_DECOR', decorId: 'duckweed_float', x: 9999, y: 9999 },
      BASE_TIME,
    ).state;
    const addedDuckweed = surfacePlace.placedDecor.find((d) => d.decorId === 'duckweed_float')!;
    expect(addedDuckweed.x).toBe(
      TANK_WATER_BOUNDS.waterX + TANK_WATER_BOUNDS.waterWidth - 20 - 2,
    );
    expect(addedDuckweed.y).toBe(TANK_WATER_BOUNDS.waterY + 2);

    // Non-finite MOVE_DECOR leaves coords untouched; out-of-bounds MOVE_DECOR clamps
    const badMove = applyPlayerAction(
      surfacePlace,
      { type: 'MOVE_DECOR', placedDecorId: addedDuckweed.id, x: Number.POSITIVE_INFINITY, y: 42 },
      BASE_TIME,
    ).state;
    expect(badMove.placedDecor.find((d) => d.id === addedDuckweed.id)!.x).toBe(addedDuckweed.x);

    const clampedMove = applyPlayerAction(
      surfacePlace,
      { type: 'MOVE_DECOR', placedDecorId: addedDuckweed.id, x: 0, y: 0 },
      BASE_TIME,
    ).state;
    const movedDuckweed = clampedMove.placedDecor.find((d) => d.id === addedDuckweed.id)!;
    expect(movedDuckweed.x).toBe(TANK_WATER_BOUNDS.waterX + 2);
    expect(movedDuckweed.y).toBe(TANK_WATER_BOUNDS.waterY - 2);

    // Non-finite inputs on FEED / REFRESH_WATER / SCRAPE_ALGAE do not produce NaN stats
    const afterFeed = applyPlayerAction(starter, { type: 'FEED', x: Number.NaN }, BASE_TIME).state;
    const afterWater = applyPlayerAction(afterFeed, { type: 'REFRESH_WATER', amount: Number.NaN }, BASE_TIME).state;
    const afterScrape = applyPlayerAction(afterWater, { type: 'SCRAPE_ALGAE', amount: Number.NaN }, BASE_TIME).state;
    expect(afterFeed.pellets).toHaveLength(0);
    expect(Number.isFinite(afterScrape.stats.waterClarity)).toBe(true);
    expect(Number.isFinite(afterScrape.stats.algaeLevel)).toBe(true);
  });

  it('spawns pearls inside substrate bounds and clamps legacy decor and collectibles', () => {
    const starter = createStarterTank({ id: 'tank_bounds', nowIso: BASE_TIME });
    const simulated = simulateElapsedTime(starter, addSeconds(BASE_TIME, 24 * 3600), 42).state;
    expect(simulated.collectibles.length).toBeGreaterThan(0);
    for (const pearl of simulated.collectibles) {
      expect(pearl.x).toBeGreaterThanOrEqual(TANK_WATER_BOUNDS.waterX + 8);
      expect(pearl.x).toBeLessThanOrEqual(
        TANK_WATER_BOUNDS.waterX + TANK_WATER_BOUNDS.waterWidth - 13,
      );
      expect(pearl.y).toBeGreaterThanOrEqual(TANK_WATER_BOUNDS.substrateY - 5);
      expect(pearl.y).toBeLessThanOrEqual(TANK_WATER_BOUNDS.substrateY + 2);
    }

    const clampedPearl = clampCollectiblePosition(-50, 999);
    expect(clampedPearl).toEqual({
      x: TANK_WATER_BOUNDS.waterX + 8,
      y: TANK_WATER_BOUNDS.substrateY + 2,
    });

    const clampedDecor = clampPlacedDecorList([
      {
        id: 'legacy_1',
        decorId: 'marimo_moss_ball',
        x: -100,
        y: 500,
        layer: 'midground',
        flipped: false,
      },
      {
        id: 'legacy_unknown',
        decorId: 'removed_item',
        x: 999,
        y: -50,
        layer: 'midground',
        flipped: false,
      },
    ]);
    expect(clampedDecor[0]).toMatchObject({
      x: TANK_WATER_BOUNDS.waterX + 2,
      y: TANK_WATER_BOUNDS.substrateY - 12 + 2,
    });
    expect(clampedDecor[1]).toMatchObject({
      x: TANK_WATER_BOUNDS.waterX + TANK_WATER_BOUNDS.waterWidth - 16 - 2,
      y: TANK_WATER_BOUNDS.waterY + 6,
    });
  });
});
