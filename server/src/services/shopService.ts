import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  ROOM_UPGRADE_PROFILE_KEY,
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
  isSpeciesRodiLocked,
  toTankSnapshot,
  type BuyItemRequest,
  type RoomUpgradeProfileKey,
  type ShopItemType,
  type TankSnapshot,
  type UserProfile,
} from '@shrimply/shared';
import { withTransaction } from '../db/pool.js';
import { ServiceError } from '../errors.js';
import { loadAndSimulateTank, persistTankState } from './tankPersistence.js';
import {
  addInventory,
  getUserProfile,
  recordJournalDiscoveries,
  settleSulawesiPrep,
  spendCash,
} from './userService.js';

export type { BuyItemRequest, ShopItemType };

// Persistence mapping lives server-side; the shared catalog only owns item → profile key.
const ROOM_UPGRADE_SQL_COLUMNS: Readonly<Record<RoomUpgradeProfileKey, string>> = {
  hasRodiUnit: 'has_rodi_unit',
  hasTdsPen: 'has_tds_pen',
  hasDripKit: 'has_drip_kit',
  hasRefractometer: 'has_refractometer',
};

export interface BuyItemResponse {
  user: UserProfile;
  tank?: TankSnapshot;
  message: string;
}

async function buySimpleInventoryItem(
  client: PoolClient,
  userId: string,
  itemId: string,
  priceCents: number,
  quantity: number,
  message: string,
): Promise<BuyItemResponse> {
  const paid = await spendCash(client, userId, priceCents);
  if (!paid) throw new ServiceError(400, 'Not enough cash.');
  await addInventory(client, userId, itemId, quantity);
  const updated = await getUserProfile(client, userId);
  return { user: updated, message };
}

export async function buyShopItem(
  userId: string,
  req: BuyItemRequest,
): Promise<BuyItemResponse> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);

  return withTransaction(async (client) => {
    await settleSulawesiPrep(client, userId, nowMs);
    const user = await getUserProfile(client, userId);

    switch (req.itemType) {
      case 'species': {
        const sp = getSpeciesDef(req.itemId);
        if (!sp || sp.shopPriceCents === null) {
          throw new ServiceError(400, 'This species is bred-only and cannot be bought directly.');
        }
        if (isSpeciesRodiLocked(sp, user)) {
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
        return buySimpleInventoryItem(
          client,
          userId,
          eq.itemId,
          eq.priceCents,
          1,
          `Purchased ${eq.displayName}. Install it in any tank!`,
        );
      }

      case 'substrate': {
        const sub = getSubstrateDef(req.itemId);
        if (!sub) throw new ServiceError(400, 'Invalid substrate');
        return buySimpleInventoryItem(
          client,
          userId,
          sub.substrateId,
          sub.priceCents,
          1,
          `Purchased bag of ${sub.displayName}.`,
        );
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
          const profileKey = ROOM_UPGRADE_PROFILE_KEY[c.itemId];
          const column = profileKey ? ROOM_UPGRADE_SQL_COLUMNS[profileKey] : undefined;
          if (!column) {
            throw new ServiceError(400, `Unsupported room upgrade: ${c.itemId}`);
          }
          const paid = await spendCash(client, userId, c.priceCents);
          if (!paid) throw new ServiceError(400, 'Not enough cash.');
          await client.query(`UPDATE users SET ${column} = TRUE WHERE id = $1`, [userId]);
          const updated = await getUserProfile(client, userId);
          return { user: updated, message: `Installed room upgrade: ${c.displayName}!` };
        }

        return buySimpleInventoryItem(
          client,
          userId,
          c.itemId,
          c.priceCents,
          c.usesPerPurchase,
          `Purchased ${c.displayName} (+${c.usesPerPurchase} uses).`,
        );
      }

      case 'decor': {
        const d = getDecorItem(req.itemId);
        if (!d) throw new ServiceError(400, 'Invalid decor item');
        return buySimpleInventoryItem(
          client,
          userId,
          d.decorId,
          d.priceCents,
          1,
          `Purchased ${d.displayName}.`,
        );
      }

      case 'hat': {
        const h = getHatItem(req.itemId);
        if (!h) throw new ServiceError(400, 'Invalid hat item');
        return buySimpleInventoryItem(
          client,
          userId,
          h.hatId,
          h.priceCents,
          1,
          `Purchased ${h.displayName}! Equip it in the Grading Cup.`,
        );
      }
    }
  });
}
