import type { PoolClient } from 'pg';
import {
  SULAWESI_85_BATCHES_PER_PREP,
  type ShrimpEntity,
  type UserProfile,
} from '@shrimply/shared';
import { ServiceError } from '../errors.js';

interface UserRow {
  id: string;
  email: string;
  username: string;
  cash_cents: number;
  reputation: number;
  has_rodi_unit: boolean;
  has_tds_pen: boolean;
  has_drip_kit: boolean;
  has_refractometer: boolean;
  sulawesi_85_prep_ready_at: Date | string | null;
  sulawesi_85_batches_ready: number;
  max_rack_slots: number;
  last_rescue_at: Date | string | null;
}

/**
 * Pure projection of a completed Sulawesi 8.5 CO2+aeration prep timer: if ready_at <= now,
 * add a batch and clear ready_at. Matches the SQL criterion in settleSulawesiPrep.
 */
export function projectSulawesiPrep(
  prepReadyAt: string | null,
  batchesReady: number,
  nowMs: number,
): { sulawesi85PrepReadyAt: string | null; sulawesi85BatchesReady: number } {
  if (prepReadyAt && Date.parse(prepReadyAt) <= nowMs) {
    return {
      sulawesi85PrepReadyAt: null,
      sulawesi85BatchesReady: batchesReady + SULAWESI_85_BATCHES_PER_PREP,
    };
  }
  return { sulawesi85PrepReadyAt: prepReadyAt, sulawesi85BatchesReady: batchesReady };
}

/**
 * Explicit write path for settling a completed Sulawesi 8.5 CO2+aeration prep timer.
 * Called by mutating service transactions; read-only profile fetches only project the
 * effective settled view in memory.
 */
export async function settleSulawesiPrep(
  client: PoolClient,
  userId: string,
  nowMs: number,
): Promise<void> {
  await client.query(
    `UPDATE users
     SET sulawesi_85_batches_ready = sulawesi_85_batches_ready + $2,
         sulawesi_85_prep_ready_at = NULL
     WHERE id = $1 AND sulawesi_85_prep_ready_at IS NOT NULL AND sulawesi_85_prep_ready_at <= $3::timestamptz`,
    [userId, SULAWESI_85_BATCHES_PER_PREP, new Date(nowMs).toISOString()],
  );
}

export async function getUserProfile(
  client: PoolClient,
  userId: string,
  nowMs: number = Date.now(),
): Promise<UserProfile> {
  const userRes = await client.query<UserRow>(
    `SELECT id, email, username, cash_cents, reputation,
            has_rodi_unit, has_tds_pen, has_drip_kit, has_refractometer,
            sulawesi_85_prep_ready_at, sulawesi_85_batches_ready,
            max_rack_slots, last_rescue_at
     FROM users
     WHERE id = $1`,
    [userId],
  );
  const row = userRes.rows[0];
  if (!row) {
    throw new ServiceError(401, 'User not found');
  }

  // Pure projection of a completed Sulawesi 8.5 prep timer (no DB write on read paths).
  const rawPrepReadyAt = row.sulawesi_85_prep_ready_at
    ? new Date(row.sulawesi_85_prep_ready_at).toISOString()
    : null;
  const { sulawesi85PrepReadyAt: prepReadyAt, sulawesi85BatchesReady: batchesReady } =
    projectSulawesiPrep(rawPrepReadyAt, row.sulawesi_85_batches_ready, nowMs);

  const invRes = await client.query<{ item_id: string; quantity: number }>(
    `SELECT item_id, quantity FROM user_inventory WHERE user_id = $1 AND quantity > 0`,
    [userId],
  );
  const inventory: Record<string, number> = {};
  for (const r of invRes.rows) {
    inventory[r.item_id] = r.quantity;
  }

  return {
    id: row.id,
    email: row.email,
    username: row.username,
    cashCents: row.cash_cents,
    reputation: row.reputation,
    hasRodiUnit: row.has_rodi_unit,
    hasTdsPen: row.has_tds_pen,
    hasDripKit: row.has_drip_kit,
    hasRefractometer: row.has_refractometer,
    sulawesi85PrepReadyAt: prepReadyAt,
    sulawesi85BatchesReady: batchesReady,
    maxRackSlots: row.max_rack_slots,
    lastRescueAt: row.last_rescue_at ? new Date(row.last_rescue_at).toISOString() : null,
    inventory,
  };
}

export async function getInventoryQuantity(
  client: PoolClient,
  userId: string,
  itemId: string,
): Promise<number> {
  const res = await client.query<{ quantity: number }>(
    `SELECT quantity FROM user_inventory WHERE user_id = $1 AND item_id = $2`,
    [userId, itemId],
  );
  return res.rows[0]?.quantity ?? 0;
}

export async function addInventory(
  client: PoolClient,
  userId: string,
  itemId: string,
  amount: number,
): Promise<void> {
  if (amount <= 0) return;
  await client.query(
    `INSERT INTO user_inventory (user_id, item_id, quantity)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, item_id)
     DO UPDATE SET quantity = user_inventory.quantity + EXCLUDED.quantity`,
    [userId, itemId, amount],
  );
}

export async function consumeInventory(
  client: PoolClient,
  userId: string,
  itemId: string,
  amount = 1,
): Promise<boolean> {
  const res = await client.query<{ quantity: number }>(
    `UPDATE user_inventory
     SET quantity = quantity - $3
     WHERE user_id = $1 AND item_id = $2 AND quantity >= $3
     RETURNING quantity`,
    [userId, itemId, amount],
  );
  return res.rowCount !== null && res.rowCount > 0;
}

export async function spendCash(
  client: PoolClient,
  userId: string,
  amountCents: number,
): Promise<boolean> {
  if (amountCents <= 0) return true;
  const res = await client.query<{ cash_cents: number }>(
    `UPDATE users
     SET cash_cents = cash_cents - $2
     WHERE id = $1 AND cash_cents >= $2
     RETURNING cash_cents`,
    [userId, amountCents],
  );
  return res.rowCount !== null && res.rowCount > 0;
}

export async function addCashAndReputation(
  client: PoolClient,
  userId: string,
  cashCents: number,
  reputationGain = 0,
): Promise<void> {
  await client.query(
    `UPDATE users
     SET cash_cents = cash_cents + $2,
         reputation = reputation + $3
     WHERE id = $1`,
    [userId, cashCents, reputationGain],
  );
}

export async function recordJournalDiscoveries(
  client: PoolClient,
  userId: string,
  shrimpList: readonly ShrimpEntity[],
): Promise<void> {
  for (const s of shrimpList) {
    await client.query(
      `INSERT INTO journal_entries (user_id, species_id, best_grade)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, species_id)
       DO UPDATE SET best_grade = GREATEST(journal_entries.best_grade, EXCLUDED.best_grade)`,
      [userId, s.speciesId, s.gradeScore],
    );
  }
}
