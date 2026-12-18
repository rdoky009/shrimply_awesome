import { getSpeciesDef } from '../catalog/index.js';
import type { MarketOrder, SalesChannel, ShrimpEntity } from '../types/index.js';
import { LFS_BUYBACK_PERCENT } from './constants.js';
import { hasOrangeEyes, isMischlingCarrier, resolveGradeTier } from './genetics.js';
import type { SeededRng } from './rng.js';

/**
 * Calculates 2025-2026 hobbyist market unit value in integer cents:
 * unitPrice = speciesBasePrice × gradeMultiplier × linePurityMultiplier × orangeEyeBonus
 */
export function calculateShrimpMarketPriceCents(shrimp: ShrimpEntity): number {
  const sp = getSpeciesDef(shrimp.speciesId);
  if (!sp) return 100;

  const gradeMultiplier = resolveGradeTier(
    shrimp.speciesId,
    shrimp.gradeScore,
    shrimp.colorLine,
  ).priceMultiplier;

  // Line purity / Mischling carrier value
  let linePurityMultiplier = 1.0;
  if (sp.speciesId === 'car_mischling' && isMischlingCarrier(shrimp)) {
    linePurityMultiplier = 1.15;
  } else if (sp.speciesId === 'neo_wild') {
    linePurityMultiplier = 0.8;
  }

  // Orange Eye recessive bonus (don't double-count species whose base price already includes OE)
  const baseAlreadyOe =
    sp.defaultEyeAlleles?.[0] === 'OE' && sp.defaultEyeAlleles?.[1] === 'OE';
  let orangeEyeBonus = 1.0;
  if (hasOrangeEyes(shrimp) && !baseAlreadyOe) {
    if (sp.speciesGroup === 'neocaridina' && sp.speciesId !== 'neo_wild') {
      // Bred OE Green Demon / OE Black Rose / OE Yellow -> $65–$90+ Neo endgame tier at SS grade!
      orangeEyeBonus = 6.5;
    } else if (
      sp.speciesId === 'car_metallic_boa' ||
      sp.speciesId === 'car_galaxy_pinto' ||
      sp.speciesId === 'car_pinto_zebra'
    ) {
      orangeEyeBonus = 2.0;
    } else if (sp.speciesGroup === 'caridina_bee' || sp.speciesGroup === 'caridina_tiger') {
      orangeEyeBonus = 1.65;
    }
  }

  return Math.max(
    100,
    Math.round(sp.basePriceCents * gradeMultiplier * linePurityMultiplier * orangeEyeBonus),
  );
}

export function calculateChannelPayoutCents(
  shrimpList: readonly ShrimpEntity[],
  channel: SalesChannel,
  order?: MarketOrder,
): { payoutCents: number; reputationGain: number } {
  if (channel === 'BREEDER_ORDER' && order) {
    return {
      payoutCents: order.payoutCents,
      reputationGain: order.reputationGain,
    };
  }

  const baseSum = shrimpList.reduce(
    (sum, s) => sum + calculateShrimpMarketPriceCents(s),
    0,
  );

  if (channel === 'LFS') {
    return {
      payoutCents: Math.max(
        shrimpList.length * 100,
        Math.round(baseSum * (LFS_BUYBACK_PERCENT / 100)),
      ),
      reputationGain: 0,
    };
  }

  // MARKETPLACE: 100% market value + small reputation gain
  return {
    payoutCents: baseSum,
    reputationGain: Math.max(2, Math.floor(shrimpList.length / 2)),
  };
}

export function generateRotatingBreederOrders(
  rng: SeededRng,
  reputation: number,
  nowMs: number,
  idFactory: () => string,
): MarketOrder[] {
  const expiresAt = new Date(nowMs + 48 * 3_600_000).toISOString();

  const pool: Array<{
    title: string;
    speciesId: string;
    minGrade: number;
    requireOe: boolean;
    quantityNeeded: number;
    minRep: number;
    bonusMult: number;
    reputationGain: number;
  }> = [
    {
      title: '5× Sakura Red Cherries (Grade 45+)',
      speciesId: 'neo_red_cherry',
      minGrade: 45,
      requireOe: false,
      quantityNeeded: 5,
      minRep: 0,
      bonusMult: 1.4,
      reputationGain: 8,
    },
    {
      title: '5× Fire Red Neocaridina (Grade 75+)',
      speciesId: 'neo_red_cherry',
      minGrade: 75,
      requireOe: false,
      quantityNeeded: 5,
      minRep: 0,
      bonusMult: 1.5,
      reputationGain: 14,
    },
    {
      title: '5× High-Grade Blue Dreams (Grade 65+)',
      speciesId: 'neo_blue_dream',
      minGrade: 65,
      requireOe: false,
      quantityNeeded: 5,
      minRep: 0,
      bonusMult: 1.45,
      reputationGain: 15,
    },
    {
      title: '4× Painted Fire Red Show Pack (Grade 90+)',
      speciesId: 'neo_red_cherry',
      minGrade: 90,
      requireOe: false,
      quantityNeeded: 4,
      minRep: 10,
      bonusMult: 1.65,
      reputationGain: 22,
    },
    {
      title: '3× Orange Eye Red Demon Breeder Pack (Grade 60+)',
      speciesId: 'neo_oe_red_demon',
      minGrade: 60,
      requireOe: true,
      quantityNeeded: 3,
      minRep: 15,
      bonusMult: 1.55,
      reputationGain: 32,
    },
    {
      title: '4× Pure Red Line CRS (K8 Hinomaru 65+)',
      speciesId: 'car_crs',
      minGrade: 65,
      requireOe: false,
      quantityNeeded: 4,
      minRep: 10,
      bonusMult: 1.55,
      reputationGain: 25,
    },
    {
      title: '3× Show Auction K14 PRL Mosura (Grade 92+)',
      speciesId: 'car_crs',
      minGrade: 92,
      requireOe: false,
      quantityNeeded: 3,
      minRep: 35,
      bonusMult: 2.2,
      reputationGain: 50,
    },
    {
      title: '3× Taiwan Bee Blue Bolts (Grade 70+)',
      speciesId: 'car_blue_bolt',
      minGrade: 70,
      requireOe: false,
      quantityNeeded: 3,
      minRep: 20,
      bonusMult: 1.6,
      reputationGain: 28,
    },
    {
      title: '3× Orange Eye Galaxy Fishbones (Grade 75+)',
      speciesId: 'car_galaxy_pinto',
      minGrade: 75,
      requireOe: true,
      quantityNeeded: 3,
      minRep: 35,
      bonusMult: 1.75,
      reputationGain: 45,
    },
    {
      title: '2× Collector Metallic Boas (Grade 80+)',
      speciesId: 'car_metallic_boa',
      minGrade: 80,
      requireOe: false,
      quantityNeeded: 2,
      minRep: 50,
      bonusMult: 1.65,
      reputationGain: 75,
    },
    {
      title: 'Lake Matano Conservation Grant: 3× Sulawesi Cardinals',
      speciesId: 'sulawesi_cardinal',
      minGrade: 50,
      requireOe: false,
      quantityNeeded: 3,
      minRep: 20,
      bonusMult: 2.4,
      reputationGain: 55,
    },
    {
      title: 'Lake Towuti Conservation Grant: 2× Sulawesi Harlequins',
      speciesId: 'sulawesi_harlequin',
      minGrade: 50,
      requireOe: false,
      quantityNeeded: 2,
      minRep: 45,
      bonusMult: 2.5,
      reputationGain: 80,
    },
  ];

  const eligible = pool.filter((o) => o.minRep <= reputation + 10);
  const chosen: MarketOrder[] = [];
  const remaining = [...eligible];

  for (let i = 0; i < 3 && remaining.length > 0; i++) {
    const idx = rng.int(0, remaining.length - 1);
    const pick = remaining.splice(idx, 1)[0];
    if (!pick) break;
    const sp = getSpeciesDef(pick.speciesId);
    const dummyShrimp: ShrimpEntity = {
      id: 'dummy',
      speciesId: pick.speciesId,
      nickname: null,
      sex: 'female',
      colorLine: sp?.colorLine ?? 'red',
      gradeScore: pick.minGrade + 5,
      beeAlleles: sp?.defaultBeeAlleles ?? null,
      tigerAlleles: sp?.defaultTigerAlleles ?? null,
      eyeAlleles: pick.requireOe ? ['OE', 'OE'] : (sp?.defaultEyeAlleles ?? null),
      patternGene: sp?.defaultPatternGene ?? 'solid',
      motherId: null,
      fatherId: null,
      lifeStage: 'adult',
      health: 100,
      stress: 5,
      foodLevel: 70,
      status: 'thriving',
      wrodWarningUntil: null,
      isSaddled: false,
      isBerried: false,
      berriedUntil: null,
      berriedFatherId: null,
      acclimatingUntil: null,
      hatId: null,
      bornAt: new Date(nowMs).toISOString(),
    };
    const unit = calculateShrimpMarketPriceCents(dummyShrimp);
    chosen.push({
      id: idFactory(),
      title: pick.title,
      speciesId: pick.speciesId,
      minGrade: pick.minGrade,
      requireOe: pick.requireOe,
      quantityNeeded: pick.quantityNeeded,
      payoutCents: Math.round(unit * pick.quantityNeeded * pick.bonusMult),
      reputationGain: pick.reputationGain,
      expiresAt,
      completedAt: null,
    });
  }

  return chosen;
}
