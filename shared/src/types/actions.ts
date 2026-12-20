import type {
  ActiveBotanical,
  DecorLayer,
  Exuvia,
  FoodPellet,
  InstalledEquipment,
  JournalEntry,
  LastTestedReadings,
  MarketOrder,
  PlacedDecor,
  ShrimpEntity,
  TankSummary,
  UserProfile,
  WaterMixType,
} from './domain.js';

export type TankAction =
  | { type: 'TEST_WATER'; kitType: 'master' | 'gh_kh' }
  | { type: 'CHECK_TDS' }
  | { type: 'CHECK_SALINITY' }
  | { type: 'PREP_SULAWESI_85' }
  | { type: 'WATER_CHANGE'; percent: number; waterMix: WaterMixType; useConditioner?: boolean }
  | { type: 'TOP_OFF'; waterMix: 'RO_PURE' | 'TAP_DECHLORINATED' }
  | { type: 'DOSE_AMMONIA' }
  | { type: 'DOSE_BACTERIA' }
  | { type: 'SEED_SPONGE'; sourceTankId: string }
  | { type: 'RINSE_SPONGE' }
  | { type: 'FEED'; foodItemId: string; x?: number; y?: number }
  | { type: 'EAT_PELLET'; pelletId: string; shrimpId: string }
  | { type: 'SCRAPE_ALGAE'; amount?: number }
  | { type: 'INSTALL_EQUIPMENT'; itemId: string; targetTemp?: number }
  | { type: 'SET_TEMP'; targetTemp: number; slot?: 'heater' | 'cooler' }
  | { type: 'ADD_BOTANICAL'; itemId: string }
  | { type: 'RESET_SUBSTRATE'; substrateId: string }
  | { type: 'HOT_SWAP_UGF'; substrateId: string }
  | { type: 'TRANSFER_SHRIMP'; shrimpId: string; targetTankId: string; useDripAcclimation: boolean }
  | { type: 'REMOVE_DEAD_SHRIMP'; shrimpId: string }
  | { type: 'RENAME_TANK'; name: string }
  | { type: 'RENAME_SHRIMP'; shrimpId: string; nickname: string }
  | { type: 'SET_CULL_TANK'; isCull: boolean }
  | { type: 'PLACE_DECOR'; itemId: string; x: number; y: number; layer?: DecorLayer }
  | { type: 'MOVE_DECOR'; placedDecorId: string; x: number; y: number }
  | { type: 'FLIP_DECOR'; placedDecorId: string }
  | { type: 'REMOVE_DECOR'; placedDecorId: string }
  | { type: 'EQUIP_HAT'; shrimpId: string; hatId: string | null };

export type SimulationEventType =
  | 'TANK_COMMISSIONED'
  | 'TANK_CYCLED'
  | 'SPONGE_SEEDED'
  | 'SPONGE_RINSED'
  | 'AMMONIA_STALL'
  | 'SULAWESI_85_PREP_STARTED'
  | 'UGF_HOT_SWAPPED'
  | 'STARTER_RESCUE'
  | 'SHRIMP_BERRIED'
  | 'SHRIMP_HATCHED'
  | 'WHIMSICAL_MUTATION'
  | 'SHRIMP_MATURED'
  | 'WROD_WARNING'
  | 'SHRIMP_DIED'
  | 'EGGS_DROPPED'
  | 'OSMOTIC_SHOCK'
  | 'SOIL_EXHAUSTED'
  | 'CULL_TANK_SET'
  | 'OFFLINE_SAFETY_CLAMPED';

export interface SimulationEvent {
  type: SimulationEventType;
  message: string;
  shrimpId?: string;
  speciesId?: string;
  /** Tank the event belongs to (stamped during catch-up/response assembly). */
  tankId?: string;
  /** ISO timestamp of when the event occurred during simulation. */
  occurredAt?: string;
}

/**
 * Client-safe tank snapshot: raw untested chemistry is NOT exposed directly,
 * except for visible physical properties (waterClarity, algaeLevel, biofilm, waterVolumePct,
 * soilBuffering, isCycled, liveTemp if thermometer installed) and lastTestedReadings.
 */
export interface TankSnapshot {
  id: string;
  rackSlot: number;
  name: string;
  vesselId: string;
  substrateId: string;
  isCycled: boolean;
  waterVolumePct: number;
  algaeLevel: number;
  waterClarity: number;
  soilBuffering: number;
  biofilm: number;
  liveTemp: number | null;
  isHeaterActive: boolean;
  hasActiveZoomies: boolean;
  lastTestedReadings: LastTestedReadings;
  equipment: InstalledEquipment[];
  botanicals: ActiveBotanical[];
  shrimp: ShrimpEntity[];
  pellets: FoodPellet[];
  exuviae: Exuvia[];
  decor: PlacedDecor[];
  isPublic: boolean;
  shareSlug: string | null;
  isCullTank: boolean;
  loginGraceUntil?: string | null;
  lastSimulatedAt: string;
}

export interface TankCatchUpMeta {
  tankId: string;
  elapsedSeconds: number;
  offlineCatchup: boolean;
  offlineClamped: boolean;
}

export interface RackResponse {
  user: UserProfile;
  tanks: TankSummary[];
  /** Full snapshots of each tank in rack order; used by rack-wide briefing derivation. */
  tankSnapshots?: TankSnapshot[];
  events?: SimulationEvent[];
  catchUp?: TankCatchUpMeta[];
}

export interface TankDetailResponse {
  user: UserProfile;
  tank: TankSnapshot;
  events: SimulationEvent[];
  catchUp?: TankCatchUpMeta[];
}

export type ShopItemType =
  | 'species'
  | 'equipment'
  | 'substrate'
  | 'consumable'
  | 'decor'
  | 'hat';

export interface BuyItemRequest {
  itemType: ShopItemType;
  itemId: string;
  tankId?: string;
  sex?: 'male' | 'female';
}

export interface CommissionTankRequest {
  name: string;
  vesselId: string;
  substrateId: string;
}

export type SalesChannel = 'LFS' | 'MARKETPLACE' | 'BREEDER_ORDER';

export interface SellRequest {
  channel: SalesChannel;
  tankId: string;
  shrimpIds: string[];
  orderId?: string;
}

export interface SellResponse {
  payoutCents: number;
  reputationGain: number;
  soldCount: number;
  user: UserProfile;
  tank: TankSnapshot;
}

export interface MarketResponse {
  orders: MarketOrder[];
  canTriggerRescue: boolean;
  shippingPacksOwned: number;
  lfsBuybackPercent: number;
  marketplacePayoutPercent: number;
  marketplacePackSizes: number[];
  events?: SimulationEvent[];
}

export interface JournalHint {
  speciesId: string;
  hint: string;
  isWhimsical: boolean;
}

export interface JournalResponse {
  entries: JournalEntry[];
  hints: JournalHint[];
}
