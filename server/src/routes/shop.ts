import { Router } from 'express';
import type { ShopPurchaseKind } from '@shrimply/shared';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import { getShopOverview, purchaseShopItem } from '../services/shopService.js';

export const shopRouter = Router();

shopRouter.use(requireAuth);

const VALID_KINDS = new Set<ShopPurchaseKind>(['shrimp', 'decor', 'jar', 'hat']);

shopRouter.get('/', async (req: AuthenticatedRequest, res) => {
  try {
    const overview = await getShopOverview(req.userId!);
    res.json(overview);
  } catch (err) {
    console.error('[shop/get]', err);
    res.status(500).json({ error: 'Failed to load shop' });
  }
});

shopRouter.post('/buy', async (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const { kind, itemId } = req.body as {
    kind?: string;
    itemId?: string;
  };

  if (!kind || !itemId || !VALID_KINDS.has(kind as ShopPurchaseKind)) {
    res.status(400).json({ error: 'Valid kind and itemId are required' });
    return;
  }

  try {
    const result = await purchaseShopItem(userId, kind as ShopPurchaseKind, itemId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, tank: result.tank, events: result.events });
  } catch (err) {
    console.error('[shop/buy]', err);
    res.status(500).json({ error: 'Purchase failed' });
  }
});
