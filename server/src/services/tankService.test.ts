import type pg from 'pg';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TANK_WATER_BOUNDS, type TankState } from '@shrimply/shared';

interface FakeDbState {
  pearls: number;
  tank: {
    id: string;
    user_id: string;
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
  };
  shrimp: Array<{
    id: string;
    tank_id: string;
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
  }>;
  pellets: Array<{
    id: string;
    tank_id: string;
    x: number;
    y: number;
    bites_remaining: number;
    spawned_at: Date;
    last_eaten_by_shrimp_id: string | null;
  }>;
}

let db: FakeDbState;
let nextUuidSeq = 1;

function makeFakeClient(): pg.PoolClient {
  const query = async (sql: string, params: unknown[] = []) => {
    const text = sql.replace(/\s+/g, ' ').trim();

    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') {
      return { rows: [] };
    }
    if (text.startsWith('SELECT * FROM tanks WHERE')) {
      return { rows: [db.tank] };
    }
    if (text.startsWith('SELECT pearls FROM users')) {
      return { rows: [{ pearls: db.pearls }] };
    }
    if (text.startsWith('SELECT * FROM shrimp WHERE tank_id =')) {
      return { rows: db.shrimp.map((s) => ({ ...s })) };
    }
    if (text.startsWith('SELECT id FROM shrimp WHERE tank_id =')) {
      return { rows: db.shrimp.map((s) => ({ id: s.id })) };
    }
    if (text.startsWith('SELECT * FROM placed_decor') || text.startsWith('SELECT id FROM placed_decor')) {
      return { rows: [] };
    }
    if (text.startsWith('SELECT * FROM tank_collectibles')) {
      return { rows: [] };
    }
    if (text.startsWith('SELECT * FROM tank_pellets WHERE tank_id =')) {
      return { rows: db.pellets.map((p) => ({ ...p })) };
    }
    if (text.startsWith('SELECT id FROM tank_pellets WHERE tank_id =')) {
      return { rows: db.pellets.map((p) => ({ id: p.id })) };
    }
    if (text.startsWith('SELECT species_id, discovered_at FROM journal_entries')) {
      return { rows: [] };
    }
    if (text.startsWith('SELECT item_id, quantity FROM user_inventory')) {
      return { rows: [] };
    }
    if (text.startsWith('UPDATE tanks SET')) {
      db.tank.water_clarity = Number(params[0]);
      db.tank.algae_level = Number(params[1]);
      db.tank.had_thick_algae = Boolean(params[2]);
      db.tank.was_sulking = Boolean(params[3]);
      db.tank.molt_accumulator_seconds = Number(params[4]);
      db.tank.breeding_accumulator_seconds = Number(params[5]);
      db.tank.last_water_refresh_at = params[6] ? new Date(String(params[6])) : null;
      db.tank.last_simulated_at = new Date(String(params[7]));
      db.tank.jar_tier_id = String(params[8]);
      return { rows: [] };
    }
    if (text.startsWith('UPDATE users SET pearls =')) {
      db.pearls = Number(params[0]);
      return { rows: [] };
    }
    if (text.startsWith('UPDATE shrimp SET')) {
      const id = String(params[9]);
      const row = db.shrimp.find((s) => s.id === id);
      if (row) {
        row.life_stage = params[0] as 'shrimplet' | 'adult';
        row.age_seconds = Number(params[1]);
        row.food_level = Number(params[2]);
        row.is_berried = Boolean(params[3]);
        row.berried_remaining_seconds = Number(params[4]);
        row.x = Number(params[5]);
        row.y = Number(params[6]);
        row.facing = params[7] as 'left' | 'right';
        row.hat_id = (params[8] as string | null) ?? null;
      }
      return { rows: [] };
    }
    if (text.startsWith('INSERT INTO shrimp')) {
      const id = `db-shrimp-${nextUuidSeq++}`;
      db.shrimp.push({
        id,
        tank_id: String(params[0]),
        species_id: String(params[1]),
        nickname: (params[2] as string | null) ?? null,
        life_stage: params[3] as 'shrimplet' | 'adult',
        age_seconds: Number(params[4]),
        food_level: Number(params[5]),
        is_berried: Boolean(params[6]),
        berried_remaining_seconds: Number(params[7]),
        x: Number(params[8]),
        y: Number(params[9]),
        facing: params[10] as 'left' | 'right',
        hat_id: (params[11] as string | null) ?? null,
      });
      return { rows: [{ id }] };
    }
    if (text.startsWith('DELETE FROM tank_collectibles') || text.startsWith('DELETE FROM user_inventory')) {
      return { rows: [] };
    }
    if (text.startsWith('DELETE FROM tank_pellets WHERE id =')) {
      const id = String(params[0]);
      db.pellets = db.pellets.filter((p) => p.id !== id);
      return { rows: [] };
    }
    if (text.startsWith('UPDATE tank_pellets SET')) {
      const id = String(params[4]);
      const row = db.pellets.find((p) => p.id === id);
      if (row) {
        row.x = Number(params[0]);
        row.y = Number(params[1]);
        row.bites_remaining = Number(params[2]);
        row.last_eaten_by_shrimp_id = (params[3] as string | null) ?? null;
      }
      return { rows: [] };
    }
    if (text.startsWith('INSERT INTO tank_pellets')) {
      const id = `db-pellet-${nextUuidSeq++}`;
      db.pellets.push({
        id,
        tank_id: String(params[0]),
        x: Number(params[1]),
        y: Number(params[2]),
        bites_remaining: Number(params[3]),
        spawned_at: new Date(String(params[4])),
        last_eaten_by_shrimp_id: (params[5] as string | null) ?? null,
      });
      return { rows: [{ id }] };
    }
    if (text.startsWith('INSERT INTO journal_entries') || text.startsWith('INSERT INTO user_inventory')) {
      return { rows: [] };
    }

    throw new Error(`Unhandled fake SQL: ${text}`);
  };

  return {
    query,
    release: () => undefined,
  } as unknown as pg.PoolClient;
}

vi.mock('../db/pool.js', () => ({
  getPool: () => ({
    connect: async () => makeFakeClient(),
  }),
}));

import {
  getActiveTankWithCatchUp,
  loadTankState,
  performTankAction,
  persistTankState,
} from './tankService.js';

describe('tankService pellet persistence and live-vs-offline catch-up', () => {
  beforeEach(() => {
    nextUuidSeq = 1;
    const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000);
    db = {
      pearls: 50,
      tank: {
        id: 'tank-1',
        user_id: 'user-1',
        name: 'Test Jar',
        jar_tier_id: 'mason_jar',
        water_clarity: 90,
        algae_level: 15,
        had_thick_algae: false,
        was_sulking: false,
        molt_accumulator_seconds: 0,
        breeding_accumulator_seconds: 0,
        last_water_refresh_at: null,
        last_simulated_at: fiveMinsAgo,
      },
      shrimp: [
        {
          id: 'shrimp-1',
          tank_id: 'tank-1',
          species_id: 'red_cherry',
          nickname: 'Pip',
          life_stage: 'adult',
          age_seconds: 100_000,
          food_level: 60,
          is_berried: false,
          berried_remaining_seconds: 0,
          x: 120,
          y: 130,
          facing: 'right',
          hat_id: null,
        },
      ],
      pellets: [
        {
          id: 'pellet-1',
          tank_id: 'tank-1',
          x: 150,
          y: 44,
          bites_remaining: 3,
          spawned_at: fiveMinsAgo,
          last_eaten_by_shrimp_id: null,
        },
      ],
    };
  });

  it('loads pellets with clamped coordinates and lastEatenByShrimpId', async () => {
    db.pellets[0]!.x = 9999;
    db.pellets[0]!.last_eaten_by_shrimp_id = 'shrimp-1';

    const state = await loadTankState(makeFakeClient(), 'user-1', 'tank-1');
    expect(state).not.toBeNull();
    expect(state!.pellets).toHaveLength(1);
    expect(state!.pellets[0]!.x).toBe(TANK_WATER_BOUNDS.waterX + TANK_WATER_BOUNDS.waterWidth - 6);
    expect(state!.pellets[0]!.lastEatenByShrimpId).toBe('shrimp-1');
  });

  it('persists pellet updates, inserts, deletes, and remaps lastEatenByShrimpId for newly inserted shrimp', async () => {
    const client = makeFakeClient();
    const loaded = (await loadTankState(client, 'user-1', 'tank-1')) as TankState;

    // Add a new shrimp (temp ID), update existing pellet, add a new pellet eaten by the new shrimp
    loaded.shrimp.push({
      id: 'temp-shrimp-new',
      speciesId: 'red_cherry',
      lifeStage: 'shrimplet',
      ageSeconds: 0,
      foodLevel: 65,
      mood: 'thriving',
      isBerried: false,
      berriedRemainingSeconds: 0,
      x: 130,
      y: 130,
      facing: 'left',
      hatId: null,
    });
    loaded.pellets[0]!.bitesRemaining = 2;
    loaded.pellets[0]!.lastEatenByShrimpId = 'shrimp-1';
    loaded.pellets.push({
      id: 'temp-pellet-new',
      x: 160,
      y: 44,
      bitesRemaining: 2,
      spawnedAt: new Date().toISOString(),
      lastEatenByShrimpId: 'temp-shrimp-new',
    });

    await persistTankState(client, 'user-1', loaded);

    expect(db.pellets).toHaveLength(2);
    expect(db.pellets[0]!.id).toBe('pellet-1');
    expect(db.pellets[0]!.bites_remaining).toBe(2);
    expect(db.pellets[0]!.last_eaten_by_shrimp_id).toBe('shrimp-1');

    const insertedShrimpId = loaded.shrimp[1]!.id;
    expect(insertedShrimpId).toMatch(/^db-shrimp-/);
    expect(db.pellets[1]!.id).toMatch(/^db-pellet-/);
    expect(db.pellets[1]!.last_eaten_by_shrimp_id).toBe(insertedShrimpId);

    // Delete first pellet and persist again
    loaded.pellets = [loaded.pellets[1]!];
    await persistTankState(client, 'user-1', loaded);
    expect(db.pellets).toHaveLength(1);
    expect(db.pellets[0]!.id).toBe(loaded.pellets[0]!.id);
  });

  it('does NOT auto-eat fresh pellets during live performTankAction even after a 5-minute gap', async () => {
    const res = await performTankAction('user-1', 'tank-1', {
      type: 'EAT_PELLET',
      pelletId: 'pellet-1',
      shrimpId: 'shrimp-1',
    });

    expect(res).not.toBeNull();
    // Pellet was NOT silently auto-eaten during catch-up; exactly 1 bite was applied by EAT_PELLET
    expect(res!.tank.pellets).toHaveLength(1);
    expect(res!.tank.pellets[0]!.bitesRemaining).toBe(2);
    expect(res!.tank.pellets[0]!.lastEatenByShrimpId).toBe('shrimp-1');
    expect(res!.tank.shrimp[0]!.foodLevel).toBeGreaterThan(69);
    expect(res!.tank.shrimp[0]!.foodLevel).toBeLessThan(71);
  });

  it('DOES auto-eat fresh pellets during offline getActiveTankWithCatchUp', async () => {
    const res = await getActiveTankWithCatchUp('user-1');

    expect(res).not.toBeNull();
    // Offline catch-up fed all 3 bites (+30) to hungry shrimp-1
    expect(res!.tank.pellets).toHaveLength(0);
    expect(res!.tank.shrimp[0]!.foodLevel).toBeGreaterThan(89);
  });
});
