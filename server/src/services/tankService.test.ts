import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBroodstockShrimp, type TankState, type UserProfile } from '@shrimply/shared';

const stateStore = {
  tanks: new Map<string, TankState>(),
  user: null as unknown as UserProfile,
  addedInventory: [] as Array<{ itemId: string; qty: number }>,
  consumedInventory: [] as Array<{ itemId: string; qty: number }>,
  cashAdded: 0,
  repAdded: 0,
};

vi.mock('../db/pool.js', () => ({
  withTransaction: async <T>(fn: (client: unknown) => Promise<T>): Promise<T> => {
    const fakeClient = {
      query: vi.fn(async () => ({ rows: [] })),
    };
    return fn(fakeClient);
  },
}));

vi.mock('./tankPersistence.js', () => {
  class ServiceError extends Error {
    constructor(
      public readonly statusCode: number,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    ServiceError,
    loadTankState: vi.fn(async (_client: unknown, tankId: string) => {
      const t = stateStore.tanks.get(tankId);
      if (!t) throw new ServiceError(404, 'Tank not found');
      return structuredClone(t);
    }),
    loadAndSimulateTank: vi.fn(async (_client: unknown, tankId: string) => {
      const t = stateStore.tanks.get(tankId);
      if (!t) throw new ServiceError(404, 'Tank not found');
      return {
        tank: structuredClone(t),
        events: [],
        elapsedSeconds: 0,
        offlineClamped: false,
        offlineCatchup: false,
      };
    }),
    persistTankState: vi.fn(async (_client: unknown, tank: TankState) => {
      stateStore.tanks.set(tank.id, structuredClone(tank));
    }),
    clearOtherCullTanks: vi.fn(async () => undefined),
  };
});

vi.mock('./userService.js', () => ({
  getUserProfile: vi.fn(async () => structuredClone(stateStore.user)),
  consumeInventory: vi.fn(async (_client: unknown, _userId: string, itemId: string, qty: number) => {
    const cur = stateStore.user.inventory[itemId] ?? 0;
    if (cur < qty) return false;
    stateStore.user.inventory[itemId] = cur - qty;
    stateStore.consumedInventory.push({ itemId, qty });
    return true;
  }),
  addInventory: vi.fn(async (_client: unknown, _userId: string, itemId: string, qty: number) => {
    stateStore.user.inventory[itemId] = (stateStore.user.inventory[itemId] ?? 0) + qty;
    stateStore.addedInventory.push({ itemId, qty });
  }),
  spendCash: vi.fn(async (_client: unknown, _userId: string, cents: number) => {
    if (stateStore.user.cashCents < cents) return false;
    stateStore.user.cashCents -= cents;
    return true;
  }),
  addCashAndReputation: vi.fn(async (_client: unknown, _userId: string, cash: number, rep: number) => {
    stateStore.user.cashCents += cash;
    stateStore.user.reputation += rep;
    stateStore.cashAdded += cash;
    stateStore.repAdded += rep;
  }),
  getInventoryQuantity: vi.fn(async (_client: unknown, _userId: string, itemId: string) => {
    return stateStore.user.inventory[itemId] ?? 0;
  }),
  recordJournalDiscoveries: vi.fn(async () => undefined),
  settleSulawesiPrep: vi.fn(async () => undefined),
}));

import { executeTankAction } from './tankService.js';
import { sellShrimp } from './marketService.js';
import { buyShopItem } from './shopService.js';

function makeTank(id: string, overrides?: Partial<TankState>): TankState {
  const now = new Date().toISOString();
  return {
    id,
    userId: 'u-1',
    rackSlot: 1,
    name: `Tank ${id}`,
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
      aobColony: 92,
      nobColony: 92,
      biofilterPhAffinity: 7.2,
      biofilm: 60,
      algaeLevel: 10,
      waterClarity: 95,
      soilBuffering: 0,
      soilLeachHours: 0,
      isCycled: true,
      planariaLevel: 0,
    },
    equipment: [
      { id: `eq-${id}`, slot: 'filter', itemId: 'filter_sponge_sm', targetTemp: null, installedAt: now },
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
    loginGraceUntil: null,
    lastSimulatedAt: now,
    createdAt: now,
    ...overrides,
  };
}

describe('Server service integration (multi-tank cycling, testing, transfers, hats, shop, market)', () => {
  beforeEach(() => {
    stateStore.tanks.clear();
    stateStore.addedInventory = [];
    stateStore.consumedInventory = [];
    stateStore.cashAdded = 0;
    stateStore.repAdded = 0;
    stateStore.user = {
      id: 'u-1',
      email: 'breeder@example.com',
      username: 'breeder',
      cashCents: 20000,
      reputation: 10,
      hasRodiUnit: false,
      hasTdsPen: true,
      hasDripKit: true,
      hasRefractometer: true,
      sulawesi85PrepReadyAt: null,
      sulawesi85BatchesReady: 0,
      maxRackSlots: 4,
      lastRescueAt: null,
      inventory: {
        tool_liquid_test_kit: 5,
        tool_gh_kh_kit: 5,
        chem_dechlorinator: 2,
        ship_pack: 2,
      },
    };
  });

  it('requires a filter on target tank for SEED_SPONGE and updates both donor and target', async () => {
    const donor = makeTank('t-donor');
    const filterless = makeTank('t-nofilter', {
      rackSlot: 2,
      equipment: [],
      chemistry: { ...makeTank('x').chemistry, aobColony: 2, nobColony: 2, isCycled: false },
    });
    const filtered = makeTank('t-target', {
      rackSlot: 3,
      chemistry: { ...makeTank('x').chemistry, aobColony: 2, nobColony: 2, isCycled: false },
    });
    stateStore.tanks.set(donor.id, donor);
    stateStore.tanks.set(filterless.id, filterless);
    stateStore.tanks.set(filtered.id, filtered);

    await expect(
      executeTankAction('u-1', filterless.id, { type: 'SEED_SPONGE', sourceTankId: donor.id }),
    ).rejects.toThrow(/Install a filter/i);

    await executeTankAction('u-1', filtered.id, { type: 'SEED_SPONGE', sourceTankId: donor.id });
    expect(stateStore.tanks.get(filtered.id)!.chemistry.aobColony).toBeGreaterThan(40);
    expect(stateStore.tanks.get(filtered.id)!.chemistry.isCycled).toBe(false);
    expect(stateStore.tanks.get(donor.id)!.chemistry.aobColony).toBeLessThan(92);
  });

  it('tests water parameters, consumes reagents, and uses chem_dechlorinator to soothe tap water changes', async () => {
    const stressed = createBroodstockShrimp({
      id: 's-1',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 60,
      nowIso: new Date().toISOString(),
    });
    stressed.stress = 30;
    const t = makeTank('t-1', { shrimp: [stressed] });
    stateStore.tanks.set(t.id, t);

    const tested = await executeTankAction('u-1', t.id, { type: 'TEST_WATER', kitType: 'master' });
    expect(tested.tank.lastTestedReadings.ph?.value).toBeDefined();
    expect(stateStore.user.inventory.tool_liquid_test_kit).toBe(4);

    const tdsRes = await executeTankAction('u-1', t.id, { type: 'CHECK_TDS' });
    expect(tdsRes.tank.lastTestedReadings.tds?.value).toBe(185);

    await executeTankAction('u-1', t.id, {
      type: 'WATER_CHANGE',
      percent: 15,
      waterMix: 'TAP_DECHLORINATED',
    });
    // Basic dechlorinated tap water changes are $0 and do not silently burn paid conditioner
    expect(stateStore.user.inventory.chem_dechlorinator).toBe(2);

    await executeTankAction('u-1', t.id, {
      type: 'WATER_CHANGE',
      percent: 15,
      waterMix: 'TAP_DECHLORINATED',
      useConditioner: true,
    });
    expect(stateStore.user.inventory.chem_dechlorinator).toBe(1);
    expect(stateStore.tanks.get(t.id)!.shrimp[0]!.stress).toBeLessThan(25);
  });

  it('returns equipped hats when removing dead shrimp or selling shrimp, and enforces Marketplace tests', async () => {
    const now = new Date().toISOString();
    const dead = createBroodstockShrimp({
      id: 's-dead',
      speciesId: 'neo_red_cherry',
      sex: 'male',
      gradeScore: 40,
      nowIso: now,
    });
    dead.status = 'dead';
    dead.hatId = 'hat_top_hat';

    const alive = createBroodstockShrimp({
      id: 's-alive',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 70,
      nowIso: now,
    });
    alive.hatId = 'hat_mini_crown';

    const t = makeTank('t-hat', { shrimp: [dead, alive] });
    stateStore.tanks.set(t.id, t);

    await executeTankAction('u-1', t.id, { type: 'REMOVE_DEAD_SHRIMP', shrimpId: dead.id });
    expect(stateStore.user.inventory.hat_top_hat).toBe(1);

    const sold = await sellShrimp('u-1', {
      channel: 'LFS',
      tankId: t.id,
      shrimpIds: [alive.id],
    });
    expect(sold.soldCount).toBe(1);
    expect(stateStore.user.inventory.hat_mini_crown).toBe(1);
  });

  it('transfers shrimp between tanks with drip acclimation and gates Caridina shop purchases', async () => {
    const now = new Date().toISOString();
    const s = createBroodstockShrimp({
      id: 's-move',
      speciesId: 'neo_red_cherry',
      sex: 'female',
      gradeScore: 65,
      nowIso: now,
    });
    const src = makeTank('t-src', { shrimp: [s] });
    const dst = makeTank('t-dst', {
      rackSlot: 2,
      chemistry: { ...makeTank('x').chemistry, tds: 120, ph: 6.4 },
    });
    stateStore.tanks.set(src.id, src);
    stateStore.tanks.set(dst.id, dst);

    await executeTankAction('u-1', src.id, {
      type: 'TRANSFER_SHRIMP',
      shrimpId: s.id,
      targetTankId: dst.id,
      useDripAcclimation: true,
    });
    expect(stateStore.tanks.get(src.id)!.shrimp.length).toBe(0);
    expect(stateStore.tanks.get(dst.id)!.shrimp.length).toBe(1);
    expect(stateStore.tanks.get(dst.id)!.shrimp[0]!.acclimatingUntil).toBeTruthy();

    // Tangerine Tiger does NOT require RO/DI (overlaps with Neocaridina), while Bee Caridina does!
    const tt = await buyShopItem('u-1', {
      itemType: 'species',
      itemId: 'car_tangerine_tiger',
      tankId: dst.id,
    });
    expect(tt.tank?.shrimp.length).toBe(2);

    // Softwater Bee Caridina gated without RO/DI or 100 rep
    await expect(
      buyShopItem('u-1', { itemType: 'species', itemId: 'car_crs', tankId: dst.id }),
    ).rejects.toThrow(/RO\/DI Unit/i);

    stateStore.user.hasRodiUnit = true;
    const bought = await buyShopItem('u-1', {
      itemType: 'species',
      itemId: 'car_crs',
      tankId: dst.id,
    });
    expect(bought.tank?.shrimp.length).toBe(3);
  });

  it('supports optical refractometer CHECK_SALINITY and zero-shock HOT_SWAP_UGF', async () => {
    const now = new Date().toISOString();
    const s = createBroodstockShrimp({
      id: 's-ugf',
      speciesId: 'car_crs',
      sex: 'female',
      gradeScore: 70,
      nowIso: now,
    });
    const ugfTank = makeTank('t-ugf', {
      substrateId: 'sub_active_amazonia',
      chemistry: {
        ...makeTank('x').chemistry,
        ph: 5.9,
        kh: 0,
        gh: 5,
        nonHardnessTds: 13174,
        tds: 13500,
        soilBuffering: 8,
        soilLeachHours: 0,
      },
      equipment: [
        { id: 'eq-ugf', slot: 'filter', itemId: 'filter_ugf_box', targetTemp: null, installedAt: now },
      ],
      shrimp: [s],
    });
    stateStore.tanks.set(ugfTank.id, ugfTank);
    stateStore.user.inventory['sub_active_amazonia'] = 1;

    const salRes = await executeTankAction('u-1', ugfTank.id, { type: 'CHECK_SALINITY' });
    expect(salRes.tank.lastTestedReadings.salinity?.value).toBeCloseTo(1.01, 3);

    const swapRes = await executeTankAction('u-1', ugfTank.id, {
      type: 'HOT_SWAP_UGF',
      substrateId: 'sub_active_amazonia',
    });
    expect(swapRes.tank.soilBuffering).toBe(100);
    expect(stateStore.tanks.get(ugfTank.id)!.chemistry.soilLeachHours).toBe(0);
    expect(stateStore.tanks.get(ugfTank.id)!.chemistry.aobColony).toBeGreaterThanOrEqual(90);
    expect(stateStore.tanks.get(ugfTank.id)!.shrimp[0]!.stress).toBeLessThan(15);
    expect(swapRes.events.some((e) => e.type === 'UGF_HOT_SWAPPED')).toBe(true);
    const swapEvent = swapRes.events.find((e) => e.type === 'UGF_HOT_SWAPPED');
    expect(swapEvent?.tankId).toBe(ugfTank.id);
    expect(swapEvent?.occurredAt).toBeTruthy();
    expect(swapRes.catchUp?.[0]?.tankId).toBe(ugfTank.id);
  });

  it('designates a dedicated Cull / Skittles Tank', async () => {
    const tank = makeTank('t-cull');
    stateStore.tanks.set(tank.id, tank);
    const res = await executeTankAction('u-1', tank.id, {
      type: 'SET_CULL_TANK',
      isCull: true,
    });
    expect(res.tank.isCullTank).toBe(true);
    expect(stateStore.tanks.get(tank.id)!.isCullTank).toBe(true);
    expect(res.events.some((e) => e.type === 'CULL_TANK_SET')).toBe(true);
  });
});
