import type { PoolClient } from 'pg';
import {
  createInitialTankChemistry,
  getRackSlotLimit,
  getSubstrateDef,
  getTankCommissionCostCents,
  getVesselDef,
  toTankSnapshot,
  toTankSummary,
  type CommissionTankRequest,
  type RackResponse,
  type SimulationEvent,
  type TankCatchUpMeta,
  type TankDetailResponse,
  type TankState,
} from '@shrimply/shared';
import { withTransaction } from '../db/pool.js';
import { ServiceError } from '../errors.js';
import {
  insertTankRow,
  loadAndSimulateTank,
  loadTankState,
  persistTankState,
} from './tankPersistence.js';
import {
  getUserProfile,
  recordJournalDiscoveries,
  settleSulawesiPrep,
  spendCash,
} from './userService.js';

export { executeTankAction } from './actions/index.js';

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
): Promise<{
  tanks: TankState[];
  events: SimulationEvent[];
  catchUp: TankCatchUpMeta[];
}> {
  const idRes = await client.query<{ id: string }>(
    `SELECT id FROM tanks WHERE user_id = $1 ORDER BY rack_slot ASC`,
    [userId],
  );

  const tanks: TankState[] = [];
  const events: SimulationEvent[] = [];
  const catchUp: TankCatchUpMeta[] = [];
  for (const row of idRes.rows) {
    const sim = await loadAndSimulateTank(client, row.id, userId, nowIso, {
      isActive: options?.isActive === true,
    });
    await persistTankState(client, sim.tank);
    await recordJournalDiscoveries(client, userId, sim.tank.shrimp);
    for (const event of sim.events) {
      events.push({
        ...event,
        tankId: event.tankId ?? row.id,
        occurredAt: event.occurredAt ?? nowIso,
      });
    }
    catchUp.push({
      tankId: row.id,
      elapsedSeconds: sim.elapsedSeconds,
      offlineCatchup: sim.offlineCatchup === true,
      offlineClamped: sim.offlineClamped,
    });
    tanks.push(sim.tank);
  }
  return { tanks, events, catchUp };
}

export async function listUserTanks(
  userId: string,
  options?: { isActive?: boolean },
): Promise<RackResponse> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  return withTransaction(async (client) => {
    const { tanks, events, catchUp } = await catchUpUserTanks(client, userId, nowIso, options);
    const summaries = tanks.map((tank) => toTankSummary(tank, nowMs));
    const tankSnapshots = tanks.map((tank) => toTankSnapshot(tank));
    const user = await getUserProfile(client, userId, nowMs);
    return { user, tanks: summaries, tankSnapshots, events, catchUp };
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
      events: sim.events.map((event) => ({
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
    const maxSlots = getRackSlotLimit(user.maxRackSlots);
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

    const totalCost = getTankCommissionCostCents(vessel.vesselId, substrate.substrateId);
    const paid = await spendCash(client, userId, totalCost);
    if (!paid) {
      throw new ServiceError(400, `Not enough cash ($${(totalCost / 100).toFixed(2)} needed)`);
    }

    const tankId = await insertTankRow(client, {
      userId,
      rackSlot: nextSlot,
      name: params.name.trim() || `Tank #${nextSlot}`,
      vesselId: vessel.vesselId,
      substrateId: substrate.substrateId,
      chemistry: createInitialTankChemistry(substrate.substrateId),
      lastSimulatedAt: nowIso,
    });

    const newTank = await loadTankState(client, tankId, userId);
    const updatedUser = await getUserProfile(client, userId, nowMs);

    return {
      user: updatedUser,
      tank: toTankSnapshot(newTank),
      events: [
        {
          type: 'TANK_COMMISSIONED',
          message: `Commissioned ${newTank.name} (Uncycled)! Install a filter and dose Ammonia or Seed Sponge to cycle.`,
          tankId: newTank.id,
          occurredAt: nowIso,
        },
      ],
    };
  });
}
