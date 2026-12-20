import { describe, expect, it } from 'vitest';
import { getSpeciesDef } from '../catalog/index.js';
import type { TankState } from '../types/index.js';
import {
  OFFLINE_HEALTH_FLOOR,
  applyDoseAmmonia,
  applyDoseBacteria,
  applyHotSwapUgf,
  applyInstallEquipment,
  applyResetSubstrate,
  applySpongeSeeding,
  applyTopOff,
  applyWaterChange,
  areCompatibleMates,
  breedOffspring,
  calculateChannelPayoutCents,
  calculateMarketPriceCents,
  calculateShrimpMarketPriceCents,
  canListMarketplacePack,
  computeDerivedTds,
  computeSpecificGravity,
  computeUnionizedNh3,
  createBroodstockShrimp,
  createRng,
  evaluateTransferShock,
  generateRotatingBreederOrders,
  getGradeBadge,
  getMarketplacePackIssue,
  getRackSlotLimit,
  hasOrangeEyes,
  isMarketplaceBrackish,
  isTankCycled,
  isThrivingWhimsicalTank,
  isWellFedColony,
  previewWaterChangeFromReadings,
  simulateElapsedTime,
  stepChemistryAndClimate,
  stepNitrogenAndBiology,
  stepShrimpHealthAndMortality,
  toTankSummary,
} from './index.js';
import { getRequiredTestParams } from './eligibility.js';

function makeBaseTank(overrides?: Partial<TankState>): TankState {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id: 'tank-1',
    userId: 'user-1',
    rackSlot: 1,
    name: 'Tank #1',
    vesselId: 'tank_5gal_starter',
    substrateId: 'sub_inert_gravel',
    chemistry: {
      ammonia: 0,
      nitrite: 0,
      nitrate: 5,
      ph: 7.2,
      gh: 7,
      kh: 4,
      nonHardnessTds: 20,
      tds: 184.5,
      temperature: 22,
      waterVolumePct: 100,
      aobColony: 90,
      nobColony: 90,
      biofilterPhAffinity: 7.2,
      biofilm: 65,
      algaeLevel: 15,
      waterClarity: 95,
      soilBuffering: 0,
      soilLeachHours: 0,
      isCycled: true,
      planariaLevel: 0,
    },
    equipment: [
      {
        id: 'eq-filter',
        slot: 'filter',
        itemId: 'filter_sponge_sm',
        targetTemp: null,
        installedAt: now,
      },
    ],
    botanicals: [],
    shrimp: [],
    pellets: [],
    exuviae: [],
    decor: [],
    lastTestedReadings: {},
    isPublic: false,
    shareSlug: null,
    isCullTank: false,
    lastSimulatedAt: now,
    createdAt: now,
    ...overrides,
  };
}

describe('Nitrogen Cycle & Sponge Seeding', () => {
  it('completes a fishless cycle in an uncycled tank dosed with ammonia over ~60h', () => {
    const tank = makeBaseTank({
      chemistry: {
        ...makeBaseTank().chemistry,
        ammonia: 3.0,
        nitrite: 0,
        nitrate: 0,
        aobColony: 2,
        nobColony: 2,
        biofilm: 5,
        isCycled: false,
      },
    });

    // Step 1: 24h in -> AOB grows, nitrite spikes
    const mid = simulateElapsedTime(tank, '2026-01-02T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 101,
    });
    expect(mid.tank.chemistry.aobColony).toBeGreaterThan(40);
    expect(mid.tank.chemistry.nitrite).toBeGreaterThan(0.5);

    // Step 2: top up ammonia slightly and run to 72h -> fully cycled
    mid.tank.chemistry.ammonia += 1.0;
    const end = simulateElapsedTime(mid.tank, '2026-01-04T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 102,
    });
    expect(end.tank.chemistry.aobColony).toBeGreaterThanOrEqual(80);
    expect(end.tank.chemistry.nobColony).toBeGreaterThanOrEqual(80);
    expect(end.tank.chemistry.ammonia).toBeLessThan(0.05);
    expect(end.tank.chemistry.nitrite).toBeLessThan(0.05);
    expect(end.tank.chemistry.nitrate).toBeGreaterThan(2);
    expect(end.tank.chemistry.isCycled).toBe(true);
  });

  it('sponge-filter seeding boosts AOB/NOB/biofilm and cycles much faster (~20h)', () => {
    const tank = makeBaseTank({
      chemistry: {
        ...makeBaseTank().chemistry,
        ammonia: 2.0,
        nitrite: 0,
        nitrate: 0,
        aobColony: 2,
        nobColony: 2,
        biofilm: 5,
        isCycled: false,
      },
    });

    const seeded = applySpongeSeeding(tank).tank;
    expect(seeded.chemistry.aobColony).toBe(47);
    expect(seeded.chemistry.nobColony).toBe(47);
    expect(seeded.chemistry.biofilm).toBe(25);
    // Input state remains untouched by the pure action helper
    expect(tank.chemistry.aobColony).toBe(2);

    const res = simulateElapsedTime(seeded, '2026-01-02T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 202,
    });
    expect(res.tank.chemistry.isCycled).toBe(true);
  });
});

describe('Water Chemistry, Evaporation, Active Soil & Osmotic Shock', () => {
  it('concentrates TDS during evaporation and returns to baseline with Pure RO top-off vs creeping with Tap', () => {
    const tank = makeBaseTank();
    const after3Days = simulateElapsedTime(tank, '2026-01-04T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 303,
    });
    expect(after3Days.tank.chemistry.waterVolumePct).toBeLessThan(90);
    expect(after3Days.tank.chemistry.tds).toBeGreaterThan(205);

    const roTank = applyTopOff(after3Days.tank, 'RO_PURE');
    expect(roTank.chemistry.waterVolumePct).toBe(100);
    expect(Math.abs(roTank.chemistry.tds - 184.5)).toBeLessThan(3);

    const tapTank = applyTopOff(after3Days.tank, 'TAP_DECHLORINATED');
    expect(tapTank.chemistry.tds).toBeGreaterThan(roTank.chemistry.tds + 15);
  });

  it('active aquasoil pulls KH to 0, buffers pH ~5.8, and depletes faster with hard water', () => {
    const tank = makeBaseTank({
      substrateId: 'sub_active_amazonia',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 7.4,
        kh: 5.0,
        gh: 5.0,
        tds: 140,
        soilBuffering: 100,
        soilLeachHours: 24,
      },
    });

    const after2Days = simulateElapsedTime(tank, '2026-01-03T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 404,
    });
    expect(after2Days.tank.chemistry.kh).toBeLessThan(0.5);
    expect(after2Days.tank.chemistry.ph).toBeLessThan(6.2);
    expect(after2Days.tank.chemistry.soilBuffering).toBeLessThan(85);
  });

  it('flags osmotic shock on large or drastic water changes and raises shrimp stress', () => {
    const tank = makeBaseTank({
      shrimp: [
        createBroodstockShrimp({
          id: 's1',
          speciesId: 'neo_red_cherry',
          sex: 'female',
          gradeScore: 50,
          nowIso: '2026-01-01T00:00:00.000Z',
        }),
      ],
    });

    const { tank: changedTank, shock: report } = applyWaterChange(tank, 50, 'RO_PURE');
    expect(report.isShock).toBe(true);
    expect(report.deltaTds).toBeGreaterThan(35);
    expect(changedTank.shrimp[0]!.stress).toBeGreaterThan(30);
  });

  it('partial water changes do not top off evaporation and refresh isCycled after dilution', () => {
    const tank = makeBaseTank({
      chemistry: {
        ...makeBaseTank().chemistry,
        waterVolumePct: 80,
        ammonia: 0.08,
        nitrite: 0.08,
        isCycled: false,
      },
    });
    const { tank: changed } = applyWaterChange(tank, 50, 'TAP_DECHLORINATED');
    expect(changed.chemistry.waterVolumePct).toBe(80);
    expect(changed.chemistry.isCycled).toBe(true);
  });
});

describe('Mortality, WROD & Offline Safety Cap', () => {
  it('enforces Offline Safety Cap (health >= 20, 0 deaths) even during lethal ammonia offline', () => {
    const tank = makeBaseTank({
      chemistry: {
        ...makeBaseTank().chemistry,
        ammonia: 4.0,
        nitrite: 3.0,
        aobColony: 0,
        nobColony: 0,
        isCycled: false,
      },
      shrimp: [
        createBroodstockShrimp({
          id: 's-safe',
          speciesId: 'neo_red_cherry',
          sex: 'female',
          gradeScore: 55,
          nowIso: '2026-01-01T00:00:00.000Z',
        }),
      ],
    });

    const offline = simulateElapsedTime(tank, '2026-01-03T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 505,
    });

    expect(offline.offlineClamped).toBe(true);
    expect(offline.tank.shrimp[0]!.status).not.toBe('dead');
    expect(offline.tank.shrimp[0]!.health).toBeGreaterThanOrEqual(OFFLINE_HEALTH_FLOOR);
  });

  it('suppresses an offline-expired WROD death and grants a post-login grace window', () => {
    const s = createBroodstockShrimp({
      id: 's-offline-wrod',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 55,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    s.status = 'wrod_warning';
    s.wrodWarningUntil = '2026-01-01T01:00:00.000Z';
    s.stress = 80;
    const tank = makeBaseTank({
      // Out-of-band GH keeps WROD active so recovery cannot clear the warning
      chemistry: { ...makeBaseTank().chemistry, gh: 1 },
      shrimp: [s],
    });
    const offline = simulateElapsedTime(tank, '2026-01-01T04:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 9031,
    });
    expect(offline.offlineClamped).toBe(true);
    expect(offline.tank.loginGraceUntil).toBeTruthy();
    expect(offline.tank.shrimp[0]!.status).toBe('wrod_warning');

    const duringGrace = simulateElapsedTime(offline.tank, '2026-01-01T04:05:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 9032,
    });
    expect(duringGrace.tank.shrimp[0]!.status).toBe('wrod_warning');

    const afterGrace = simulateElapsedTime(duringGrace.tank, '2026-01-01T06:05:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 9033,
    });
    expect(afterGrace.tank.shrimp[0]!.status).toBe('dead');
  });

  it('allows shrimp to die during active play when lethal toxicity persists', () => {
    const tank = makeBaseTank({
      chemistry: {
        ...makeBaseTank().chemistry,
        ammonia: 4.5,
        nitrite: 3.0,
        aobColony: 0,
        nobColony: 0,
        isCycled: false,
      },
      shrimp: [
        createBroodstockShrimp({
          id: 's-lethal',
          speciesId: 'neo_red_cherry',
          sex: 'male',
          gradeScore: 50,
          nowIso: '2026-01-01T00:00:00.000Z',
        }),
      ],
    });

    const active = simulateElapsedTime(tank, '2026-01-01T04:00:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 506,
    });

    expect(active.tank.shrimp[0]!.status).toBe('dead');
    expect(active.tank.shrimp[0]!.health).toBe(0);
  });

  it('drip acclimation prevents osmotic shock on tank-to-tank transfer', () => {
    const neoTank = makeBaseTank();
    const carTank = makeBaseTank({
      id: 'tank-2',
      chemistry: { ...makeBaseTank().chemistry, ph: 6.0, tds: 120, gh: 5, kh: 0 },
    });

    const sDrip = createBroodstockShrimp({
      id: 's-drip',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 60,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const dripRes = evaluateTransferShock(neoTank, carTank, sDrip, true, Date.parse('2026-01-01T00:00:00.000Z'), 15);
    expect(dripRes.shocked).toBe(false);
    expect(dripRes.shrimp.acclimatingUntil).not.toBeNull();
    expect(sDrip.acclimatingUntil).toBeNull();

    const sRaw = createBroodstockShrimp({
      id: 's-raw',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 60,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const rawRes = evaluateTransferShock(neoTank, carTank, sRaw, false, Date.parse('2026-01-01T00:00:00.000Z'), 15);
    expect(rawRes.shocked).toBe(true);
    expect(rawRes.shrimp.health).toBeLessThan(70);
    expect(sRaw.health).toBe(100);
  });
});

describe('Dual-System Genetics & Pricing', () => {
  it('Neocaridina cross-line breeding causes ~85% wild-type reversion', () => {
    const tank = makeBaseTank();
    const redMom = createBroodstockShrimp({
      id: 'm1',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 85,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const blueDad = createBroodstockShrimp({
      id: 'f1',
      speciesId: 'neo_blue_dream',
      sex: 'male',
      gradeScore: 85,
      nowIso: '2026-01-01T00:00:00.000Z',
    });

    const rng = createRng(777);
    let wildCount = 0;
    const total = 400;
    for (let i = 0; i < total; i++) {
      const { offspring } = breedOffspring(
        tank,
        redMom,
        blueDad,
        rng,
        `c-${i}`,
        '2026-01-01T00:00:00.000Z',
      );
      if (offspring.speciesId === 'neo_wild') wildCount += 1;
    }
    const wildRatio = wildCount / total;
    expect(wildRatio).toBeGreaterThan(0.78);
    expect(wildRatio).toBeLessThan(0.92);
  });

  it('Caridina F1 Mischling (C/TB × C/TB) produces ~25% Taiwan Bees (TB/TB)', () => {
    const tank = makeBaseTank();
    const m1 = createBroodstockShrimp({
      id: 'm1',
      speciesId: 'car_mischling',
      sex: 'female',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const f1 = createBroodstockShrimp({
      id: 'f1',
      speciesId: 'car_mischling',
      sex: 'male',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });

    const rng = createRng(888);
    let tbCount = 0;
    let mischlingCount = 0;
    let crystalCount = 0;
    const total = 600;
    for (let i = 0; i < total; i++) {
      const { offspring } = breedOffspring(
        tank,
        m1,
        f1,
        rng,
        `tb-${i}`,
        '2026-01-01T00:00:00.000Z',
      );
      if (offspring.beeAlleles?.[0] === 'TB' && offspring.beeAlleles?.[1] === 'TB') {
        tbCount += 1;
      } else if (offspring.speciesId === 'car_mischling') {
        mischlingCount += 1;
      } else {
        crystalCount += 1;
      }
    }
    expect(tbCount / total).toBeGreaterThan(0.19);
    expect(tbCount / total).toBeLessThan(0.31);
    expect(mischlingCount / total).toBeGreaterThan(0.42);
    expect(crystalCount / total).toBeGreaterThan(0.19);
  });

  it('prices Orange Eye Pintos higher and pays 40% at LFS vs 100% on Marketplace', () => {
    const normalPinto = createBroodstockShrimp({
      id: 'p1',
      speciesId: 'car_pinto_zebra',
      sex: 'female',
      gradeScore: 85,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const oePinto = { ...normalPinto, id: 'p2', eyeAlleles: ['OE', 'OE'] as const };

    const normalPrice = calculateShrimpMarketPriceCents(normalPinto);
    const oePrice = calculateShrimpMarketPriceCents(oePinto);
    expect(oePrice).toBeGreaterThan(normalPrice * 1.5);

    const lfs = calculateChannelPayoutCents([normalPinto], 'LFS');
    const market = calculateChannelPayoutCents([normalPinto], 'MARKETPLACE');
    expect(market.payoutCents).toBe(normalPrice);
    expect(lfs.payoutCents).toBe(Math.round(normalPrice * 0.4));
  });

  it('feeding dish only halves spoilage for pellets inside the dish', () => {
    const base = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, aobColony: 0, nobColony: 0, ammonia: 0 },
      equipment: [
        { id: 'eq-dish', slot: 'feeding_dish', itemId: 'dish_glass_feeder', targetTemp: null, installedAt: '2026-01-01T00:00:00.000Z' },
      ],
    });
    const inDishTank = {
      ...base,
      pellets: [
        { id: 'p-in', foodItemId: 'food_basic_pellet', inFeedingDish: true, x: 160, y: 153, bitesRemaining: 3, spawnedAt: '2026-01-01T00:00:00.000Z', lastEatenByShrimpId: null },
      ],
    };
    const outsideDishTank = {
      ...base,
      pellets: [
        { id: 'p-out', foodItemId: 'food_basic_pellet', inFeedingDish: false, x: 80, y: 153, bitesRemaining: 3, spawnedAt: '2026-01-01T00:00:00.000Z', lastEatenByShrimpId: null },
      ],
    };
    const resIn = simulateElapsedTime(inDishTank, '2026-01-01T03:00:00.000Z', { isOfflineCatchup: true, seedOverride: 901 });
    const resOut = simulateElapsedTime(outsideDishTank, '2026-01-01T03:00:00.000Z', { isOfflineCatchup: true, seedOverride: 901 });
    expect(resOut.tank.chemistry.ammonia).toBeGreaterThan(resIn.tank.chemistry.ammonia * 1.5);
  });

  it('offline clamp grants a post-login active grace window before lethal ticks resume', () => {
    const toxicTank = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, ammonia: 5.0, nitrite: 3.0, aobColony: 0, nobColony: 0, isCycled: false },
      shrimp: [
        createBroodstockShrimp({ id: 's-grace', speciesId: 'neo_red_cherry', sex: 'female', gradeScore: 50, nowIso: '2026-01-01T00:00:00.000Z' }),
      ],
    });
    const offline = simulateElapsedTime(toxicTank, '2026-01-01T05:00:00.000Z', { isOfflineCatchup: true, seedOverride: 902 });
    expect(offline.offlineClamped).toBe(true);
    expect(offline.tank.loginGraceUntil).toBeTruthy();
    expect(offline.tank.shrimp[0]!.health).toBe(OFFLINE_HEALTH_FLOOR);

    // 5 minutes into active play: still inside 10-minute grace window, shrimp stays alive
    const duringGrace = simulateElapsedTime(offline.tank, '2026-01-01T05:05:00.000Z', { isOfflineCatchup: false, seedOverride: 903 });
    expect(duringGrace.tank.shrimp[0]!.status).not.toBe('dead');

    // 2 hours later: grace expired, active play mortality applies
    const afterGrace = simulateElapsedTime(duringGrace.tank, '2026-01-01T07:05:00.000Z', { isOfflineCatchup: false, seedOverride: 904 });
    expect(afterGrace.tank.shrimp[0]!.status).toBe('dead');
  });

  it('previews live delta TDS and pH shock from tested readings', () => {
    const preview = previewWaterChangeFromReadings({ tds: 250, ph: 7.4, temp: 22 }, 30, 'RO_GH_ONLY');
    expect(preview.deltaTds).toBeGreaterThan(35);
    expect(preview.isShock).toBe(true);
    expect(preview.reasons.some((r) => r.includes('ΔTDS'))).toBe(true);
  });

  it('hungry shrimp consume pellets during catch-up and snowflake food boosts biofilm', () => {
    const hungry = createBroodstockShrimp({
      id: 's-hungry',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 60,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    hungry.foodLevel = 20;
    const tank = makeBaseTank({
      shrimp: [hungry],
      pellets: [
        {
          id: 'p-1',
          foodItemId: 'food_basic_pellet',
          inFeedingDish: true,
          x: 160,
          y: 153,
          bitesRemaining: 3,
          spawnedAt: '2026-01-01T00:00:00.000Z',
          lastEatenByShrimpId: null,
        },
      ],
    });
    const res = simulateElapsedTime(tank, '2026-01-01T01:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 1001,
    });
    expect(res.tank.shrimp[0]!.foodLevel).toBeGreaterThan(50);
    expect(res.tank.pellets.length).toBe(0);

    // Snowflake food boosts biofilm while uneaten
    const snowTank = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, biofilm: 30 },
      shrimp: [],
      pellets: [
        {
          id: 'p-snow',
          foodItemId: 'food_snowflake',
          inFeedingDish: false,
          x: 150,
          y: 153,
          bitesRemaining: 3,
          spawnedAt: '2026-01-01T00:00:00.000Z',
          lastEatenByShrimpId: null,
        },
      ],
    });
    const plainTank = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, biofilm: 30 },
      shrimp: [],
      pellets: [],
    });
    const resSnow = simulateElapsedTime(snowTank, '2026-01-01T06:00:00.000Z', { isOfflineCatchup: true, seedOverride: 1002 });
    const resPlain = simulateElapsedTime(plainTank, '2026-01-01T06:00:00.000Z', { isOfflineCatchup: true, seedOverride: 1002 });
    expect(resSnow.tank.chemistry.biofilm).toBeGreaterThan(resPlain.tank.chemistry.biofilm + 2);
  });

  it('sponge seeding and bottled bacteria respect filter bioCapacity and cannot instant-cycle', () => {
    const filterless = makeBaseTank({
      equipment: [],
      chemistry: { ...makeBaseTank().chemistry, aobColony: 2, nobColony: 2, isCycled: false },
    });
    const seededFilterless = applySpongeSeeding(filterless).tank;
    expect(seededFilterless.chemistry.aobColony).toBeLessThanOrEqual(20);
    expect(seededFilterless.chemistry.isCycled).toBe(false);

    const dosedFilterless = applyDoseBacteria(seededFilterless).tank;
    expect(dosedFilterless.chemistry.aobColony).toBeLessThanOrEqual(20);
    expect(dosedFilterless.chemistry.isCycled).toBe(false);

    const filtered = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, aobColony: 2, nobColony: 2, isCycled: false },
    });
    const donor = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, aobColony: 95, nobColony: 95, isCycled: true },
    });
    const seededOnce = applySpongeSeeding(filtered, donor);
    const seededTwice = applySpongeSeeding(seededOnce.tank, seededOnce.donorTank);
    expect(seededTwice.tank.chemistry.aobColony).toBeLessThan(80);
    expect(seededTwice.tank.chemistry.isCycled).toBe(false);
    expect(seededTwice.donorTank!.chemistry.aobColony).toBeLessThan(95);
    expect(donor.chemistry.aobColony).toBe(95);
  });

  it('keeps filterless brackish Opae Ula ecospheres stable and cycled', () => {
    const opae = Array.from({ length: 8 }, (_, i) =>
      createBroodstockShrimp({
        id: `opae-${i}`,
        speciesId: 'opae_ula',
        sex: i % 2 === 0 ? 'female' : 'male',
        gradeScore: 55,
        nowIso: '2026-01-01T00:00:00.000Z',
      }),
    );
    const ecosphere = makeBaseTank({
      vesselId: 'tank_brackish_jar',
      substrateId: 'sub_lava_sand',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 8.0,
        gh: 18,
        kh: 9,
        nonHardnessTds: 13174,
        tds: 13500,
        aobColony: 20,
        nobColony: 20,
        isCycled: true,
      },
      equipment: [],
      shrimp: opae,
    });
    const res = simulateElapsedTime(ecosphere, '2026-01-02T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 2010,
    });
    expect(res.tank.chemistry.ammonia).toBeLessThan(0.25);
    expect(res.tank.chemistry.isCycled).toBe(true);
  });

  it('active soil hits full exhaustion, emits SOIL_EXHAUSTED, and drifts pH back toward neutral', () => {
    const soilTank = makeBaseTank({
      substrateId: 'sub_active_stratum',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 6.0,
        kh: 6,
        soilBuffering: 4,
        soilLeachHours: 0,
      },
    });
    const res = simulateElapsedTime(soilTank, '2026-01-01T18:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 1003,
    });
    expect(res.tank.chemistry.soilBuffering).toBe(0);
    expect(res.events.some((e) => e.type === 'SOIL_EXHAUSTED')).toBe(true);
    expect(res.tank.chemistry.ph).toBeGreaterThan(6.1);
  });

  it('recovers a shrimp from WROD warning when GH/KH are stabilized', () => {
    const s = createBroodstockShrimp({
      id: 's-wrod',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 55,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    s.status = 'wrod_warning';
    s.stress = 25;
    s.wrodWarningUntil = '2026-01-01T12:00:00.000Z';
    const healthyTank = makeBaseTank({
      shrimp: [s],
    });
    const res = simulateElapsedTime(healthyTank, '2026-01-01T01:00:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 1004,
    });
    expect(res.tank.shrimp[0]!.status).not.toBe('wrod_warning');
    expect(res.tank.shrimp[0]!.status).not.toBe('dead');
    expect(res.tank.shrimp[0]!.wrodWarningUntil).toBeNull();
  });

  it('halts saddling and berrying when temperature exceeds species bounds', () => {
    const female = createBroodstockShrimp({
      id: 'c-f',
      speciesId: 'car_crs',
      sex: 'female',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    female.isSaddled = true;
    const male = createBroodstockShrimp({
      id: 'c-m',
      speciesId: 'car_crs',
      sex: 'male',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const hotCaridinaTank = makeBaseTank({
      substrateId: 'sub_active_stratum',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 6.2,
        gh: 5,
        kh: 0,
        tds: 130,
        temperature: 27, // Exceeds Caridina max 24C
        soilBuffering: 80,
      },
      equipment: [
        { id: 'eq-f', slot: 'filter', itemId: 'filter_sponge_sm', targetTemp: null, installedAt: '2026-01-01T00:00:00.000Z' },
        { id: 'eq-h', slot: 'heater', itemId: 'heater_mini', targetTemp: 27, installedAt: '2026-01-01T00:00:00.000Z' },
      ],
      shrimp: [female, male],
    });
    const res = simulateElapsedTime(hotCaridinaTank, '2026-01-01T12:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 1005,
    });
    const outFemale = res.tank.shrimp.find((x) => x.id === 'c-f')!;
    expect(outFemale.isBerried).toBe(false);
    expect(outFemale.health).toBeLessThan(100);
  });

  it('never produces Neocaridina whimsical collectibles from Caridina clutches', () => {
    const mother = createBroodstockShrimp({
      id: 'm-car-whim',
      speciesId: 'car_crs',
      sex: 'female',
      gradeScore: 80,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    mother.stress = 2;
    mother.isBerried = true;
    mother.berriedUntil = '2026-01-01T01:00:00.000Z';
    const father = createBroodstockShrimp({
      id: 'f-car-whim',
      speciesId: 'car_crs',
      sex: 'male',
      gradeScore: 80,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const mossDecor = [
      { id: 'd1', itemId: 'marimo_moss_ball', x: 80, y: 150, layer: 'midground' as const, flipped: false },
      { id: 'd2', itemId: 'marimo_moss_ball', x: 120, y: 150, layer: 'midground' as const, flipped: false },
      { id: 'd3', itemId: 'marimo_moss_ball', x: 160, y: 150, layer: 'midground' as const, flipped: false },
    ];
    for (let seed = 1; seed <= 60; seed++) {
      const tank = makeBaseTank({
        substrateId: 'sub_active_stratum',
        chemistry: {
          ...makeBaseTank().chemistry,
          ph: 6.2,
          gh: 5,
          kh: 0,
          nonHardnessTds: 52,
          tds: 130,
          biofilm: 85,
          soilBuffering: 80,
        },
        decor: mossDecor,
        shrimp: [{ ...mother }, { ...father }],
      });
      const res = simulateElapsedTime(tank, '2026-01-01T02:00:00.000Z', {
        isOfflineCatchup: true,
        seedOverride: seed,
      });
      expect(res.events.some((e) => e.type === 'WHIMSICAL_MUTATION')).toBe(false);
      expect(res.tank.shrimp.every((s) => s.speciesId !== 'whim_matcha')).toBe(true);
    }
  });

  it('produces deterministic UUID-shaped offspring IDs across identical simulation replays', () => {
    const mother = createBroodstockShrimp({
      id: 'm-det',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 80,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    mother.isBerried = true;
    mother.berriedUntil = '2026-01-01T01:00:00.000Z';
    const father = createBroodstockShrimp({
      id: 'f-det',
      speciesId: 'neo_red_cherry',
      sex: 'male',
      gradeScore: 80,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const makeTank = () =>
      makeBaseTank({
        shrimp: [{ ...mother }, { ...father }],
      });
    const first = simulateElapsedTime(makeTank(), '2026-01-01T02:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 4242,
    });
    const second = simulateElapsedTime(makeTank(), '2026-01-01T02:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 4242,
    });
    const ids1 = first.tank.shrimp.map((s) => s.id);
    const ids2 = second.tank.shrimp.map((s) => s.id);
    expect(ids1).toEqual(ids2);
    const offspring = first.tank.shrimp.find((s) => !['m-det', 'f-det'].includes(s.id))!;
    expect(offspring.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('produces at most one whimsical mutation per hatched clutch', () => {
    const mother = createBroodstockShrimp({
      id: 'm-whim',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 80,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    mother.stress = 2;
    mother.isBerried = true;
    mother.berriedUntil = '2026-01-01T01:00:00.000Z';
    const father = createBroodstockShrimp({
      id: 'f-whim',
      speciesId: 'neo_red_cherry',
      sex: 'male',
      gradeScore: 80,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const mossDecor = [
      { id: 'd1', itemId: 'marimo_moss_ball', x: 80, y: 150, layer: 'midground' as const, flipped: false },
      { id: 'd2', itemId: 'marimo_moss_ball', x: 120, y: 150, layer: 'midground' as const, flipped: false },
      { id: 'd3', itemId: 'marimo_moss_ball', x: 160, y: 150, layer: 'midground' as const, flipped: false },
    ];
    let clutchesWithWhimsical = 0;
    for (let seed = 1; seed <= 250; seed++) {
      const tank = makeBaseTank({
        chemistry: { ...makeBaseTank().chemistry, biofilm: 85 },
        decor: mossDecor,
        shrimp: [{ ...mother }, { ...father }],
      });
      const res = simulateElapsedTime(tank, '2026-01-01T02:00:00.000Z', {
        isOfflineCatchup: true,
        seedOverride: seed,
      });
      const whimEvents = res.events.filter((e) => e.type === 'WHIMSICAL_MUTATION');
      expect(whimEvents.length).toBeLessThanOrEqual(1);
      if (whimEvents.length === 1) clutchesWithWhimsical += 1;
    }
    expect(clutchesWithWhimsical).toBeGreaterThanOrEqual(1);
    expect(clutchesWithWhimsical).toBeLessThan(20);
  });
});

describe('Technical Accuracy Audit Fixes (Emerson NH3, Ionic TDS, UGF, Taxonomy, Genetics, 2025-2026 Economy)', () => {
  it('computes Emerson (1975) un-ionized NH3 accurately (>400x higher toxicity in pH 8.5/29C Sulawesi vs pH 6.0/22C Caridina)', () => {
    const acidicCaridinaNh3 = computeUnionizedNh3(0.25, 6.0, 22);
    const hotSulawesiNh3 = computeUnionizedNh3(0.25, 8.5, 29);

    expect(acidicCaridinaNh3).toBeCloseTo(0.000115, 5);
    expect(hotSulawesiNh3).toBeCloseTo(0.0479, 3);
    expect(hotSulawesiNh3 / acidicCaridinaNh3).toBeGreaterThan(400);

    // Same 0.25 ppm TAN is benign in acidic Caridina water but harms shrimp in hot pH 8.5 Sulawesi water
    const carShrimp = createBroodstockShrimp({
      id: 'c-nh3',
      speciesId: 'car_crs',
      sex: 'female',
      gradeScore: 65,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const acidicTank = makeBaseTank({
      substrateId: 'sub_active_amazonia',
      chemistry: {
        ...makeBaseTank().chemistry,
        ammonia: 0.25,
        ph: 6.0,
        gh: 5,
        kh: 0,
        nonHardnessTds: 52,
        tds: 130,
        temperature: 22,
        soilBuffering: 90,
        aobColony: 0,
        nobColony: 0,
      },
      shrimp: [carShrimp],
    });
    const sulShrimp = createBroodstockShrimp({
      id: 's-nh3',
      speciesId: 'sulawesi_harlequin',
      sex: 'female',
      gradeScore: 65,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const hotTank = makeBaseTank({
      substrateId: 'sub_inert_gravel',
      chemistry: {
        ...makeBaseTank().chemistry,
        ammonia: 0.25,
        ph: 8.5,
        gh: 6.5,
        kh: 5.0,
        nonHardnessTds: 0,
        tds: 168,
        temperature: 29,
        aobColony: 0,
        nobColony: 0,
      },
      equipment: [
        { id: 'eq-f', slot: 'filter', itemId: 'filter_sponge_sm', targetTemp: null, installedAt: '2026-01-01T00:00:00.000Z' },
        { id: 'eq-h', slot: 'heater', itemId: 'heater_mini', targetTemp: 29, installedAt: '2026-01-01T00:00:00.000Z' },
      ],
      shrimp: [sulShrimp],
    });

    const acidicAfter = simulateElapsedTime(acidicTank, '2026-01-01T06:00:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 2001,
    });
    const hotAfter = simulateElapsedTime(hotTank, '2026-01-01T06:00:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 2001,
    });

    expect(acidicAfter.tank.shrimp[0]!.health).toBeGreaterThan(95);
    expect(hotAfter.tank.shrimp[0]!.health).toBeLessThan(80);
  });

  it('penalizes cross-pH sponge seeding (AOA pH affinity) and flags >5 ppm ammonia nitrifier stall', () => {
    const alkalineDonor = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, ph: 7.6, biofilterPhAffinity: 7.6, aobColony: 95, nobColony: 95 },
    });
    const matchedTarget = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, ph: 7.4, aobColony: 2, nobColony: 2, isCycled: false },
    });
    const acidicTarget = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, ph: 5.8, aobColony: 2, nobColony: 2, isCycled: false },
    });

    const matchedRes = applySpongeSeeding(matchedTarget, alkalineDonor);
    const crossPhRes = applySpongeSeeding(acidicTarget, alkalineDonor);

    expect(matchedRes.efficiency).toBe(1.0);
    expect(crossPhRes.efficiency).toBeLessThanOrEqual(0.31);
    expect(crossPhRes.efficiency).toBeGreaterThanOrEqual(0.29);
    expect(crossPhRes.tank.chemistry.aobColony).toBeLessThan(
      matchedRes.tank.chemistry.aobColony,
    );

    // Dosing liquid ammonia past 5 ppm triggers stall warning
    const highAmmoniaTank = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, ammonia: 3.5, isCycled: false },
    });
    const doseRes = applyDoseAmmonia(highAmmoniaTank);
    expect(doseRes.stalled).toBe(true);
  });

  it('derives TDS stoichiometrically, computes brackish SG, and buffers Opae Ula KH via Aragonite', () => {
    // GH 12 + KH 8 is >= 294 ppm stoichiometrically on a 0.64x meter
    expect(computeDerivedTds(12, 8, 0, 0)).toBeGreaterThanOrEqual(294);
    expect(computeSpecificGravity(13500)).toBeCloseTo(1.01, 3);

    // Marine salt alone gives ~3.5 dKH; Aragonite sand pulls KH into safe 6-12 dKH range
    const aragoniteBrackish = makeBaseTank({
      substrateId: 'sub_lava_sand',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 7.8,
        gh: 18,
        kh: 3.5,
        nonHardnessTds: 13174,
        tds: 13500,
      },
    });
    const after2Days = simulateElapsedTime(aragoniteBrackish, '2026-01-03T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 2002,
    });
    expect(after2Days.tank.chemistry.kh).toBeGreaterThan(6.0);
  });

  it('models asymmetric cohabitation (Neocaridina tolerates soft acidic Caridina water, Bee declines in Neo water, Tiger overlaps)', () => {
    const neo = createBroodstockShrimp({
      id: 'neo-soft',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 60,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const bee = createBroodstockShrimp({
      id: 'bee-hard',
      speciesId: 'car_crs',
      sex: 'female',
      gradeScore: 60,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const tiger = createBroodstockShrimp({
      id: 'tiger-neo',
      speciesId: 'car_tangerine_tiger',
      sex: 'male',
      gradeScore: 60,
      nowIso: '2026-01-01T00:00:00.000Z',
    });

    // Tangerine Tiger & Neocaridina do NOT interbreed
    expect(areCompatibleMates(neo, tiger)).toBe(false);

    const softCaridinaTank = makeBaseTank({
      substrateId: 'sub_active_amazonia',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 6.0,
        gh: 5,
        kh: 0,
        nonHardnessTds: 52,
        tds: 130,
        soilBuffering: 90,
      },
      shrimp: [neo],
    });
    const hardNeoTank = makeBaseTank({
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 7.3,
        gh: 7,
        kh: 3,
        nonHardnessTds: 20,
        tds: 169,
      },
      shrimp: [bee, tiger],
    });

    const softRes = simulateElapsedTime(softCaridinaTank, '2026-01-02T00:00:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 2003,
    });
    const hardRes = simulateElapsedTime(hardNeoTank, '2026-01-02T00:00:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 2003,
    });

    // Neo stays healthy in acidic Caridina water (zero lethal drain)
    expect(softRes.tank.shrimp[0]!.health).toBeGreaterThanOrEqual(95);
    // Bee Caridina suffers severe stress/health drop in hard Neo water, while Tangerine Tiger thrives!
    const outBee = hardRes.tank.shrimp.find((s) => s.id === 'bee-hard')!;
    const outTiger = hardRes.tank.shrimp.find((s) => s.id === 'tiger-neo')!;
    expect(outBee.health).toBeLessThan(85);
    expect(outTiger.health).toBeGreaterThanOrEqual(95);
  });

  it('UGF box depletes active soil faster (2.2x) but enables zero-shock modular hot-swapping', () => {
    const spongeTank = makeBaseTank({
      substrateId: 'sub_active_amazonia',
      chemistry: { ...makeBaseTank().chemistry, ph: 5.8, kh: 0, gh: 5, nonHardnessTds: 52, tds: 130, soilBuffering: 100 },
    });
    const ugfTank = makeBaseTank({
      substrateId: 'sub_active_amazonia',
      chemistry: { ...makeBaseTank().chemistry, ph: 5.8, kh: 0, gh: 5, nonHardnessTds: 52, tds: 130, soilBuffering: 100 },
      equipment: [
        { id: 'eq-ugf', slot: 'filter', itemId: 'filter_ugf_box', targetTemp: null, installedAt: '2026-01-01T00:00:00.000Z' },
      ],
      shrimp: [
        createBroodstockShrimp({ id: 'u1', speciesId: 'car_crs', sex: 'female', gradeScore: 70, nowIso: '2026-01-01T00:00:00.000Z' }),
      ],
    });

    const spongeAfter = simulateElapsedTime(spongeTank, '2026-01-06T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 2004,
    });
    const ugfAfter = simulateElapsedTime(ugfTank, '2026-01-06T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 2004,
    });
    expect(ugfAfter.tank.chemistry.soilBuffering).toBeLessThan(spongeAfter.tank.chemistry.soilBuffering);

    // Hot-Swap restores 100% buffer with 0 leach, 0 biofilter loss, 0 stress
    const swapRes = applyHotSwapUgf(ugfAfter.tank, 'sub_active_amazonia');
    const prevAob = ugfAfter.tank.chemistry.aobColony;
    const prevStress = ugfAfter.tank.shrimp[0]!.stress;
    expect(swapRes.ok).toBe(true);
    const swapped = swapRes.tank;
    expect(swapped.chemistry.soilBuffering).toBe(100);
    expect(swapped.chemistry.soilLeachHours).toBe(0);
    expect(swapped.chemistry.aobColony).toBe(prevAob);
    expect(swapped.shrimp[0]!.stress).toBe(prevStress);

    // Full substrate reset disrupts biofilter & stresses shrimp
    const resetRes = applyResetSubstrate(ugfAfter.tank, 'sub_active_amazonia');
    expect(resetRes.ok).toBe(true);
    const fullReset = resetRes.tank;
    expect(fullReset.chemistry.soilLeachHours).toBeGreaterThan(0);
    expect(fullReset.chemistry.aobColony).toBeLessThan(prevAob);
    expect(fullReset.shrimp[0]!.stress).toBeGreaterThan(prevStress);
  });

  it('exempts yolk-fed Opae Ula planktonic larvae from biofilm starvation', () => {
    const larva = createBroodstockShrimp({
      id: 'opae-larva',
      speciesId: 'opae_ula',
      sex: 'female',
      gradeScore: 55,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    larva.lifeStage = 'shrimplet';

    const brackishTank = makeBaseTank({
      substrateId: 'sub_lava_sand',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 8.0,
        gh: 18,
        kh: 9,
        nonHardnessTds: 13174,
        tds: 13500,
        biofilm: 0, // Zero biofilm!
      },
      equipment: [], // Filterless ecosphere
      shrimp: [larva],
    });
    const res = simulateElapsedTime(brackishTank, '2026-01-02T00:00:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 2005,
    });
    expect(res.tank.shrimp[0]!.health).toBe(100);
  });

  it('separates Caridina grading trees, encodes OE Neocaridina inheritance, and reflects 2025-2026 market pricing', () => {
    expect(getGradeBadge('car_crs', 95).tier).toBe('SSS (K14)');
    expect(getGradeBadge('car_galaxy_pinto', 95).tier).toBe('Show Master');
    expect(getGradeBadge('car_galaxy_pinto', 70).tier).toBe('Fishbone');

    // OE Neocaridina inheritance: OE Red Demon x Green Jade -> F1 N/OE carriers -> F2 ~25% OE/OE
    const oeRed = createBroodstockShrimp({
      id: 'oe-r',
      speciesId: 'neo_oe_red_demon',
      sex: 'male',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const green = createBroodstockShrimp({
      id: 'g-1',
      speciesId: 'neo_green_jade',
      sex: 'female',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const tank = makeBaseTank();
    const rng = createRng(4242);
    const f1 = breedOffspring(tank, green, oeRed, rng, 'f1-1', '2026-01-01T00:00:00.000Z').offspring;
    expect(f1.eyeAlleles).toEqual(['N', 'OE']);

    // Bred OE Green Jade commands high 2025-2026 OE Neocaridina market premium
    const oeGreen = createBroodstockShrimp({
      id: 'oe-g',
      speciesId: 'neo_green_jade',
      sex: 'female',
      gradeScore: 80,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    oeGreen.eyeAlleles = ['OE', 'OE'];
    expect(hasOrangeEyes(oeGreen)).toBe(true);
    expect(calculateShrimpMarketPriceCents(oeGreen)).toBeGreaterThan(4500);

    // Dedicated OE morph species reach the advertised $65–$90+ ($80+ Green Demon) endgame tier
    const oeGreenDemon = createBroodstockShrimp({
      id: 'oe-gd',
      speciesId: 'neo_oe_green_jade',
      sex: 'female',
      gradeScore: 90,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    expect(calculateShrimpMarketPriceCents(oeGreenDemon)).toBeGreaterThanOrEqual(8000);
    const oeBlackRose = createBroodstockShrimp({
      id: 'oe-br',
      speciesId: 'neo_oe_black_rose',
      sex: 'female',
      gradeScore: 90,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    expect(calculateShrimpMarketPriceCents(oeBlackRose)).toBeGreaterThanOrEqual(8000);

    // Standard Galaxy Fishbone sits in mid-tier ($9-$15 base), while Metallic Boa sits in $75-$220+ collector tier
    const stdGalaxy = createBroodstockShrimp({
      id: 'gal-1',
      speciesId: 'car_galaxy_pinto',
      sex: 'male',
      gradeScore: 45,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const showBoa = createBroodstockShrimp({
      id: 'boa-1',
      speciesId: 'car_metallic_boa',
      sex: 'female',
      gradeScore: 95,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    showBoa.eyeAlleles = ['OE', 'OE'];
    expect(calculateShrimpMarketPriceCents(stdGalaxy)).toBeLessThanOrEqual(1600);
    expect(calculateShrimpMarketPriceCents(showBoa)).toBeGreaterThanOrEqual(20000);

    // Sulawesi Conservation Grants appear at higher rep with big payouts
    const orders = generateRotatingBreederOrders(createRng(77), 60, Date.now(), () => 'ord');
    expect(orders.length).toBe(3);
  });
});

describe('Review regression fixes', () => {
  it('uses the 16/16 brackish cycled threshold and keeps ecospheres cycled after installing a filter', () => {
    const brackish = makeBaseTank({
      vesselId: 'tank_brackish_jar',
      substrateId: 'sub_lava_sand',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 8.0,
        gh: 18,
        kh: 9,
        nonHardnessTds: 13174,
        tds: 13500,
        aobColony: 16,
        nobColony: 16,
        isCycled: false,
      },
      equipment: [],
    });
    expect(isTankCycled(brackish)).toBe(true);

    const installed = applyInstallEquipment(brackish, {
      id: 'filter-new',
      itemId: 'filter_sponge_sm',
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    expect(installed.ok).toBe(true);
    if (installed.ok) {
      expect(installed.tank.chemistry.isCycled).toBe(true);
    }

    // Filterless ecospheres are never listed as mature sponge donors
    const summary = toTankSummary(brackish, Date.parse('2026-01-01T00:00:00.000Z'));
    expect(summary.hasMatureSponge).toBe(false);
  });

  it('keeps aragonite-buffered Sulawesi water inside the ideal TDS band (no chronic TDS stress)', () => {
    const cardinal = createBroodstockShrimp({
      id: 'sul-card',
      speciesId: 'sulawesi_cardinal',
      sex: 'female',
      gradeScore: 60,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const tank = makeBaseTank({
      substrateId: 'sub_lava_sand',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 7.8,
        gh: 6,
        kh: 2.5,
        nonHardnessTds: 43,
        tds: 169.75,
        temperature: 28,
        aobColony: 95,
        nobColony: 95,
      },
      equipment: [
        { id: 'flt', slot: 'filter', itemId: 'filter_sponge_sm', targetTemp: null, installedAt: '2026-01-01T00:00:00.000Z' },
        { id: 'htr', slot: 'heater', itemId: 'heater_mini', targetTemp: 28, installedAt: '2026-01-01T00:00:00.000Z' },
      ],
      shrimp: [cardinal],
    });
    const res = simulateElapsedTime(tank, '2026-01-02T00:00:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 777,
    });
    expect(res.tank.chemistry.kh).toBeGreaterThan(8.5);
    expect(res.tank.chemistry.tds).toBeGreaterThan(230);
    expect(res.tank.chemistry.tds).toBeLessThanOrEqual(300);
    expect(res.tank.shrimp[0]!.status).toBe('thriving');
  });

  it('does not flag offline HOB clamp when no shrimplet suction loss would have occurred', () => {
    const larva = createBroodstockShrimp({
      id: 'hob-larva',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 50,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    larva.lifeStage = 'shrimplet';
    const tank = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, biofilm: 80 },
      equipment: [
        { id: 'hob', slot: 'filter', itemId: 'filter_hob', targetTemp: null, installedAt: '2026-01-01T00:00:00.000Z' },
      ],
      shrimp: [larva],
    });
    const res = simulateElapsedTime(tank, '2026-01-01T00:05:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 12345,
    });
    expect(res.offlineClamped).toBe(false);
    expect(res.tank.loginGraceUntil ?? null).toBeNull();
  });

  it('shares marketplace pack validation and infers brackish only from client-visible readings/species', () => {
    const testedAt = '2026-01-01T00:00:00.000Z';
    const nowMs = Date.parse('2026-01-01T01:00:00.000Z');
    const pack = Array.from({ length: 5 }, (_, i) =>
      createBroodstockShrimp({
        id: `pack-${i}`,
        speciesId: 'neo_red_cherry',
        sex: i % 2 === 0 ? 'female' : 'male',
        gradeScore: 50,
        nowIso: testedAt,
      }),
    );
    const freshReadings = {
      ammonia: { value: 0, testedAt },
      nitrite: { value: 0, testedAt },
      nitrate: { value: 5, testedAt },
      ph: { value: 7.2, testedAt },
      gh: { value: 7, testedAt },
      kh: { value: 4, testedAt },
      tds: { value: 185, testedAt },
    };
    expect(isMarketplaceBrackish(pack, freshReadings)).toBe(false);
    expect(
      isMarketplaceBrackish(
        [],
        { tds: { value: 1000, testedAt, overRange: true } },
      ),
    ).toBe(true);
    expect(
      getMarketplacePackIssue(
        pack,
        { lastTestedReadings: freshReadings, isBrackish: false },
        true,
        nowMs,
      ),
    ).toBeNull();
    expect(
      canListMarketplacePack(
        pack,
        { lastTestedReadings: { ph: freshReadings.ph, gh: freshReadings.gh, kh: freshReadings.kh }, isBrackish: false },
        true,
        nowMs,
      ),
    ).toBe(false);
  });
});

describe('Post-review resolutions', () => {
  it('keeps exported simulation step helpers pure (never mutates caller state)', () => {
    const shrimp = createBroodstockShrimp({
      id: 's-pure',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 60,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const tank = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, ammonia: 1.2, biofilm: 70 },
      shrimp: [shrimp],
    });
    const snapshot = structuredClone(tank);
    const nowMs = Date.parse('2026-01-01T01:00:00.000Z');

    const nitrogenNext = stepNitrogenAndBiology(tank, 1, nowMs);
    expect(tank).toEqual(snapshot);
    expect(nitrogenNext).not.toBe(tank);

    const chemistryRes = stepChemistryAndClimate(tank, 1, nowMs);
    expect(tank).toEqual(snapshot);
    expect(chemistryRes.tank).not.toBe(tank);

    const healthRes = stepShrimpHealthAndMortality(
      tank,
      1,
      nowMs,
      true,
      createRng(99),
    );
    expect(tank).toEqual(snapshot);
    expect(healthRes.tank).not.toBe(tank);
  });

  it('grants a post-login grace window for offline heat hazards and keeps it until hazards clear', () => {
    const hotNeo = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, temperature: 29.5 },
      equipment: [
        { id: 'eq-filter', slot: 'filter', itemId: 'filter_sponge_sm', targetTemp: null, installedAt: '2026-01-01T00:00:00.000Z' },
        { id: 'eq-heater', slot: 'heater', itemId: 'heater_mini', targetTemp: 29.5, installedAt: '2026-01-01T00:00:00.000Z' },
      ],
      shrimp: [
        createBroodstockShrimp({
          id: 's-hot',
          speciesId: 'neo_red_cherry',
          sex: 'female',
          gradeScore: 55,
          nowIso: '2026-01-01T00:00:00.000Z',
        }),
      ],
    });
    const offline = simulateElapsedTime(hotNeo, '2026-01-01T04:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 7001,
    });
    expect(offline.tank.loginGraceUntil).toBeTruthy();

    const activeDuringGrace = simulateElapsedTime(
      offline.tank,
      '2026-01-01T04:01:00.000Z',
      { isOfflineCatchup: false, seedOverride: 7002 },
    );
    // Temperature hazard is still present, so grace must not clear early.
    expect(activeDuringGrace.tank.loginGraceUntil).toBeTruthy();

    const recovered = {
      ...activeDuringGrace.tank,
      equipment: activeDuringGrace.tank.equipment.filter((e) => e.slot !== 'heater'),
      chemistry: { ...activeDuringGrace.tank.chemistry, temperature: 22 },
      shrimp: activeDuringGrace.tank.shrimp.map((s) => ({
        ...s,
        stress: 10,
        status: 'normal' as const,
        wrodWarningUntil: null,
      })),
    };
    const stable = simulateElapsedTime(recovered, '2026-01-01T04:02:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 7003,
    });
    expect(stable.tank.loginGraceUntil ?? null).toBeNull();
  });

  it('grants post-login grace for cold-stressed Sulawesi tanks without an offline health clamp', () => {
    const coldSulawesi = makeBaseTank({
      substrateId: 'sub_inert_gravel',
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 8.0,
        gh: 6,
        kh: 4.5,
        nonHardnessTds: 43,
        tds: 170,
        temperature: 22,
      },
      shrimp: [
        createBroodstockShrimp({
          id: 's-sul-cold',
          speciesId: 'sulawesi_cardinal',
          sex: 'female',
          gradeScore: 60,
          nowIso: '2026-01-01T00:00:00.000Z',
        }),
      ],
    });
    const offline = simulateElapsedTime(coldSulawesi, '2026-01-01T06:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 7010,
    });
    expect(offline.tank.shrimp[0]!.health).toBeGreaterThanOrEqual(OFFLINE_HEALTH_FLOOR);
    expect(offline.tank.loginGraceUntil).toBeTruthy();

    const duringGrace = simulateElapsedTime(
      offline.tank,
      '2026-01-01T06:01:00.000Z',
      { isOfflineCatchup: false, seedOverride: 7011 },
    );
    expect(duringGrace.tank.loginGraceUntil).toBeTruthy();
  });

  it('pure RO top-off restores ionic baseline without dragging alkaline pH toward the RO 6.6 profile', () => {
    const sulawesi = makeBaseTank({
      chemistry: {
        ...makeBaseTank().chemistry,
        ph: 8.4,
        gh: 6.5,
        kh: 5,
        nonHardnessTds: 0,
        tds: 168,
        temperature: 28.5,
      },
      equipment: [
        { id: 'eq-filter', slot: 'filter', itemId: 'filter_sponge_sm', targetTemp: null, installedAt: '2026-01-01T00:00:00.000Z' },
        { id: 'eq-heater', slot: 'heater', itemId: 'heater_mini', targetTemp: 28.5, installedAt: '2026-01-01T00:00:00.000Z' },
      ],
    });
    const evaporated = simulateElapsedTime(sulawesi, '2026-01-09T00:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 3201,
    });
    expect(evaporated.tank.chemistry.waterVolumePct).toBeLessThan(85);
    const beforePh = evaporated.tank.chemistry.ph;
    const topped = applyTopOff(evaporated.tank, 'RO_PURE');
    expect(topped.chemistry.waterVolumePct).toBe(100);
    expect(topped.chemistry.ph).toBeCloseTo(beforePh, 2);
    expect(topped.chemistry.ph).toBeGreaterThanOrEqual(8.0);
    expect(Math.abs(topped.chemistry.tds - 168)).toBeLessThan(6);
  });

  it('requires the complete 24h tested water log for Marketplace and rack stale-test warnings', () => {
    const testedAt = '2026-01-01T00:00:00.000Z';
    const nowMs = Date.parse('2026-01-01T01:00:00.000Z');
    const pack = Array.from({ length: 5 }, (_, i) =>
      createBroodstockShrimp({
        id: `full-pack-${i}`,
        speciesId: 'neo_red_cherry',
        sex: i % 2 === 0 ? 'female' : 'male',
        gradeScore: 55,
        nowIso: testedAt,
      }),
    );
    const fullReadings = {
      ammonia: { value: 0, testedAt },
      nitrite: { value: 0, testedAt },
      nitrate: { value: 5, testedAt },
      ph: { value: 7.2, testedAt },
      gh: { value: 7, testedAt },
      kh: { value: 4, testedAt },
      tds: { value: 185, testedAt },
    };
    expect(getRequiredTestParams(false)).toEqual([
      'ammonia',
      'nitrite',
      'nitrate',
      'ph',
      'gh',
      'kh',
      'tds',
    ]);
    expect(getRequiredTestParams(true)).toContain('salinity');

    expect(
      canListMarketplacePack(
        pack,
        { lastTestedReadings: fullReadings, isBrackish: false },
        true,
        nowMs,
      ),
    ).toBe(true);
    const { nitrate: _nitrate, ...withoutNitrate } = fullReadings;
    expect(
      canListMarketplacePack(
        pack,
        { lastTestedReadings: withoutNitrate, isBrackish: false },
        true,
        nowMs,
      ),
    ).toBe(false);
    expect(
      canListMarketplacePack(
        pack,
        {
          lastTestedReadings: {
            ...fullReadings,
            ammonia: { value: 0, testedAt: '2025-12-30T00:00:00.000Z' },
          },
          isBrackish: false,
        },
        true,
        nowMs,
      ),
    ).toBe(false);

    expect(toTankSummary(makeBaseTank({ lastTestedReadings: fullReadings }), nowMs).hasStaleTests).toBe(false);
    const { tds: _tds, ...withoutTds } = fullReadings;
    expect(toTankSummary(makeBaseTank({ lastTestedReadings: withoutTds }), nowMs).hasStaleTests).toBe(true);
    expect(
      toTankSummary(
        makeBaseTank({
          lastTestedReadings: {
            ...fullReadings,
            gh: { value: 7, testedAt: '2025-12-30T00:00:00.000Z' },
          },
        }),
        nowMs,
      ).hasStaleTests,
    ).toBe(true);
  });

  it('checks colony-level stress and feeding for whimsical mutations', () => {
    const mother = createBroodstockShrimp({
      id: 'whim-m',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    mother.stress = 5;
    mother.foodLevel = 90;
    const mate = createBroodstockShrimp({
      id: 'whim-f',
      speciesId: 'neo_red_cherry',
      sex: 'male',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    mate.stress = 80;
    mate.foodLevel = 80;
    const tank = makeBaseTank({
      chemistry: { ...makeBaseTank().chemistry, biofilm: 80 },
    });
    expect(isThrivingWhimsicalTank({ ...tank, shrimp: [mother, mate] })).toBe(false);
    expect(isThrivingWhimsicalTank({ ...tank, shrimp: [mother] })).toBe(true);
    expect(isWellFedColony({ ...tank, shrimp: [{ ...mother, foodLevel: 40 }, mate] })).toBe(false);
    expect(isWellFedColony({ ...tank, shrimp: [{ ...mother, foodLevel: 80 }, mate] })).toBe(true);
  });

  it('gates Galaxy Fishbone and Metallic Boa on parent stock grade rather than offspring grade', () => {
    const tank = makeBaseTank();
    const breedWithGrades = (motherGrade: number, fatherGrade: number) => {
      const mother = createBroodstockShrimp({
        id: 'pinto-m',
        speciesId: 'car_galaxy_pinto',
        sex: 'female',
        gradeScore: motherGrade,
        nowIso: '2026-01-01T00:00:00.000Z',
      });
      const father = createBroodstockShrimp({
        id: 'pinto-f',
        speciesId: 'car_galaxy_pinto',
        sex: 'male',
        gradeScore: fatherGrade,
        nowIso: '2026-01-01T00:00:00.000Z',
      });
      const rng = createRng(5151);
      const counts: Record<string, number> = {};
      for (let i = 0; i < 200; i++) {
        const { offspring } = breedOffspring(
          tank,
          mother,
          father,
          rng,
          `pinto-child-${i}`,
          '2026-01-01T00:00:00.000Z',
        );
        counts[offspring.speciesId] = (counts[offspring.speciesId] ?? 0) + 1;
      }
      return counts;
    };

    const lowStock = breedWithGrades(70, 70);
    expect(lowStock.car_metallic_boa ?? 0).toBe(0);
    expect(lowStock.car_galaxy_pinto ?? 0).toBe(0);

    const midStock = breedWithGrades(80, 80);
    expect(midStock.car_metallic_boa ?? 0).toBe(0);

    const eliteStock = breedWithGrades(92, 92);
    expect(eliteStock.car_metallic_boa ?? 0).toBeGreaterThan(0);
  });

  it('spawns exuviae on healthy molts/recoveries and lets them dissolve after 48h', () => {
    const s = createBroodstockShrimp({
      id: 's-exuvia',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 55,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    s.status = 'wrod_warning';
    s.stress = 25;
    s.wrodWarningUntil = '2026-01-01T12:00:00.000Z';
    const tank = makeBaseTank({ shrimp: [s] });
    const recovered = simulateElapsedTime(tank, '2026-01-01T00:05:00.000Z', {
      isOfflineCatchup: false,
      seedOverride: 5551,
    });
    expect(recovered.tank.shrimp[0]!.status).not.toBe('wrod_warning');
    expect(recovered.tank.exuviae.length).toBe(1);
    expect(tank.exuviae.length).toBe(0);

    const dissolved = simulateElapsedTime(recovered.tank, '2026-01-03T01:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 5552,
    });
    expect(dissolved.tank.exuviae.length).toBe(0);

    const female = createBroodstockShrimp({
      id: 'molt-female',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    female.isSaddled = true;
    female.stress = 5;
    female.foodLevel = 80;
    const male = createBroodstockShrimp({
      id: 'molt-male',
      speciesId: 'neo_red_cherry',
      sex: 'male',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const breedingTank = makeBaseTank({ shrimp: [female, male] });
    const bred = simulateElapsedTime(breedingTank, '2026-01-01T12:00:00.000Z', {
      isOfflineCatchup: true,
      seedOverride: 4242,
    });
    expect(bred.events.some((e) => e.type === 'SHRIMP_BERRIED')).toBe(true);
    expect(bred.tank.exuviae.length).toBeGreaterThan(0);
  });

  it('encodes price traits on species definitions and prices orders without synthetic shrimp', () => {
    expect(getSpeciesDef('neo_wild')?.priceTraits.baseLineMultiplier).toBe(0.8);
    expect(getSpeciesDef('car_mischling')?.priceTraits.mischlingCarrierMultiplier).toBe(1.15);
    expect(getSpeciesDef('car_galaxy_pinto')?.priceTraits.orangeEyeBonusMultiplier).toBe(2);
    expect(getSpeciesDef('car_metallic_boa')?.pintoLineTier).toBe('boa');

    const sample = createBroodstockShrimp({
      id: 'price-sample',
      speciesId: 'car_galaxy_pinto',
      sex: 'female',
      gradeScore: 82,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    sample.eyeAlleles = ['OE', 'OE'];
    expect(
      calculateMarketPriceCents({
        speciesId: sample.speciesId,
        gradeScore: sample.gradeScore,
        colorLine: sample.colorLine,
        orangeEyes: hasOrangeEyes(sample),
        mischlingCarrier: false,
      }),
    ).toBe(calculateShrimpMarketPriceCents(sample));

    const orders = generateRotatingBreederOrders(createRng(77), 60, Date.now(), () => 'ord');
    expect(orders.length).toBe(3);
    expect(orders.every((o) => o.payoutCents > 0)).toBe(true);

    expect(getRackSlotLimit(4)).toBe(4);
    expect(getRackSlotLimit(99)).toBe(8);
    expect(getRackSlotLimit(0)).toBe(1);
  });
});

describe('Catch-up event metadata', () => {
  it('stamps tankId and occurredAt on every simulated event and reports offlineCatchup', () => {
    const female = createBroodstockShrimp({
      id: 'meta-female',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    female.isSaddled = true;
    female.stress = 5;
    female.foodLevel = 80;
    const male = createBroodstockShrimp({
      id: 'meta-male',
      speciesId: 'neo_red_cherry',
      sex: 'male',
      gradeScore: 70,
      nowIso: '2026-01-01T00:00:00.000Z',
    });
    const tank = makeBaseTank({ id: 'tank-meta', shrimp: [female, male] });
    const startMs = Date.parse('2026-01-01T00:00:00.000Z');
    const endIso = '2026-01-01T12:00:00.000Z';
    const endMs = Date.parse(endIso);

    const res = simulateElapsedTime(tank, endIso, {
      isOfflineCatchup: true,
      seedOverride: 4242,
    });
    expect(res.offlineCatchup).toBe(true);
    expect(res.events.some((e) => e.type === 'SHRIMP_BERRIED')).toBe(true);
    for (const event of res.events) {
      expect(event.tankId).toBe('tank-meta');
      const occurredMs = Date.parse(event.occurredAt ?? '');
      expect(Number.isFinite(occurredMs)).toBe(true);
      expect(occurredMs).toBeGreaterThanOrEqual(startMs);
      expect(occurredMs).toBeLessThanOrEqual(endMs);
    }

    const active = simulateElapsedTime(
      makeBaseTank({ lastSimulatedAt: endIso }),
      '2026-01-01T12:00:30.000Z',
      { isOfflineCatchup: false },
    );
    expect(active.offlineCatchup).toBe(false);

    const instant = simulateElapsedTime(makeBaseTank({ lastSimulatedAt: endIso }), endIso, {
      isOfflineCatchup: true,
    });
    expect(instant.offlineCatchup).toBe(true);
    expect(instant.elapsedSeconds).toBe(0);
    expect(instant.events).toEqual([]);
  });
});
