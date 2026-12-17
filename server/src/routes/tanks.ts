import { Router } from 'express';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import {
  commissionNewTank,
  executeTankAction,
  getTankDetail,
  listUserTanks,
} from '../services/tankService.js';
import { parseTankAction } from '../validation/tankAction.js';
import { handleRouteError } from './errorHandler.js';

export const tanksRouter = Router();
tanksRouter.use(requireAuth);

tanksRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const isActive = req.query.active === '1' || req.query.active === 'true';
    const data = await listUserTanks(req.userId!, { isActive });
    res.json(data);
  } catch (err) {
    handleRouteError(res, err, '[GET /api/tanks]', 'Failed to load shrimp rack');
  }
});

tanksRouter.post('/', async (req: AuthenticatedRequest, res) => {
  const raw = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  if (
    typeof raw.vesselId !== 'string' ||
    !raw.vesselId ||
    typeof raw.substrateId !== 'string' ||
    !raw.substrateId ||
    (raw.name !== undefined && typeof raw.name !== 'string')
  ) {
    res.status(400).json({ error: 'vesselId and substrateId strings are required' });
    return;
  }

  try {
    const data = await commissionNewTank(req.userId!, {
      name: typeof raw.name === 'string' ? raw.name : 'New Tank',
      vesselId: raw.vesselId,
      substrateId: raw.substrateId,
    });
    res.status(201).json(data);
  } catch (err) {
    handleRouteError(res, err, '[POST /api/tanks]', 'Failed to commission tank');
  }
});

tanksRouter.get('/:tankId', async (req: AuthenticatedRequest, res) => {
  try {
    const isActivePoll = req.query.active === '1' || req.query.active === 'true';
    const data = await getTankDetail(req.userId!, String(req.params.tankId), {
      isActivePoll,
    });
    res.json(data);
  } catch (err) {
    handleRouteError(res, err, '[GET /api/tanks/:tankId]', 'Failed to load tank');
  }
});

tanksRouter.post('/:tankId/actions', async (req: AuthenticatedRequest, res) => {
  const action = parseTankAction(req.body);
  if (!action) {
    res.status(400).json({ error: 'Invalid tank action payload' });
    return;
  }

  try {
    const data = await executeTankAction(req.userId!, String(req.params.tankId), action);
    res.json(data);
  } catch (err) {
    handleRouteError(res, err, '[POST /api/tanks/:tankId/actions]', 'Failed to execute tank action');
  }
});
