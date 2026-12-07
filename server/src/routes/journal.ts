import { Router } from 'express';
import { SHRIMP_CATALOG } from '@shrimply/shared';
import { getPool } from '../db/pool.js';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';

export const journalRouter = Router();

journalRouter.use(requireAuth);

journalRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await getPool().query<{ species_id: string; discovered_at: Date }>(
      `SELECT species_id, discovered_at FROM journal_entries WHERE user_id = $1`,
      [req.userId],
    );

    const discoveredMap = new Map<string, string>();
    for (const row of result.rows) {
      discoveredMap.set(row.species_id, row.discovered_at.toISOString());
    }

    const entries = SHRIMP_CATALOG.map((species) => {
      const discoveredAt = discoveredMap.get(species.speciesId) ?? null;
      return {
        speciesId: species.speciesId,
        displayName: discoveredAt ? species.displayName : '???',
        category: species.category,
        tier: species.tier,
        placeholderColor: species.placeholderColor,
        discovered: Boolean(discoveredAt),
        discoveredAt,
        lore: discoveredAt ? species.lore : null,
        unlockHint: species.unlockHint,
      };
    });

    res.json({
      discoveredCount: discoveredMap.size,
      totalCount: SHRIMP_CATALOG.length,
      entries,
    });
  } catch (err) {
    console.error('[journal/get]', err);
    res.status(500).json({ error: 'Failed to load shrimp journal' });
  }
});
