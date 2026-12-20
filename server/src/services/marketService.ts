import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  LFS_BUYBACK_PERCENT,
  MARKETPLACE_PACK_SIZES,
  MARKETPLACE_PAYOUT_PERCENT,
  RESCUE_CASH_THRESHOLD_CENTS,
  RESCUE_COOLDOWN_HOURS,
  calculateChannelPayoutCents,
  createBroodstockShrimp,
  createRng,
  generateRotatingBreederOrders,
  getBreederOrderIssue,
  getMarketplacePackIssue,
  getVesselDef,
  hashStringToSeed,
  isBrackishTds,
  toTankSnapshot,
  type MarketOrder,
  type MarketResponse,
  type SellRequest,
  type SellResponse,
  type TankDetailResponse,
} from '@shrimply/shared';
import { withTransaction } from '../db/pool.js';
import { ServiceError } from '../errors.js';
import { loadAndSimulateTank, persistTankState } from './tankPersistence.js';
import { catchUpUserTanks } from './tankService.js';
import {
  addCashAndReputation,
  addInventory,
  consumeInventory,
  getInventoryQuantity,
  getUserProfile,
} from './userService.js';

interface OrderRow {
  id: string;
  title: string;
  species_id: string;
  min_grade: number;
  require_oe: boolean;
  quantity_needed: number;
  payout_cents: number;
  reputation_gain: number;
  expires_at: Date | string;
  completed_at: Date | string | null;
}

function mapOrder(row: OrderRow): MarketOrder {
  return {
    id: row.id,
    title: row.title,
    speciesId: row.species_id,
    minGrade: row.min_grade,
    requireOe: row.require_oe,
    quantityNeeded: row.quantity_needed,
    payoutCents: row.payout_cents,
    reputationGain: row.reputation_gain,
    expiresAt: new Date(row.expires_at).toISOString(),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
  };
}

const ORDER_SELECT_COLUMNS = `id, title, species_id, min_grade, require_oe, quantity_needed,
  payout_cents, reputation_gain, expires_at, completed_at`;

async function queryActiveOrders(client: PoolClient, userId: string): Promise<MarketOrder[]> {
  const res = await client.query<OrderRow>(
    `SELECT ${ORDER_SELECT_COLUMNS}
     FROM market_orders
     WHERE user_id = $1 AND completed_at IS NULL AND expires_at > now()
     ORDER BY expires_at ASC`,
    [userId],
  );
  return res.rows.map(mapOrder);
}

async function ensureActiveOrders(
  client: PoolClient,
  userId: string,
  reputation: number,
  nowMs: number,
): Promise<MarketOrder[]> {
  const existing = await queryActiveOrders(client, userId);
  if (existing.length >= 2) {
    return existing;
  }

  const needed = Math.max(0, 2 - existing.length);
  const existingTitles = new Set(existing.map((o) => o.title));
  const rng = createRng(hashStringToSeed(`${userId}:orders:${Math.floor(nowMs / 60_000)}`));
  const generated = generateRotatingBreederOrders(
    rng,
    reputation,
    nowMs,
    () => crypto.randomUUID(),
  )
    .filter((o) => !existingTitles.has(o.title))
    .slice(0, needed);
  for (const ord of generated) {
    await client.query(
      `INSERT INTO market_orders (
         id, user_id, title, species_id, min_grade, require_oe,
         quantity_needed, payout_cents, reputation_gain, expires_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        ord.id,
        userId,
        ord.title,
        ord.speciesId,
        ord.minGrade,
        ord.requireOe,
        ord.quantityNeeded,
        ord.payoutCents,
        ord.reputationGain,
        ord.expiresAt,
      ],
    );
  }

  return [...existing, ...generated].sort(
    (a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt),
  );
}

async function checkRescueEligible(
  client: PoolClient,
  userId: string,
  cashCents: number,
  lastRescueAt: string | null,
  nowMs: number,
): Promise<boolean> {
  if (cashCents >= RESCUE_CASH_THRESHOLD_CENTS) return false;
  if (lastRescueAt) {
    const elapsedHours = (nowMs - Date.parse(lastRescueAt)) / 3_600_000;
    if (elapsedHours < RESCUE_COOLDOWN_HOURS) return false;
  }
  const livingRes = await client.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM shrimp s
     JOIN tanks t ON t.id = s.tank_id
     WHERE t.user_id = $1 AND s.status != 'dead'`,
    [userId],
  );
  return Number(livingRes.rows[0]?.count ?? '0') === 0;
}

export async function getMarketState(userId: string): Promise<MarketResponse> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  return withTransaction(async (client) => {
    // Treat an open market as an active request: live rules apply when recently polled, while
    // stale (>15m) tanks still fall back to the Offline Safety Cap via the shared catch-up.
    const { events } = await catchUpUserTanks(client, userId, nowIso, { isActive: true });
    const user = await getUserProfile(client, userId, nowMs);
    const orders = await ensureActiveOrders(client, userId, user.reputation, nowMs);
    const canTriggerRescue = await checkRescueEligible(
      client,
      userId,
      user.cashCents,
      user.lastRescueAt,
      nowMs,
    );
    const shippingPacksOwned = await getInventoryQuantity(client, userId, 'ship_pack');
    return {
      orders,
      canTriggerRescue,
      shippingPacksOwned,
      lfsBuybackPercent: LFS_BUYBACK_PERCENT,
      marketplacePayoutPercent: MARKETPLACE_PAYOUT_PERCENT,
      marketplacePackSizes: [...MARKETPLACE_PACK_SIZES],
      events,
    };
  });
}

export async function sellShrimp(
  userId: string,
  req: SellRequest,
): Promise<SellResponse> {
  if (!Array.isArray(req.shrimpIds) || req.shrimpIds.length === 0) {
    throw new ServiceError(400, 'Select at least one living shrimp to sell.');
  }

  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  return withTransaction(async (client) => {
    const { tank } = await loadAndSimulateTank(client, req.tankId, userId, nowIso, {
      isActive: true,
    });
    const idSet = new Set(req.shrimpIds);
    const selected = tank.shrimp.filter((s) => idSet.has(s.id) && s.status !== 'dead');

    if (selected.length !== idSet.size) {
      throw new ServiceError(400, 'One or more selected shrimp are missing or dead.');
    }

    let order: MarketOrder | undefined;
    const needsShipping = req.channel !== 'LFS';
    const hasShippingPack =
      needsShipping && (await getInventoryQuantity(client, userId, 'ship_pack')) > 0;

    if (req.channel === 'MARKETPLACE') {
      const packIssue = getMarketplacePackIssue(
        selected,
        {
          lastTestedReadings: tank.lastTestedReadings,
          isBrackish: isBrackishTds(tank.chemistry.tds),
        },
        hasShippingPack,
        nowMs,
      );
      if (packIssue) throw new ServiceError(400, packIssue);
    } else if (req.channel === 'BREEDER_ORDER') {
      if (!req.orderId) {
        throw new ServiceError(400, 'orderId is required for BREEDER_ORDER sales.');
      }
      const ordRes = await client.query<OrderRow>(
        `SELECT ${ORDER_SELECT_COLUMNS}
         FROM market_orders
         WHERE id = $1 AND user_id = $2 AND completed_at IS NULL AND expires_at > now()`,
        [req.orderId, userId],
      );
      const row = ordRes.rows[0];
      if (!row) throw new ServiceError(404, 'Breeder order not found or expired.');
      order = mapOrder(row);
      const orderIssue = getBreederOrderIssue(selected, order, hasShippingPack);
      if (orderIssue) throw new ServiceError(400, orderIssue);
    }

    if (needsShipping) {
      const hasShip = await consumeInventory(client, userId, 'ship_pack', 1);
      if (!hasShip) {
        throw new ServiceError(
          400,
          req.channel === 'MARKETPLACE'
            ? 'Requires 1× Breather Bag & Insulated Box (Shipping Pack) from the Shop.'
            : 'Requires 1× Shipping Pack from the Shop to ship Breeder Orders.',
        );
      }
      if (order) {
        await client.query(
          `UPDATE market_orders SET completed_at = now() WHERE id = $1`,
          [order.id],
        );
      }
    }

    const { payoutCents, reputationGain } = calculateChannelPayoutCents(
      selected,
      req.channel,
      order,
    );

    // Return any equipped cosmetic hats on sold shrimp back to user inventory
    for (const sold of selected) {
      if (sold.hatId) {
        await addInventory(client, userId, sold.hatId, 1);
      }
    }

    // Remove sold shrimp from tank & credit player
    tank.shrimp = tank.shrimp.filter((s) => !idSet.has(s.id));
    await persistTankState(client, tank);
    await addCashAndReputation(client, userId, payoutCents, reputationGain);
    const user = await getUserProfile(client, userId, nowMs);

    return {
      payoutCents,
      reputationGain,
      soldCount: selected.length,
      user,
      tank: toTankSnapshot(tank),
    };
  });
}

export async function triggerStarterRescue(userId: string): Promise<TankDetailResponse> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  return withTransaction(async (client) => {
    await catchUpUserTanks(client, userId, nowIso, { isActive: true });
    const user = await getUserProfile(client, userId, nowMs);
    const eligible = await checkRescueEligible(
      client,
      userId,
      user.cashCents,
      user.lastRescueAt,
      nowMs,
    );
    if (!eligible) {
      throw new ServiceError(
        400,
        'LFS Starter Rescue is only available when cash < $15 and you have 0 living shrimp (once per 24h).',
      );
    }

    const tankRes = await client.query<{ id: string }>(
      `SELECT id FROM tanks WHERE user_id = $1 ORDER BY rack_slot ASC LIMIT 1`,
      [userId],
    );
    const firstTankId = tankRes.rows[0]?.id;
    if (!firstTankId) throw new ServiceError(404, 'No tank found.');

    const { tank } = await loadAndSimulateTank(client, firstTankId, userId, nowIso, {
      isActive: true,
    });
    const vessel = getVesselDef(tank.vesselId);
    if (tank.shrimp.filter((s) => s.status !== 'dead').length + 2 <= (vessel?.maxShrimp ?? 15)) {
      tank.shrimp.push(
        createBroodstockShrimp({
          id: crypto.randomUUID(),
          speciesId: 'neo_red_cherry',
          sex: 'female',
          gradeScore: 28,
          nowIso,
        }),
        createBroodstockShrimp({
          id: crypto.randomUUID(),
          speciesId: 'neo_red_cherry',
          sex: 'male',
          gradeScore: 26,
          nowIso,
        }),
      );
    }
    await persistTankState(client, tank);
    await addInventory(client, userId, 'tool_liquid_test_kit', 5);
    await client.query(`UPDATE users SET last_rescue_at = now() WHERE id = $1`, [userId]);

    const updatedUser = await getUserProfile(client, userId, nowMs);
    return {
      user: updatedUser,
      tank: toTankSnapshot(tank),
      events: [
        {
          type: 'STARTER_RESCUE',
          message: 'LFS Starter Rescue received! +2 Red Cherry shrimp and +5 Master Test Kit drops.',
          tankId: tank.id,
          occurredAt: nowIso,
        },
      ],
    };
  });
}
