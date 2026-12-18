import { Router } from 'express';
import { SPECIES_CATALOG } from '@shrimply/shared';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import { getPool } from '../db/pool.js';
import { handleRouteError } from './errorHandler.js';

export function buildJournalHints() {
  return SPECIES_CATALOG.map((sp) => ({
    speciesId: sp.speciesId,
    hint: sp.discoveryHint,
    isWhimsical: sp.isWhimsical,
  }));
}

export const journalRouter = Router();
journalRouter.use(requireAuth);

journalRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await getPool().query<{
      species_id: string;
      best_grade: number;
      discovered_at: Date | string;
    }>(
      `SELECT species_id, best_grade, discovered_at
       FROM journal_entries
       WHERE user_id = $1
       ORDER BY discovered_at ASC`,
      [req.userId],
    );

    const entries = result.rows.map((r) => ({
      speciesId: r.species_id,
      bestGrade: r.best_grade,
      discoveredAt: new Date(r.discovered_at).toISOString(),
    }));

    res.json({ entries, hints: buildJournalHints() });
  } catch (err) {
    handleRouteError(res, err, '[GET /api/journal]', 'Failed to load breeder journal');
  }
});
