import { describe, expect, it } from 'vitest';
import type {
  LastTestedReadings,
  ShrimpEntity,
  TankSnapshot,
  UserProfile,
} from '@shrimply/shared';
import { deriveNextSteps, type NextStepsInput } from './nextSteps';

const NOW_MS = Date.parse('2026-01-01T12:00:00.000Z');
const NOW_ISO = new Date(NOW_MS).toISOString();
const FRESH_ISO = new Date(NOW_MS - 60_000).toISOString();
const STALE_ISO = new Date(NOW_MS - 25 * 3_600_000).toISOString();

function makeShrimp(overrides: Partial<ShrimpEntity> = {}): ShrimpEntity {
  return {
    id: 'shrimp-1',
    speciesId: 'neo_red_cherry',
    nickname: 'Ruby',
    sex: 'female',
    colorLine: 'red',
    gradeScore: 40,
    beeAlleles: null,
    tigerAlleles: null,
    eyeAlleles: null,
    patternGene: null,
    motherId: null,
    fatherId: null,
    lifeStage: 'adult',
    health: 100,
    stress: 8,
    foodLevel: 70,
    status: 'thriving',
    wrodWarningUntil: null,
    isSaddled: false,
    isBerried: false,
    berriedUntil: null,
    berriedFatherId: null,
    acclimatingUntil: null,
    hatId: null,
    bornAt: FRESH_ISO,
    ...overrides,
  };
}

function freshReadings(overrides: Partial<LastTestedReadings> = {}): LastTestedReadings {
  return {
    ammonia: { value: 0, testedAt: FRESH_ISO },
    nitrite: { value: 0, testedAt: FRESH_ISO },
    nitrate: { value: 5, testedAt: FRESH_ISO },
    ph: { value: 7.2, testedAt: FRESH_ISO },
    gh: { value: 7, testedAt: FRESH_ISO },
    kh: { value: 4, testedAt: FRESH_ISO },
    tds: { value: 185, testedAt: FRESH_ISO },
    ...overrides,
  };
}

function makeTank(overrides: Partial<TankSnapshot> = {}): TankSnapshot {
  return {
    id: 'tank-1',
    rackSlot: 1,
    name: 'Tank #1',
    vesselId: 'tank_5gal_starter',
    substrateId: 'sub_inert_gravel',
    isCycled: true,
    waterVolumePct: 100,
    algaeLevel: 10,
    waterClarity: 95,
    soilBuffering: 0,
    biofilm: 65,
    liveTemp: 22,
    isHeaterActive: false,
    hasActiveZoomies: false,
    lastTestedReadings: freshReadings(),
    equipment: [],
    botanicals: [],
    shrimp: [makeShrimp()],
    pellets: [],
    exuviae: [],
    decor: [],
    isPublic: false,
    shareSlug: null,
    isCullTank: false,
    loginGraceUntil: null,
    lastSimulatedAt: NOW_ISO,
    ...overrides,
  };
}

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-1',
    email: 'breeder@example.com',
    username: 'Breeder',
    cashCents: 3500,
    reputation: 0,
    hasRodiUnit: false,
    hasTdsPen: false,
    hasDripKit: false,
    hasRefractometer: false,
    sulawesi85PrepReadyAt: null,
    sulawesi85BatchesReady: 0,
    maxRackSlots: 8,
    lastRescueAt: null,
    inventory: {
      tool_liquid_test_kit: 5,
      tool_gh_kh_kit: 5,
      food_basic_pellet: 10,
    },
    ...overrides,
  };
}

function makeInput(overrides: Partial<NextStepsInput> = {}): NextStepsInput {
  return {
    tank: makeTank(),
    user: makeUser(),
    selectedFoodId: 'food_basic_pellet',
    nowMs: NOW_MS,
    hasInspectedColony: true,
    rackLivingCount: 1,
    ...overrides,
  };
}

describe('deriveNextSteps', () => {
  it('returns meet-colony task for an uninspected stable tank and none once inspected/stable', () => {
    const steps = deriveNextSteps(makeInput({ hasInspectedColony: false }));
    expect(steps[0]?.id).toBe('meet-colony');
    expect(steps[0]?.action).toEqual({ kind: 'select_tool', tool: 'net' });

    expect(deriveNextSteps(makeInput({ hasInspectedColony: true }))).toEqual([]);
  });

  it('prioritizes WROD, dead shrimp, and fresh toxic readings and caps at three', () => {
    const tank = makeTank({
      waterVolumePct: 85,
      shrimp: [
        makeShrimp({ id: 'wrod-1', status: 'wrod_warning' }),
        makeShrimp({ id: 'dead-1', status: 'dead', health: 0 }),
        makeShrimp({ id: 'hungry-1', foodLevel: 20 }),
      ],
      lastTestedReadings: freshReadings({
        ammonia: { value: 0.6, testedAt: FRESH_ISO },
      }),
    });
    const steps = deriveNextSteps(makeInput({ tank }));
    expect(steps).toHaveLength(3);
    expect(steps.map((s) => s.id)).toEqual(['wrod', 'remove-dead', 'water-quality']);
    expect(steps.map((s) => s.tone)).toContain('danger');
    expect(steps[1]?.action).toEqual({ kind: 'inspect_shrimp', shrimpId: 'dead-1' });
  });

  it('ignores stale toxin readings and asks for fresh tests instead', () => {
    const tank = makeTank({
      lastTestedReadings: freshReadings({
        ammonia: { value: 2.0, testedAt: STALE_ISO },
      }),
    });
    const steps = deriveNextSteps(makeInput({ tank, hasInspectedColony: true }));
    const testStep = steps.find((s) => s.id === 'water-tests');
    expect(testStep?.action).toEqual({ kind: 'open_test_kit' });
    expect(testStep?.title).toBe('Test your water');
    expect(steps.some((s) => s.id === 'water-quality')).toBe(false);
  });

  it('routes stale tests to shop when no test reagents or meters exist', () => {
    const tank = makeTank({ lastTestedReadings: {} });
    const user = makeUser({
      inventory: {},
      hasTdsPen: false,
      hasRefractometer: false,
    });
    const steps = deriveNextSteps(makeInput({ tank, user, hasInspectedColony: true }));
    const testStep = steps.find((s) => s.id === 'water-tests');
    expect(testStep?.action).toEqual({ kind: 'open_shop', tab: 'chem' });
    expect(testStep?.title).toBe('Restock water tests');
  });

  it('checks brackish salinity reading', () => {
    const tank = makeTank({
      shrimp: [makeShrimp({ speciesId: 'opae_ula' })],
      lastTestedReadings: freshReadings({ salinity: undefined }),
    });
    const steps = deriveNextSteps(makeInput({ tank, hasInspectedColony: true }));
    expect(steps.some((s) => s.id === 'water-tests')).toBe(true);
  });

  it('handles uncycled tanks through filter ownership branches', () => {
    const filterEq = {
      id: 'eq-filter',
      slot: 'filter' as const,
      itemId: 'filter_sponge_sm',
      targetTemp: null,
      installedAt: NOW_ISO,
    };

    const withFilterInBag = deriveNextSteps(
      makeInput({
        tank: makeTank({ isCycled: false }),
        user: makeUser({ inventory: { filter_sponge_sm: 1 } }),
      }),
    );
    expect(withFilterInBag.find((s) => s.id === 'install-filter')?.action).toEqual({
      kind: 'open_hardware',
    });

    const noFilter = deriveNextSteps(
      makeInput({
        tank: makeTank({ isCycled: false }),
        user: makeUser({ inventory: {} }),
      }),
    );
    expect(noFilter.find((s) => s.id === 'buy-filter')?.action).toEqual({
      kind: 'open_shop',
      tab: 'hardware',
    });

    const filterInstalled = deriveNextSteps(
      makeInput({ tank: makeTank({ isCycled: false, equipment: [filterEq] }) }),
    );
    expect(filterInstalled.find((s) => s.id === 'cycle-tank')?.action).toEqual({
      kind: 'open_water_prep',
    });
  });

  it('offers feed, top-off, breeding inspect, and shop fallbacks', () => {
    const hungryTank = makeTank({
      shrimp: [makeShrimp({ id: 'hungry-1', foodLevel: 30 })],
    });
    const ownedFeed = deriveNextSteps(makeInput({ tank: hungryTank }));
    expect(ownedFeed.find((s) => s.id === 'feed-hungry')?.action).toEqual({
      kind: 'select_tool',
      tool: 'feed',
    });

    const noFood = deriveNextSteps(
      makeInput({ tank: hungryTank, user: makeUser({ inventory: {} }), hasInspectedColony: true }),
    );
    expect(noFood.find((s) => s.id === 'feed-hungry')?.action).toEqual({
      kind: 'open_shop',
      tab: 'food',
    });

    const lowWater = deriveNextSteps(
      makeInput({ tank: makeTank({ waterVolumePct: 90 }) }),
    );
    expect(lowWater.some((s) => s.id === 'top-off')).toBe(true);

    const saddleTank = makeTank({
      shrimp: [makeShrimp({ id: 'saddled-1', isSaddled: true })],
    });
    const breeding = deriveNextSteps(makeInput({ tank: saddleTank }));
    expect(breeding.find((s) => s.id === 'inspect-breeding')?.action).toEqual({
      kind: 'inspect_shrimp',
      shrimpId: 'saddled-1',
    });

    const colony = Array.from({ length: 8 }, (_, i) =>
      makeShrimp({ id: `s-${i}`, foodLevel: 70 }),
    );
    const surplus = deriveNextSteps(makeInput({ tank: makeTank({ shrimp: colony }) }));
    expect(surplus.find((s) => s.id === 'sell-surplus')?.action).toEqual({
      kind: 'open_market',
    });
  });

  it('prioritizes filter and cycling ahead of restocking a new uncycled tank', () => {
    const tank = makeTank({ isCycled: false, shrimp: [] });
    const steps = deriveNextSteps(
      makeInput({
        tank,
        user: makeUser({ inventory: {}, cashCents: 500 }),
        rackLivingCount: 0,
      }),
    );
    expect(steps[0]?.id).toBe('buy-filter');
    expect(steps.some((s) => s.id === 'restock-colony')).toBe(true);
  });

  it('handles empty tank rescue vs broodstock shop', () => {
    const emptyTank = makeTank({ shrimp: [] });
    const rescue = deriveNextSteps(
      makeInput({
        tank: emptyTank,
        user: makeUser({ cashCents: 500, lastRescueAt: null }),
        rackLivingCount: 0,
      }),
    );
    const rescueStep = rescue.find((s) => s.id === 'restock-colony');
    expect(rescueStep?.action).toEqual({ kind: 'open_market' });
    expect(rescueStep?.title).toBe('Claim a Starter Rescue');

    const shop = deriveNextSteps(
      makeInput({
        tank: emptyTank,
        user: makeUser({ cashCents: 5000 }),
        rackLivingCount: 0,
      }),
    );
    expect(shop.find((s) => s.id === 'restock-colony')?.action).toEqual({
      kind: 'open_shop',
      tab: 'broodstock',
    });
  });
});
