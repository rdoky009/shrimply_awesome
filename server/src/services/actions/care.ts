import crypto from 'node:crypto';
import {
  applyAddBotanical,
  applyEatPellet,
  applyFeedPellet,
  applyHotSwapUgf,
  applyInstallEquipment,
  applyResetSubstrate,
  applyScrapeAlgae,
  applySetTemp,
  getConsumableDef,
  getEquipmentDef,
  getSubstrateDef,
} from '@shrimply/shared';
import { ServiceError } from '../../errors.js';
import { addInventory } from '../userService.js';
import { clearOtherCullTanks } from '../tankPersistence.js';
import { consumeOrThrow, type ActionHandlerMap } from './types.js';

type CareHandlers = Pick<
  ActionHandlerMap,
  | 'FEED'
  | 'EAT_PELLET'
  | 'SCRAPE_ALGAE'
  | 'INSTALL_EQUIPMENT'
  | 'SET_TEMP'
  | 'ADD_BOTANICAL'
  | 'RESET_SUBSTRATE'
  | 'HOT_SWAP_UGF'
  | 'RENAME_TANK'
  | 'SET_CULL_TANK'
>;

export const CARE_HANDLERS: CareHandlers = {
  async FEED(ctx, action) {
    const { client, userId, nowIso } = ctx;
    const foodDef = getConsumableDef(action.foodItemId);
    if (!foodDef || foodDef.category !== 'food') {
      throw new ServiceError(400, 'Invalid food item');
    }
    await consumeOrThrow(
      client,
      userId,
      action.foodItemId,
      `Out of ${foodDef.displayName}. Buy more in the Shop.`,
    );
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
    await consumeOrThrow(
      client,
      userId,
      eqDef.itemId,
      `You don't own an unplaced ${eqDef.displayName}. Buy it in the Shop.`,
    );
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
    await consumeOrThrow(
      client,
      userId,
      botDef.itemId,
      `Out of ${botDef.displayName}. Buy more in the Shop.`,
    );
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
    await consumeOrThrow(
      client,
      userId,
      sub.substrateId,
      `Buy ${sub.displayName} in the Shop before resetting substrate.`,
    );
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
    await consumeOrThrow(
      client,
      userId,
      sub.substrateId,
      `Buy ${sub.displayName} in the Shop to hot-swap your UGF Box.`,
    );
    const res = applyHotSwapUgf(ctx.tank, sub.substrateId);
    if (!res.ok) throw new ServiceError(400, 'UGF Hot-Swap requires an active aquasoil bag.');
    ctx.tank = res.tank;
    events.push({
      type: 'UGF_HOT_SWAPPED',
      message: `Hot-swapped UGF Box with fresh pre-cycled ${sub.displayName}! 100% buffer restored with zero cycle loss or colony stress.`,
    });
  },

  async RENAME_TANK(ctx, action) {
    ctx.tank.name = action.name;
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
};
