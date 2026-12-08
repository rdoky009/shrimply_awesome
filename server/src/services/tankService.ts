import type pg from 'pg';
import {
  DECOR_BY_ID,
  DECOR_CATALOG,
  HAT_BY_ID,
  HAT_CATALOG,
  SHRIMP_BY_ID,
  applyPlayerAction,
  clampCollectiblePosition,
  clampPelletPosition,
  clampPlacedDecor,
  computeComfortScore,
  computeShrimpWellness,
  computeTankWellness,
  getMoodFromWellness,
  simulateElapsedTime,
  type PlacedDecor,
  type ShrimpEntity,
  type SimulationEvent,
  type TankAction,
  type TankCollectible,
  type TankPellet,
  type TankState,
} from '@shrimply/shared';
import { getPool } from '../db/pool.js';

interface TankRow {
  id: string;
  name: string;
  jar_tier_id: string;
  water_clarity: number;
  algae_level: number;
  had_thick_algae: boolean;
  was_sulking: boolean;
  molt_accumulator_seconds: number;
  breeding_accumulator_seconds: number;
  last_water_refresh_at: Date | null;
  last_simulated_at: Date;
}

interface ShrimpRow {
  id: string;
  species_id: string;
  nickname: string | null;
  life_stage: 'shrimplet' | 'adult';
  age_seconds: number;
  food_level: number;
  is_berried: boolean;
  berried_remaining_seconds: number;
  x: number;
  y: number;
  facing: 'left' | 'right';
  hat_id: string | null;
}

interface PelletRow {
  id: string;
  x: number;
  y: number;
  bites_remaining: number;
  spawned_at: Date;
  last_eaten_by_shrimp_id: string | null;
}

interface DecorRow {
  id: string;
  item_id: string;
  x: number;
  y: number;
  layer: 'background' | 'midground' | 'surface';
  flipped: boolean;
}

interface CollectibleRow {
  id: string;
  kind: 'molt_pearl';
  pearl_value: number;
  x: number;
  y: number;
  created_at: Date;
}

export async function loadTankState(
  client: pg.PoolClient,
  userId: string,
  tankId?: string,
): Promise<TankState | null> {
  const tankRes = tankId
    ? await client.query<TankRow>(
        `SELECT * FROM tanks WHERE id = $1 AND user_id = $2 FOR UPDATE`,
        [tankId, userId],
      )
    : await client.query<TankRow>(
        `SELECT * FROM tanks WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1 FOR UPDATE`,
        [userId],
      );

  const row = tankRes.rows[0];
  if (!row) return null;

  const [userRes, shrimpRes, decorRes, collectiblesRes, pelletsRes, journalRes, invRes] =
    await Promise.all([
      client.query<{ pearls: number }>(`SELECT pearls FROM users WHERE id = $1 FOR UPDATE`, [userId]),
      client.query<ShrimpRow>(`SELECT * FROM shrimp WHERE tank_id = $1 ORDER BY born_at ASC`, [row.id]),
      client.query<DecorRow>(`SELECT * FROM placed_decor WHERE tank_id = $1`, [row.id]),
      client.query<CollectibleRow>(
        `SELECT * FROM tank_collectibles WHERE tank_id = $1 ORDER BY created_at ASC`,
        [row.id],
      ),
      client.query<PelletRow>(
        `SELECT * FROM tank_pellets WHERE tank_id = $1 ORDER BY spawned_at ASC`,
        [row.id],
      ),
      client.query<{ species_id: string; discovered_at: Date }>(
        `SELECT species_id, discovered_at FROM journal_entries WHERE user_id = $1`,
        [userId],
      ),
      client.query<{ item_id: string; quantity: number }>(
        `SELECT item_id, quantity FROM user_inventory WHERE user_id = $1 AND quantity > 0`,
        [userId],
      ),
    ]);

  const ownedDecor: Record<string, number> = {};
  const ownedHats: Record<string, number> = {};
  for (const inv of invRes.rows) {
    if (inv.quantity <= 0) continue;
    if (DECOR_BY_ID[inv.item_id]) {
      ownedDecor[inv.item_id] = inv.quantity;
    } else if (HAT_BY_ID[inv.item_id]) {
      ownedHats[inv.item_id] = inv.quantity;
    }
  }

  const discoveredSpecies: string[] = [];
  const discoveredAt: Record<string, string> = {};
  for (const j of journalRes.rows) {
    discoveredSpecies.push(j.species_id);
    discoveredAt[j.species_id] = j.discovered_at.toISOString();
  }

  const placedDecor: PlacedDecor[] = decorRes.rows.map((d) =>
    clampPlacedDecor({
      id: d.id,
      decorId: d.item_id,
      x: d.x,
      y: d.y,
      layer: d.layer,
      flipped: d.flipped,
    }),
  );

  const comfortScore = computeComfortScore(placedDecor, shrimpRes.rows.length, row.jar_tier_id);
  const stats = {
    waterClarity: row.water_clarity,
    algaeLevel: row.algae_level,
    comfortScore,
  };

  const shrimp: ShrimpEntity[] = shrimpRes.rows.map((s) => {
    const shrimpWellness = computeShrimpWellness(stats, s.food_level);
    return {
      id: s.id,
      speciesId: s.species_id,
      name: s.nickname ?? undefined,
      lifeStage: s.life_stage,
      ageSeconds: s.age_seconds,
      foodLevel: s.food_level,
      mood: getMoodFromWellness(shrimpWellness, SHRIMP_BY_ID[s.species_id]?.sulkingResilience ?? 0),
      isBerried: s.is_berried,
      berriedRemainingSeconds: s.berried_remaining_seconds,
      x: s.x,
      y: s.y,
      facing: s.facing,
      hatId: s.hat_id ?? null,
    };
  });

  const tankWellness = computeTankWellness(stats, shrimp);
  const tankMood = getMoodFromWellness(tankWellness);

  const collectibles: TankCollectible[] = collectiblesRes.rows.map((c) => {
    const pos = clampCollectiblePosition(c.x, c.y);
    return {
      id: c.id,
      kind: c.kind,
      pearlValue: c.pearl_value,
      x: pos.x,
      y: pos.y,
      spawnedAt: c.created_at.toISOString(),
    };
  });

  const pellets: TankPellet[] = pelletsRes.rows.map((p) => {
    const pos = clampPelletPosition(p.x, p.y);
    return {
      id: p.id,
      x: pos.x,
      y: pos.y,
      bitesRemaining: p.bites_remaining,
      spawnedAt: p.spawned_at.toISOString(),
      lastEatenByShrimpId: p.last_eaten_by_shrimp_id ?? null,
    };
  });

  return {
    id: row.id,
    name: row.name,
    jarId: row.jar_tier_id,
    stats,
    tankWellness,
    tankMood,
    shrimp,
    placedDecor,
    collectibles,
    pellets,
    pearls: userRes.rows[0]?.pearls ?? 0,
    hadThickAlgae: row.had_thick_algae,
    wasSulking: row.was_sulking,
    moltAccumulatorSeconds: row.molt_accumulator_seconds,
    breedingAccumulatorSeconds: row.breeding_accumulator_seconds,
    lastWaterRefreshAt: row.last_water_refresh_at ? row.last_water_refresh_at.toISOString() : null,
    lastSimulatedAt: row.last_simulated_at.toISOString(),
    discoveredSpecies,
    discoveredAt,
    ownedDecor,
    ownedHats,
  };
}

async function syncUserInventory(
  client: pg.PoolClient,
  userId: string,
  ownedDecor: Record<string, number>,
  ownedHats: Record<string, number>,
): Promise<void> {
  const knownItemIds = [
    ...DECOR_CATALOG.map((d) => d.decorId),
    ...HAT_CATALOG.map((h) => h.hatId),
  ];
  await client.query(
    `DELETE FROM user_inventory WHERE user_id = $1 AND item_id = ANY($2::text[])`,
    [userId, knownItemIds],
  );

  const inventoryEntries: Array<[string, number]> = [
    ...Object.entries(ownedDecor).filter(([id, qty]) => Boolean(DECOR_BY_ID[id]) && qty > 0),
    ...Object.entries(ownedHats).filter(([id, qty]) => Boolean(HAT_BY_ID[id]) && qty > 0),
  ];

  for (const [itemId, quantity] of inventoryEntries) {
    await client.query(
      `INSERT INTO user_inventory (user_id, item_id, quantity) VALUES ($1, $2, $3)`,
      [userId, itemId, quantity],
    );
  }
}

async function syncTankRowsById<T extends { id: string }>(
  client: pg.PoolClient,
  tankId: string,
  table: 'placed_decor' | 'tank_pellets',
  items: T[],
  ops: {
    update: (item: T) => Promise<void>;
    insert: (item: T) => Promise<string>;
  },
): Promise<void> {
  const existingRes = await client.query<{ id: string }>(
    `SELECT id FROM ${table} WHERE tank_id = $1`,
    [tankId],
  );
  const existingIds = new Set(existingRes.rows.map((r) => r.id));
  const keptIds = new Set(items.map((item) => item.id));

  for (const oldId of existingIds) {
    if (!keptIds.has(oldId)) {
      await client.query(`DELETE FROM ${table} WHERE id = $1 AND tank_id = $2`, [oldId, tankId]);
    }
  }

  const syncedIds = new Set<string>();
  for (const item of items) {
    if (existingIds.has(item.id) && !syncedIds.has(item.id)) {
      syncedIds.add(item.id);
      await ops.update(item);
    } else {
      item.id = await ops.insert(item);
    }
  }
}

export async function persistTankState(
  client: pg.PoolClient,
  userId: string,
  state: TankState,
): Promise<void> {
  await client.query(
    `UPDATE tanks
     SET water_clarity = $1,
         algae_level = $2,
         had_thick_algae = $3,
         was_sulking = $4,
         molt_accumulator_seconds = $5,
         breeding_accumulator_seconds = $6,
         last_water_refresh_at = $7,
         last_simulated_at = $8,
         jar_tier_id = $9
     WHERE id = $10`,
    [
      state.stats.waterClarity,
      state.stats.algaeLevel,
      state.hadThickAlgae,
      state.wasSulking,
      state.moltAccumulatorSeconds,
      state.breedingAccumulatorSeconds,
      state.lastWaterRefreshAt,
      state.lastSimulatedAt,
      state.jarId,
      state.id,
    ],
  );

  await client.query(`UPDATE users SET pearls = $1 WHERE id = $2`, [state.pearls, userId]);

  // Upsert shrimp (existing rows updated; newly hatched shrimplets inserted with DB UUID)
  const existingShrimpRes = await client.query<{ id: string }>(
    `SELECT id FROM shrimp WHERE tank_id = $1`,
    [state.id],
  );
  const existingIds = new Set(existingShrimpRes.rows.map((r) => r.id));
  const shrimpIdRemap = new Map<string, string>();

  for (const s of state.shrimp) {
    if (existingIds.has(s.id)) {
      await client.query(
        `UPDATE shrimp
         SET life_stage = $1,
             age_seconds = $2,
             food_level = $3,
             is_berried = $4,
             berried_remaining_seconds = $5,
             x = $6,
             y = $7,
             facing = $8,
             hat_id = $9
         WHERE id = $10`,
        [
          s.lifeStage,
          s.ageSeconds,
          s.foodLevel,
          s.isBerried,
          s.berriedRemainingSeconds,
          Math.round(s.x),
          Math.round(s.y),
          s.facing,
          s.hatId ?? null,
          s.id,
        ],
      );
    } else {
      const oldId = s.id;
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO shrimp (tank_id, species_id, nickname, life_stage, age_seconds, food_level, is_berried, berried_remaining_seconds, x, y, facing, hat_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING id`,
        [
          state.id,
          s.speciesId,
          s.name ?? null,
          s.lifeStage,
          s.ageSeconds,
          s.foodLevel,
          s.isBerried,
          s.berriedRemainingSeconds,
          Math.round(s.x),
          Math.round(s.y),
          s.facing,
          s.hatId ?? null,
        ],
      );
      s.id = inserted.rows[0]!.id;
      shrimpIdRemap.set(oldId, s.id);
    }
  }

  const persistedShrimpIds = new Set(state.shrimp.map((s) => s.id));
  for (const p of state.pellets) {
    if (p.lastEatenByShrimpId) {
      const mapped = shrimpIdRemap.get(p.lastEatenByShrimpId) ?? p.lastEatenByShrimpId;
      p.lastEatenByShrimpId = persistedShrimpIds.has(mapped) ? mapped : null;
    }
  }

  // Sync placed_decor preserving existing UUIDs
  await syncTankRowsById(client, state.id, 'placed_decor', state.placedDecor, {
    update: async (d) => {
      await client.query(
        `UPDATE placed_decor SET x = $1, y = $2, layer = $3, flipped = $4 WHERE id = $5`,
        [Math.round(d.x), Math.round(d.y), d.layer, d.flipped, d.id],
      );
    },
    insert: async (d) => {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO placed_decor (tank_id, item_id, x, y, layer, flipped)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [state.id, d.decorId, Math.round(d.x), Math.round(d.y), d.layer, d.flipped],
      );
      return inserted.rows[0]!.id;
    },
  });

  // Sync collectibles cleanly
  await client.query(`DELETE FROM tank_collectibles WHERE tank_id = $1`, [state.id]);
  for (const c of state.collectibles) {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO tank_collectibles (tank_id, kind, pearl_value, x, y, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [state.id, c.kind, c.pearlValue, Math.round(c.x), Math.round(c.y), c.spawnedAt],
    );
    c.id = inserted.rows[0]!.id;
  }

  // Sync tank_pellets preserving existing UUIDs
  await syncTankRowsById(client, state.id, 'tank_pellets', state.pellets, {
    update: async (p) => {
      await client.query(
        `UPDATE tank_pellets SET x = $1, y = $2, bites_remaining = $3, last_eaten_by_shrimp_id = $4 WHERE id = $5`,
        [p.x, p.y, p.bitesRemaining, p.lastEatenByShrimpId ?? null, p.id],
      );
    },
    insert: async (p) => {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO tank_pellets (tank_id, x, y, bites_remaining, spawned_at, last_eaten_by_shrimp_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [state.id, p.x, p.y, p.bitesRemaining, p.spawnedAt, p.lastEatenByShrimpId ?? null],
      );
      return inserted.rows[0]!.id;
    },
  });

  // Sync discovered species into journal with timestamp
  for (const speciesId of state.discoveredSpecies) {
    await client.query(
      `INSERT INTO journal_entries (user_id, species_id, discovered_at)
       VALUES ($1, $2, COALESCE($3::timestamptz, now()))
       ON CONFLICT DO NOTHING`,
      [userId, speciesId, state.discoveredAt[speciesId] ?? null],
    );
  }

  // Sync unplaced decor & unassigned hat inventory
  await syncUserInventory(client, userId, state.ownedDecor, state.ownedHats);
}

export type CaughtUpTankTxOutcome<T> =
  | { commit: true; nextState: TankState; result: T }
  | { commit: false; result: T };

/**
 * Runs a locked Postgres transaction that loads the user's tank, catches it up to `nowIso`,
 * invokes `handler`, and persists + commits if `commit: true`.
 */
export async function withCaughtUpTankTransaction<T>(
  userId: string,
  options: { tankId?: string; autoEatPellets?: boolean },
  handler: (ctx: {
    caughtUp: ReturnType<typeof simulateElapsedTime>;
    nowIso: string;
  }) => Promise<CaughtUpTankTxOutcome<T>> | CaughtUpTankTxOutcome<T>,
): Promise<T | null> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const loaded = await loadTankState(client, userId, options.tankId);
    if (!loaded) {
      await client.query('ROLLBACK');
      return null;
    }

    const nowIso = new Date().toISOString();
    const caughtUp = simulateElapsedTime(loaded, nowIso, {
      autoEatPellets: options.autoEatPellets ?? true,
    });
    const outcome = await handler({ caughtUp, nowIso });
    if (!outcome.commit) {
      await client.query('ROLLBACK');
      return outcome.result;
    }

    await persistTankState(client, userId, outcome.nextState);
    await client.query('COMMIT');
    return outcome.result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getActiveTankWithCatchUp(userId: string): Promise<{
  tank: TankState;
  events: SimulationEvent[];
  elapsedSeconds: number;
} | null> {
  return withCaughtUpTankTransaction(userId, {}, ({ caughtUp }) => ({
    commit: true,
    nextState: caughtUp.state,
    result: {
      tank: caughtUp.state,
      events: caughtUp.events,
      elapsedSeconds: caughtUp.elapsedSeconds,
    },
  }));
}

export async function performTankAction(
  userId: string,
  tankId: string,
  payload: TankAction,
): Promise<{ tank: TankState; events: SimulationEvent[] } | null> {
  return withCaughtUpTankTransaction(
    userId,
    { tankId, autoEatPellets: false },
    ({ caughtUp, nowIso }) => {
      const actionRes = applyPlayerAction(caughtUp.state, payload, nowIso);
      return {
        commit: true,
        nextState: actionRes.state,
        result: {
          tank: actionRes.state,
          events: [...caughtUp.events, ...actionRes.events],
        },
      };
    },
  );
}
