import type { SubstrateDef } from '../types/index.js';

export const SUBSTRATE_CATALOG: readonly SubstrateDef[] = [
  {
    substrateId: 'sub_inert_gravel',
    displayName: 'Natural Inert Gravel / Sand',
    type: 'inert',
    priceCents: 1000,
    assetKey: 'sub_inert_gravel',
    placeholderColor: '#C9B79C',
    exhaustedColor: '#C9B79C',
    targetPh: null,
    leachHours: 0,
    leachRatePerHour: 0,
    bufferLifeDays: 0,
    description: 'Neutral inert substrate with zero effect on pH or KH. Ideal for Neocaridina, Amano & Tigers.',
  },
  {
    substrateId: 'sub_lava_sand',
    displayName: 'Crushed Lava & Aragonite',
    type: 'alkaline',
    priceCents: 1800,
    assetKey: 'sub_lava_sand',
    placeholderColor: '#D8CFC2',
    exhaustedColor: '#D8CFC2',
    targetPh: 8.1,
    leachHours: 0,
    leachRatePerHour: 0,
    bufferLifeDays: 0,
    description: 'Aragonite dissolves CaCO₃ to maintain 8–12 dKH and pH 7.8–8.2; essential for Opae Ula & Sulawesi!',
  },
  {
    substrateId: 'sub_active_stratum',
    displayName: 'Fluval-Style Active Aquasoil',
    type: 'active',
    priceCents: 3500,
    assetKey: 'sub_active_stratum',
    placeholderColor: '#3B2F2F',
    exhaustedColor: '#7A7267',
    targetPh: 6.1,
    leachHours: 4,
    leachRatePerHour: 0.04,
    bufferLifeDays: 24,
    description: 'Low-leach CEC aquasoil (fast cycle, minimal ammonia). Pulls KH→0 & pH~6.1; 24d RO buffer life.',
  },
  {
    substrateId: 'sub_active_amazonia',
    displayName: 'Pro Active Aquasoil (Amazonia)',
    type: 'active',
    priceCents: 5500,
    assetKey: 'sub_active_amazonia',
    placeholderColor: '#251E1B',
    exhaustedColor: '#6C645A',
    targetPh: 5.8,
    leachHours: 24,
    leachRatePerHour: 0.25,
    bufferLifeDays: 45,
    description: 'High-leach CEC aquasoil (cycles itself — do NOT dose liquid ammonia!). Deep 45d RO buffer life at pH ~5.8.',
  },
] as const;

export const SUBSTRATE_BY_ID: Readonly<Record<string, SubstrateDef>> = Object.fromEntries(
  SUBSTRATE_CATALOG.map((s) => [s.substrateId, s]),
);

export function getSubstrateDef(substrateId: string): SubstrateDef | undefined {
  return SUBSTRATE_BY_ID[substrateId];
}
