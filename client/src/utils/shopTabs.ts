export const SHOP_TABS = [
  ['broodstock', 'Broodstock'],
  ['hardware', 'Hardware'],
  ['substrates', 'Substrates'],
  ['chem', 'Test & Water Chem'],
  ['food', 'Food, Botanicals & Ship'],
  ['vessels', 'Vessels'],
  ['decor', 'Plants, Decor & Hats'],
] as const;

export type ShopTab = (typeof SHOP_TABS)[number][0];
