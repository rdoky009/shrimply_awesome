import crypto from 'node:crypto';
import {
  createBroodstockShrimp,
  createRng,
  getConsumableDef,
  getDecorItem,
  getEquipmentDef,
  getHatItem,
  getSpeciesDef,
  getSubstrateDef,
  getVesselDef,
  hashStringToSeed,
  isRoomUpgradeOwned,
  toTankSnapshot,
  type BuyItemRequest,
  type ShopItemType,
  type TankSnapshot,
  type UserProfile,
} from '@shrimply/shared';
import { withTransaction } from '../db/pool.js';
import { ServiceError, loadAndSimulateTank, persistTankState } from './tankPersistence.js';
import {
  addInventory,
  getUserProfile,
  recordJournalDiscoveries,
  spendCash,
} from './userService.js';

export type { BuyItemRequest, ShopItemType };

const ROOM_UPGRADE_SQL_COLUMN: Readonly<Record<string, string>> = {
  rodi_unit: 'has_rodi_unit',
  tool_tds_pen: 'has_tds_pen',
  tool_drip_kit: 'has_drip_kit',
  tool_refractometer: 'has_refractometer',
};

export interface BuyItemResponse {
  user: UserProfile;
  tank?: TankSnapshot;
  message: string;
}

export async function buyShopItem(
  userId: string,
  req: BuyItemRequest,
): Promise<BuyItemResponse> {
  const nowIso = new Date().toISOString();

  return withTransaction(async (client) => {
    const user = await getUserProfile(client, userId);

    switch (req.itemType) {
      case 'species': {
        const sp = getSpeciesDef(req.itemId);
        if (!sp || sp.shopPriceCents === null) {
          throw new ServiceError(400, 'This species is bred-only and cannot be bought directly.');
        }
        if (sp.requiresRodiUnlock && !user.hasRodiUnit && user.reputation < 100) {
          throw new ServiceError(
            400,
            `${sp.displayName} broodstock requires an Under-Sink RO/DI Unit or 100+ Breeder Reputation.`,
          );
        }
        if (!req.tankId) {
          throw new ServiceError(400, 'Select a target tank to add broodstock.');
        }
        const { tank } = await loadAndSimulateTank(client, req.tankId, userId, nowIso, {
          isActive: true,
        });
        const vessel = getVesselDef(tank.vesselId);
        const living = tank.shrimp.filter((s) => s.status !== 'dead').length;
        if (living >= (vessel?.maxShrimp ?? 15)) {
          throw new ServiceError(400, `${tank.name} is at full shrimp capacity.`);
        }
        const paid = await spendCash(client, userId, sp.shopPriceCents);
        if (!paid) {
          throw new ServiceError(
            400,
            `Not enough cash ($${(sp.shopPriceCents / 100).toFixed(2)} needed).`,
          );
        }

        const rng = createRng(hashStringToSeed(`${userId}:${nowIso}:${tank.shrimp.length}`));
        const sex = req.sex ?? (rng.next() < 0.5 ? 'female' : 'male');
        const gradeScore = Math.round(rng.range(35, 58));
        const newShrimp = createBroodstockShrimp({
          id: crypto.randomUUID(),
          speciesId: sp.speciesId,
          sex,
          gradeScore,
          nowIso,
        });
        tank.shrimp.push(newShrimp);
        await persistTankState(client, tank);
        await recordJournalDiscoveries(client, userId, [newShrimp]);
        const updated = await getUserProfile(client, userId);
        return {
          user: updated,
          tank: toTankSnapshot(tank),
          message: `Added ${sex === 'female' ? '♀' : '♂'} ${sp.displayName} (Grade ${gradeScore}) to ${tank.name}.`,
        };
      }

      case 'equipment': {
        const eq = getEquipmentDef(req.itemId);
        if (!eq) throw new ServiceError(400, 'Invalid equipment item');
        const paid = await spendCash(client, userId, eq.priceCents);
        if (!paid) throw new ServiceError(400, 'Not enough cash.');
        await addInventory(client, userId, eq.itemId, 1);
        const updated = await getUserProfile(client, userId);
        return { user: updated, message: `Purchased ${eq.displayName}. Install it in any tank!` };
      }

      case 'substrate': {
        const sub = getSubstrateDef(req.itemId);
        if (!sub) throw new ServiceError(400, 'Invalid substrate');
        const paid = await spendCash(client, userId, sub.priceCents);
        if (!paid) throw new ServiceError(400, 'Not enough cash.');
        await addInventory(client, userId, sub.substrateId, 1);
        const updated = await getUserProfile(client, userId);
        return { user: updated, message: `Purchased bag of ${sub.displayName}.` };
      }

      case 'consumable': {
        const c = getConsumableDef(req.itemId);
        if (!c) throw new ServiceError(400, 'Invalid consumable');
        if (c.itemId === 'tool_shrimp_net' || c.priceCents === 0) {
          throw new ServiceError(400, `You already own the starter ${c.displayName}.`);
        }
        if (c.category === 'room_upgrade') {
          if (isRoomUpgradeOwned(user, c.itemId)) {
            throw new ServiceError(400, `You already own ${c.displayName}.`);
          }
          const column = ROOM_UPGRADE_SQL_COLUMN[c.itemId];
          if (!column) {
            throw new ServiceError(400, `Unsupported room upgrade: ${c.itemId}`);
          }
          const paid = await spendCash(client, userId, c.priceCents);
          if (!paid) throw new ServiceError(400, 'Not enough cash.');
          await client.query(`UPDATE users SET ${column} = TRUE WHERE id = $1`, [userId]);
          const updated = await getUserProfile(client, userId);
          return { user: updated, message: `Installed room upgrade: ${c.displayName}!` };
        }

        const paid = await spendCash(client, userId, c.priceCents);
        if (!paid) throw new ServiceError(400, 'Not enough cash.');
        await addInventory(client, userId, c.itemId, c.usesPerPurchase);
        const updated = await getUserProfile(client, userId);
        return {
          user: updated,
          message: `Purchased ${c.displayName} (+${c.usesPerPurchase} uses).`,
        };
      }

      case 'decor': {
        const d = getDecorItem(req.itemId);
        if (!d) throw new ServiceError(400, 'Invalid decor item');
        const paid = await spendCash(client, userId, d.priceCents);
        if (!paid) throw new ServiceError(400, 'Not enough cash.');
        await addInventory(client, userId, d.decorId, 1);
        const updated = await getUserProfile(client, userId);
        return { user: updated, message: `Purchased ${d.displayName}.` };
      }

      case 'hat': {
        const h = getHatItem(req.itemId);
        if (!h) throw new ServiceError(400, 'Invalid hat item');
        const paid = await spendCash(client, userId, h.priceCents);
        if (!paid) throw new ServiceError(400, 'Not enough cash.');
        await addInventory(client, userId, h.hatId, 1);
        const updated = await getUserProfile(client, userId);
        return { user: updated, message: `Purchased ${h.displayName}! Equip it in the Grading Cup.` };
      }
    }
  });
}
