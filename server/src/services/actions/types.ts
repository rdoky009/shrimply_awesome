import type { PoolClient } from 'pg';
import type {
  SimulationEvent,
  TankAction,
  TankState,
  UserProfile,
} from '@shrimply/shared';
import { ServiceError } from '../../errors.js';
import { consumeInventory } from '../userService.js';

export interface ActionContext {
  client: PoolClient;
  userId: string;
  user: UserProfile;
  tank: TankState;
  events: SimulationEvent[];
  nowIso: string;
  nowMs: number;
}

export type ActionHandlerMap = {
  [K in TankAction['type']]: (
    ctx: ActionContext,
    action: Extract<TankAction, { type: K }>,
  ) => Promise<void>;
};

export async function consumeOrThrow(
  client: PoolClient,
  userId: string,
  itemId: string,
  message: string,
  amount = 1,
): Promise<void> {
  if (!(await consumeInventory(client, userId, itemId, amount))) {
    throw new ServiceError(400, message);
  }
}
