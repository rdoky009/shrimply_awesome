export type ShrimpMood = 'thriving' | 'content' | 'sulking';
export type ShrimpLifeStage = 'shrimplet' | 'adult';
export type ShrimpCategory = 'real' | 'whimsical';
export type ShrimpTier = 'starter' | 'common' | 'uncommon' | 'rare' | 'whimsical';

export type DecorCategory = 'plants' | 'hardscape' | 'whimsical';
export type DecorLayer = 'background' | 'midground' | 'surface';
export type HatStyle = 'top_hat' | 'sun_hat' | 'beret' | 'crown' | 'wizard' | 'beanie' | 'leaf_cap';
export type ShopPurchaseKind = 'shrimp' | 'decor' | 'jar' | 'hat';

export interface ShrimpSpeciesDef {
  speciesId: string;
  displayName: string;
  category: ShrimpCategory;
  tier: ShrimpTier;
  assetKey: string;
  placeholderColor: string;
  accentColor?: string;
  width: number;
  height: number;
  /** Price in Pearls; null if not directly purchasable until unlocked or breeding-only. */
  shopPrice: number | null;
  requiredJarTier: number;
  /** Fractional reduction in algae growth rate per shrimp (e.g. 0.10 = 10%). */
  algaeReductionBonus: number;
  /** Extra wellness buffer before sulking (e.g. Opae Ula is extra resilient). */
  sulkingResilience: number;
  lore: string;
  unlockHint: string;
  discoveryBonusPearls: number;
}

export interface DecorItemDef {
  decorId: string;
  displayName: string;
  category: DecorCategory;
  layer: DecorLayer;
  assetKey: string;
  placeholderColor: string;
  width: number;
  height: number;
  comfortBonus: number;
  /** Fractional reduction in algae growth rate (e.g. 0.06 = 6%). */
  algaeReductionBonus: number;
  isHidingSpot: boolean;
  shopPrice: number;
  description: string;
}

export interface HatItemDef {
  hatId: string;
  displayName: string;
  style: HatStyle;
  assetKey: string;
  placeholderColor: string;
  accentColor?: string;
  width: number;
  height: number;
  shopPrice: number;
  description: string;
}

export interface JarTierDef {
  jarId: string;
  tier: number;
  displayName: string;
  maxShrimp: number;
  maxDecorSlots: number;
  unlockCost: number;
  assetKey: string;
  placeholderColor: string;
}

export interface ShrimpEntity {
  id: string;
  speciesId: string;
  name?: string;
  lifeStage: ShrimpLifeStage;
  /** Real-time age in seconds since hatching/creation. */
  ageSeconds: number;
  /** Individual satiation / food level [0..100]. */
  foodLevel: number;
  mood: ShrimpMood;
  isBerried: boolean;
  /** Remaining incubation time in seconds if berried; 0 otherwise. */
  berriedRemainingSeconds: number;
  /** Logical tank coordinates (virtual pixels); renderer handles drawing. */
  x: number;
  y: number;
  facing: 'left' | 'right';
  /** Optional equipped hat ID from HAT_CATALOG. */
  hatId?: string | null;
}

export interface PlacedDecor {
  id: string;
  decorId: string;
  x: number;
  y: number;
  layer: DecorLayer;
  flipped: boolean;
}

export interface TankCollectible {
  id: string;
  kind: 'molt_pearl';
  pearlValue: number;
  x: number;
  y: number;
  spawnedAt: string;
}

export interface TankPellet {
  id: string;
  x: number;
  y: number;
  bitesRemaining: number;
  spawnedAt: string;
  /** ID of the shrimp that most recently nibbled this pellet (allows only that shrimp to continue past 85 up to 100). */
  lastEatenByShrimpId?: string | null;
}

export interface TankStats {
  waterClarity: number;
  algaeLevel: number;
  comfortScore: number;
}

export interface TankState {
  id: string;
  name: string;
  jarId: string;
  stats: TankStats;
  tankWellness: number;
  tankMood: ShrimpMood;
  shrimp: ShrimpEntity[];
  placedDecor: PlacedDecor[];
  collectibles: TankCollectible[];
  pellets: TankPellet[];
  pearls: number;
  /** Tracks whether tank recently hit thick algae (>= 80) for Moss-Back unlock. */
  hadThickAlgae: boolean;
  /** Tracks whether tank was sulking, to award a cozy restoration bonus when returning to thriving. */
  wasSulking: boolean;
  /** Accumulators for deterministic periodic rolls across small/large steps. */
  moltAccumulatorSeconds: number;
  breedingAccumulatorSeconds: number;
  /** ISO-8601 UTC timestamp of last water refresh for gentle cooldown. */
  lastWaterRefreshAt: string | null;
  /** ISO-8601 UTC timestamp of last simulated tick. */
  lastSimulatedAt: string;
  /** Set of discovered speciesIds (persisted in journal). */
  discoveredSpecies: string[];
  /** First discovery ISO-8601 UTC timestamp per speciesId. */
  discoveredAt: Record<string, string>;
  /** Unplaced owned decor items in the player's inventory (decorId -> available quantity). */
  ownedDecor: Record<string, number>;
  /** Unassigned hats in the player's wardrobe (hatId -> available quantity). */
  ownedHats: Record<string, number>;
}

export type SimulationEvent =
  | { type: 'shrimp_berried'; shrimpId: string; speciesId: string }
  | { type: 'shrimplet_hatched'; shrimpId: string; speciesId: string; isWhimsical: boolean }
  | { type: 'shrimp_matured'; shrimpId: string; speciesId: string }
  | { type: 'pearl_spawned'; collectibleId: string; pearlValue: number }
  | { type: 'species_discovered'; speciesId: string; bonusPearls: number }
  | { type: 'restoration_bonus'; bonusPearls: number }
  | { type: 'algae_scrape_bonus'; bonusPearls: number };

export interface SimulationResult {
  state: TankState;
  elapsedSeconds: number;
  events: SimulationEvent[];
}

export interface SimulateElapsedTimeOptions {
  seed?: number;
  /**
   * When true (offline catch-up / time-skip), deterministically feeds hungry shrimp (< 85)
   * from edible pellets step-by-step before spoilage.
   * When false (live 1Hz ticks and live action syncs), leaves fresh pellets for visual AI `EAT_PELLET`.
   * Defaults to true.
   */
  autoEatPellets?: boolean;
}

export type TankAction =
  | { type: 'FEED'; x?: number; pelletId?: string }
  | { type: 'EAT_PELLET'; pelletId: string; shrimpId: string }
  | { type: 'REFRESH_WATER'; amount?: number }
  | { type: 'SCRAPE_ALGAE'; amount: number }
  | { type: 'COLLECT_PEARL'; collectibleId: string }
  | { type: 'EQUIP_HAT'; shrimpId: string; hatId: string | null }
  | { type: 'PLACE_DECOR'; decorId: string; x: number; y: number; placedDecorId?: string }
  | { type: 'MOVE_DECOR'; placedDecorId: string; x: number; y: number }
  | { type: 'FLIP_DECOR'; placedDecorId: string }
  | { type: 'REMOVE_DECOR'; placedDecorId: string };

export type ShopPurchaseResult =
  | { ok: true; state: TankState; events: SimulationEvent[] }
  | { ok: false; error: string };
