import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.resolve(__dirname, '../../migrations');

describe('SQL migrations (hardcore breeder schema)', () => {
  it('lists versioned migration files in ascending order including latest 012', async () => {
    const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
    expect(files).toContain('006_hardcore_breeder_overhaul.sql');
    expect(files).toContain('007_login_grace_and_berried_father.sql');
    expect(files).toContain('009_cull_tank_designation.sql');
    expect(files).toContain('010_rack_slot_and_tds_defaults.sql');
    expect(files).toContain('011_rack_slot_default_8.sql');
    expect(files).toContain('012_exuviae.sql');
    expect(files[files.length - 1]).toBe('012_exuviae.sql');
  });

  it('migration 006 creates multi-tank, chemistry, genetics, equipment, botanicals, and market tables', async () => {
    const sql = await fs.readFile(
      path.join(migrationsDir, '006_hardcore_breeder_overhaul.sql'),
      'utf8',
    );
    expect(sql).toMatch(/CREATE TABLE users/i);
    expect(sql).toMatch(/cash_cents\s+INTEGER NOT NULL DEFAULT 3500/i);
    expect(sql).toMatch(/CREATE TABLE tanks/i);
    expect(sql).toMatch(/rack_slot\s+INTEGER NOT NULL CHECK \(rack_slot BETWEEN 1 AND 8\)/i);
    expect(sql).toMatch(/last_tested_json\s+JSONB NOT NULL/i);
    expect(sql).toMatch(/CREATE TABLE tank_equipment/i);
    expect(sql).toMatch(/CREATE TABLE tank_botanicals/i);
    expect(sql).toMatch(/CREATE TABLE shrimp/i);
    expect(sql).toMatch(/bee_alleles\s+TEXT\[\]/i);
    expect(sql).toMatch(/CREATE TABLE market_orders/i);
    expect(sql).toMatch(/CREATE TABLE journal_entries/i);
  });

  it('migration 010 adjusts defaults additively instead of rewriting applied migration 006', async () => {
    const sql = await fs.readFile(
      path.join(migrationsDir, '010_rack_slot_and_tds_defaults.sql'),
      'utf8',
    );
    expect(sql).toMatch(/ALTER TABLE users[\s\S]*ALTER COLUMN max_rack_slots SET DEFAULT 2/i);
    expect(sql).toMatch(/ALTER TABLE tanks[\s\S]*ALTER COLUMN tds SET DEFAULT 185/i);
  });

  it('migration 011 aligns rack slot default with MAX_RACK_SLOTS and 012 adds exuviae table', async () => {
    const rackSql = await fs.readFile(
      path.join(migrationsDir, '011_rack_slot_default_8.sql'),
      'utf8',
    );
    expect(rackSql).toMatch(/ALTER TABLE users[\s\S]*ALTER COLUMN max_rack_slots SET DEFAULT 8/i);

    const exuviaSql = await fs.readFile(
      path.join(migrationsDir, '012_exuviae.sql'),
      'utf8',
    );
    expect(exuviaSql).toMatch(/CREATE TABLE IF NOT EXISTS tank_exuviae/i);
    expect(exuviaSql).toMatch(/REFERENCES tanks\(id\) ON DELETE CASCADE/i);
  });
});
