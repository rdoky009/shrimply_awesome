import { getDecorItem, getSpeciesDef } from '../catalog/index.js';
import type {
  BeeAllele,
  EyeAllele,
  LifeStage,
  NeoColorLine,
  PatternGene,
  ShrimpEntity,
  ShrimpSex,
  SpeciesGroup,
  TankState,
  TigerAllele,
} from '../types/index.js';
import { clamp, roundTo } from './constants.js';
import type { SeededRng } from './rng.js';

export interface GradeBadge {
  tier: string;
  label: string;
}

export interface GradeTierSpec extends GradeBadge {
  minScore: number;
  priceMultiplier: number;
}

const CARIDINA_BEE_TIERS: readonly GradeTierSpec[] = [
  { minScore: 92, tier: 'SSS (K14)', label: 'Mosura / Show K14', priceMultiplier: 3.2 },
  { minScore: 80, tier: 'SS (K10–12)', label: 'No-Entry / Flowerhead', priceMultiplier: 2.1 },
  { minScore: 65, tier: 'S (K8)', label: 'Hinomaru', priceMultiplier: 1.5 },
  { minScore: 50, tier: 'A (K6)', label: 'Tiger Tooth / V-Band', priceMultiplier: 1.1 },
  { minScore: 30, tier: 'B (K4)', label: '3-Band / 4-Band', priceMultiplier: 0.85 },
  { minScore: 0, tier: 'C (K0–K2)', label: 'Low Opacity', priceMultiplier: 0.6 },
];

const CARIDINA_PINTO_TIERS: readonly GradeTierSpec[] = [
  { minScore: 92, tier: 'Show Master', label: 'Full Metallic / Boa', priceMultiplier: 3.1 },
  { minScore: 80, tier: 'High Metallic', label: 'Galaxy / Heavy Sheen', priceMultiplier: 2.3 },
  { minScore: 65, tier: 'Fishbone', label: 'Spider-Legs / Dorsal', priceMultiplier: 1.75 },
  { minScore: 50, tier: 'Spotted', label: 'Spotted Head / Zebra', priceMultiplier: 1.25 },
  { minScore: 30, tier: 'Mid Pattern', label: 'Clean Pattern', priceMultiplier: 0.9 },
  { minScore: 0, tier: 'Low Pattern', label: 'Muddled / Cull', priceMultiplier: 0.65 },
];

const NEO_TIERS: readonly GradeTierSpec[] = [
  { minScore: 90, tier: 'SS', label: 'Painted / Super', priceMultiplier: 3.0 },
  { minScore: 75, tier: 'S', label: 'Fire / High-Grade', priceMultiplier: 2.0 },
  { minScore: 60, tier: 'A', label: 'High Sakura', priceMultiplier: 1.4 },
  { minScore: 40, tier: 'B', label: 'Sakura / Mid', priceMultiplier: 1.0 },
  { minScore: 20, tier: 'C', label: 'Low Cherry', priceMultiplier: 0.7 },
  { minScore: 0, tier: 'WT', label: 'Wild-Type', priceMultiplier: 0.7 },
];

function lookupTier(tiers: readonly GradeTierSpec[], score: number): GradeTierSpec {
  return tiers.find((t) => score >= t.minScore) ?? tiers[tiers.length - 1]!;
}

export function resolveGradeTier(
  speciesId: string,
  gradeScore: number,
  colorLine?: NeoColorLine,
): GradeTierSpec {
  const sp = getSpeciesDef(speciesId);
  const g = clamp(gradeScore, 0, 100);

  if (sp?.gradingSystem === 'caridina_bee_k') {
    return lookupTier(CARIDINA_BEE_TIERS, g);
  }
  if (sp?.gradingSystem === 'caridina_pinto') {
    return lookupTier(CARIDINA_PINTO_TIERS, g);
  }
  if (sp?.gradingSystem === 'specialty') {
    const priceMultiplier = 0.85 + (g / 100) * 0.9;
    if (g >= 85) return { minScore: 85, tier: 'Show', label: 'Show Specimen', priceMultiplier };
    if (g >= 55) return { minScore: 55, tier: 'Select', label: 'Select Colony', priceMultiplier };
    return { minScore: 0, tier: 'Standard', label: 'Standard', priceMultiplier };
  }

  // Neocaridina & whimsical scale
  if ((colorLine ?? sp?.colorLine) === 'wild' || g < 20) {
    return { minScore: 0, tier: 'WT', label: 'Wild-Type', priceMultiplier: 0.7 };
  }
  return lookupTier(NEO_TIERS, g);
}

export function getGradeBadge(speciesId: string, gradeScore: number): GradeBadge {
  const { tier, label } = resolveGradeTier(speciesId, gradeScore);
  return { tier, label };
}

function isNeoOrWhimsicalGroup(group?: SpeciesGroup): boolean {
  return group === 'neocaridina' || group === 'whimsical';
}

function isSoftwaterCaridinaGroup(group?: SpeciesGroup): boolean {
  return group === 'caridina_bee' || group === 'caridina_tiger';
}

export function hasOrangeEyes(shrimp: Pick<ShrimpEntity, 'eyeAlleles'>): boolean {
  return shrimp.eyeAlleles?.[0] === 'OE' && shrimp.eyeAlleles?.[1] === 'OE';
}

export function isOrangeEyeCarrier(shrimp: Pick<ShrimpEntity, 'eyeAlleles'>): boolean {
  if (!shrimp.eyeAlleles) return false;
  return (
    (shrimp.eyeAlleles[0] === 'N' && shrimp.eyeAlleles[1] === 'OE') ||
    (shrimp.eyeAlleles[0] === 'OE' && shrimp.eyeAlleles[1] === 'N')
  );
}

export function isMischlingCarrier(shrimp: Pick<ShrimpEntity, 'beeAlleles'>): boolean {
  if (!shrimp.beeAlleles) return false;
  return (
    (shrimp.beeAlleles[0] === 'C' && shrimp.beeAlleles[1] === 'TB') ||
    (shrimp.beeAlleles[0] === 'TB' && shrimp.beeAlleles[1] === 'C')
  );
}

function normalRand(rng: SeededRng, mean: number, sd: number): number {
  const u1 = Math.max(1e-7, rng.next());
  const u2 = rng.next();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * sd;
}

function sortPair<T extends string>(a: T, b: T, order: readonly T[]): readonly [T, T] {
  return order.indexOf(a) <= order.indexOf(b) ? [a, b] : [b, a];
}

const NEO_SPECIES_BY_LINE: Readonly<Record<NeoColorLine, string>> = {
  red: 'neo_red_cherry',
  yellow: 'neo_yellow_neon',
  orange: 'neo_orange_sunkist',
  blue: 'neo_blue_dream',
  green: 'neo_green_jade',
  black: 'neo_black_rose',
  wild: 'neo_wild',
};

const NEO_OE_SPECIES_BY_LINE: Partial<Record<NeoColorLine, string>> = {
  red: 'neo_oe_red_demon',
  blue: 'neo_oe_blue_dream',
  green: 'neo_oe_green_jade',
  yellow: 'neo_oe_yellow_neon',
  black: 'neo_oe_black_rose',
};

function neoSpeciesForLine(line: NeoColorLine, isOe: boolean): string {
  if (isOe && NEO_OE_SPECIES_BY_LINE[line]) {
    return NEO_OE_SPECIES_BY_LINE[line]!;
  }
  return NEO_SPECIES_BY_LINE[line];
}

export function areCompatibleMates(a: ShrimpEntity, b: ShrimpEntity): boolean {
  if (a.id === b.id) return false;
  if (a.sex === b.sex) return false;
  if (a.lifeStage !== 'adult' || b.lifeStage !== 'adult') return false;
  if (a.status === 'dead' || b.status === 'dead') return false;

  const spA = getSpeciesDef(a.speciesId);
  const spB = getSpeciesDef(b.speciesId);
  if (!spA || !spB) return false;
  if (!spA.canBreedInFreshwater || !spB.canBreedInFreshwater) return false;

  // Neocaridina interbreed across all Neo lines (including OE Neos & whimsical morphs)
  if (isNeoOrWhimsicalGroup(spA.speciesGroup) && isNeoOrWhimsicalGroup(spB.speciesGroup)) {
    return true;
  }

  // Softwater Bee & Tiger Caridina (C. logemanni / C. mariae / C. cantonensis) interbreed
  // NEVER interbreeds with Sulawesi Caridina or Amano!
  if (isSoftwaterCaridinaGroup(spA.speciesGroup) && isSoftwaterCaridinaGroup(spB.speciesGroup)) {
    return true;
  }

  // Opae Ula and Sulawesi Caridina only breed within their own species
  return spA.speciesId === spB.speciesId;
}

export function isThrivingWhimsicalTank(tank: TankState): boolean {
  const living = tank.shrimp.filter((s) => s.status !== 'dead');
  const colonyStress =
    living.length > 0
      ? living.reduce((sum, s) => sum + s.stress, 0) / living.length
      : 100;
  return colonyStress < 15 && tank.chemistry.biofilm >= 60;
}

export function isWellFedColony(tank: TankState): boolean {
  const living = tank.shrimp.filter((s) => s.status !== 'dead');
  const colonyFoodLevel =
    living.length > 0
      ? living.reduce((sum, s) => sum + s.foodLevel, 0) / living.length
      : 0;
  return colonyFoodLevel >= 70;
}

/** Roll for a whimsical morph assuming the caller already verified Neo/whimsical parents. */
function rollWhimsicalSpecies(
  tank: TankState,
  mother: ShrimpEntity,
  father: ShrimpEntity,
  rng: SeededRng,
): string | null {
  if (!isThrivingWhimsicalTank(tank)) return null;
  if (rng.next() >= 0.02) return null; // 2% rare mutation roll per hatched clutch

  const decorTags = tank.decor
    .map((d) => getDecorItem(d.itemId)?.mutationTag)
    .filter((tag): tag is NonNullable<typeof tag> => tag !== undefined);
  const mossCount = decorTags.filter((tag) => tag === 'moss').length;
  const hasMoonPebble = decorTags.includes('moon_pebble');
  const hasTeacup = decorTags.includes('teacup');

  const candidates: string[] = [];
  if (mossCount >= 3) candidates.push('whim_matcha');
  if (hasMoonPebble && (mother.colorLine === 'blue' || father.colorLine === 'blue')) {
    candidates.push('whim_starlight');
  }
  if (hasTeacup && isWellFedColony(tank)) candidates.push('whim_boba');

  return rng.pick(candidates) ?? null;
}

/**
 * Rolls once per hatched clutch (2% chance) for at most one shrimplet
 * to appear as a rare whimsical collectible when tank conditions are met.
 */
export function rollClutchWhimsicalMutation(
  tank: TankState,
  mother: ShrimpEntity,
  father: ShrimpEntity,
  rng: SeededRng,
): string | null {
  const motherGroup = getSpeciesDef(mother.speciesId)?.speciesGroup;
  const fatherGroup = getSpeciesDef(father.speciesId)?.speciesGroup;
  // Whimsical collectibles are Neocaridina variants — never hatch from Caridina/Opae clutches.
  if (!isNeoOrWhimsicalGroup(motherGroup) || !isNeoOrWhimsicalGroup(fatherGroup)) return null;
  return rollWhimsicalSpecies(tank, mother, father, rng);
}

interface ShrimpEntityInit {
  id: string;
  speciesId: string;
  sex: ShrimpSex;
  colorLine: NeoColorLine;
  gradeScore: number;
  nowIso: string;
  lifeStage: LifeStage;
  stress: number;
  foodLevel: number;
  nickname?: string | null;
  motherId?: string | null;
  fatherId?: string | null;
  beeAlleles?: readonly [BeeAllele, BeeAllele] | null;
  tigerAlleles?: readonly [TigerAllele, TigerAllele] | null;
  eyeAlleles?: readonly [EyeAllele, EyeAllele] | null;
  patternGene?: PatternGene;
}

function clonePair<T>(pair: readonly [T, T] | null | undefined): readonly [T, T] | null {
  return pair ? [pair[0], pair[1]] : null;
}

function createShrimpEntity(init: ShrimpEntityInit): ShrimpEntity {
  return {
    id: init.id,
    speciesId: init.speciesId,
    nickname: init.nickname ?? null,
    sex: init.sex,
    colorLine: init.colorLine,
    gradeScore: init.gradeScore,
    beeAlleles: clonePair(init.beeAlleles),
    tigerAlleles: clonePair(init.tigerAlleles),
    eyeAlleles: clonePair(init.eyeAlleles),
    patternGene: init.patternGene ?? 'solid',
    motherId: init.motherId ?? null,
    fatherId: init.fatherId ?? null,
    lifeStage: init.lifeStage,
    health: 100,
    stress: init.stress,
    foodLevel: init.foodLevel,
    status: 'thriving',
    wrodWarningUntil: null,
    isSaddled: false,
    isBerried: false,
    berriedUntil: null,
    berriedFatherId: null,
    acclimatingUntil: null,
    hatId: null,
    bornAt: init.nowIso,
  };
}

function createShrimplet(
  init: Omit<ShrimpEntityInit, 'lifeStage' | 'stress' | 'foodLevel'> & {
    motherId: string;
    fatherId: string;
  },
): ShrimpEntity {
  return createShrimpEntity({
    ...init,
    lifeStage: 'shrimplet',
    stress: 5,
    foodLevel: 70,
  });
}

export function breedOffspring(
  tank: TankState,
  mother: ShrimpEntity,
  father: ShrimpEntity,
  rng: SeededRng,
  newId: string,
  nowIso: string,
  forcedWhimsicalId?: string | null,
): { offspring: ShrimpEntity; isWhimsicalMutation: boolean } {
  const spM = getSpeciesDef(mother.speciesId);
  const spF = getSpeciesDef(father.speciesId);

  // Temperature-skewed sex ratio in Neocaridina (cooler -> ~60% female, warmer -> ~60% male)
  let femaleProb = 0.5;
  if (spM?.speciesGroup === 'neocaridina') {
    if (tank.chemistry.temperature <= 21.0) femaleProb = 0.6;
    else if (tank.chemistry.temperature >= 24.5) femaleProb = 0.4;
  }
  const sex: ShrimpSex = rng.next() < femaleProb ? 'female' : 'male';

  // Apply clutch-level whimsical mutation if rolled for this shrimplet (Neo/whimsical only)
  const parentsCanWhimsical =
    isNeoOrWhimsicalGroup(spM?.speciesGroup) && isNeoOrWhimsicalGroup(spF?.speciesGroup);
  const whimsicalId = parentsCanWhimsical
    ? forcedWhimsicalId !== undefined
      ? forcedWhimsicalId
      : rollWhimsicalSpecies(tank, mother, father, rng)
    : null;
  if (whimsicalId) {
    const wDef = getSpeciesDef(whimsicalId);
    return {
      isWhimsicalMutation: true,
      offspring: createShrimplet({
        id: newId,
        speciesId: whimsicalId,
        sex,
        colorLine: wDef?.colorLine ?? 'green',
        gradeScore: roundTo(clamp(rng.range(78, 96), 0, 100), 1),
        motherId: mother.id,
        fatherId: father.id,
        nowIso,
      }),
    };
  }

  // System B: Softwater & Tiger Caridina Mendelian + Pattern Genetics
  if (isSoftwaterCaridinaGroup(spM?.speciesGroup) && isSoftwaterCaridinaGroup(spF?.speciesGroup)) {
    const mBee = mother.beeAlleles ?? spM?.defaultBeeAlleles ?? ['C', 'C'];
    const fBee = father.beeAlleles ?? spF?.defaultBeeAlleles ?? ['C', 'C'];
    const childBee = sortPair<BeeAllele>(
      rng.next() < 0.5 ? mBee[0] : mBee[1],
      rng.next() < 0.5 ? fBee[0] : fBee[1],
      ['C', 'TB'],
    );

    const mTiger = mother.tigerAlleles ?? spM?.defaultTigerAlleles ?? ['N', 'N'];
    const fTiger = father.tigerAlleles ?? spF?.defaultTigerAlleles ?? ['N', 'N'];
    const childTiger = sortPair<TigerAllele>(
      rng.next() < 0.5 ? mTiger[0] : mTiger[1],
      rng.next() < 0.5 ? fTiger[0] : fTiger[1],
      ['N', 'T'],
    );

    const mEye = mother.eyeAlleles ?? spM?.defaultEyeAlleles ?? ['N', 'N'];
    const fEye = father.eyeAlleles ?? spF?.defaultEyeAlleles ?? ['N', 'N'];
    const childEye = sortPair<EyeAllele>(
      rng.next() < 0.5 ? mEye[0] : mEye[1],
      rng.next() < 0.5 ? fEye[0] : fEye[1],
      ['N', 'OE'],
    );

    const rawGrade = (mother.gradeScore + father.gradeScore) / 2 + normalRand(rng, 0, 7.5);
    const gradeScore = roundTo(clamp(rawGrade, 5, 100), 1);

    const isTB = childBee[0] === 'TB' && childBee[1] === 'TB';
    const isMischling = childBee[0] === 'C' && childBee[1] === 'TB';
    const hasTiger = childTiger[0] === 'T' || childTiger[1] === 'T';
    const isPureTiger = childTiger[0] === 'T' && childTiger[1] === 'T';
    const isChildOe = childEye[0] === 'OE' && childEye[1] === 'OE';

    let speciesId = 'car_crs';
    let colorLine: NeoColorLine = rng.next() < 0.5 ? mother.colorLine : father.colorLine;
    let patternGene: PatternGene = 'striped';

    if (isTB && hasTiger) {
      // Taitibee / Pinto / Galaxy Fishbone / Metallic Boa line!
      // Spec: Galaxy requires 72+ parent stock; Metallic Boa requires 85+ Galaxy/Pinto stock.
      const parentGradeAvg = (mother.gradeScore + father.gradeScore) / 2;
      const pintoRank = (sp?: typeof spM): number =>
        sp?.pintoLineTier === 'boa' ? 3 : sp?.pintoLineTier === 'galaxy' ? 2 : sp?.pintoLineTier === 'zebra' ? 1 : 0;
      const parentPintoRank = Math.max(pintoRank(spM), pintoRank(spF));
      const galaxyDef = getSpeciesDef('car_galaxy_pinto');
      const boaDef = getSpeciesDef('car_metallic_boa');
      const zebraDef = getSpeciesDef('car_pinto_zebra');

      if (parentPintoRank >= 2 && parentGradeAvg >= 85 && rng.next() < 0.35) {
        speciesId = 'car_metallic_boa';
        patternGene = boaDef?.defaultPatternGene ?? 'metallic_boa';
        colorLine = boaDef?.colorLine ?? 'blue';
      } else if (parentPintoRank >= 1 && parentGradeAvg >= 72 && rng.next() < 0.45) {
        speciesId = 'car_galaxy_pinto';
        patternGene = galaxyDef?.defaultPatternGene ?? 'galaxy_fishbone';
        colorLine = galaxyDef?.colorLine ?? 'black';
      } else {
        speciesId = 'car_pinto_zebra';
        patternGene = gradeScore >= 70 ? 'spotted_head' : 'zebra_pinto';
        colorLine = zebraDef?.colorLine ?? 'black';
      }
    } else if (isTB) {
      // Taiwan Bee (TB/TB)
      const pureTbSameSpecies =
        mother.speciesId === father.speciesId &&
        spM?.gradingSystem === 'caridina_bee_k' &&
        spM.defaultBeeAlleles?.[0] === 'TB' &&
        spM.defaultBeeAlleles?.[1] === 'TB';
      if (pureTbSameSpecies && spM) {
        speciesId = mother.speciesId;
        colorLine = spM.colorLine;
        patternGene = spM.defaultPatternGene ?? 'striped';
      } else {
        const tbRoll = rng.next();
        if (tbRoll < 0.34) {
          speciesId = 'car_blue_bolt';
          colorLine = 'blue';
          patternGene = 'mosura';
        } else if (tbRoll < 0.67) {
          speciesId = 'car_king_kong';
          colorLine = 'black';
          patternGene = 'striped';
        } else {
          speciesId = 'car_red_panda';
          colorLine = 'red';
          patternGene = 'striped';
        }
      }
    } else if (isPureTiger) {
      // Only homozygous OE/OE Tigers express Orange Eye Blue Tiger (OEBT);
      // heterozygous N/OE F1s from Tangerine Tiger × OEBT remain Tangerine Tiger carriers.
      if (isChildOe) {
        speciesId = 'car_oebt';
        colorLine = 'blue';
      } else {
        speciesId = 'car_tangerine_tiger';
        colorLine = 'orange';
      }
      patternGene = 'tiger';
    } else if (hasTiger) {
      // F1 Tibee (Tiger × Crystal Bee) or Mischling-carrying Tibee
      speciesId = 'car_tibee';
      colorLine = 'wild';
      patternGene = 'tibee';
    } else if (isMischling) {
      speciesId = 'car_mischling';
      patternGene = 'striped';
    } else {
      // C/C Crystal Red (PRL) or Crystal Black (PBL)
      speciesId = colorLine === 'black' ? 'car_cbs' : 'car_crs';
      patternGene = gradeScore >= 82 ? 'mosura' : 'striped';
    }

    return {
      isWhimsicalMutation: false,
      offspring: createShrimplet({
        id: newId,
        speciesId,
        sex,
        colorLine,
        gradeScore,
        beeAlleles: childBee,
        tigerAlleles: childTiger,
        eyeAlleles: childEye,
        patternGene,
        motherId: mother.id,
        fatherId: father.id,
        nowIso,
      }),
    };
  }

  // System A: Neocaridina Polygenic Grading + Wild-Type Reversion + Recessive Orange Eye
  if (isNeoOrWhimsicalGroup(spM?.speciesGroup) && isNeoOrWhimsicalGroup(spF?.speciesGroup)) {
    const mEye = mother.eyeAlleles ?? spM?.defaultEyeAlleles ?? ['N', 'N'];
    const fEye = father.eyeAlleles ?? spF?.defaultEyeAlleles ?? ['N', 'N'];
    const childEye = sortPair<EyeAllele>(
      rng.next() < 0.5 ? mEye[0] : mEye[1],
      rng.next() < 0.5 ? fEye[0] : fEye[1],
      ['N', 'OE'],
    );
    const isChildOe = childEye[0] === 'OE' && childEye[1] === 'OE';

    let colorLine: NeoColorLine;
    let gradeScore: number;

    if (mother.colorLine === father.colorLine) {
      colorLine = mother.colorLine;
      const raw = (mother.gradeScore + father.gradeScore) / 2 + normalRand(rng, 0, 8);
      gradeScore = roundTo(clamp(raw, 0, 100), 1);
    } else {
      // Cross-line mixing -> 85% Wild-Type Reversion!
      if (rng.next() < 0.85) {
        colorLine = 'wild';
        gradeScore = roundTo(rng.range(5, 20), 1);
      } else {
        colorLine = rng.next() < 0.5 ? mother.colorLine : father.colorLine;
        gradeScore = roundTo(rng.range(15, 35), 1);
      }
    }

    const speciesId = colorLine === 'wild' ? 'neo_wild' : neoSpeciesForLine(colorLine, isChildOe);

    return {
      isWhimsicalMutation: false,
      offspring: createShrimplet({
        id: newId,
        speciesId,
        sex,
        colorLine,
        gradeScore,
        eyeAlleles: childEye,
        motherId: mother.id,
        fatherId: father.id,
        nowIso,
      }),
    };
  }

  // Specialty species (Opae Ula, Sulawesi Cardinal, Sulawesi Harlequin)
  const raw = (mother.gradeScore + father.gradeScore) / 2 + normalRand(rng, 0, 7);
  return {
    isWhimsicalMutation: false,
    offspring: createShrimplet({
      id: newId,
      speciesId: mother.speciesId,
      sex,
      colorLine: mother.colorLine,
      gradeScore: roundTo(clamp(raw, 10, 100), 1),
      motherId: mother.id,
      fatherId: father.id,
      nowIso,
    }),
  };
}

export function createBroodstockShrimp(params: {
  id: string;
  speciesId: string;
  sex: ShrimpSex;
  gradeScore: number;
  nowIso: string;
  nickname?: string | null;
}): ShrimpEntity {
  const sp = getSpeciesDef(params.speciesId);
  return createShrimpEntity({
    id: params.id,
    speciesId: params.speciesId,
    nickname: params.nickname,
    sex: params.sex,
    colorLine: sp?.colorLine ?? 'red',
    gradeScore: roundTo(clamp(params.gradeScore, 0, 100), 1),
    beeAlleles: sp?.defaultBeeAlleles,
    tigerAlleles: sp?.defaultTigerAlleles,
    eyeAlleles: sp?.defaultEyeAlleles,
    patternGene: sp?.defaultPatternGene ?? 'solid',
    lifeStage: 'adult',
    stress: 8,
    foodLevel: 68,
    nowIso: params.nowIso,
  });
}
