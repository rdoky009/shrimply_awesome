import type pg from 'pg';
import {
  DECOR_BY_ID,
  HAT_BY_ID,
  HAT_CATALOG,
  JAR_BY_ID,
  applyPlayerAction,
  computeComfortScore,
  computeTankWellness,
  getMoodFromWellness,
  simulateElapsedTime,
  type PlacedDecor,
  type ShrimpEntity,
  type SimulationEvent,
  type TankAction,
  type TankCollectible,
  type TankState,
} from '@shrimply/shared';
import { getPool } from '../db/pool.js';

export type ServerTankActionPayload =
  | TankAction
  | { type: 'PLACE_DECOR'; decorId: string; x: number; y: number }
  | { type: 'MOVE_DECOR'; placedDecorId: string; x: number; y: number }
  | { type: 'FLIP_DECOR'; placedDecorId: string }
  | { type: 'REMOVE_DECOR'; placedDecorId: string };

interface TankRow {
  id: string;
  name: string;
  jar_tier_id: string;
  water_clarity: number;
  food_level: number;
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
  is_berried: boolean;
  berried_remaining_seconds: number;
  x: number;
  y: number;
  facing: 'left' | 'right';
  hat_id: string | null;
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

async function loadTankState(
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

  const [userRes, shrimpRes, decorRes, collectiblesRes, journalRes, invRes] = await Promise.all([
    client.query<{ pearls: number }>(`SELECT pearls FROM users WHERE id = $1 FOR UPDATE`, [userId]),
    client.query<ShrimpRow>(`SELECT * FROM shrimp WHERE tank_id = $1 ORDER BY born_at ASC`, [row.id]),
    client.query<DecorRow>(`SELECT * FROM placed_decor WHERE tank_id = $1`, [row.id]),
    client.query<CollectibleRow>(
      `SELECT * FROM tank_collectibles WHERE tank_id = $1 ORDER BY created_at ASC`,
      [row.id],
    ),
    client.query<{ species_id: string }>(
      `SELECT species_id FROM journal_entries WHERE user_id = $1`,
      [userId],
    ),
    client.query<{ item_id: string; quantity: number }>(
      `SELECT item_id, quantity FROM user_inventory WHERE user_id = $1 AND quantity > 0`,
      [userId],
    ),
  ]);

  const ownedHats: Record<string, number> = {};
  for (const inv of invRes.rows) {
    if (HAT_BY_ID[inv.item_id] && inv.quantity > 0) {
      ownedHats[inv.item_id] = inv.quantity;
    }
  }

  const placedDecor: PlacedDecor[] = decorRes.rows.map((d) => ({
    id: d.id,
    decorId: d.item_id,
    x: d.x,
    y: d.y,
    layer: d.layer,
    flipped: d.flipped,
  }));

  const comfortScore = computeComfortScore(placedDecor, shrimpRes.rows.length, row.jar_tier_id);
  const stats = {
    waterClarity: row.water_clarity,
    foodLevel: row.food_level,
    algaeLevel: row.algae_level,
    comfortScore,
  };
  const tankWellness = computeTankWellness(stats);
  const tankMood = getMoodFromWellness(tankWellness);

  const shrimp: ShrimpEntity[] = shrimpRes.rows.map((s) => ({
    id: s.id,
    speciesId: s.species_id,
    name: s.nickname ?? undefined,
    lifeStage: s.life_stage,
    ageSeconds: s.age_seconds,
    mood: tankMood,
    isBerried: s.is_berried,
    berriedRemainingSeconds: s.berried_remaining_seconds,
    x: s.x,
    y: s.y,
    facing: s.facing,
    hatId: s.hat_id ?? null,
  }));

  const collectibles: TankCollectible[] = collectiblesRes.rows.map((c) => ({
    id: c.id,
    kind: c.kind,
    pearlValue: c.pearl_value,
    x: c.x,
    y: c.y,
    spawnedAt: c.created_at.toISOString(),
  }));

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
    pearls: userRes.rows[0]?.pearls ?? 0,
    hadThickAlgae: row.had_thick_algae,
    wasSulking: row.was_sulking,
    moltAccumulatorSeconds: row.molt_accumulator_seconds,
    breedingAccumulatorSeconds: row.breeding_accumulator_seconds,
    lastWaterRefreshAt: row.last_water_refresh_at ? row.last_water_refresh_at.toISOString() : null,
    lastSimulatedAt: row.last_simulated_at.toISOString(),
    discoveredSpecies: journalRes.rows.map((j) => j.species_id),
    ownedHats,
  };
}

async function persistTankState(
  client: pg.PoolClient,
  userId: string,
  state: TankState,
): Promise<void> {
  await client.query(
    `UPDATE tanks
     SET water_clarity = $1,
         food_level = $2,
         algae_level = $3,
         had_thick_algae = $4,
         was_sulking = $5,
         molt_accumulator_seconds = $6,
         breeding_accumulator_seconds = $7,
         last_water_refresh_at = $8,
         last_simulated_at = $9
     WHERE id = $10`,
    [
      state.stats.waterClarity,
      state.stats.foodLevel,
      state.stats.algaeLevel,
      state.hadThickAlgae,
      state.wasSulking,
      state.moltAccumulatorSeconds,
      state.breedingAccumulatorSeconds,
      state.lastWaterRefreshAt,
      state.lastSimulatedAt,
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

  for (const s of state.shrimp) {
    if (existingIds.has(s.id)) {
      await client.query(
        `UPDATE shrimp
         SET life_stage = $1,
             age_seconds = $2,
             is_berried = $3,
             berried_remaining_seconds = $4,
             x = $5,
             y = $6,
             facing = $7,
             hat_id = $8
         WHERE id = $9`,
        [
          s.lifeStage,
          s.ageSeconds,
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
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO shrimp (tank_id, species_id, nickname, life_stage, age_seconds, is_berried, berried_remaining_seconds, x, y, facing, hat_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id`,
        [
          state.id,
          s.speciesId,
          s.name ?? null,
          s.lifeStage,
          s.ageSeconds,
          s.isBerried,
          s.berriedRemainingSeconds,
          Math.round(s.x),
          Math.round(s.y),
          s.facing,
          s.hatId ?? null,
        ],
      );
      s.id = inserted.rows[0]!.id;
    }
  }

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

  // Sync discovered species into journal
  for (const speciesId of state.discoveredSpecies) {
    await client.query(
      `INSERT INTO journal_entries (user_id, species_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [userId, speciesId],
    );
  }

  // Sync unassigned hat inventory
  const hatIds = HAT_CATALOG.map((h) => h.hatId);
  await client.query(
    `DELETE FROM user_inventory WHERE user_id = $1 AND item_id = ANY($2::text[])`,
    [userId, hatIds],
  );
  for (const [hatId, quantity] of Object.entries(state.ownedHats)) {
    if (HAT_BY_ID[hatId] && quantity > 0) {
      await client.query(
        `INSERT INTO user_inventory (user_id, item_id, quantity)
         VALUES ($1, $2, $3)`,
        [userId, hatId, quantity],
      );
    }
  }
}

export async function getActiveTankWithCatchUp(userId: string): Promise<{
  tank: TankState;
  events: SimulationEvent[];
  elapsedSeconds: number;
} | null> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const state = await loadTankState(client, userId);
    if (!state) {
      await client.query('ROLLBACK');
      return null;
    }

    const nowIso = new Date().toISOString();
    const simResult = simulateElapsedTime(state, nowIso);
    await persistTankState(client, userId, simResult.state);
    await client.query('COMMIT');

    return {
      tank: simResult.state,
      events: simResult.events,
      elapsedSeconds: simResult.elapsedSeconds,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function performTankAction(
  userId: string,
  tankId: string,
  payload: ServerTankActionPayload,
): Promise<{ tank: TankState; events: SimulationEvent[] } | null> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const loaded = await loadTankState(client, userId, tankId);
    if (!loaded) {
      await client.query('ROLLBACK');
      return null;
    }

    const nowIso = new Date().toISOString();
    const caughtUp = simulateElapsedTime(loaded, nowIso);
    let nextState = caughtUp.state;
    const events: SimulationEvent[] = [...caughtUp.events];

    if (
      payload.type === 'FEED' ||
      payload.type === 'REFRESH_WATER' ||
      payload.type === 'SCRAPE_ALGAE' ||
      payload.type === 'COLLECT_PEARL' ||
      payload.type === 'EQUIP_HAT'
    ) {
      const actionRes = applyPlayerAction(nextState, payload, nowIso);
      nextState = actionRes.state;
      events.push(...actionRes.events);
    } else if (payload.type === 'PLACE_DECOR') {
      const def = DECOR_BY_ID[payload.decorId];
      const jar = JAR_BY_ID[nextState.jarId];
      if (def && jar && nextState.placedDecor.length < jar.maxDecorSlots) {
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO placed_decor (tank_id, item_id, x, y, layer, flipped)
           VALUES ($1, $2, $3, $4, $5, false)
           RETURNING id`,
          [nextState.id, def.decorId, Math.round(payload.x), Math.round(payload.y), def.layer],
        );
        nextState.placedDecor.push({
          id: inserted.rows[0]!.id,
          decorId: def.decorId,
          x: Math.round(payload.x),
          y: Math.round(payload.y),
          layer: def.layer,
          flipped: false,
        });
        nextState.stats.comfortScore = computeComfortScore(
          nextState.placedDecor,
          nextState.shrimp.length,
          nextState.jarId,
        );
      }
    } else if (payload.type === 'MOVE_DECOR') {
      await client.query(
        `UPDATE placed_decor SET x = $1, y = $2 WHERE id = $3 AND tank_id = $4`,
        [Math.round(payload.x), Math.round(payload.y), payload.placedDecorId, nextState.id],
      );
      nextState.placedDecor = nextState.placedDecor.map((d) =>
        d.id === payload.placedDecorId
          ? { ...d, x: Math.round(payload.x), y: Math.round(payload.y) }
          : d,
      );
    } else if (payload.type === 'FLIP_DECOR') {
      await client.query(
        `UPDATE placed_decor SET flipped = NOT flipped WHERE id = $1 AND tank_id = $2`,
        [payload.placedDecorId, nextState.id],
      );
      nextState.placedDecor = nextState.placedDecor.map((d) =>
        d.id === payload.placedDecorId ? { ...d, flipped: !d.flipped } : d,
      );
    } else if (payload.type === 'REMOVE_DECOR') {
      await client.query(`DELETE FROM placed_decor WHERE id = $1 AND tank_id = $2`, [
        payload.placedDecorId,
        nextState.id,
      ]);
      nextState.placedDecor = nextState.placedDecor.filter((d) => d.id !== payload.placedDecorId);
      nextState.stats.comfortScore = computeComfortScore(
        nextState.placedDecor,
        nextState.shrimp.length,
        nextState.jarId,
      );
    }

    nextState.tankWellness = computeTankWellness(nextState.stats);
    nextState.tankMood = getMoodFromWellness(nextState.tankWellness);

    await persistTankState(client, userId, nextState);
    await client.query('COMMIT');

    return { tank: nextState, events };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
