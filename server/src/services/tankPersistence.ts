import type { PoolClient } from 'pg';
import {
  simulateElapsedTime,
  type ActiveBotanical,
  type BeeAllele,
  type EyeAllele,
  type FoodPellet,
  type InstalledEquipment,
  type LastTestedReadings,
  type NeoColorLine,
  type PatternGene,
  type PlacedDecor,
  type ShrimpEntity,
  type SimulationResult,
  type TankChemistry,
  type TankState,
  type TigerAllele,
} from '@shrimply/shared';
import { ServiceError } from '../errors.js';

export const ACTIVE_POLL_MAX_ELAPSED_SEC = 900; // >15 min away always uses offline safety cap

interface NewTankRow {
  userId: string;
  rackSlot: number;
  name: string;
  vesselId: string;
  substrateId: string;
  chemistry: TankChemistry;
  lastSimulatedAt: string;
  lastTestedReadings?: LastTestedReadings;
}

/** Inserts a freshly commissioned/starter tank row and returns its generated id. */
export async function insertTankRow(client: PoolClient, input: NewTankRow): Promise<string> {
  const c = input.chemistry;
  const res = await client.query<{ id: string }>(
    `INSERT INTO tanks (
       user_id, rack_slot, name, vessel_id, substrate_id,
       soil_buffering, soil_leach_hours,
       ammonia, nitrite, nitrate, ph, gh, kh, non_hardness_tds, tds, temperature, water_volume_pct,
       aob_colony, nob_colony, biofilter_ph_affinity, biofilm, algae_level, water_clarity, is_cycled,
       planaria_level, last_tested_json, last_simulated_at
     )
     VALUES (
       $1, $2, $3, $4, $5,
       $6, $7,
       $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
       $18, $19, $20, $21, $22, $23, $24,
       $25, $26::jsonb, $27
     )
     RETURNING id`,
    [
      input.userId,
      input.rackSlot,
      input.name,
      input.vesselId,
      input.substrateId,
      c.soilBuffering,
      c.soilLeachHours,
      c.ammonia,
      c.nitrite,
      c.nitrate,
      c.ph,
      c.gh,
      c.kh,
      c.nonHardnessTds,
      c.tds,
      c.temperature,
      c.waterVolumePct,
      c.aobColony,
      c.nobColony,
      c.biofilterPhAffinity,
      c.biofilm,
      c.algaeLevel,
      c.waterClarity,
      c.isCycled,
      c.planariaLevel,
      JSON.stringify(input.lastTestedReadings ?? {}),
      input.lastSimulatedAt,
    ],
  );
  return res.rows[0]!.id;
}

function buildInsertSql(
  table: string,
  fixedColumns: readonly string[],
  columns: readonly string[],
  rows: readonly (readonly unknown[])[],
  fixedValues: readonly unknown[],
): { sql: string; values: unknown[] } {
  const values = [...fixedValues];
  const fixedPlaceholders = fixedColumns.map((_, idx) => `$${idx + 1}`);
  const tuples = rows.map((row) => {
    const placeholders = row.map((value) => {
      values.push(value);
      return `$${values.length}`;
    });
    return `(${[...fixedPlaceholders, ...placeholders].join(', ')})`;
  });
  return {
    sql: `INSERT INTO ${table} (${[...fixedColumns, ...columns].join(', ')}) VALUES ${tuples.join(', ')}`,
    values,
  };
}

async function replaceTankRows(
  client: PoolClient,
  table: string,
  columns: readonly string[],
  tankId: string,
  rows: readonly (readonly unknown[])[],
): Promise<void> {
  await client.query(`DELETE FROM ${table} WHERE tank_id = $1`, [tankId]);
  if (rows.length === 0) return;
  const { sql, values } = buildInsertSql(table, ['tank_id'], columns, rows, [tankId]);
  await client.query(sql, values);
}

const SHRIMP_COLUMNS = [
  'id',
  'tank_id',
  'species_id',
  'nickname',
  'sex',
  'color_line',
  'grade_score',
  'bee_alleles',
  'tiger_alleles',
  'eye_alleles',
  'pattern_gene',
  'mother_id',
  'father_id',
  'life_stage',
  'health',
  'stress',
  'food_level',
  'status',
  'wrod_warning_until',
  'is_saddled',
  'is_berried',
  'berried_until',
  'berried_father_id',
  'acclimating_until',
  'hat_id',
  'born_at',
] as const;

const SHRIMP_UPSERT_SQL = `
  ON CONFLICT (id) DO UPDATE SET
    tank_id = EXCLUDED.tank_id,
    nickname = EXCLUDED.nickname,
    life_stage = EXCLUDED.life_stage,
    health = EXCLUDED.health,
    stress = EXCLUDED.stress,
    food_level = EXCLUDED.food_level,
    status = EXCLUDED.status,
    wrod_warning_until = EXCLUDED.wrod_warning_until,
    is_saddled = EXCLUDED.is_saddled,
    is_berried = EXCLUDED.is_berried,
    berried_until = EXCLUDED.berried_until,
    berried_father_id = EXCLUDED.berried_father_id,
    acclimating_until = EXCLUDED.acclimating_until,
    hat_id = EXCLUDED.hat_id`;

export async function upsertTankShrimp(
  client: PoolClient,
  tankId: string,
  shrimpList: readonly ShrimpEntity[],
): Promise<void> {
  if (shrimpList.length === 0) return;
  const rows = shrimpList.map((s) => [
    s.id,
    tankId,
    s.speciesId,
    s.nickname,
    s.sex,
    s.colorLine,
    s.gradeScore,
    s.beeAlleles ? [...s.beeAlleles] : null,
    s.tigerAlleles ? [...s.tigerAlleles] : null,
    s.eyeAlleles ? [...s.eyeAlleles] : null,
    s.patternGene,
    s.motherId,
    s.fatherId,
    s.lifeStage,
    s.health,
    s.stress,
    s.foodLevel,
    s.status,
    s.wrodWarningUntil,
    s.isSaddled,
    s.isBerried,
    s.berriedUntil,
    s.berriedFatherId ?? null,
    s.acclimatingUntil,
    s.hatId,
    s.bornAt,
  ]);
  const { sql, values } = buildInsertSql('shrimp', [], SHRIMP_COLUMNS, rows, []);
  await client.query(`${sql}${SHRIMP_UPSERT_SQL}`, values);
}

/**
 * Clears the dedicated cull-tank designation from every other tank on the user's rack
 * so at most one tank holds the Cull / Skittles Tank role.
 */
export async function clearOtherCullTanks(
  client: PoolClient,
  userId: string,
  keepTankId: string,
): Promise<void> {
  await client.query(
    `UPDATE tanks SET is_cull_tank = FALSE WHERE user_id = $1 AND id <> $2`,
    [userId, keepTankId],
  );
}

interface TankRow {
  id: string;
  user_id: string;
  rack_slot: number;
  name: string;
  vessel_id: string;
  substrate_id: string;
  soil_buffering: number;
  soil_leach_hours: number;
  ammonia: number;
  nitrite: number;
  nitrate: number;
  ph: number;
  gh: number;
  kh: number;
  non_hardness_tds: number;
  tds: number;
  temperature: number;
  water_volume_pct: number;
  aob_colony: number;
  nob_colony: number;
  biofilter_ph_affinity: number;
  biofilm: number;
  algae_level: number;
  water_clarity: number;
  is_cycled: boolean;
  planaria_level: number;
  last_tested_json: LastTestedReadings | null;
  is_public: boolean;
  share_slug: string | null;
  is_cull_tank: boolean;
  login_grace_until: Date | string | null;
  last_simulated_at: Date | string;
  created_at: Date | string;
}

export async function loadTankState(
  client: PoolClient,
  tankId: string,
  userId: string,
): Promise<TankState> {
  const tankRes = await client.query<TankRow>(
    `SELECT * FROM tanks WHERE id = $1 AND user_id = $2`,
    [tankId, userId],
  );
  const row = tankRes.rows[0];
  if (!row) {
    throw new ServiceError(404, 'Tank not found');
  }

  const [eqRes, botRes, shrimpRes, pelletRes, decorRes] = await Promise.all([
    client.query<{
      id: string;
      slot: InstalledEquipment['slot'];
      item_id: string;
      target_temp: number | null;
      installed_at: Date | string;
    }>(
      `SELECT id, slot, item_id, target_temp, installed_at FROM tank_equipment WHERE tank_id = $1`,
      [tankId],
    ),
    client.query<{
      id: string;
      item_id: string;
      added_at: Date | string;
      expires_at: Date | string;
    }>(`SELECT id, item_id, added_at, expires_at FROM tank_botanicals WHERE tank_id = $1`, [
      tankId,
    ]),
    client.query<{
      id: string;
      species_id: string;
      nickname: string | null;
      sex: 'male' | 'female';
      color_line: NeoColorLine;
      grade_score: number;
      bee_alleles: string[] | null;
      tiger_alleles: string[] | null;
      eye_alleles: string[] | null;
      pattern_gene: PatternGene | null;
      mother_id: string | null;
      father_id: string | null;
      life_stage: 'shrimplet' | 'adult';
      health: number;
      stress: number;
      food_level: number;
      status: ShrimpEntity['status'];
      wrod_warning_until: Date | string | null;
      is_saddled: boolean;
      is_berried: boolean;
      berried_until: Date | string | null;
      berried_father_id: string | null;
      acclimating_until: Date | string | null;
      hat_id: string | null;
      born_at: Date | string;
    }>(`SELECT * FROM shrimp WHERE tank_id = $1 ORDER BY born_at ASC`, [tankId]),
    client.query<{
      id: string;
      food_item_id: string;
      in_feeding_dish: boolean;
      x: number;
      y: number;
      bites_remaining: number;
      spawned_at: Date | string;
      last_eaten_by_shrimp_id: string | null;
    }>(`SELECT * FROM tank_pellets WHERE tank_id = $1 ORDER BY spawned_at ASC`, [tankId]),
    client.query<{
      id: string;
      item_id: string;
      x: number;
      y: number;
      layer: PlacedDecor['layer'];
      flipped: boolean;
    }>(`SELECT id, item_id, x, y, layer, flipped FROM placed_decor WHERE tank_id = $1`, [tankId]),
  ]);

  const equipment: InstalledEquipment[] = eqRes.rows.map((e) => ({
    id: e.id,
    slot: e.slot,
    itemId: e.item_id,
    targetTemp: e.target_temp,
    installedAt: new Date(e.installed_at).toISOString(),
  }));

  const botanicals: ActiveBotanical[] = botRes.rows.map((b) => ({
    id: b.id,
    itemId: b.item_id,
    addedAt: new Date(b.added_at).toISOString(),
    expiresAt: new Date(b.expires_at).toISOString(),
  }));

  const shrimp: ShrimpEntity[] = shrimpRes.rows.map((s) => ({
    id: s.id,
    speciesId: s.species_id,
    nickname: s.nickname,
    sex: s.sex,
    colorLine: s.color_line,
    gradeScore: s.grade_score,
    beeAlleles:
      s.bee_alleles && s.bee_alleles.length === 2
        ? ([s.bee_alleles[0] as BeeAllele, s.bee_alleles[1] as BeeAllele] as const)
        : null,
    tigerAlleles:
      s.tiger_alleles && s.tiger_alleles.length === 2
        ? ([s.tiger_alleles[0] as TigerAllele, s.tiger_alleles[1] as TigerAllele] as const)
        : null,
    eyeAlleles:
      s.eye_alleles && s.eye_alleles.length === 2
        ? ([s.eye_alleles[0] as EyeAllele, s.eye_alleles[1] as EyeAllele] as const)
        : null,
    patternGene: s.pattern_gene,
    motherId: s.mother_id,
    fatherId: s.father_id,
    lifeStage: s.life_stage,
    health: s.health,
    stress: s.stress,
    foodLevel: s.food_level,
    status: s.status,
    wrodWarningUntil: s.wrod_warning_until
      ? new Date(s.wrod_warning_until).toISOString()
      : null,
    isSaddled: s.is_saddled,
    isBerried: s.is_berried,
    berriedUntil: s.berried_until ? new Date(s.berried_until).toISOString() : null,
    berriedFatherId: s.berried_father_id ?? null,
    acclimatingUntil: s.acclimating_until
      ? new Date(s.acclimating_until).toISOString()
      : null,
    hatId: s.hat_id,
    bornAt: new Date(s.born_at).toISOString(),
  }));

  const pellets: FoodPellet[] = pelletRes.rows.map((p) => ({
    id: p.id,
    foodItemId: p.food_item_id,
    inFeedingDish: p.in_feeding_dish,
    x: p.x,
    y: p.y,
    bitesRemaining: p.bites_remaining,
    spawnedAt: new Date(p.spawned_at).toISOString(),
    lastEatenByShrimpId: p.last_eaten_by_shrimp_id,
  }));

  const decor: PlacedDecor[] = decorRes.rows.map((d) => ({
    id: d.id,
    itemId: d.item_id,
    x: d.x,
    y: d.y,
    layer: d.layer,
    flipped: d.flipped,
  }));

  return {
    id: row.id,
    userId: row.user_id,
    rackSlot: row.rack_slot,
    name: row.name,
    vesselId: row.vessel_id,
    substrateId: row.substrate_id,
    chemistry: {
      ammonia: row.ammonia,
      nitrite: row.nitrite,
      nitrate: row.nitrate,
      ph: row.ph,
      gh: row.gh,
      kh: row.kh,
      nonHardnessTds: row.non_hardness_tds ?? 20.0,
      tds: row.tds,
      temperature: row.temperature,
      waterVolumePct: row.water_volume_pct,
      aobColony: row.aob_colony,
      nobColony: row.nob_colony,
      biofilterPhAffinity: row.biofilter_ph_affinity ?? row.ph,
      biofilm: row.biofilm,
      algaeLevel: row.algae_level,
      waterClarity: row.water_clarity,
      soilBuffering: row.soil_buffering,
      soilLeachHours: row.soil_leach_hours,
      isCycled: row.is_cycled,
      planariaLevel: row.planaria_level,
    },
    equipment,
    botanicals,
    shrimp,
    pellets,
    decor,
    lastTestedReadings: row.last_tested_json ?? {},
    isPublic: row.is_public,
    shareSlug: row.share_slug,
    isCullTank: row.is_cull_tank ?? false,
    loginGraceUntil: row.login_grace_until
      ? new Date(row.login_grace_until).toISOString()
      : null,
    lastSimulatedAt: new Date(row.last_simulated_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/**
 * Loads a tank and advances its simulation to `nowIso`.
 * Uses live rules (`isOfflineCatchup: false`) only when `isActive === true` AND
 * elapsed time since last simulation is <= 15 minutes; otherwise enforces the Offline Safety Cap.
 */
export async function loadAndSimulateTank(
  client: PoolClient,
  tankId: string,
  userId: string,
  nowIso: string,
  options: { isActive: boolean },
): Promise<SimulationResult> {
  const rawState = await loadTankState(client, tankId, userId);
  const elapsedSec = (Date.parse(nowIso) - Date.parse(rawState.lastSimulatedAt)) / 1000;
  const isOfflineCatchup = !options.isActive || elapsedSec > ACTIVE_POLL_MAX_ELAPSED_SEC;
  return simulateElapsedTime(rawState, nowIso, { isOfflineCatchup });
}

export async function persistTankState(
  client: PoolClient,
  tank: TankState,
): Promise<void> {
  const c = tank.chemistry;
  await client.query(
    `UPDATE tanks
     SET name = $2,
         vessel_id = $3,
         substrate_id = $4,
         soil_buffering = $5,
         soil_leach_hours = $6,
         ammonia = $7,
         nitrite = $8,
         nitrate = $9,
         ph = $10,
         gh = $11,
         kh = $12,
         non_hardness_tds = $13,
         tds = $14,
         temperature = $15,
         water_volume_pct = $16,
         aob_colony = $17,
         nob_colony = $18,
         biofilter_ph_affinity = $19,
         biofilm = $20,
         algae_level = $21,
         water_clarity = $22,
         is_cycled = $23,
         planaria_level = $24,
         last_tested_json = $25::jsonb,
         login_grace_until = $26,
         last_simulated_at = $27,
         is_cull_tank = $28
     WHERE id = $1`,
    [
      tank.id,
      tank.name,
      tank.vesselId,
      tank.substrateId,
      c.soilBuffering,
      c.soilLeachHours,
      c.ammonia,
      c.nitrite,
      c.nitrate,
      c.ph,
      c.gh,
      c.kh,
      c.nonHardnessTds,
      c.tds,
      c.temperature,
      c.waterVolumePct,
      c.aobColony,
      c.nobColony,
      c.biofilterPhAffinity,
      c.biofilm,
      c.algaeLevel,
      c.waterClarity,
      c.isCycled,
      c.planariaLevel,
      JSON.stringify(tank.lastTestedReadings),
      tank.loginGraceUntil ?? null,
      tank.lastSimulatedAt,
      tank.isCullTank,
    ],
  );

  // Sync shrimp (upsert current + delete removed)
  const shrimpIds = tank.shrimp.map((s) => s.id);
  if (shrimpIds.length === 0) {
    await client.query(`DELETE FROM shrimp WHERE tank_id = $1`, [tank.id]);
  } else {
    await client.query(
      `DELETE FROM shrimp WHERE tank_id = $1 AND NOT (id = ANY($2::uuid[]))`,
      [tank.id, shrimpIds],
    );
    await upsertTankShrimp(client, tank.id, tank.shrimp);
  }

  await replaceTankRows(
    client,
    'tank_pellets',
    [
      'id',
      'food_item_id',
      'in_feeding_dish',
      'x',
      'y',
      'bites_remaining',
      'spawned_at',
      'last_eaten_by_shrimp_id',
    ],
    tank.id,
    tank.pellets.map((p) => [
      p.id,
      p.foodItemId,
      p.inFeedingDish,
      p.x,
      p.y,
      p.bitesRemaining,
      p.spawnedAt,
      p.lastEatenByShrimpId,
    ]),
  );

  await replaceTankRows(
    client,
    'tank_botanicals',
    ['id', 'item_id', 'added_at', 'expires_at'],
    tank.id,
    tank.botanicals.map((b) => [b.id, b.itemId, b.addedAt, b.expiresAt]),
  );

  await replaceTankRows(
    client,
    'tank_equipment',
    ['id', 'slot', 'item_id', 'target_temp', 'installed_at'],
    tank.id,
    tank.equipment.map((e) => [e.id, e.slot, e.itemId, e.targetTemp, e.installedAt]),
  );

  await replaceTankRows(
    client,
    'placed_decor',
    ['id', 'item_id', 'x', 'y', 'layer', 'flipped'],
    tank.id,
    tank.decor.map((d) => [
      d.id,
      d.itemId,
      Math.round(d.x),
      Math.round(d.y),
      d.layer,
      d.flipped,
    ]),
  );
}
