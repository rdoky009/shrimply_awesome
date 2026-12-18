import {
  DRIP_ACCLIMATION_MINUTES,
  evaluateTransferShock,
  getHatItem,
  getVesselDef,
} from '@shrimply/shared';
import { ServiceError } from '../../errors.js';
import { loadAndSimulateTank, persistTankState } from '../tankPersistence.js';
import { addInventory } from '../userService.js';
import { consumeOrThrow, type ActionHandlerMap } from './types.js';

type PopulationHandlers = Pick<
  ActionHandlerMap,
  'TRANSFER_SHRIMP' | 'REMOVE_DEAD_SHRIMP' | 'RENAME_SHRIMP' | 'EQUIP_HAT'
>;

export const POPULATION_HANDLERS: PopulationHandlers = {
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

  async RENAME_SHRIMP(ctx, action) {
    const s = ctx.tank.shrimp.find((sh) => sh.id === action.shrimpId);
    if (!s) throw new ServiceError(404, 'Shrimp not found');
    s.nickname = action.nickname || null;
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
    await consumeOrThrow(
      client,
      userId,
      hat.hatId,
      `You don't own an unequipped ${hat.displayName}.`,
    );
    if (s.hatId) {
      await addInventory(client, userId, s.hatId, 1);
    }
    s.hatId = hat.hatId;
  },
};
