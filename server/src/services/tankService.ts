import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  DRIP_ACCLIMATION_MINUTES,
  MAX_RACK_SLOTS,
  SULAWESI_85_BATCHES_PER_PREP,
  SULAWESI_85_PREP_HOURS,
  WATER_MIX_PROFILES,
  applyAddBotanical,
  applyCheckSalinity,
  applyCheckTds,
  applyDechlorinatorRelief,
  applyDoseAmmonia,
  applyDoseBacteria,
  applyEatPellet,
  applyFeedPellet,
  applyHotSwapUgf,
  applyInstallEquipment,
  applyResetSubstrate,
  applyRinseSponge,
  applyScrapeAlgae,
  applySetTemp,
  applySpongeSeeding,
  applyTestWater,
  applyTopOff,
  applyWaterChange,
  createInitialTankChemistry,
  evaluateTransferShock,
  getConsumableDef,
  getDecorItem,
  getEquipmentDef,
  getHatItem,
  getSubstrateDef,
  getVesselDef,
  hasMatureSpongeFilter,
  toTankSnapshot,
  toTankSummary,
  type CommissionTankRequest,
  type RackResponse,
  type SimulationEvent,
  type TankAction,
  type TankDetailResponse,
  type TankState,
  type UserProfile,
} from '@shrimply/shared';
import { withTransaction } from '../db/pool.js';
import { ServiceError } from '../errors.js';
import {
  clearOtherCullTanks,
  loadAndSimulateTank,
  loadTankState,
  persistTankState,
} from './tankPersistence.js';
import {
  addInventory,
  consumeInventory,
  getUserProfile,
  recordJournalDiscoveries,
  settleSulawesiPrep,
  spendCash,
} from './userService.js';

/**
 * Advances every tank on the user's rack to `nowIso`, persists state, and records journal
 * discoveries. Shared by rack listing, market reads, and rescue so catch-up side effects
 * are identical across entry points. Uses live mortality when recently active; elapsed
 * time beyond the active poll window automatically falls back to the Offline Safety Cap.
 */
export async function catchUpUserTanks(
  client: PoolClient,
  userId: string,
  nowIso: string,
  options?: { isActive?: boolean },
): Promise<{ tanks: TankState[]; events: SimulationEvent[] }> {
  const idRes = await client.query<{ id: string }>(
    `SELECT id FROM tanks WHERE user_id = $1 ORDER BY rack_slot ASC`,
    [userId],
  );

  const tanks: TankState[] = [];
  const events: SimulationEvent[] = [];
  for (const row of idRes.rows) {
    const sim = await loadAndSimulateTank(client, row.id, userId, nowIso, {
      isActive: options?.isActive === true,
    });
    await persistTankState(client, sim.tank);
    await recordJournalDiscoveries(client, userId, sim.tank.shrimp);
    events.push(...sim.events);
    tanks.push(sim.tank);
  }
  return { tanks, events };
}

export async function listUserTanks(
  userId: string,
  options?: { isActive?: boolean },
): Promise<RackResponse> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  return withTransaction(async (client) => {
    const { tanks, events } = await catchUpUserTanks(client, userId, nowIso, options);
    const summaries = tanks.map((tank) => toTankSummary(tank, nowMs));
    const user = await getUserProfile(client, userId, nowMs);
    return { user, tanks: summaries, events };
  });
}

export async function getTankDetail(
  userId: string,
  tankId: string,
  options?: { isActivePoll?: boolean },
): Promise<TankDetailResponse> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  return withTransaction(async (client) => {
    const sim = await loadAndSimulateTank(client, tankId, userId, nowIso, {
      isActive: options?.isActivePoll === true,
    });
    await persistTankState(client, sim.tank);
    await recordJournalDiscoveries(client, userId, sim.tank.shrimp);
    const user = await getUserProfile(client, userId, nowMs);

    return {
      user,
      tank: toTankSnapshot(sim.tank),
      events: sim.events,
    };
  });
}

export async function commissionNewTank(
  userId: string,
  params: CommissionTankRequest,
): Promise<TankDetailResponse> {
  const vessel = getVesselDef(params.vesselId);
  const substrate = getSubstrateDef(params.substrateId);
  if (!vessel) throw new ServiceError(400, 'Invalid vesselId');
  if (!substrate) throw new ServiceError(400, 'Invalid substrateId');

  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  return withTransaction(async (client) => {
    await settleSulawesiPrep(client, userId, nowMs);
    const user = await getUserProfile(client, userId, nowMs);
    const maxSlots = Math.min(user.maxRackSlots, MAX_RACK_SLOTS);
    const existingRes = await client.query<{ rack_slot: number }>(
      `SELECT rack_slot FROM tanks WHERE user_id = $1 ORDER BY rack_slot ASC`,
      [userId],
    );
    if (existingRes.rows.length >= maxSlots) {
      throw new ServiceError(
        400,
        `Your Shrimp Rack is already at max capacity (${maxSlots} tanks).`,
      );
    }

    const usedSlots = new Set(existingRes.rows.map((r) => r.rack_slot));
    let nextSlot = 1;
    while (usedSlots.has(nextSlot) && nextSlot <= maxSlots) nextSlot += 1;

    const totalCost = vessel.priceCents + substrate.priceCents;
    const paid = await spendCash(client, userId, totalCost);
    if (!paid) {
      throw new ServiceError(400, `Not enough cash ($${(totalCost / 100).toFixed(2)} needed)`);
    }

    const chem = createInitialTankChemistry(substrate.substrateId);

    const tankRes = await client.query<{ id: string }>(
      `INSERT INTO tanks (
         user_id, rack_slot, name, vessel_id, substrate_id,
         soil_buffering, soil_leach_hours,
         ammonia, nitrite, nitrate, ph, gh, kh, non_hardness_tds, tds, temperature, water_volume_pct,
         aob_colony, nob_colony, biofilter_ph_affinity, biofilm, algae_level, water_clarity, is_cycled,
         last_simulated_at
       )
       VALUES (
         $1, $2, $3, $4, $5,
         $6, $7,
         $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
         $18, $19, $20, $21, $22, $23, $24,
         $25
       )
       RETURNING id`,
      [
        userId,
        nextSlot,
        params.name.trim() || `Tank #${nextSlot}`,
        vessel.vesselId,
        substrate.substrateId,
        chem.soilBuffering,
        chem.soilLeachHours,
        chem.ammonia,
        chem.nitrite,
        chem.nitrate,
        chem.ph,
        chem.gh,
        chem.kh,
        chem.nonHardnessTds,
        chem.tds,
        chem.temperature,
        chem.waterVolumePct,
        chem.aobColony,
        chem.nobColony,
        chem.biofilterPhAffinity,
        chem.biofilm,
        chem.algaeLevel,
        chem.waterClarity,
        chem.isCycled,
        nowIso,
      ],
    );

    const newTank = await loadTankState(client, tankRes.rows[0]!.id, userId);
    const updatedUser = await getUserProfile(client, userId, nowMs);

    return {
      user: updatedUser,
      tank: toTankSnapshot(newTank),
      events: [
        {
          type: 'TANK_COMMISSIONED',
          message: `Commissioned ${newTank.name} (Uncycled)! Install a filter and dose Ammonia or Seed Sponge to cycle.`,
        },
      ],
    };
  });
}

interface ActionContext {
  client: PoolClient;
  userId: string;
  user: UserProfile;
  tank: TankState;
  events: SimulationEvent[];
  nowIso: string;
  nowMs: number;
}

type ActionHandlerMap = {
  [K in TankAction['type']]: (
    ctx: ActionContext,
    action: Extract<TankAction, { type: K }>,
  ) => Promise<void>;
};

const ACTION_HANDLERS: ActionHandlerMap = {
  async TEST_WATER(ctx, action) {
    const { client, userId, nowIso } = ctx;
    const itemId =
      action.kitType === 'master' ? 'tool_liquid_test_kit' : 'tool_gh_kh_kit';
    const ok = await consumeInventory(client, userId, itemId, 1);
    if (!ok) {
      throw new ServiceError(
        400,
        `Out of ${action.kitType === 'master' ? 'Master Liquid Test Kit' : 'GH/KH Drop Kit'} reagents! Buy more in the Shop.`,
      );
    }
    ctx.tank = applyTestWater(ctx.tank, action.kitType, nowIso);
  },

  async CHECK_TDS(ctx) {
    if (!ctx.user.hasTdsPen) {
      throw new ServiceError(400, 'Buy a Digital TDS Pen in the Shop to measure TDS.');
    }
    ctx.tank = applyCheckTds(ctx.tank, ctx.nowIso);
  },

  async CHECK_SALINITY(ctx) {
    if (!ctx.user.hasRefractometer) {
      throw new ServiceError(
        400,
        'Buy an Optical Salinity Refractometer in the Shop to measure brackish Specific Gravity.',
      );
    }
    ctx.tank = applyCheckSalinity(ctx.tank, ctx.nowIso);
  },

  async PREP_SULAWESI_85(ctx) {
    const { client, userId, user, events, nowMs } = ctx;
    if (!user.hasRodiUnit) {
      throw new ServiceError(
        400,
        'Prepping Sulawesi Mineral 8.5 requires an Under-Sink RO/DI Unit.',
      );
    }
    if (user.sulawesi85PrepReadyAt && Date.parse(user.sulawesi85PrepReadyAt) > nowMs) {
      throw new ServiceError(
        400,
        'A Sulawesi Mineral 8.5 CO₂ + aeration mixing batch is already in progress!',
      );
    }
    const ok = await consumeInventory(client, userId, 'min_sulawesi_85', 1);
    if (!ok) {
      throw new ServiceError(
        400,
        'No Sulawesi Mineral 8.5 salt in inventory. Buy it in the Shop.',
      );
    }
    const readyAt = new Date(nowMs + SULAWESI_85_PREP_HOURS * 3_600_000).toISOString();
    await client.query(
      `UPDATE users SET sulawesi_85_prep_ready_at = $2 WHERE id = $1`,
      [userId, readyAt],
    );
    events.push({
      type: 'SULAWESI_85_PREP_STARTED',
      message: `Started Sulawesi 8.5 CO₂ injection & aeration bucket! Ready in ${SULAWESI_85_PREP_HOURS}h (+${SULAWESI_85_BATCHES_PER_PREP} water-change batches).`,
    });
  },

  async WATER_CHANGE(ctx, action) {
    const { client, userId, user, events } = ctx;
    const mix = WATER_MIX_PROFILES[action.waterMix];
    if (action.useConditioner && action.waterMix !== 'TAP_DECHLORINATED') {
      throw new ServiceError(
        400,
        'Water Conditioner can only be used with dechlorinated tap water changes.',
      );
    }
    if (mix.requiresRodi && !user.hasRodiUnit) {
      throw new ServiceError(400, 'Requires an Under-Sink RO/DI Unit (available in Shop).');
    }
    if (mix.requiresSulawesi85Prep) {
      const consumed = await client.query<{ sulawesi_85_batches_ready: number }>(
        `UPDATE users
         SET sulawesi_85_batches_ready = sulawesi_85_batches_ready - 1
         WHERE id = $1 AND sulawesi_85_batches_ready >= 1
         RETURNING sulawesi_85_batches_ready`,
        [userId],
      );
      if (!consumed.rows[0]) {
        throw new ServiceError(
          400,
          'No prepped Sulawesi 8.5 batches ready! Start a CO₂ + aeration prep bucket first (or use instant Sulawesi 7.5 for Cardinals).',
        );
      }
    } else if (mix.requiredItemId) {
      const ok = await consumeInventory(client, userId, mix.requiredItemId, 1);
      if (!ok) {
        throw new ServiceError(
          400,
          `Missing remineralizer (${mix.displayName}). Buy more in the Shop.`,
        );
      }
    }

    if (action.waterMix === 'TAP_DECHLORINATED' && action.useConditioner) {
      const usedConditioner = await consumeInventory(
        client,
        userId,
        'chem_dechlorinator',
        1,
      );
      if (!usedConditioner) {
        throw new ServiceError(
          400,
          'No Water Conditioner in inventory for this tap water change.',
        );
      }
    }

    const { tank, shock } = applyWaterChange(
      ctx.tank,
      action.percent,
      action.waterMix,
    );
    ctx.tank = tank;
    if (action.waterMix === 'TAP_DECHLORINATED' && action.useConditioner) {
      ctx.tank = applyDechlorinatorRelief(ctx.tank);
    }
    if (shock.isShock) {
      events.push({
        type: 'OSMOTIC_SHOCK',
        message: `Osmotic shock warning! ${shock.reasons.join(', ')}.`,
      });
    }
  },

  async TOP_OFF(ctx, action) {
    if (action.waterMix === 'RO_PURE' && !ctx.user.hasRodiUnit) {
      throw new ServiceError(400, 'Pure RO top-offs require an RO/DI Unit.');
    }
    ctx.tank = applyTopOff(ctx.tank, action.waterMix);
  },

  async DOSE_AMMONIA(ctx) {
    const { client, userId, events } = ctx;
    const ok = await consumeInventory(client, userId, 'chem_ammonia_bottle', 1);
    if (!ok) {
      throw new ServiceError(
        400,
        'No Pure Liquid Ammonia in inventory. Buy a bottle in the Shop.',
      );
    }
    const res = applyDoseAmmonia(ctx.tank);
    ctx.tank = res.tank;
    if (res.stalled) {
      events.push({
        type: 'AMMONIA_STALL',
        message:
          'Warning: TAN exceeded 5.0 ppm! High ammonia stalls nitrifiers (avoid dosing liquid ammonia onto fresh Amazonia). Perform a partial water change to resume cycling.',
      });
    }
  },

  async DOSE_BACTERIA(ctx) {
    const { client, userId } = ctx;
    const ok = await consumeInventory(client, userId, 'chem_quick_start', 1);
    if (!ok) {
      throw new ServiceError(400, 'No Bottled Nitrifying Bacteria in inventory.');
    }
    ctx.tank = applyDoseBacteria(ctx.tank).tank;
  },

  async SEED_SPONGE(ctx, action) {
    const { client, userId, events, nowIso } = ctx;
    if (action.sourceTankId === ctx.tank.id) {
      throw new ServiceError(400, 'Select a different mature tank to seed from.');
    }
    if (!ctx.tank.equipment.some((e) => e.slot === 'filter')) {
      throw new ServiceError(
        400,
        'Install a filter in this tank before seeding bacteria from a mature sponge.',
      );
    }
    const { tank: sourceTank } = await loadAndSimulateTank(
      client,
      action.sourceTankId,
      userId,
      nowIso,
      { isActive: true },
    );
    if (!hasMatureSpongeFilter(sourceTank)) {
      throw new ServiceError(
        400,
        'Source tank must be cycled and running a mature Sponge Filter (AOB/AOA >= 80).',
      );
    }
    const seedRes = applySpongeSeeding(ctx.tank, sourceTank);
    ctx.tank = seedRes.tank;
    await persistTankState(client, seedRes.donorTank ?? sourceTank);
    events.push({
      type: 'SPONGE_SEEDED',
      message:
        seedRes.efficiency < 0.85
          ? `Seeded from ${sourceTank.name} across a pH gap (ΔpH ${seedRes.phGap.toFixed(1)}): ${Math.round(seedRes.efficiency * 100)}% microbial survival (+${seedRes.transferredColony} colony) while acid/alkaline AOA adapt.`
          : `Seeded ${ctx.tank.name} with pH-matched mature sponge media from ${sourceTank.name} (+${seedRes.transferredColony} colony)!`,
    });
  },

  async RINSE_SPONGE(ctx) {
    const res = applyRinseSponge(ctx.tank);
    if (!res.ok) {
      throw new ServiceError(400, 'Install a Sponge Filter before rinsing sponge media.');
    }
    ctx.tank = res.tank;
    ctx.events.push({
      type: 'SPONGE_RINSED',
      message: `Rinsed ${ctx.tank.name}'s sponge in old tank water ($0) — clarity restored without disturbing nitrifiers.`,
    });
  },

  async FEED(ctx, action) {
    const { client, userId, nowIso } = ctx;
    const foodDef = getConsumableDef(action.foodItemId);
    if (!foodDef || foodDef.category !== 'food') {
      throw new ServiceError(400, 'Invalid food item');
    }
    const ok = await consumeInventory(client, userId, action.foodItemId, 1);
    if (!ok) {
      throw new ServiceError(400, `Out of ${foodDef.displayName}. Buy more in the Shop.`);
    }
    const res = applyFeedPellet(ctx.tank, {
      foodItemId: foodDef.itemId,
      pelletId: crypto.randomUUID(),
      nowIso,
      x: action.x,
      y: action.y,
    });
    if (!res.ok) throw new ServiceError(400, 'Unable to feed this item.');
    ctx.tank = res.tank;
  },

  async EAT_PELLET(ctx, action) {
    ctx.tank = applyEatPellet(ctx.tank, action.pelletId, action.shrimpId).tank;
  },

  async SCRAPE_ALGAE(ctx, action) {
    ctx.tank = applyScrapeAlgae(ctx.tank, action.amount);
  },

  async INSTALL_EQUIPMENT(ctx, action) {
    const { client, userId, nowIso } = ctx;
    const eqDef = getEquipmentDef(action.itemId);
    if (!eqDef) throw new ServiceError(400, 'Invalid equipment item');
    const ok = await consumeInventory(client, userId, eqDef.itemId, 1);
    if (!ok) {
      throw new ServiceError(
        400,
        `You don't own an unplaced ${eqDef.displayName}. Buy it in the Shop.`,
      );
    }
    const existing = ctx.tank.equipment.find((e) => e.slot === eqDef.slot);
    if (existing) {
      await addInventory(client, userId, existing.itemId, 1);
    }
    const res = applyInstallEquipment(ctx.tank, {
      id: crypto.randomUUID(),
      itemId: eqDef.itemId,
      targetTemp: action.targetTemp,
      nowIso,
    });
    if (!res.ok) {
      throw new ServiceError(400, res.error);
    }
    ctx.tank = res.tank;
  },

  async SET_TEMP(ctx, action) {
    const res = applySetTemp(ctx.tank, action.targetTemp, action.slot);
    if (!res.ok) {
      throw new ServiceError(400, res.error);
    }
    ctx.tank = res.tank;
  },

  async ADD_BOTANICAL(ctx, action) {
    const { client, userId, nowIso, nowMs } = ctx;
    const botDef = getConsumableDef(action.itemId);
    if (!botDef || botDef.category !== 'botanical') {
      throw new ServiceError(400, 'Invalid botanical item');
    }
    const ok = await consumeInventory(client, userId, botDef.itemId, 1);
    if (!ok) {
      throw new ServiceError(400, `Out of ${botDef.displayName}. Buy more in the Shop.`);
    }
    const res = applyAddBotanical(ctx.tank, {
      id: crypto.randomUUID(),
      itemId: botDef.itemId,
      nowIso,
      nowMs,
    });
    if (!res.ok) {
      throw new ServiceError(400, res.error);
    }
    ctx.tank = res.tank;
  },

  async RESET_SUBSTRATE(ctx, action) {
    const { client, userId } = ctx;
    const sub = getSubstrateDef(action.substrateId);
    if (!sub) throw new ServiceError(400, 'Invalid substrate');
    const ok = await consumeInventory(client, userId, sub.substrateId, 1);
    if (!ok) {
      throw new ServiceError(
        400,
        `Buy ${sub.displayName} in the Shop before resetting substrate.`,
      );
    }
    const res = applyResetSubstrate(ctx.tank, sub.substrateId);
    if (!res.ok) throw new ServiceError(400, 'Invalid substrate');
    ctx.tank = res.tank;
  },

  async HOT_SWAP_UGF(ctx, action) {
    const { client, userId, events } = ctx;
    const filter = ctx.tank.equipment.find((e) => e.slot === 'filter');
    const eqDef = filter ? getEquipmentDef(filter.itemId) : undefined;
    if (!eqDef?.enablesHotSwap) {
      throw new ServiceError(
        400,
        'Install an Undergravel Filter (UGF) Box to hot-swap pre-cycled active soil!',
      );
    }
    const sub = getSubstrateDef(action.substrateId);
    if (!sub || sub.type !== 'active') {
      throw new ServiceError(400, 'UGF Hot-Swap requires an active aquasoil bag.');
    }
    const ok = await consumeInventory(client, userId, sub.substrateId, 1);
    if (!ok) {
      throw new ServiceError(
        400,
        `Buy ${sub.displayName} in the Shop to hot-swap your UGF Box.`,
      );
    }
    const res = applyHotSwapUgf(ctx.tank, sub.substrateId);
    if (!res.ok) throw new ServiceError(400, 'UGF Hot-Swap requires an active aquasoil bag.');
    ctx.tank = res.tank;
    events.push({
      type: 'UGF_HOT_SWAPPED',
      message: `Hot-swapped UGF Box with fresh pre-cycled ${sub.displayName}! 100% buffer restored with zero cycle loss or colony stress.`,
    });
  },

  async TRANSFER_SHRIMP(ctx, action) {
    const { client, userId, user, events, nowIso, nowMs } = ctx;
    if (action.targetTankId === ctx.tank.id) {
      throw new ServiceError(400, 'Target tank must be different from source tank.');
    }
    const sIdx = ctx.tank.shrimp.findIndex(
      (s) => s.id === action.shrimpId && s.status !== 'dead',
    );
    if (sIdx === -1) throw new ServiceError(404, 'Living shrimp not found in this tank.');

    if (action.useDripAcclimation && !user.hasDripKit) {
      throw new ServiceError(
        400,
        'Buy a Drip Acclimation Kit in the Shop to drip-acclimate transfers.',
      );
    }

    const { tank: targetTank } = await loadAndSimulateTank(
      client,
      action.targetTankId,
      userId,
      nowIso,
      { isActive: true },
    );
    const targetVessel = getVesselDef(targetTank.vesselId);
    const targetLiving = targetTank.shrimp.filter((s) => s.status !== 'dead').length;
    if (targetLiving >= (targetVessel?.maxShrimp ?? 15)) {
      throw new ServiceError(400, `${targetTank.name} is at full shrimp capacity!`);
    }

    const [moved] = ctx.tank.shrimp.splice(sIdx, 1);
    if (!moved) throw new ServiceError(404, 'Shrimp not found');

    const shockRes = evaluateTransferShock(
      ctx.tank,
      targetTank,
      moved,
      action.useDripAcclimation,
      nowMs,
      DRIP_ACCLIMATION_MINUTES,
    );
    targetTank.shrimp.push(shockRes.shrimp);
    await persistTankState(client, targetTank);

    if (shockRes.shocked) {
      events.push({
        type: 'OSMOTIC_SHOCK',
        shrimpId: moved.id,
        message: `Transferred without drip acclimation — osmotic shock! (ΔTDS ${Math.round(shockRes.deltaTds)}, ΔpH ${shockRes.deltaPh.toFixed(2)})`,
      });
    }
  },

  async REMOVE_DEAD_SHRIMP(ctx, action) {
    const { client, userId } = ctx;
    const idx = ctx.tank.shrimp.findIndex(
      (s) => s.id === action.shrimpId && s.status === 'dead',
    );
    if (idx === -1) throw new ServiceError(404, 'Dead shrimp not found');
    const [removed] = ctx.tank.shrimp.splice(idx, 1);
    if (removed?.hatId) {
      await addInventory(client, userId, removed.hatId, 1);
    }
  },

  async RENAME_TANK(ctx, action) {
    ctx.tank.name = action.name;
  },

  async RENAME_SHRIMP(ctx, action) {
    const s = ctx.tank.shrimp.find((sh) => sh.id === action.shrimpId);
    if (!s) throw new ServiceError(404, 'Shrimp not found');
    s.nickname = action.nickname || null;
  },

  async SET_CULL_TANK(ctx, action) {
    if (action.isCull) {
      await clearOtherCullTanks(ctx.client, ctx.userId, ctx.tank.id);
    }
    ctx.tank.isCullTank = action.isCull;
    ctx.events.push({
      type: 'CULL_TANK_SET',
      message: action.isCull
        ? `${ctx.tank.name} is now your dedicated Cull / Skittles Tank.`
        : `${ctx.tank.name} is no longer marked as the Cull Tank.`,
    });
  },

  async PLACE_DECOR(ctx, action) {
    const { client, userId } = ctx;
    const def = getDecorItem(action.itemId);
    if (!def) throw new ServiceError(400, 'Invalid decor item');
    const vessel = getVesselDef(ctx.tank.vesselId);
    if (ctx.tank.decor.length >= (vessel?.maxDecor ?? 6)) {
      throw new ServiceError(400, 'Tank decor slots are full.');
    }
    const ok = await consumeInventory(client, userId, def.decorId, 1);
    if (!ok) throw new ServiceError(400, `No ${def.displayName} in inventory.`);
    ctx.tank.decor.push({
      id: crypto.randomUUID(),
      itemId: def.decorId,
      x: action.x,
      y: action.y,
      layer: action.layer ?? def.layer,
      flipped: false,
    });
  },

  async MOVE_DECOR(ctx, action) {
    const d = ctx.tank.decor.find((item) => item.id === action.placedDecorId);
    if (!d) throw new ServiceError(404, 'Decor not found');
    d.x = action.x;
    d.y = action.y;
  },

  async FLIP_DECOR(ctx, action) {
    const d = ctx.tank.decor.find((item) => item.id === action.placedDecorId);
    if (!d) throw new ServiceError(404, 'Decor not found');
    d.flipped = !d.flipped;
  },

  async REMOVE_DECOR(ctx, action) {
    const { client, userId } = ctx;
    const idx = ctx.tank.decor.findIndex((item) => item.id === action.placedDecorId);
    if (idx === -1) throw new ServiceError(404, 'Decor not found');
    const [removed] = ctx.tank.decor.splice(idx, 1);
    if (removed) {
      await addInventory(client, userId, removed.itemId, 1);
    }
  },

  async EQUIP_HAT(ctx, action) {
    const { client, userId } = ctx;
    const s = ctx.tank.shrimp.find((sh) => sh.id === action.shrimpId && sh.status !== 'dead');
    if (!s) throw new ServiceError(404, 'Shrimp not found');
    if (action.hatId === null) {
      if (s.hatId) {
        await addInventory(client, userId, s.hatId, 1);
        s.hatId = null;
      }
      return;
    }
    const hat = getHatItem(action.hatId);
    if (!hat) throw new ServiceError(400, 'Invalid hat');
    const ok = await consumeInventory(client, userId, hat.hatId, 1);
    if (!ok) throw new ServiceError(400, `You don't own an unequipped ${hat.displayName}.`);
    if (s.hatId) {
      await addInventory(client, userId, s.hatId, 1);
    }
    s.hatId = hat.hatId;
  },
};

async function dispatchAction<K extends TankAction['type']>(
  ctx: ActionContext,
  action: Extract<TankAction, { type: K }>,
): Promise<void> {
  const handler = ACTION_HANDLERS[action.type] as (
    ctx: ActionContext,
    action: Extract<TankAction, { type: K }>,
  ) => Promise<void>;
  await handler(ctx, action);
}

export async function executeTankAction(
  userId: string,
  tankId: string,
  action: TankAction,
): Promise<TankDetailResponse> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  return withTransaction(async (client) => {
    await settleSulawesiPrep(client, userId, nowMs);
    const sim = await loadAndSimulateTank(client, tankId, userId, nowIso, {
      isActive: true,
    });
    const tank = sim.tank;
    const events: SimulationEvent[] = [...sim.events];
    const user = await getUserProfile(client, userId, nowMs);
    const ctx: ActionContext = { client, userId, user, tank, events, nowIso, nowMs };

    await dispatchAction(ctx, action);

    await persistTankState(client, ctx.tank);
    await recordJournalDiscoveries(client, userId, ctx.tank.shrimp);
    const updatedUser = await getUserProfile(client, userId, nowMs);

    return {
      user: updatedUser,
      tank: toTankSnapshot(ctx.tank),
      events: ctx.events,
    };
  });
}
