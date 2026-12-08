import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.resolve(__dirname, '../../migrations');

describe('SQL migrations 004 and 005 (per-shrimp food & pellets)', () => {
  it('lists versioned migration files in ascending order including 004 and 005', async () => {
    const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
    const idx004 = files.indexOf('004_per_shrimp_food_and_pellets.sql');
    const idx005 = files.indexOf('005_pellet_last_eater.sql');
    expect(idx004).toBeGreaterThanOrEqual(0);
    expect(idx005).toBe(idx004 + 1);
  });

  it('migration 004 idempotently adds shrimp.food_level, backfills from tanks.food_level, drops tanks.food_level, and creates tank_pellets scoped by tank_id', async () => {
    const sql = await fs.readFile(
      path.join(migrationsDir, '004_per_shrimp_food_and_pellets.sql'),
      'utf8',
    );
    expect(sql).toMatch(/ALTER TABLE shrimp\s+ADD COLUMN IF NOT EXISTS food_level REAL NOT NULL DEFAULT 65\.0/i);
    expect(sql).toMatch(/UPDATE shrimp s\s+SET food_level = GREATEST\(0, LEAST\(100, t\.food_level\)\)\s+FROM tanks t\s+WHERE s\.tank_id = t\.id/i);
    expect(sql).toMatch(/ALTER TABLE tanks DROP COLUMN food_level/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS tank_pellets/i);
    expect(sql).toMatch(/tank_id\s+UUID NOT NULL REFERENCES tanks\(id\) ON DELETE CASCADE/i);
    expect(sql).toMatch(/bites_remaining\s+INTEGER NOT NULL DEFAULT 3 CHECK \(bites_remaining > 0\)/i);
  });

  it('migration 005 idempotently adds last_eaten_by_shrimp_id FK with ON DELETE SET NULL', async () => {
    const sql = await fs.readFile(path.join(migrationsDir, '005_pellet_last_eater.sql'), 'utf8');
    expect(sql).toMatch(
      /ALTER TABLE tank_pellets\s+ADD COLUMN IF NOT EXISTS last_eaten_by_shrimp_id UUID REFERENCES shrimp\(id\) ON DELETE SET NULL/i,
    );
  });
});
