import {
  SULAWESI_85_BATCHES_PER_PREP,
  SULAWESI_85_PREP_HOURS,
  WATER_MIX_PROFILES,
  applyDechlorinatorRelief,
  applyDoseAmmonia,
  applyDoseBacteria,
  applyRinseSponge,
  applySpongeSeeding,
  applyTopOff,
  applyWaterChange,
  hasMatureSpongeFilter,
} from '@shrimply/shared';
import { ServiceError } from '../../errors.js';
import { loadAndSimulateTank, persistTankState } from '../tankPersistence.js';
import { consumeOrThrow, type ActionHandlerMap } from './types.js';

type WaterHandlers = Pick<
  ActionHandlerMap,
  | 'PREP_SULAWESI_85'
  | 'WATER_CHANGE'
  | 'TOP_OFF'
  | 'DOSE_AMMONIA'
  | 'DOSE_BACTERIA'
  | 'SEED_SPONGE'
  | 'RINSE_SPONGE'
>;

export const WATER_HANDLERS: WaterHandlers = {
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
    await consumeOrThrow(
      client,
      userId,
      'min_sulawesi_85',
      'No Sulawesi Mineral 8.5 salt in inventory. Buy it in the Shop.',
    );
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
      await consumeOrThrow(
        client,
        userId,
        mix.requiredItemId,
        `Missing remineralizer (${mix.displayName}). Buy more in the Shop.`,
      );
    }

    if (action.waterMix === 'TAP_DECHLORINATED' && action.useConditioner) {
      await consumeOrThrow(
        client,
        userId,
        'chem_dechlorinator',
        'No Water Conditioner in inventory for this tap water change.',
      );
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
    await consumeOrThrow(
      client,
      userId,
      'chem_ammonia_bottle',
      'No Pure Liquid Ammonia in inventory. Buy a bottle in the Shop.',
    );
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
    await consumeOrThrow(
      client,
      userId,
      'chem_quick_start',
      'No Bottled Nitrifying Bacteria in inventory.',
    );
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
};
