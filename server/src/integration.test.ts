import type { Server } from 'node:http';
import { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import type {
  JournalResponse,
  RackResponse,
  TankDetailResponse,
  UserProfile,
} from '@shrimply/shared';

const DEFAULT_DB_URL = 'postgres://postgres:postgres@localhost:5432/shrimply_awesome';

let dbReady = false;
let adminPool: Pool | null = null;
let schemaName = '';
let testPool: Pool | null = null;
let closePoolRef: (() => Promise<void>) | null = null;
let server: Server | null = null;
let baseUrl = '';

async function setupIntegration(): Promise<void> {
  const candidate =
    process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? DEFAULT_DB_URL;
  const probe = new Pool({ connectionString: candidate, connectionTimeoutMillis: 1000 });
  try {
    await probe.query('SELECT 1');
  } catch {
    await probe.end().catch(() => {});
    return;
  }
  await probe.end();

  adminPool = new Pool({ connectionString: candidate, max: 2 });
  schemaName = `shrimply_it_${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
  await adminPool.query(`CREATE SCHEMA "${schemaName}"`);

  const testUrl = new URL(candidate);
  testUrl.searchParams.set('options', `-c search_path=${schemaName}`);
  process.env.DATABASE_URL = testUrl.toString();
  process.env.SESSION_SECRET = process.env.SESSION_SECRET ?? 'integration-test-secret';

  const { runMigrations } = await import('./db/migrate.js');
  const { getPool, closePool } = await import('./db/pool.js');
  testPool = getPool();
  closePoolRef = closePool;
  await runMigrations(testPool);

  const { createApp } = await import('./app.js');
  const app = createApp();
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  baseUrl = `http://127.0.0.1:${port}`;
  dbReady = true;
}

await setupIntegration();

async function teardownIntegration(): Promise<void> {
  if (server) {
    const s = server;
    server = null;
    await new Promise<void>((resolve, reject) => {
      s.close((err) => (err ? reject(err) : resolve()));
    });
  }
  if (closePoolRef) {
    await closePoolRef();
    closePoolRef = null;
  }
  if (adminPool && schemaName) {
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await adminPool.end();
    adminPool = null;
  }
  testPool = null;
}

interface ApiResult<T> {
  status: number;
  data: T;
  cookie?: string;
}

async function api<T>(
  method: string,
  path: string,
  body?: unknown,
  cookie?: string,
): Promise<ApiResult<T>> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setCookieHeader =
    (typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()[0]
      : res.headers.get('set-cookie')) ?? '';
  const cookieValue = setCookieHeader ? setCookieHeader.split(';')[0] : undefined;
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data, cookie: cookieValue };
}

function pool(): Pool {
  if (!testPool) throw new Error('Integration test database is not initialized');
  return testPool;
}

describe.skipIf(!dbReady)('E2E API + PostgreSQL integration', () => {
  afterAll(async () => {
    if (dbReady) await teardownIntegration();
  });

  it('registers a breeder with starter tank, net, reagents, food, journal hints, and no extra decor', async () => {
    const stamp = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
    const reg = await api<{ user: UserProfile }>('POST', '/api/auth/register', {
      email: `breeder_${stamp}@example.com`,
      username: `breeder_${stamp}`,
      password: 'secret123',
    });
    expect(reg.status).toBe(201);
    expect(reg.cookie).toBeTruthy();
    expect(reg.data.user.cashCents).toBe(3500);
    expect(reg.data.user.maxRackSlots).toBe(8);
    expect(reg.data.user.inventory.tool_shrimp_net).toBe(1);
    expect(reg.data.user.inventory.tool_liquid_test_kit).toBeGreaterThan(0);
    expect(reg.data.user.inventory.tool_gh_kh_kit).toBeGreaterThan(0);
    expect(reg.data.user.inventory.food_basic_pellet).toBeGreaterThan(0);

    const cookie = reg.cookie!;
    const rack = await api<RackResponse>('GET', '/api/tanks', undefined, cookie);
    expect(rack.status).toBe(200);
    expect(rack.data.tanks).toHaveLength(1);
    const summary = rack.data.tanks[0]!;
    expect(summary.isCycled).toBe(true);
    expect(summary.livingCount).toBe(4);
    expect(summary.hasStaleTests).toBe(false);
    expect(rack.data.tankSnapshots).toHaveLength(1);
    expect(rack.data.tankSnapshots?.[0]?.id).toBe(summary.id);
    expect(rack.data.catchUp?.[0]?.tankId).toBe(summary.id);

    const starter = await api<TankDetailResponse>(
      'GET',
      `/api/tanks/${summary.id}`,
      undefined,
      cookie,
    );
    expect(starter.status).toBe(200);
    expect(starter.data.tank.equipment.some((e) => e.slot === 'filter')).toBe(true);
    expect(starter.data.tank.decor).toHaveLength(0);
    expect(starter.data.tank.shrimp).toHaveLength(4);
    expect(starter.data.tank.lastTestedReadings.tds).toBeDefined();
    expect(starter.data.tank.lastTestedReadings.ammonia).toBeDefined();
    expect(starter.data.catchUp?.[0]?.tankId).toBe(summary.id);

    const journal = await api<JournalResponse>('GET', '/api/journal', undefined, cookie);
    expect(journal.status).toBe(200);
    expect(journal.data.entries.length).toBeGreaterThan(0);
    expect(
      journal.data.hints.some((h) => h.isWhimsical && h.speciesId === 'whim_matcha'),
    ).toBe(true);
  });

  it('commissions and cycles a second tank via API actions, tests water, and time-travel catch-up', async () => {
    const stamp = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}_2`;
    const reg = await api<{ user: UserProfile }>('POST', '/api/auth/register', {
      email: `breeder_${stamp}@example.com`,
      username: `breeder_${stamp}`,
      password: 'secret123',
    });
    expect(reg.status).toBe(201);
    const cookie = reg.cookie!;
    const userId = reg.data.user.id;

    await pool().query('UPDATE users SET cash_cents = 5000000 WHERE id = $1', [userId]);

    for (const itemId of ['tool_tds_pen', 'tool_drip_kit']) {
      const bought = await api<{ user: UserProfile }>(
        'POST',
        '/api/shop/buy',
        { itemType: 'consumable', itemId },
        cookie,
      );
      expect(bought.status).toBe(200);
    }
    for (const itemId of [
      'filter_sponge_sm',
      'chem_ammonia_bottle',
      'chem_quick_start',
      'ship_pack',
    ]) {
      const itemType = itemId === 'filter_sponge_sm' ? 'equipment' : 'consumable';
      const bought = await api<{ user: UserProfile }>(
        'POST',
        '/api/shop/buy',
        { itemType, itemId },
        cookie,
      );
      expect(bought.status).toBe(200);
    }

    const rackBefore = await api<RackResponse>('GET', '/api/tanks', undefined, cookie);
    const starterId = rackBefore.data.tanks[0]!.id;
    const starterDetail = await api<TankDetailResponse>(
      'GET',
      `/api/tanks/${starterId}`,
      undefined,
      cookie,
    );

    const commission = await api<TankDetailResponse>(
      'POST',
      '/api/tanks',
      { name: 'Cycling Tank', vesselId: 'tank_5gal_starter', substrateId: 'sub_inert_gravel' },
      cookie,
    );
    expect(commission.status).toBe(201);
    const tank2 = commission.data.tank;
    expect(tank2.rackSlot).toBe(2);
    expect(tank2.isCycled).toBe(false);

    const install = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${tank2.id}/actions`,
      { type: 'INSTALL_EQUIPMENT', itemId: 'filter_sponge_sm' },
      cookie,
    );
    expect(install.status).toBe(200);
    expect(install.data.tank.equipment.some((e) => e.slot === 'filter')).toBe(true);

    const seed = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${tank2.id}/actions`,
      { type: 'SEED_SPONGE', sourceTankId: starterId },
      cookie,
    );
    expect(seed.status).toBe(200);
    expect(seed.data.events.some((e) => e.type === 'SPONGE_SEEDED')).toBe(true);

    const doseAmmonia = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${tank2.id}/actions`,
      { type: 'DOSE_AMMONIA' },
      cookie,
    );
    expect(doseAmmonia.status).toBe(200);
    const doseBacteria = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${tank2.id}/actions`,
      { type: 'DOSE_BACTERIA' },
      cookie,
    );
    expect(doseBacteria.status).toBe(200);

    // Fast-forward 72h to exercise authoritative offline catch-up cycling/persistence.
    await pool().query(
      `UPDATE tanks SET last_simulated_at = now() - interval '72 hours' WHERE id = $1`,
      [tank2.id],
    );
    const cycled = await api<TankDetailResponse>(
      'GET',
      `/api/tanks/${tank2.id}`,
      undefined,
      cookie,
    );
    expect(cycled.status).toBe(200);
    expect(cycled.data.tank.isCycled).toBe(true);

    const masterTest = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${tank2.id}/actions`,
      { type: 'TEST_WATER', kitType: 'master' },
      cookie,
    );
    expect(masterTest.status).toBe(200);
    expect(masterTest.data.tank.lastTestedReadings.ammonia).toBeDefined();
    expect(masterTest.data.tank.lastTestedReadings.ph).toBeDefined();

    const ghKhTest = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${tank2.id}/actions`,
      { type: 'TEST_WATER', kitType: 'gh_kh' },
      cookie,
    );
    expect(ghKhTest.status).toBe(200);
    expect(ghKhTest.data.tank.lastTestedReadings.gh).toBeDefined();
    expect(ghKhTest.data.tank.lastTestedReadings.kh).toBeDefined();

    const tdsTest = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${tank2.id}/actions`,
      { type: 'CHECK_TDS' },
      cookie,
    );
    expect(tdsTest.status).toBe(200);
    expect(tdsTest.data.tank.lastTestedReadings.tds).toBeDefined();

    // Keep starter detail reference used by earlier step (ensures starter remains intact).
    expect(starterDetail.status).toBe(200);
  });

  it('breeds, designates a cull tank, drip-transfers, and sells a shrimp with stale pellet FK cleanup', async () => {
    const stamp = `${Date.now()}_${Math.floor(Math.random() * 1_000_000)}_3`;
    const reg = await api<{ user: UserProfile }>('POST', '/api/auth/register', {
      email: `breeder_${stamp}@example.com`,
      username: `breeder_${stamp}`,
      password: 'secret123',
    });
    expect(reg.status).toBe(201);
    const cookie = reg.cookie!;
    const userId = reg.data.user.id;
    await pool().query('UPDATE users SET cash_cents = 5000000 WHERE id = $1', [userId]);

    for (const itemId of [
      'tool_drip_kit',
      'filter_sponge_sm',
      'food_basic_pellet',
    ]) {
      const itemType = itemId === 'filter_sponge_sm' ? 'equipment' : 'consumable';
      const bought = await api<{ user: UserProfile }>(
        'POST',
        '/api/shop/buy',
        { itemType, itemId },
        cookie,
      );
      expect(bought.status).toBe(200);
    }

    const rack0 = await api<RackResponse>('GET', '/api/tanks', undefined, cookie);
    const starterId = rack0.data.tanks[0]!.id;

    // Advance starter colony 36h in one catch-up window so saddling -> berrying -> hatching
    // all complete before the simulated clock reaches "now".
    await pool().query(
      `UPDATE tanks SET last_simulated_at = now() - interval '36 hours' WHERE id = $1`,
      [starterId],
    );
    const starter = await api<TankDetailResponse>(
      'GET',
      `/api/tanks/${starterId}`,
      undefined,
      cookie,
    );
    expect(starter.data.tank.shrimp.length).toBeGreaterThan(4);

    // Commission + cycle a second tank to serve as cull/target tank.
    const commission = await api<TankDetailResponse>(
      'POST',
      '/api/tanks',
      { name: 'Cull Tank', vesselId: 'tank_5gal_starter', substrateId: 'sub_inert_gravel' },
      cookie,
    );
    const tank2 = commission.data.tank;
    await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${tank2.id}/actions`,
      { type: 'INSTALL_EQUIPMENT', itemId: 'filter_sponge_sm' },
      cookie,
    );
    const cull = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${tank2.id}/actions`,
      { type: 'SET_CULL_TANK', isCull: true },
      cookie,
    );
    expect(cull.status).toBe(200);
    expect(cull.data.tank.isCullTank).toBe(true);

    const livingStarter = starter.data.tank.shrimp.filter((s) => s.status !== 'dead');
    expect(livingStarter.length).toBeGreaterThanOrEqual(2);
    const transferTarget = livingStarter[0]!;
    const transfer = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${starterId}/actions`,
      {
        type: 'TRANSFER_SHRIMP',
        shrimpId: transferTarget.id,
        targetTankId: tank2.id,
        useDripAcclimation: true,
      },
      cookie,
    );
    expect(transfer.status).toBe(200);
    expect(transfer.data.tank.shrimp.some((s) => s.id === transferTarget.id)).toBe(false);
    const tank2Detail = await api<TankDetailResponse>(
      'GET',
      `/api/tanks/${tank2.id}`,
      undefined,
      cookie,
    );
    const moved = tank2Detail.data.tank.shrimp.find((s) => s.id === transferTarget.id);
    expect(moved).toBeDefined();
    expect(moved!.acclimatingUntil).toBeTruthy();

    // Regression: sell the shrimp that last ate a partly eaten pellet (FK must be sanitized).
    const seller = livingStarter.find((s) => s.id !== transferTarget.id)!;
    const fed = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${starterId}/actions`,
      { type: 'FEED', foodItemId: 'food_basic_pellet', x: 140, y: 150 },
      cookie,
    );
    expect(fed.status).toBe(200);
    const pellet = fed.data.tank.pellets[fed.data.tank.pellets.length - 1]!;
    const ate = await api<TankDetailResponse>(
      'POST',
      `/api/tanks/${starterId}/actions`,
      { type: 'EAT_PELLET', pelletId: pellet.id, shrimpId: seller.id },
      cookie,
    );
    expect(ate.status).toBe(200);
    const bitten = ate.data.tank.pellets.find((p) => p.id === pellet.id);
    expect(bitten?.lastEatenByShrimpId).toBe(seller.id);

    const sold = await api<{ payoutCents: number; soldCount: number; user: UserProfile; tank: TankDetailResponse['tank'] }>(
      'POST',
      '/api/market/sell',
      { channel: 'LFS', tankId: starterId, shrimpIds: [seller.id] },
      cookie,
    );
    expect(sold.status).toBe(200);
    expect(sold.data.soldCount).toBe(1);
    expect(sold.data.payoutCents).toBeGreaterThanOrEqual(100);
    expect(sold.data.tank.shrimp.some((s) => s.id === seller.id)).toBe(false);

    const pelletRows = await pool().query<{ last_eaten_by_shrimp_id: string | null }>(
      'SELECT last_eaten_by_shrimp_id FROM tank_pellets WHERE tank_id = $1 AND id = $2',
      [starterId, pellet.id],
    );
    expect(pelletRows.rows[0]?.last_eaten_by_shrimp_id ?? null).toBeNull();
  });
});
