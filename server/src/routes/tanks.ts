import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import { getActiveTankWithCatchUp, performTankAction } from '../services/tankService.js';
import { parseTankAction } from '../validation/tankAction.js';

export const tanksRouter = Router();

tanksRouter.use(requireAuth);

tanksRouter.get('/active', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await getActiveTankWithCatchUp(req.userId!);
    if (!result) {
      res.status(404).json({ error: 'No active tank found for user' });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error('[tanks/active]', err);
    res.status(500).json({ error: 'Failed to load active tank' });
  }
});

tanksRouter.post('/:tankId/actions', async (req: AuthenticatedRequest, res) => {
  const tankId = String(req.params.tankId ?? '');
  const action = parseTankAction(req.body);

  if (!action) {
    res.status(400).json({ error: 'Invalid action payload' });
    return;
  }

  try {
    const result = await performTankAction(req.userId!, tankId, action);
    if (!result) {
      res.status(404).json({ error: 'Tank not found' });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error('[tanks/actions]', err);
    res.status(500).json({ error: 'Failed to apply tank action' });
  }
});
