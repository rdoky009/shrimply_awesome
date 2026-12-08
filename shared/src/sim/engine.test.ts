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
    expect(resA.state.stats.foodLevel).toBeLessThan(starter.stats.foodLevel);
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
    expect(state.stats.foodLevel).toBe(0);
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
    expect(state.stats.foodLevel).toBe(0);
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

    // Feed shrimp into sweet spot
    state = applyPlayerAction(state, { type: 'FEED', amount: 60 }, sevenDaysLater).state;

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

  it('penalizes overfeeding with faster water clarity decay and algae growth', () => {
    const normal = createStarterTank({ id: 'tank-normal', nowIso: BASE_TIME });
    const overfed = createStarterTank({ id: 'tank-overfed', nowIso: BASE_TIME });
    overfed.stats.foodLevel = 98;

    const twoHoursLater = addSeconds(BASE_TIME, 2 * 3600);
    const normalRes = simulateElapsedTime(normal, twoHoursLater, 10);
    const overfedRes = simulateElapsedTime(overfed, twoHoursLater, 10);

    expect(overfedRes.state.stats.waterClarity).toBeLessThan(normalRes.state.stats.waterClarity);
    expect(overfedRes.state.stats.algaeLevel).toBeGreaterThan(normalRes.state.stats.algaeLevel);
  });

  it('evaluates algae and food sweet spots accurately', () => {
    expect(computeAlgaeHealth(20)).toBe(100);
    expect(computeAlgaeHealth(0)).toBe(85);
    expect(computeAlgaeHealth(100)).toBe(0);

    expect(computeFoodSatisfaction(60)).toBe(100);
    expect(computeFoodSatisfaction(0)).toBe(0);
    expect(computeFoodSatisfaction(100)).toBeLessThan(100);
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
    state.stats.foodLevel = 65;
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

    // Non-finite amounts on FEED / REFRESH_WATER / SCRAPE_ALGAE do not produce NaN stats
    const afterFeed = applyPlayerAction(starter, { type: 'FEED', amount: Number.NaN }, BASE_TIME).state;
    const afterWater = applyPlayerAction(afterFeed, { type: 'REFRESH_WATER', amount: Number.NaN }, BASE_TIME).state;
    const afterScrape = applyPlayerAction(afterWater, { type: 'SCRAPE_ALGAE', amount: Number.NaN }, BASE_TIME).state;
    expect(Number.isFinite(afterScrape.stats.foodLevel)).toBe(true);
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
