import crypto from 'node:crypto';
import { getDecorItem, getVesselDef } from '@shrimply/shared';
import { ServiceError } from '../../errors.js';
import { addInventory } from '../userService.js';
import { consumeOrThrow, type ActionHandlerMap } from './types.js';

type DecorHandlers = Pick<
  ActionHandlerMap,
  'PLACE_DECOR' | 'MOVE_DECOR' | 'FLIP_DECOR' | 'REMOVE_DECOR'
>;

export const DECOR_HANDLERS: DecorHandlers = {
  async PLACE_DECOR(ctx, action) {
    const { client, userId } = ctx;
    const def = getDecorItem(action.itemId);
    if (!def) throw new ServiceError(400, 'Invalid decor item');
    const vessel = getVesselDef(ctx.tank.vesselId);
    if (ctx.tank.decor.length >= (vessel?.maxDecor ?? 6)) {
      throw new ServiceError(400, 'Tank decor slots are full.');
    }
    await consumeOrThrow(client, userId, def.decorId, `No ${def.displayName} in inventory.`);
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
};
