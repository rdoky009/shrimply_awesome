import type { VesselBounds, VesselDef } from '../types/index.js';
import { getSubstrateDef } from './substrates.js';

export const DEFAULT_VESSEL_BOUNDS: VesselBounds = {
  x: 48,
  y: 26,
  width: 224,
  height: 150,
  substrateY: 156,
  waterlineY: 42,
};

export const VESSEL_CATALOG: readonly VesselDef[] = [
  {
    vesselId: 'tank_5gal_starter',
    displayName: '5-Gal Rimless Starter',
    gallons: 5,
    maxShrimp: 15,
    maxDecor: 6,
    priceCents: 4500,
    stabilityFactor: 1.0,
    assetKey: 'vessel_tank_5gal',
    bounds: { x: 48, y: 26, width: 224, height: 150, substrateY: 156, waterlineY: 42 },
    description: 'Compact 5-gallon rimless cube. Great starter or dedicated cull tank.',
  },
  {
    vesselId: 'tank_10gal_breeder',
    displayName: '10-Gal Standard Breeder',
    gallons: 10,
    maxShrimp: 35,
    maxDecor: 10,
    priceCents: 9500,
    stabilityFactor: 1.35,
    assetKey: 'vessel_tank_10gal',
    bounds: { x: 32, y: 22, width: 256, height: 156, substrateY: 158, waterlineY: 38 },
    description: 'Classic 10-gallon breeder tank with room for serious selective culling.',
  },
  {
    vesselId: 'tank_20gal_long',
    displayName: '20-Gal Long Pro Breeder',
    gallons: 20,
    maxShrimp: 65,
    maxDecor: 14,
    priceCents: 21000,
    stabilityFactor: 1.8,
    assetKey: 'vessel_tank_20gal',
    bounds: { x: 18, y: 26, width: 284, height: 150, substrateY: 156, waterlineY: 40 },
    description: 'Wide high-stability 20-gallon long. Buffers chemistry swings and holds large colonies.',
  },
  {
    vesselId: 'tank_brackish_jar',
    displayName: '2-Gal Opae Ula Ecosphere',
    gallons: 2,
    maxShrimp: 20,
    maxDecor: 4,
    priceCents: 5500,
    stabilityFactor: 0.9,
    assetKey: 'vessel_brackish_jar',
    bounds: { x: 86, y: 24, width: 148, height: 152, substrateY: 156, waterlineY: 44 },
    description: 'Compact brackish volcano-shrimp vessel built for Opae Ula.',
  },
] as const;

export const VESSEL_BY_ID: Readonly<Record<string, VesselDef>> = Object.fromEntries(
  VESSEL_CATALOG.map((v) => [v.vesselId, v]),
);

export function getVesselDef(vesselId: string): VesselDef | undefined {
  return VESSEL_BY_ID[vesselId];
}

/** Shared commissioning price used by server validation and every client form. */
export function getTankCommissionCostCents(vesselId: string, substrateId: string): number {
  const vessel = VESSEL_BY_ID[vesselId];
  const substrate = getSubstrateDef(substrateId);
  return (vessel?.priceCents ?? 0) + (substrate?.priceCents ?? 0);
}
