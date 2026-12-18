import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import { createBroodstockShrimp, createInitialTankChemistry } from '@shrimply/shared';
import { insertTankRow, upsertTankShrimp } from './tankPersistence.js';
import { addInventory, recordJournalDiscoveries } from './userService.js';

/**
 * Provision the Day 1 onboarding tank for a newly registered breeder:
 * pre-cycled 5-gal starter tank (inert gravel, sponge filter, 4 low-grade Red Cherries)
 * plus starter test kit reagents and food.
 */
export async function provisionStarterTank(
  client: PoolClient,
  userId: string,
  username: string,
  nowIso: string,
): Promise<void> {
  const starterChem = createInitialTankChemistry('sub_inert_gravel', { isCycled: true });
  const initialTested = {
    ammonia: { value: starterChem.ammonia, testedAt: nowIso },
    nitrite: { value: starterChem.nitrite, testedAt: nowIso },
    nitrate: { value: starterChem.nitrate, testedAt: nowIso },
    ph: { value: starterChem.ph, testedAt: nowIso },
    gh: { value: starterChem.gh, testedAt: nowIso },
    kh: { value: starterChem.kh, testedAt: nowIso },
  };

  const tankId = await insertTankRow(client, {
    userId,
    rackSlot: 1,
    name: `${username}'s Tank #1`,
    vesselId: 'tank_5gal_starter',
    substrateId: 'sub_inert_gravel',
    chemistry: starterChem,
    lastTestedReadings: initialTested,
    lastSimulatedAt: nowIso,
  });

  // Starter Sponge Filter
  await client.query(
    `INSERT INTO tank_equipment (tank_id, slot, item_id)
     VALUES ($1, 'filter', 'filter_sponge_sm')`,
    [tankId],
  );

  // Starter Marimo Moss Ball
  await client.query(
    `INSERT INTO placed_decor (tank_id, item_id, x, y, layer, flipped)
     VALUES ($1, 'marimo_moss_ball', 105, 144, 'midground', FALSE)`,
    [tankId],
  );

  // 4 Low-Grade Red Cherry Shrimp (2 female, 2 male) so breeding can begin right away
  const starterShrimp = [
    createBroodstockShrimp({ id: crypto.randomUUID(), speciesId: 'neo_red_cherry', sex: 'female', gradeScore: 34, nowIso, nickname: 'Ruby' }),
    createBroodstockShrimp({ id: crypto.randomUUID(), speciesId: 'neo_red_cherry', sex: 'female', gradeScore: 28, nowIso, nickname: 'Pip' }),
    createBroodstockShrimp({ id: crypto.randomUUID(), speciesId: 'neo_red_cherry', sex: 'male', gradeScore: 32, nowIso, nickname: 'Rusty' }),
    createBroodstockShrimp({ id: crypto.randomUUID(), speciesId: 'neo_red_cherry', sex: 'male', gradeScore: 25, nowIso, nickname: 'Chip' }),
  ];

  await upsertTankShrimp(client, tankId, starterShrimp);

  await recordJournalDiscoveries(client, userId, starterShrimp);

  // Starter reagents & food
  await addInventory(client, userId, 'tool_liquid_test_kit', 15);
  await addInventory(client, userId, 'tool_gh_kh_kit', 10);
  await addInventory(client, userId, 'food_basic_pellet', 20);
}
