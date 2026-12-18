export type ShrimpGenus =
  | 'neocaridina'
  | 'caridina'
  | 'halocaridina'
  | 'whimsical';

export type SpeciesGroup =
  | 'neocaridina'
  | 'caridina_bee'
  | 'caridina_tiger'
  | 'caridina_sulawesi'
  | 'caridina_amano'
  | 'opae_ula'
  | 'whimsical';

export type GradingSystem =
  | 'neocaridina'
  | 'caridina_bee_k'
  | 'caridina_pinto'
  | 'specialty';

export type HatchlingType = 'benthic' | 'planktonic_zoea';

export type NeoColorLine =
  | 'red'
  | 'yellow'
  | 'orange'
  | 'blue'
  | 'green'
  | 'black'
  | 'wild';

export type BeeAllele = 'C' | 'TB';
export type TigerAllele = 'N' | 'T';
export type EyeAllele = 'N' | 'OE';

export type PatternGene =
  | 'solid'
  | 'striped'
  | 'mosura'
  | 'tibee'
  | 'zebra_pinto'
  | 'spotted_head'
  | 'galaxy_fishbone'
  | 'metallic_boa'
  | 'tiger';

export type ShrimpSex = 'male' | 'female';
export type LifeStage = 'shrimplet' | 'adult';
export type ShrimpStatus =
  | 'thriving'
  | 'normal'
  | 'stressed'
  | 'wrod_warning'
  | 'dead';

export interface ParameterBand {
  min: number;
  max: number;
}

export interface SpeciesParameterBands {
  ph: ParameterBand;
  gh: ParameterBand;
  kh: ParameterBand;
  tds: ParameterBand;
  temperature: ParameterBand;
  maxNitrate: number;
  specificGravity?: ParameterBand; // set for strictly brackish species (Opae Ula)
  softwaterTolerant?: boolean; // true for Neocaridina asymmetric cohabitation in acidic Caridina tanks
}

export interface SpeciesDef {
  speciesId: string;
  displayName: string;
  scientificName: string;
  genus: ShrimpGenus;
  speciesGroup: SpeciesGroup;
  gradingSystem: GradingSystem;
  hatchlingType: HatchlingType;
  clutchSize: readonly [number, number];
  colorLine: NeoColorLine;
  basePriceCents: number;
  shopPriceCents: number | null; // null if bred-only or wild
  requiresRodiUnlock?: boolean;
  assetKey: string;
  placeholderColor: string;
  accentColor?: string;
  bands: SpeciesParameterBands;
  gestationHours: number;
  maturationHours: number;
  algaeReduction: number;
  canBreedInFreshwater: boolean;
  isWhimsical: boolean;
  defaultBeeAlleles?: readonly [BeeAllele, BeeAllele];
  defaultTigerAlleles?: readonly [TigerAllele, TigerAllele];
  defaultEyeAlleles?: readonly [EyeAllele, EyeAllele];
  defaultPatternGene?: PatternGene;
  description: string;
  discoveryHint: string;
}

export type EquipmentSlot =
  | 'filter'
  | 'prefilter'
  | 'heater'
  | 'cooler'
  | 'light'
  | 'thermometer'
  | 'feeding_dish';

export type EquipmentVisualVariant = 'sponge' | 'sponge_dual' | 'hob' | 'ugf';

export interface EquipmentDef {
  itemId: string;
  displayName: string;
  slot: EquipmentSlot;
  priceCents: number;
  assetKey: string;
  placeholderColor: string;
  accentColor?: string;
  width: number;
  height: number;
  bioCapacity: number; // max AOA/AOB/NOB colony supported
  biofilmBonus: number; // bonus biofilm growth per hour
  isSeedableSponge?: boolean; // true for sponge filters that can seed/rinse
  nitrifierGrowthMult?: number; // microbial colonization multiplier (default 1.0)
  clarityRecoveryPerHour?: number; // water clarity recovery per hour
  soilDepletionMult: number; // 1.0 normal, 2.2 for compact UGF box continuous flow
  enablesHotSwap: boolean; // true for UGF box (zero-shock soil hot-swapping)
  shrimpletHazard: boolean; // true for unguarded HOB
  preventsHobHazard: boolean;
  tempDelta: number; // e.g. -2.5 for fan
  tempControl: boolean; // heater or chiller can lock targetTemp
  minTargetTemp?: number;
  maxTargetTemp?: number;
  extraEvaporationPctPerDay?: number;
  enablesLiveTemp: boolean;
  halvesSpoilage: boolean;
  enablesPlantNitrate: boolean;
  airDriven?: boolean; // true for air-lift filters that produce rising bubbles (defaults false)
  visualVariant?: EquipmentVisualVariant; // optional renderer silhouette key (catalog-driven, no itemId checks)
  description: string;
}

export type SubstrateType = 'inert' | 'alkaline' | 'active';

export interface SubstrateDef {
  substrateId: string;
  displayName: string;
  type: SubstrateType;
  priceCents: number;
  assetKey: string;
  placeholderColor: string;
  exhaustedColor: string;
  targetPh: number | null;
  leachHours: number;
  leachRatePerHour: number; // NH3 ppm/hr during leach window
  bufferLifeDays: number; // 0 for inert/alkaline
  description: string;
}

export type ConsumableCategory =
  | 'testing'
  | 'water_chem'
  | 'remineralizer'
  | 'botanical'
  | 'food'
  | 'shipping'
  | 'room_upgrade';

export type ConsumableVisualVariant = 'catappa_leaf' | 'alder_cones' | 'cholla_wood';

export interface ConsumableDef {
  itemId: string;
  displayName: string;
  category: ConsumableCategory;
  priceCents: number;
  usesPerPurchase: number;
  isPermanent: boolean;
  assetKey: string;
  placeholderColor: string;
  accentColor?: string;
  description: string;
  // Optional mechanical effects
  foodNutrition?: number;
  spoilageHours?: number | null; // null = does not spoil (e.g. Snowflake)
  wrodReduction?: number;
  biofilmBoost?: number;
  tanninPhDelta?: number;
  stressReduction?: number;
  durationDays?: number;
  isPowderFeed?: boolean; // e.g. Bacter AE: applied instantly to biofilm + food level
  visualVariant?: ConsumableVisualVariant; // optional renderer silhouette key (catalog-driven, no itemId checks)
}

export interface VesselBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  substrateY: number;
  waterlineY: number;
}

export interface VesselDef {
  vesselId: string;
  displayName: string;
  gallons: number;
  maxShrimp: number;
  maxDecor: number;
  priceCents: number;
  stabilityFactor: number; // higher = slower temp/NH3 swings
  assetKey: string;
  bounds: VesselBounds;
  description: string;
}

export type DecorLayer = 'background' | 'midground' | 'surface';
export type DecorCategory = 'plants' | 'hardscape' | 'whimsical';

export interface DecorItemDef {
  decorId: string;
  displayName: string;
  category: DecorCategory;
  layer: DecorLayer;
  assetKey: string;
  placeholderColor: string;
  width: number;
  height: number;
  nitrateAbsorption: number; // ppm/day
  biofilmBonus: number;
  algaeReductionBonus: number;
  stressReduction: number;
  isHidingSpot: boolean;
  mutationTag?: 'moss' | 'moon_pebble' | 'teacup';
  priceCents: number;
  description: string;
}

export type HatStyle =
  | 'leaf_cap'
  | 'beanie'
  | 'sun_hat'
  | 'beret'
  | 'top_hat'
  | 'wizard'
  | 'crown';

export interface HatItemDef {
  hatId: string;
  displayName: string;
  style: HatStyle;
  assetKey: string;
  placeholderColor: string;
  accentColor: string;
  width: number;
  height: number;
  priceCents: number;
  description: string;
}

export type WaterMixType =
  | 'TAP_DECHLORINATED'
  | 'RO_PURE'
  | 'RO_GH_KH'
  | 'RO_GH_ONLY'
  | 'RO_SULAWESI_75'
  | 'RO_SULAWESI_85'
  | 'BRACKISH_SALT';

export interface WaterMixProfile {
  mix: WaterMixType;
  displayName: string;
  ph: number;
  gh: number;
  kh: number;
  nonHardnessTds: number; // non-GH/KH dissolved salts (marine salts, sulfates, sodium)
  tds: number; // derived stoichiometrically from GH + KH + nonHardnessTds
  temperature: number;
  requiresRodi: boolean;
  requiredItemId: string | null; // consumable deducted on use
  requiresSulawesi85Prep?: boolean; // true for Sulawesi 8.5 (uses prepped batches)
  description: string;
}

export type TestableParam =
  | 'ammonia'
  | 'nitrite'
  | 'nitrate'
  | 'ph'
  | 'gh'
  | 'kh'
  | 'tds'
  | 'salinity';

export interface TestedReading {
  value: number;
  testedAt: string; // ISO timestamp
  overRange?: boolean; // true when a TDS pen reading exceeded its 999 ppm range
}

export type LastTestedReadings = Partial<Record<TestableParam, TestedReading>>;

export interface InstalledEquipment {
  id: string;
  slot: EquipmentSlot;
  itemId: string;
  targetTemp: number | null;
  installedAt: string;
}

export interface ActiveBotanical {
  id: string;
  itemId: string;
  addedAt: string;
  expiresAt: string;
}

export interface PlacedDecor {
  id: string;
  itemId: string;
  x: number;
  y: number;
  layer: DecorLayer;
  flipped: boolean;
}

export interface FoodPellet {
  id: string;
  foodItemId: string;
  inFeedingDish: boolean;
  x: number;
  y: number;
  bitesRemaining: number;
  spawnedAt: string;
  lastEatenByShrimpId: string | null;
}

export interface ShrimpEntity {
  id: string;
  speciesId: string;
  nickname: string | null;
  sex: ShrimpSex;
  colorLine: NeoColorLine;
  gradeScore: number; // 0..100
  beeAlleles: readonly [BeeAllele, BeeAllele] | null;
  tigerAlleles: readonly [TigerAllele, TigerAllele] | null;
  eyeAlleles: readonly [EyeAllele, EyeAllele] | null;
  patternGene: PatternGene | null;
  motherId: string | null;
  fatherId: string | null;

  lifeStage: LifeStage;
  health: number; // 0..100
  stress: number; // 0..100
  foodLevel: number; // 0..100
  status: ShrimpStatus;
  wrodWarningUntil: string | null;
  isSaddled: boolean;
  isBerried: boolean;
  berriedUntil: string | null;
  berriedFatherId?: string | null;
  acclimatingUntil: string | null;
  hatId: string | null;
  bornAt: string;
}

export interface TankChemistry {
  ammonia: number; // TAN (Total Ammonia Nitrogen) ppm 0..8
  nitrite: number; // ppm 0..8
  nitrate: number; // ppm 0..160
  ph: number; // 4.5..9.0
  gh: number; // 0..25 (or higher in brackish)
  kh: number; // 0..20
  nonHardnessTds: number; // non-GH/KH dissolved solids (incl. brackish marine salts)
  tds: number; // stoichiometrically derived from GH, KH, nonHardnessTds & NO3
  temperature: number; // Celsius 14..34
  waterVolumePct: number; // 50..100
  aobColony: number; // 0..bioCapacity (up to 200; AOA / comammox / AOB ammonia oxidizers)
  nobColony: number; // 0..bioCapacity (up to 200; NOB / comammox nitrite oxidizers)
  biofilterPhAffinity: number; // pH regime the nitrifier guild adapted to (4.5..9.0)
  biofilm: number; // 0..100
  algaeLevel: number; // 0..100
  waterClarity: number; // 0..100
  soilBuffering: number; // 0..100
  soilLeachHours: number; // >= 0
  isCycled: boolean;
  planariaLevel: number; // 0..100 (Milestone 2 reserve)
}

export interface TankState {
  id: string;
  userId: string;
  rackSlot: number;
  name: string;
  vesselId: string;
  substrateId: string;
  chemistry: TankChemistry;
  equipment: InstalledEquipment[];
  botanicals: ActiveBotanical[];
  shrimp: ShrimpEntity[];
  pellets: FoodPellet[];
  decor: PlacedDecor[];
  lastTestedReadings: LastTestedReadings;
  isPublic: boolean;
  shareSlug: string | null;
  isCullTank: boolean;
  loginGraceUntil?: string | null;
  lastSimulatedAt: string;
  createdAt: string;
}

export interface TankSummary {
  id: string;
  rackSlot: number;
  name: string;
  vesselId: string;
  substrateId: string;
  isCycled: boolean;
  shrimpCount: number;
  livingCount: number;
  hasWarning: boolean;
  warningSeverity: 'none' | 'amber' | 'red';
  warningReason: string | null;
  hasStaleTests: boolean;
  liveTemp: number | null; // non-null only if thermometer installed
  hasMatureSponge: boolean; // cycled tank with a mature, seedable sponge filter
  isCullTank: boolean;
  loginGraceUntil?: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  cashCents: number;
  reputation: number;
  hasRodiUnit: boolean;
  hasTdsPen: boolean;
  hasDripKit: boolean;
  hasRefractometer: boolean;
  sulawesi85PrepReadyAt: string | null;
  sulawesi85BatchesReady: number;
  maxRackSlots: number;
  lastRescueAt: string | null;
  inventory: Record<string, number>;
}

export interface MarketOrder {
  id: string;
  title: string;
  speciesId: string;
  minGrade: number;
  requireOe: boolean;
  quantityNeeded: number;
  payoutCents: number;
  reputationGain: number;
  expiresAt: string;
  completedAt: string | null;
}

export interface JournalEntry {
  speciesId: string;
  bestGrade: number;
  discoveredAt: string;
}
