import { Router } from 'express';
import {
  DECOR_BY_ID,
  DECOR_CATALOG,
  HAT_BY_ID,
  HAT_CATALOG,
  JAR_BY_ID,
  JAR_CATALOG,
  SHRIMP_BY_ID,
  SHRIMP_CATALOG,
  SIM_CONFIG,
} from '@shrimply/shared';
import { getPool } from '../db/pool.js';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import { getActiveTankWithCatchUp } from '../services/tankService.js';

export const shopRouter = Router();

shopRouter.use(requireAuth);

shopRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.userId!;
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

    res.json({
      pearls: userRes.rows[0]?.pearls ?? 0,
      currentJarId: tankRes.rows[0]?.jar_tier_id ?? 'mason_jar',
      discoveredSpecies: journalRes.rows.map((r) => r.species_id),
      inventory,
      shrimpCatalog: SHRIMP_CATALOG,
      decorCatalog: DECOR_CATALOG,
      hatCatalog: HAT_CATALOG,
      jarCatalog: JAR_CATALOG,
    });
  } catch (err) {
    console.error('[shop/get]', err);
    res.status(500).json({ error: 'Failed to load shop' });
  }
});

shopRouter.post('/buy', async (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const { kind, itemId } = req.body as {
    kind?: 'shrimp' | 'decor' | 'jar' | 'hat';
    itemId?: string;
  };

  if (!kind || !itemId) {
    res.status(400).json({ error: 'kind and itemId are required' });
    return;
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    const userRes = await client.query<{ pearls: number }>(
      `SELECT pearls FROM users WHERE id = $1 FOR UPDATE`,
      [userId],
    );
    const pearls = userRes.rows[0]?.pearls ?? 0;

    const tankRes = await client.query<{ id: string; jar_tier_id: string }>(
      `SELECT id, jar_tier_id FROM tanks WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1 FOR UPDATE`,
      [userId],
    );
    const tankRow = tankRes.rows[0];
    if (!tankRow) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'No active tank found' });
      return;
    }

    const currentJar = JAR_BY_ID[tankRow.jar_tier_id];
    const currentTier = currentJar?.tier ?? 1;

    if (kind === 'shrimp') {
      const species = SHRIMP_BY_ID[itemId];
      if (!species || species.shopPrice === null) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'This shrimp species cannot be purchased directly' });
        return;
      }
      if (currentTier < species.requiredJarTier) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: `Requires Jar Tier ${species.requiredJarTier}` });
        return;
      }
      if (pearls < species.shopPrice) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Not enough Pearls' });
        return;
      }

      const countRes = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM shrimp WHERE tank_id = $1`,
        [tankRow.id],
      );
      const shrimpCount = Number(countRes.rows[0]?.count ?? 0);
      if (currentJar && shrimpCount >= currentJar.maxShrimp) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Your jar is at full shrimp capacity — upgrade your jar!' });
        return;
      }

      await client.query(`UPDATE users SET pearls = pearls - $1 WHERE id = $2`, [
        species.shopPrice,
        userId,
      ]);
      await client.query(
        `INSERT INTO shrimp (tank_id, species_id, life_stage, age_seconds, is_berried, berried_remaining_seconds, x, y, facing)
         VALUES ($1, $2, 'adult', $3, false, 0, 150, 125, 'right')`,
        [tankRow.id, species.speciesId, SIM_CONFIG.SHRIMPLET_MATURITY_SECONDS],
      );
      await client.query(
        `INSERT INTO journal_entries (user_id, species_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, species.speciesId],
      );
    } else if (kind === 'decor') {
      const decor = DECOR_BY_ID[itemId];
      if (!decor) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Unknown decor item' });
        return;
      }
      if (pearls < decor.shopPrice) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Not enough Pearls' });
        return;
      }

      await client.query(`UPDATE users SET pearls = pearls - $1 WHERE id = $2`, [
        decor.shopPrice,
        userId,
      ]);
      await client.query(
        `INSERT INTO user_inventory (user_id, item_id, quantity)
         VALUES ($1, $2, 1)
         ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = user_inventory.quantity + 1`,
        [userId, decor.decorId],
      );
    } else if (kind === 'hat') {
      const hat = HAT_BY_ID[itemId];
      if (!hat) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Unknown hat item' });
        return;
      }
      if (pearls < hat.shopPrice) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Not enough Pearls' });
        return;
      }

      await client.query(`UPDATE users SET pearls = pearls - $1 WHERE id = $2`, [
        hat.shopPrice,
        userId,
      ]);
      await client.query(
        `INSERT INTO user_inventory (user_id, item_id, quantity)
         VALUES ($1, $2, 1)
         ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = user_inventory.quantity + 1`,
        [userId, hat.hatId],
      );
    } else if (kind === 'jar') {
      const targetJar = JAR_BY_ID[itemId];
      if (!targetJar) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Unknown jar tier' });
        return;
      }
      if (targetJar.tier <= currentTier) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'You already own this jar tier or higher' });
        return;
      }
      if (pearls < targetJar.unlockCost) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Not enough Pearls' });
        return;
      }

      await client.query(`UPDATE users SET pearls = pearls - $1 WHERE id = $2`, [
        targetJar.unlockCost,
        userId,
      ]);
      await client.query(`UPDATE tanks SET jar_tier_id = $1 WHERE id = $2`, [
        targetJar.jarId,
        tankRow.id,
      ]);
    } else {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Invalid purchase kind' });
      return;
    }

    await client.query('COMMIT');
    const updated = await getActiveTankWithCatchUp(userId);
    res.json({ ok: true, tank: updated?.tank ?? null });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[shop/buy]', err);
    res.status(500).json({ error: 'Purchase failed' });
  } finally {
    client.release();
  }
});
