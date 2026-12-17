import { Router } from 'express';
import type { SalesChannel } from '@shrimply/shared';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import {
  getMarketState,
  sellShrimp,
  triggerStarterRescue,
} from '../services/marketService.js';
import { handleRouteError } from './errorHandler.js';

export const marketRouter = Router();
marketRouter.use(requireAuth);

marketRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const data = await getMarketState(req.userId!);
    res.json(data);
  } catch (err) {
    handleRouteError(res, err, '[GET /api/market]', 'Failed to load breeder market');
  }
});

const VALID_CHANNELS = new Set<SalesChannel>(['LFS', 'MARKETPLACE', 'BREEDER_ORDER']);

marketRouter.post('/sell', async (req: AuthenticatedRequest, res) => {
  const raw = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const channel = raw.channel;
  const tankId = raw.tankId;
  const shrimpIds = raw.shrimpIds;
  const orderId = raw.orderId;

  if (
    typeof channel !== 'string' ||
    !VALID_CHANNELS.has(channel as SalesChannel) ||
    typeof tankId !== 'string' ||
    !tankId ||
    !Array.isArray(shrimpIds) ||
    !shrimpIds.every((id) => typeof id === 'string' && id.length > 0) ||
    (orderId !== undefined && typeof orderId !== 'string')
  ) {
    res.status(400).json({ error: 'channel, tankId, and shrimpIds[] are required' });
    return;
  }

  try {
    const result = await sellShrimp(req.userId!, {
      channel: channel as SalesChannel,
      tankId,
      shrimpIds,
      orderId,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, '[POST /api/market/sell]', 'Failed to sell shrimp');
  }
});

marketRouter.post('/rescue', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await triggerStarterRescue(req.userId!);
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, '[POST /api/market/rescue]', 'Failed to trigger LFS rescue');
  }
});
