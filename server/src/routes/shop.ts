import { Router } from 'express';
import {
  CONSUMABLE_CATALOG,
  DECOR_CATALOG,
  EQUIPMENT_CATALOG,
  HAT_CATALOG,
  SPECIES_CATALOG,
  SUBSTRATE_CATALOG,
  VESSEL_CATALOG,
  type ShopItemType,
} from '@shrimply/shared';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import { buyShopItem } from '../services/shopService.js';
import { handleRouteError } from './errorHandler.js';

export const shopRouter = Router();

shopRouter.get('/', (_req, res) => {
  res.json({
    species: SPECIES_CATALOG.filter((s) => s.shopPriceCents !== null),
    equipment: EQUIPMENT_CATALOG,
    substrates: SUBSTRATE_CATALOG,
    consumables: CONSUMABLE_CATALOG.filter((c) => c.priceCents > 0),
    vessels: VESSEL_CATALOG,
    decor: DECOR_CATALOG,
    hats: HAT_CATALOG,
  });
});

const VALID_TYPES = new Set<ShopItemType>([
  'species',
  'equipment',
  'substrate',
  'consumable',
  'decor',
  'hat',
]);

shopRouter.post('/buy', requireAuth, async (req: AuthenticatedRequest, res) => {
  const raw = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const itemType = raw.itemType;
  const itemId = raw.itemId;
  const tankId = raw.tankId;
  const sex = raw.sex;

  if (
    typeof itemType !== 'string' ||
    !VALID_TYPES.has(itemType as ShopItemType) ||
    typeof itemId !== 'string' ||
    !itemId ||
    (tankId !== undefined && typeof tankId !== 'string') ||
    (sex !== undefined && sex !== 'male' && sex !== 'female')
  ) {
    res.status(400).json({ error: 'Valid itemType and itemId are required' });
    return;
  }

  try {
    const result = await buyShopItem(req.userId!, {
      itemType: itemType as ShopItemType,
      itemId,
      tankId,
      sex,
    });
    res.json(result);
  } catch (err) {
    handleRouteError(res, err, '[POST /api/shop/buy]', 'Purchase failed');
  }
});
