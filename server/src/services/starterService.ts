import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import { createBroodstockShrimp, createInitialTankChemistry } from '@shrimply/shared';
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

  const tankRes = await client.query<{ id: string }>(
    `INSERT INTO tanks (
       user_id, rack_slot, name, vessel_id, substrate_id,
       ammonia, nitrite, nitrate, ph, gh, kh, non_hardness_tds, tds, temperature, water_volume_pct,
       aob_colony, nob_colony, biofilter_ph_affinity, biofilm, algae_level, water_clarity, is_cycled,
       last_tested_json, last_simulated_at
     )
     VALUES (
       $1, 1, $2, 'tank_5gal_starter', 'sub_inert_gravel',
       $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
       $13, $14, $15, $16, $17, $18, $19,
       $20::jsonb, $21
     )
     RETURNING id`,
    [
      userId,
      `${username}'s Tank #1`,
      starterChem.ammonia,
      starterChem.nitrite,
      starterChem.nitrate,
      starterChem.ph,
      starterChem.gh,
      starterChem.kh,
      starterChem.nonHardnessTds,
      starterChem.tds,
      starterChem.temperature,
      starterChem.waterVolumePct,
      starterChem.aobColony,
      starterChem.nobColony,
      starterChem.biofilterPhAffinity,
      starterChem.biofilm,
      starterChem.algaeLevel,
      starterChem.waterClarity,
      starterChem.isCycled,
      JSON.stringify(initialTested),
      nowIso,
    ],
  );
  const tankId = tankRes.rows[0]!.id;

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

  for (const s of starterShrimp) {
    await client.query(
      `INSERT INTO shrimp (
         id, tank_id, species_id, nickname, sex, color_line, grade_score,
         eye_alleles, pattern_gene, life_stage, health, stress, food_level, status, born_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        s.id,
        tankId,
        s.speciesId,
        s.nickname,
        s.sex,
        s.colorLine,
        s.gradeScore,
        s.eyeAlleles ? [...s.eyeAlleles] : null,
        s.patternGene,
        s.lifeStage,
        s.health,
        s.stress,
        s.foodLevel,
        s.status,
        s.bornAt,
      ],
    );
  }

  await recordJournalDiscoveries(client, userId, starterShrimp);

  // Starter reagents & food
  await addInventory(client, userId, 'tool_liquid_test_kit', 15);
  await addInventory(client, userId, 'tool_gh_kh_kit', 10);
  await addInventory(client, userId, 'food_basic_pellet', 20);
}
