import {
  toTankSnapshot,
  type SimulationEvent,
  type TankAction,
  type TankDetailResponse,
} from '@shrimply/shared';
import { withTransaction } from '../../db/pool.js';
import { loadAndSimulateTank, persistTankState } from '../tankPersistence.js';
import {
  getUserProfile,
  recordJournalDiscoveries,
  settleSulawesiPrep,
} from '../userService.js';
import { CARE_HANDLERS } from './care.js';
import { DECOR_HANDLERS } from './decor.js';
import { POPULATION_HANDLERS } from './population.js';
import { TESTING_HANDLERS } from './testing.js';
import type { ActionContext, ActionHandlerMap } from './types.js';
import { WATER_HANDLERS } from './water.js';

export const ACTION_HANDLERS: ActionHandlerMap = {
  ...TESTING_HANDLERS,
  ...WATER_HANDLERS,
  ...CARE_HANDLERS,
  ...POPULATION_HANDLERS,
  ...DECOR_HANDLERS,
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
      events: ctx.events.map((event) => ({
        ...event,
        tankId: event.tankId ?? tankId,
        occurredAt: event.occurredAt ?? nowIso,
      })),
      catchUp: [
        {
          tankId,
          elapsedSeconds: sim.elapsedSeconds,
          offlineCatchup: sim.offlineCatchup === true,
          offlineClamped: sim.offlineClamped,
        },
      ],
    };
  });
}
