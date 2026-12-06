import type { JarTierDef } from '../types.js';

export const JAR_CATALOG: readonly JarTierDef[] = [
  {
    jarId: 'mason_jar',
    tier: 1,
    displayName: 'Mason Starter Jar',
    maxShrimp: 6,
    maxDecorSlots: 5,
    unlockCost: 0,
    assetKey: 'jar_mason',
    placeholderColor: '#D8F3DC',
  },
  {
    jarId: 'apothecary_jar',
    tier: 2,
    displayName: 'Apothecary Bell Jar',
    maxShrimp: 12,
    maxDecorSlots: 9,
    unlockCost: 150,
    assetKey: 'jar_apothecary',
    placeholderColor: '#B7E4C7',
  },
  {
    jarId: 'nano_cube',
    tier: 3,
    displayName: 'Rimless Nano Cube',
    maxShrimp: 20,
    maxDecorSlots: 14,
    unlockCost: 400,
    assetKey: 'jar_nano_cube',
    placeholderColor: '#95D5B2',
  },
  {
    jarId: 'botanical_dome',
    tier: 4,
    displayName: 'Grand Botanical Dome',
    maxShrimp: 30,
    maxDecorSlots: 20,
    unlockCost: 900,
    assetKey: 'jar_botanical_dome',
    placeholderColor: '#74C69D',
  },
] as const;

export const JAR_BY_ID: Readonly<Record<string, JarTierDef>> = Object.fromEntries(
  JAR_CATALOG.map((jar) => [jar.jarId, jar]),
);

export function getJarTier(jarId: string): JarTierDef | undefined {
  return JAR_BY_ID[jarId];
}
