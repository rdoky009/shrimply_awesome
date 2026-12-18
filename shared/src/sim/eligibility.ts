import { getSpeciesDef } from '../catalog/index.js';
import type {
  LastTestedReadings,
  MarketOrder,
  ShrimpEntity,
  SpeciesDef,
  TestableParam,
  UserProfile,
} from '../types/index.js';
import {
  MARKETPLACE_PACK_SIZES,
  STALE_TEST_HOURS,
  TDS_PEN_MAX_PPM,
} from './constants.js';
import { hasOrangeEyes } from './genetics.js';

export function isTestReadingFresh(
  readings: LastTestedReadings,
  param: TestableParam,
  nowMs: number,
): boolean {
  const reading = readings[param];
  return reading !== undefined && Date.parse(reading.testedAt) >= nowMs - STALE_TEST_HOURS * 3_600_000;
}

export function getRequiredTestParams(isBrackish: boolean): TestableParam[] {
  return isBrackish
    ? ['ammonia', 'nitrite', 'nitrate', 'ph', 'gh', 'kh', 'salinity']
    : ['ammonia', 'nitrite', 'nitrate', 'ph', 'gh', 'kh', 'tds'];
}

export function isSnapshotTestedRecently(
  readings: LastTestedReadings,
  isBrackish: boolean,
  nowMs: number,
): boolean {
  return getRequiredTestParams(isBrackish).every((param) =>
    isTestReadingFresh(readings, param, nowMs),
  );
}

export function isSpeciesRodiLocked(
  species: Pick<SpeciesDef, 'requiresRodiUnlock'>,
  user: Pick<UserProfile, 'hasRodiUnit' | 'reputation'>,
): boolean {
  return species.requiresRodiUnlock === true && !user.hasRodiUnit && user.reputation < 100;
}

export interface MarketplacePackContext {
  lastTestedReadings: LastTestedReadings;
  isBrackish: boolean;
}

/**
 * Infers whether the marketplace context is brackish using only client-visible data
 * (selected brackish species or an over-range TDS pen reading), never untested chemistry.
 */
export function isMarketplaceBrackish(
  selected: readonly ShrimpEntity[],
  readings: LastTestedReadings,
): boolean {
  return (
    selected.some((s) => getSpeciesDef(s.speciesId)?.bands.specificGravity !== undefined) ||
    (readings.tds !== undefined && readings.tds.value > TDS_PEN_MAX_PPM)
  );
}

export function getMarketplacePackIssue(
  selected: readonly ShrimpEntity[],
  testInfo: MarketplacePackContext,
  hasShippingPack: boolean,
  nowMs: number,
): string | null {
  const packSizes: readonly number[] = MARKETPLACE_PACK_SIZES;
  if (!packSizes.includes(selected.length)) {
    return `Hobbyist Marketplace packs must be exactly ${MARKETPLACE_PACK_SIZES.join(' or ')} shrimp.`;
  }
  const firstSpecies = selected[0]?.speciesId;
  if (!firstSpecies || !selected.every((s) => s.speciesId === firstSpecies)) {
    return 'Marketplace packs must all be the same species/line.';
  }
  if (!isSnapshotTestedRecently(testInfo.lastTestedReadings, testInfo.isBrackish, nowMs)) {
    const salinityLabel = testInfo.isBrackish ? 'Salinity (SG)' : 'TDS';
    return `Marketplace buyers require Parameter Transparency: test TAN, NO2, NO3, pH, GH, KH, and ${salinityLabel} on this tank within the last 24 hours.`;
  }
  if (!hasShippingPack) {
    return 'Requires 1× Breather Bag & Insulated Box (Shipping Pack) from the Shop.';
  }
  return null;
}

export function canListMarketplacePack(
  selected: readonly ShrimpEntity[],
  testInfo: MarketplacePackContext,
  hasShippingPack: boolean,
  nowMs: number,
): boolean {
  return getMarketplacePackIssue(selected, testInfo, hasShippingPack, nowMs) === null;
}

export function getBreederOrderIssue(
  selected: readonly ShrimpEntity[],
  order: MarketOrder,
  hasShippingPack: boolean,
): string | null {
  if (selected.length !== order.quantityNeeded) {
    return `This order requires exactly ${order.quantityNeeded} shrimp.`;
  }
  for (const s of selected) {
    if (s.speciesId !== order.speciesId) {
      return `All shrimp must match species ${order.speciesId}.`;
    }
    if (s.gradeScore < order.minGrade) {
      return `All shrimp must be Grade ${order.minGrade}+.`;
    }
    if (order.requireOe && !hasOrangeEyes(s)) {
      return 'This breeder order requires recessive Orange Eyes (OE/OE).';
    }
  }
  if (!hasShippingPack) {
    return 'Requires 1× Shipping Pack from the Shop to ship Breeder Orders.';
  }
  return null;
}

export function canFulfillBreederOrder(
  selected: readonly ShrimpEntity[],
  order: MarketOrder,
  hasShippingPack: boolean,
): boolean {
  return getBreederOrderIssue(selected, order, hasShippingPack) === null;
}
