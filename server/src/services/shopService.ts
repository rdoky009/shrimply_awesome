import {
  DECOR_CATALOG,
  HAT_CATALOG,
  JAR_CATALOG,
  SHRIMP_CATALOG,
  applyShopPurchase,
  simulateElapsedTime,
  type ShopPurchaseKind,
  type SimulationEvent,
  type TankState,
} from '@shrimply/shared';
import { getPool } from '../db/pool.js';
import { loadTankState, persistTankState } from './tankService.js';

export async function getShopOverview(userId: string) {
  const [userRes, tankRes, invRes, journalRes] = await Promise.all([
    getPool().query<{ pearls: number }>(`SELECT pearls FROM users WHERE id = $1`, [userId]),
    getPool().query<{ id: string; jar_tier_id: string }>(
      `SELECT id, jar_tier_id FROM tanks WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1`,
      [userId],
    ),
    getPool().query<{ item_id: string; quantity: number }>(
      `SELECT item_id, quantity FROM user_inventory WHERE user_id = $1`,
      [userId],
    ),
    getPool().query<{ species_id: string }>(
      `SELECT species_id FROM journal_entries WHERE user_id = $1`,
      [userId],
    ),
  ]);

  const inventory: Record<string, number> = {};
  for (const row of invRes.rows) {
    inventory[row.item_id] = row.quantity;
  }

  return {
    pearls: userRes.rows[0]?.pearls ?? 0,
    currentJarId: tankRes.rows[0]?.jar_tier_id ?? 'mason_jar',
    discoveredSpecies: journalRes.rows.map((r) => r.species_id),
    inventory,
    shrimpCatalog: SHRIMP_CATALOG,
    decorCatalog: DECOR_CATALOG,
    hatCatalog: HAT_CATALOG,
    jarCatalog: JAR_CATALOG,
  };
}

export type PurchaseServiceResult =
  | { ok: true; status: 200; tank: TankState; events: SimulationEvent[] }
  | { ok: false; status: 400 | 404; error: string };

export async function purchaseShopItem(
  userId: string,
  kind: ShopPurchaseKind,
  itemId: string,
): Promise<PurchaseServiceResult> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const loaded = await loadTankState(client, userId);
    if (!loaded) {
      await client.query('ROLLBACK');
      return { ok: false, status: 404, error: 'No active tank found' };
    }

    const nowIso = new Date().toISOString();
    const caughtUp = simulateElapsedTime(loaded, nowIso);
    const purchaseRes = applyShopPurchase(caughtUp.state, { kind, itemId }, nowIso);
    if (!purchaseRes.ok) {
      await client.query('ROLLBACK');
      return { ok: false, status: 400, error: purchaseRes.error };
    }

    await persistTankState(client, userId, purchaseRes.state);
    await client.query('COMMIT');

    return {
      ok: true,
      status: 200,
      tank: purchaseRes.state,
      events: [...caughtUp.events, ...purchaseRes.events],
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
