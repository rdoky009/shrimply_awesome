import type { HatItemDef } from '../types/index.js';

export const HAT_CATALOG: readonly HatItemDef[] = [
  {
    hatId: 'hat_leaf_sprout',
    displayName: 'Tiny Leaf Cap',
    style: 'leaf_cap',
    assetKey: 'hat_leaf_sprout',
    priceCents: 800,
    description: 'A fresh little moss-leaf cap for nature-loving shrimp.',
  },
  {
    hatId: 'hat_cozy_beanie',
    displayName: 'Cozy Knit Beanie',
    style: 'beanie',
    assetKey: 'hat_cozy_beanie',
    priceCents: 1000,
    description: 'A warm terracotta knit cap topped with a tiny pom-pom.',
  },
  {
    hatId: 'hat_straw_sunhat',
    displayName: 'Mini Sun Hat',
    style: 'sun_hat',
    assetKey: 'hat_straw_sunhat',
    priceCents: 1200,
    description: 'A woven straw sun hat with a sage ribbon.',
  },
  {
    hatId: 'hat_berry_beret',
    displayName: 'Artist Beret',
    style: 'beret',
    assetKey: 'hat_berry_beret',
    priceCents: 1400,
    description: 'A jaunty crimson beret for cultured crustaceans.',
  },
  {
    hatId: 'hat_top_hat',
    displayName: 'Dapper Top Hat',
    style: 'top_hat',
    assetKey: 'hat_top_hat',
    priceCents: 1800,
    description: 'A distinguished miniature silk top hat with a golden band.',
  },
  {
    hatId: 'hat_wizard_cap',
    displayName: 'Starry Wizard Hat',
    style: 'wizard',
    assetKey: 'hat_wizard_cap',
    priceCents: 2400,
    description: 'A pointy twilight-indigo hat stitched with a tiny golden star.',
  },
  {
    hatId: 'hat_mini_crown',
    displayName: 'Tiny Breeder Crown',
    style: 'crown',
    assetKey: 'hat_mini_crown',
    priceCents: 3500,
    description: 'Fit for your highest-grade SSS champion shrimp.',
  },
] as const;

export const HAT_BY_ID: Readonly<Record<string, HatItemDef>> = Object.fromEntries(
  HAT_CATALOG.map((hat) => [hat.hatId, hat]),
);

export function getHatItem(hatId: string): HatItemDef | undefined {
  return HAT_BY_ID[hatId];
}
