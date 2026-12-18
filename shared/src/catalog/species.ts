import type {
  BeeAllele,
  EyeAllele,
  GradingSystem,
  NeoColorLine,
  PatternGene,
  PintoLineTier,
  SpeciesDef,
  SpeciesParameterBands,
  SpeciesPriceTraits,
  TigerAllele,
} from '../types/index.js';

export const NEO_BANDS: SpeciesParameterBands = {
  ph: { min: 6.5, max: 7.8 },
  gh: { min: 6, max: 8 },
  kh: { min: 2, max: 5 },
  tds: { min: 150, max: 260 },
  temperature: { min: 18, max: 26 },
  maxNitrate: 20,
  softwaterTolerant: true,
};

export const CARIDINA_BEE_BANDS: SpeciesParameterBands = {
  ph: { min: 5.4, max: 6.5 },
  gh: { min: 4, max: 6 },
  kh: { min: 0, max: 1 },
  tds: { min: 100, max: 160 },
  temperature: { min: 20, max: 23 },
  maxNitrate: 10,
};

export const CARIDINA_TIGER_BANDS: SpeciesParameterBands = {
  ph: { min: 6.0, max: 7.5 },
  gh: { min: 4, max: 8 },
  kh: { min: 0, max: 4 },
  tds: { min: 120, max: 220 },
  temperature: { min: 19, max: 24 },
  maxNitrate: 10,
};

export const AMANO_BANDS: SpeciesParameterBands = {
  ph: { min: 6.5, max: 7.8 },
  gh: { min: 6, max: 10 },
  kh: { min: 2, max: 6 },
  tds: { min: 150, max: 300 },
  temperature: { min: 18, max: 26 },
  maxNitrate: 20,
  softwaterTolerant: true,
};

export const OPAE_ULA_BANDS: SpeciesParameterBands = {
  ph: { min: 7.5, max: 8.4 },
  gh: { min: 8, max: 25 },
  kh: { min: 6, max: 12 }, // requires aragonite/crushed coral; < 4 dKH risks molt failure
  tds: { min: 10800, max: 21600 }, // brackish 1.008 - 1.016 SG
  specificGravity: { min: 1.008, max: 1.016 },
  temperature: { min: 18, max: 27 },
  maxNitrate: 20,
};

export const SULAWESI_CARDINAL_BANDS: SpeciesParameterBands = {
  ph: { min: 7.4, max: 8.4 },
  gh: { min: 5, max: 8 },
  kh: { min: 2.5, max: 12 },
  // Includes aragonite-buffered 8–12 dKH water (GH 6 + KH 9.5 → ~264 TDS) per SIMULATION.md §3
  tds: { min: 130, max: 300 },
  temperature: { min: 27, max: 29 },
  maxNitrate: 5,
};

export const SULAWESI_HARLEQUIN_BANDS: SpeciesParameterBands = {
  ph: { min: 8.0, max: 8.6 },
  gh: { min: 6, max: 8 },
  kh: { min: 4.5, max: 12 },
  // Includes aragonite-buffered 8–12 dKH water (GH 6.5 + KH 9.5 → ~229 TDS) per SIMULATION.md §3
  tds: { min: 130, max: 260 },
  temperature: { min: 27.5, max: 29.5 },
  maxNitrate: 3,
};

interface BaseNeoInput {
  speciesId: string;
  displayName: string;
  colorLine: NeoColorLine;
  basePriceCents: number;
  shopPriceCents: number | null;
  assetKey: string;
  description: string;
  discoveryHint: string;
}

function baseAlreadyOrangeEye(alleles?: readonly [EyeAllele, EyeAllele]): boolean {
  return alleles?.[0] === 'OE' && alleles?.[1] === 'OE';
}

function neoPriceTraits(
  speciesId: string,
  eyeAlleles: readonly [EyeAllele, EyeAllele],
): SpeciesPriceTraits {
  return {
    orangeEyeBonusMultiplier:
      speciesId === 'neo_wild' || baseAlreadyOrangeEye(eyeAlleles) ? 1 : 6.5,
    ...(speciesId === 'neo_wild' ? { baseLineMultiplier: 0.8 } : {}),
  };
}

function neoSpecies(d: BaseNeoInput & { defaultEyeAlleles?: readonly [EyeAllele, EyeAllele] }): SpeciesDef {
  const defaultEyeAlleles = d.defaultEyeAlleles ?? ['N', 'N'];
  return {
    speciesId: d.speciesId,
    displayName: d.displayName,
    scientificName: 'Neocaridina davidi',
    genus: 'neocaridina',
    speciesGroup: 'neocaridina',
    gradingSystem: 'neocaridina',
    hatchlingType: 'benthic',
    clutchSize: [3, 6],
    colorLine: d.colorLine,
    basePriceCents: d.basePriceCents,
    shopPriceCents: d.shopPriceCents,
    assetKey: d.assetKey,
    priceTraits: neoPriceTraits(d.speciesId, defaultEyeAlleles),
    bands: NEO_BANDS,
    gestationHours: 12,
    maturationHours: 36,
    algaeReduction: 0,
    canBreedInFreshwater: true,
    isWhimsical: false,
    defaultEyeAlleles,
    description: d.description,
    discoveryHint: d.discoveryHint,
  };
}

function whimsicalSpecies(d: BaseNeoInput): SpeciesDef {
  return {
    speciesId: d.speciesId,
    displayName: d.displayName,
    scientificName: `Neocaridina davidi (var. ${d.speciesId.replace('whim_', '')})`,
    genus: 'whimsical',
    speciesGroup: 'whimsical',
    gradingSystem: 'neocaridina',
    hatchlingType: 'benthic',
    clutchSize: [3, 6],
    colorLine: d.colorLine,
    basePriceCents: d.basePriceCents,
    shopPriceCents: d.shopPriceCents,
    assetKey: d.assetKey,
    priceTraits: { orangeEyeBonusMultiplier: 1 },
    bands: NEO_BANDS,
    gestationHours: 12,
    maturationHours: 36,
    algaeReduction: 0,
    canBreedInFreshwater: true,
    isWhimsical: true,
    description: d.description,
    discoveryHint: d.discoveryHint,
  };
}

interface CaridinaBaseInput {
  speciesId: string;
  displayName: string;
  colorLine: NeoColorLine;
  basePriceCents: number;
  shopPriceCents: number | null;
  requiresRodiUnlock?: boolean;
  assetKey: string;
  description: string;
  discoveryHint: string;
}

function tigerSpecies(
  d: CaridinaBaseInput & {
    scientificName: string;
    defaultEyeAlleles: readonly [EyeAllele, EyeAllele];
  },
): SpeciesDef {
  return {
    speciesId: d.speciesId,
    displayName: d.displayName,
    scientificName: d.scientificName,
    genus: 'caridina',
    speciesGroup: 'caridina_tiger',
    gradingSystem: 'caridina_pinto',
    hatchlingType: 'benthic',
    clutchSize: [2, 5],
    colorLine: d.colorLine,
    basePriceCents: d.basePriceCents,
    shopPriceCents: d.shopPriceCents,
    ...(d.requiresRodiUnlock !== undefined ? { requiresRodiUnlock: d.requiresRodiUnlock } : {}),
    assetKey: d.assetKey,
    priceTraits: {
      orangeEyeBonusMultiplier: baseAlreadyOrangeEye(d.defaultEyeAlleles) ? 1 : 1.65,
    },
    bands: CARIDINA_TIGER_BANDS,
    gestationHours: 18,
    maturationHours: 48,
    algaeReduction: 0,
    canBreedInFreshwater: true,
    isWhimsical: false,
    defaultBeeAlleles: ['C', 'C'],
    defaultTigerAlleles: ['T', 'T'],
    defaultEyeAlleles: d.defaultEyeAlleles,
    defaultPatternGene: 'tiger',
    description: d.description,
    discoveryHint: d.discoveryHint,
  };
}

function beeSpecies(
  d: CaridinaBaseInput & {
    scientificName: string;
    gradingSystem: GradingSystem;
    defaultBeeAlleles: readonly [BeeAllele, BeeAllele];
    defaultTigerAlleles: readonly [TigerAllele, TigerAllele];
    defaultEyeAlleles: readonly [EyeAllele, EyeAllele];
    defaultPatternGene: PatternGene;
    pintoLineTier?: PintoLineTier;
    orangeEyeBonusMultiplier?: number;
    mischlingCarrierMultiplier?: number;
  },
): SpeciesDef {
  return {
    speciesId: d.speciesId,
    displayName: d.displayName,
    scientificName: d.scientificName,
    genus: 'caridina',
    speciesGroup: 'caridina_bee',
    gradingSystem: d.gradingSystem,
    hatchlingType: 'benthic',
    clutchSize: [2, 5],
    colorLine: d.colorLine,
    basePriceCents: d.basePriceCents,
    shopPriceCents: d.shopPriceCents,
    ...(d.requiresRodiUnlock !== undefined ? { requiresRodiUnlock: d.requiresRodiUnlock } : {}),
    assetKey: d.assetKey,
    priceTraits: {
      orangeEyeBonusMultiplier: baseAlreadyOrangeEye(d.defaultEyeAlleles)
        ? 1
        : (d.orangeEyeBonusMultiplier ?? 1.65),
      ...(d.mischlingCarrierMultiplier !== undefined
        ? { mischlingCarrierMultiplier: d.mischlingCarrierMultiplier }
        : {}),
    },
    ...(d.pintoLineTier !== undefined ? { pintoLineTier: d.pintoLineTier } : {}),
    bands: CARIDINA_BEE_BANDS,
    gestationHours: 18,
    maturationHours: 48,
    algaeReduction: 0,
    canBreedInFreshwater: true,
    isWhimsical: false,
    defaultBeeAlleles: d.defaultBeeAlleles,
    defaultTigerAlleles: d.defaultTigerAlleles,
    defaultEyeAlleles: d.defaultEyeAlleles,
    defaultPatternGene: d.defaultPatternGene,
    description: d.description,
    discoveryHint: d.discoveryHint,
  };
}

export const SPECIES_CATALOG: readonly SpeciesDef[] = [
  // --- A. Neocaridina davidi ---
  neoSpecies({
    speciesId: 'neo_wild',
    displayName: 'Wild-Type Neocaridina',
    colorLine: 'wild',
    basePriceCents: 100,
    shopPriceCents: null,
    assetKey: 'shrimp_neo_wild',
    description: 'Translucent brownish reversion morph produced when crossing unrelated Neo color lines.',
    discoveryHint: 'Appears when different Neocaridina color lines cross-breed.',
  }),
  neoSpecies({
    speciesId: 'neo_red_cherry',
    displayName: 'Red Cherry',
    colorLine: 'red',
    basePriceCents: 250,
    shopPriceCents: 450,
    assetKey: 'shrimp_neo_red_cherry',
    description: 'Hardy starter Neocaridina. Selective breeding elevates Cherry to Painted Fire Red.',
    discoveryHint: 'Included in your starter tank or available at the shop.',
  }),
  neoSpecies({
    speciesId: 'neo_yellow_neon',
    displayName: 'Yellow Golden Back',
    colorLine: 'yellow',
    basePriceCents: 350,
    shopPriceCents: 600,
    assetKey: 'shrimp_neo_yellow_neon',
    description: 'Bright sunlit yellow Neocaridina with a luminous dorsal racing stripe.',
    discoveryHint: 'Available in the Broodstock shop.',
  }),
  neoSpecies({
    speciesId: 'neo_orange_sunkist',
    displayName: 'Orange Sunkist',
    colorLine: 'orange',
    basePriceCents: 350,
    shopPriceCents: 600,
    assetKey: 'shrimp_neo_orange_sunkist',
    description: 'Vivid tangerine-shell Neocaridina prized for bold contrast against moss.',
    discoveryHint: 'Available in the Broodstock shop.',
  }),
  neoSpecies({
    speciesId: 'neo_blue_dream',
    displayName: 'Blue Dream',
    colorLine: 'blue',
    basePriceCents: 450,
    shopPriceCents: 800,
    assetKey: 'shrimp_neo_blue_dream',
    description: 'Deep sapphire velvet Neocaridina in high demand on the hobbyist market.',
    discoveryHint: 'Available in the Broodstock shop.',
  }),
  neoSpecies({
    speciesId: 'neo_green_jade',
    displayName: 'Green Jade',
    colorLine: 'green',
    basePriceCents: 550,
    shopPriceCents: 950,
    assetKey: 'shrimp_neo_green_jade',
    description: 'Hard-to-stabilize emerald line. Cross with OE Neos to chase rare OE Green Demons!',
    discoveryHint: 'Available in the Broodstock shop.',
  }),
  neoSpecies({
    speciesId: 'neo_black_rose',
    displayName: 'Black Rose',
    colorLine: 'black',
    basePriceCents: 550,
    shopPriceCents: 950,
    assetKey: 'shrimp_neo_black_rose',
    description: 'Glossy obsidian-black shell bred from deep chocolate lines.',
    discoveryHint: 'Available in the Broodstock shop.',
  }),
  neoSpecies({
    speciesId: 'neo_oe_red_demon',
    displayName: 'Orange Eye Red Demon',
    colorLine: 'red',
    basePriceCents: 2900,
    shopPriceCents: 4200,
    assetKey: 'shrimp_neo_oe_red_demon',
    defaultEyeAlleles: ['OE', 'OE'],
    description: 'High-margin hard-water endgame! Stabilized recessive Orange Eye crimson Neocaridina.',
    discoveryHint: 'Available in the Broodstock shop or bred from OE Neocaridina carriers.',
  }),
  neoSpecies({
    speciesId: 'neo_oe_blue_dream',
    displayName: 'Orange Eye Blue Dream',
    colorLine: 'blue',
    basePriceCents: 3000,
    shopPriceCents: 4400,
    assetKey: 'shrimp_neo_oe_blue_dream',
    defaultEyeAlleles: ['OE', 'OE'],
    description: 'Luminous orange-eyed sapphire Neocaridina. Breed with other Neo lines to transfer OE!',
    discoveryHint: 'Available in the Broodstock shop or bred from OE Neocaridina carriers.',
  }),
  neoSpecies({
    speciesId: 'neo_oe_green_jade',
    displayName: 'Orange Eye Green Demon',
    colorLine: 'green',
    basePriceCents: 3500,
    shopPriceCents: null,
    assetKey: 'shrimp_neo_oe_green_jade',
    defaultEyeAlleles: ['OE', 'OE'],
    description: 'Bred recessive Orange Eye Green Jade endgame morph. Commands $80+ at show grade.',
    discoveryHint: 'Cross Orange Eye Neocaridina into a Green Jade line and stabilize OE/OE.',
  }),
  neoSpecies({
    speciesId: 'neo_oe_yellow_neon',
    displayName: 'Orange Eye Yellow Golden Back',
    colorLine: 'yellow',
    basePriceCents: 3000,
    shopPriceCents: null,
    assetKey: 'shrimp_neo_oe_yellow_neon',
    defaultEyeAlleles: ['OE', 'OE'],
    description: 'Bred recessive Orange Eye Yellow Neon with glowing orange eyes and a bright dorsal stripe.',
    discoveryHint: 'Cross Orange Eye Neocaridina into a Yellow Golden Back line and stabilize OE/OE.',
  }),
  neoSpecies({
    speciesId: 'neo_oe_black_rose',
    displayName: 'Orange Eye Black Rose',
    colorLine: 'black',
    basePriceCents: 3500,
    shopPriceCents: null,
    assetKey: 'shrimp_neo_oe_black_rose',
    defaultEyeAlleles: ['OE', 'OE'],
    description: 'Bred recessive Orange Eye Black Rose: obsidian shell with luminous orange eyes.',
    discoveryHint: 'Cross Orange Eye Neocaridina into a Black Rose line and stabilize OE/OE.',
  }),

  // --- B. Tiger & Softwater Caridina (C. cantonensis, C. mariae, C. logemanni) ---
  tigerSpecies({
    speciesId: 'car_tangerine_tiger',
    displayName: 'Tangerine Tiger',
    scientificName: 'Caridina cantonensis',
    colorLine: 'orange',
    basePriceCents: 500,
    shopPriceCents: 800,
    requiresRodiUnlock: false,
    assetKey: 'shrimp_car_tangerine_tiger',
    defaultEyeAlleles: ['N', 'N'],
    description: 'Adaptable golden tiger Caridina that overlaps comfortably with Neocaridina without interbreeding!',
    discoveryHint: 'Available in the Broodstock shop (no RO/DI lock).',
  }),
  beeSpecies({
    speciesId: 'car_crs',
    displayName: 'Crystal Red (PRL)',
    scientificName: 'Caridina logemanni',
    gradingSystem: 'caridina_bee_k',
    colorLine: 'red',
    basePriceCents: 800,
    shopPriceCents: 1300,
    requiresRodiUnlock: true,
    assetKey: 'shrimp_car_crs',
    defaultBeeAlleles: ['C', 'C'],
    defaultTigerAlleles: ['N', 'N'],
    defaultEyeAlleles: ['N', 'N'],
    defaultPatternGene: 'striped',
    description: 'Pure Red Line (C. logemanni). Graded on the K0–K14 / C–SSS shell white opacity scale.',
    discoveryHint: 'Available in the Broodstock shop (needs RO + GH+ & Active Soil).',
  }),
  beeSpecies({
    speciesId: 'car_cbs',
    displayName: 'Crystal Black (PBL)',
    scientificName: 'Caridina logemanni',
    gradingSystem: 'caridina_bee_k',
    colorLine: 'black',
    basePriceCents: 800,
    shopPriceCents: 1300,
    requiresRodiUnlock: true,
    assetKey: 'shrimp_car_cbs',
    defaultBeeAlleles: ['C', 'C'],
    defaultTigerAlleles: ['N', 'N'],
    defaultEyeAlleles: ['N', 'N'],
    defaultPatternGene: 'striped',
    description: 'Pure Black Line (C. logemanni) with ink-black and porcelain-white K0–K14 bands.',
    discoveryHint: 'Available in the Broodstock shop.',
  }),
  beeSpecies({
    speciesId: 'car_mischling',
    displayName: 'F1 Mischling',
    scientificName: 'Caridina logemanni',
    gradingSystem: 'caridina_bee_k',
    colorLine: 'red',
    basePriceCents: 500,
    shopPriceCents: 800,
    requiresRodiUnlock: true,
    assetKey: 'shrimp_car_mischling',
    defaultBeeAlleles: ['C', 'TB'],
    defaultTigerAlleles: ['N', 'N'],
    defaultEyeAlleles: ['N', 'N'],
    defaultPatternGene: 'striped',
    mischlingCarrierMultiplier: 1.15,
    description: 'Carries one recessive Taiwan Bee allele (C/TB). Backcross to TB/TB for 50% Taiwan Bees!',
    discoveryHint: 'Buy in shop or breed Crystal Bee × Taiwan Bee.',
  }),
  beeSpecies({
    speciesId: 'car_blue_bolt',
    displayName: 'Taiwan Bee — Blue Bolt',
    scientificName: 'Caridina logemanni',
    gradingSystem: 'caridina_bee_k',
    colorLine: 'blue',
    basePriceCents: 900,
    shopPriceCents: 1500,
    requiresRodiUnlock: true,
    assetKey: 'shrimp_car_blue_bolt',
    defaultBeeAlleles: ['TB', 'TB'],
    defaultTigerAlleles: ['N', 'N'],
    defaultEyeAlleles: ['N', 'N'],
    defaultPatternGene: 'mosura',
    description: 'Glacial-blue Taiwan Bee (TB/TB). Extreme full-blue grades fetch strong mid-tier premiums.',
    discoveryHint: 'Breed Mischling × Mischling (25% TB/TB) or purchase broodstock.',
  }),
  beeSpecies({
    speciesId: 'car_king_kong',
    displayName: 'Taiwan Bee — Black King Kong',
    scientificName: 'Caridina logemanni',
    gradingSystem: 'caridina_bee_k',
    colorLine: 'black',
    basePriceCents: 1000,
    shopPriceCents: 1650,
    requiresRodiUnlock: true,
    assetKey: 'shrimp_car_king_kong',
    defaultBeeAlleles: ['TB', 'TB'],
    defaultTigerAlleles: ['N', 'N'],
    defaultEyeAlleles: ['N', 'N'],
    defaultPatternGene: 'striped',
    description: 'Jet-black enamel shell Taiwan Bee (TB/TB); key broodstock for Pinto & Boa projects.',
    discoveryHint: 'Breed Mischling × Mischling or Taiwan Bee lines.',
  }),
  beeSpecies({
    speciesId: 'car_red_panda',
    displayName: 'Taiwan Bee — Red Panda',
    scientificName: 'Caridina logemanni',
    gradingSystem: 'caridina_bee_k',
    colorLine: 'red',
    basePriceCents: 1000,
    shopPriceCents: 1650,
    requiresRodiUnlock: true,
    assetKey: 'shrimp_car_red_panda',
    defaultBeeAlleles: ['TB', 'TB'],
    defaultTigerAlleles: ['N', 'N'],
    defaultEyeAlleles: ['N', 'N'],
    defaultPatternGene: 'striped',
    description: 'Deep ruby-burgundy Taiwan Bee (TB/TB) with porcelain-white stripes.',
    discoveryHint: 'Breed Mischling × Mischling or Taiwan Bee lines.',
  }),
  tigerSpecies({
    speciesId: 'car_oebt',
    displayName: 'Orange Eye Blue Tiger (OEBT)',
    scientificName: 'Caridina mariae',
    colorLine: 'blue',
    basePriceCents: 1200,
    shopPriceCents: 1900,
    assetKey: 'shrimp_car_oebt',
    defaultEyeAlleles: ['OE', 'OE'],
    description: 'Steel-blue C. mariae with recessive orange eyes. Gateway to Tibees, Pintos & OE Boas.',
    discoveryHint: 'Available in the Broodstock shop.',
  }),
  beeSpecies({
    speciesId: 'car_tibee',
    displayName: 'Tibee F1 Hybrid',
    scientificName: 'Caridina logemanni × mariae',
    gradingSystem: 'caridina_pinto',
    colorLine: 'wild',
    basePriceCents: 600,
    shopPriceCents: null,
    assetKey: 'shrimp_car_tibee',
    defaultBeeAlleles: ['C', 'C'],
    defaultTigerAlleles: ['N', 'T'],
    defaultEyeAlleles: ['N', 'N'],
    defaultPatternGene: 'tibee',
    description: 'Muddled translucent Tiger × Crystal hybrid. Backcross to Taiwan Bees (TB/TB) to unlock Pintos!',
    discoveryHint: 'Cross any Tiger (OEBT or Tangerine Tiger) with a Crystal Bee.',
  }),
  beeSpecies({
    speciesId: 'car_pinto_zebra',
    displayName: 'Zebra / Spotted Head Pinto',
    scientificName: 'Caridina Taitibee hybrid',
    gradingSystem: 'caridina_pinto',
    colorLine: 'black',
    basePriceCents: 1100,
    shopPriceCents: null,
    assetKey: 'shrimp_car_pinto_zebra',
    defaultBeeAlleles: ['TB', 'TB'],
    defaultTigerAlleles: ['N', 'T'],
    defaultEyeAlleles: ['N', 'N'],
    defaultPatternGene: 'zebra_pinto',
    orangeEyeBonusMultiplier: 2,
    pintoLineTier: 'zebra',
    description: 'Taitibee hybrid graded on head spotting & flank bars rather than the Crystal K-scale.',
    discoveryHint: 'Backcross a Tiger or Tibee to Taiwan Bee (TB/TB).',
  }),
  beeSpecies({
    speciesId: 'car_galaxy_pinto',
    displayName: 'Galaxy Fishbone',
    scientificName: 'Caridina Taitibee hybrid',
    gradingSystem: 'caridina_pinto',
    colorLine: 'black',
    basePriceCents: 1300,
    shopPriceCents: null,
    assetKey: 'shrimp_car_galaxy_pinto',
    defaultBeeAlleles: ['TB', 'TB'],
    defaultTigerAlleles: ['N', 'T'],
    defaultEyeAlleles: ['N', 'OE'],
    defaultPatternGene: 'galaxy_fishbone',
    orangeEyeBonusMultiplier: 2,
    pintoLineTier: 'galaxy',
    description: 'Starry cheek spots, spider-legs, and dorsal fishbone stripe. Selective 85+ lines unlock Metallic Boas!',
    discoveryHint: 'Selectively breed high-grade Zebra Pintos (Grade 72+).',
  }),
  beeSpecies({
    speciesId: 'car_metallic_boa',
    displayName: 'Metallic Boa',
    scientificName: 'Caridina Taitibee hybrid',
    gradingSystem: 'caridina_pinto',
    colorLine: 'blue',
    basePriceCents: 7500,
    shopPriceCents: null,
    assetKey: 'shrimp_car_metallic_boa',
    defaultBeeAlleles: ['TB', 'TB'],
    defaultTigerAlleles: ['N', 'T'],
    defaultEyeAlleles: ['N', 'OE'],
    defaultPatternGene: 'metallic_boa',
    orangeEyeBonusMultiplier: 2,
    pintoLineTier: 'boa',
    description: 'Collector-tier $75–$220+ show Caridina with iridescent metallic carapace sheen and unbroken boa markings.',
    discoveryHint: 'Selectively breed elite Galaxy Fishbones (Grade 85+).',
  }),

  // --- C. Utility, Brackish & Sulawesi Caridina ---
  {
    speciesId: 'amano',
    displayName: 'Amano Shrimp',
    scientificName: 'Caridina multidentata',
    genus: 'caridina',
    speciesGroup: 'caridina_amano',
    gradingSystem: 'specialty',
    hatchlingType: 'planktonic_zoea',
    clutchSize: [0, 0],
    colorLine: 'wild',
    basePriceCents: 450,
    shopPriceCents: 750,
    assetKey: 'shrimp_amano',
    priceTraits: { orangeEyeBonusMultiplier: 1 },
    bands: AMANO_BANDS,
    gestationHours: 18,
    maturationHours: 48,
    algaeReduction: 0.12,
    canBreedInFreshwater: false,
    isWhimsical: false,
    description: 'Larger utility algae-grazer (-12% algae growth each). Larvae require marine water.',
    discoveryHint: 'Available in the Broodstock shop.',
  },
  {
    speciesId: 'opae_ula',
    displayName: 'Opae Ula',
    scientificName: 'Halocaridina rubra',
    genus: 'halocaridina',
    speciesGroup: 'opae_ula',
    gradingSystem: 'specialty',
    hatchlingType: 'planktonic_zoea',
    clutchSize: [1, 2],
    colorLine: 'red',
    basePriceCents: 500,
    shopPriceCents: 900,
    assetKey: 'shrimp_opae_ula',
    priceTraits: { orangeEyeBonusMultiplier: 1 },
    bands: OPAE_ULA_BANDS,
    gestationHours: 24,
    maturationHours: 96,
    algaeReduction: 0,
    canBreedInFreshwater: true,
    isWhimsical: false,
    description: 'Strictly brackish Hawaiian volcano shrimp (1.008–1.016 SG, needs Aragonite KH buffer). Hatches yolk-fed floating larvae!',
    discoveryHint: 'Set up a brackish tank with Lava & Aragonite sand + Reef/Marine Salt (1.010 SG).',
  },
  {
    speciesId: 'sulawesi_cardinal',
    displayName: 'Sulawesi Cardinal',
    scientificName: 'Caridina dennerli',
    genus: 'caridina',
    speciesGroup: 'caridina_sulawesi',
    gradingSystem: 'specialty',
    hatchlingType: 'benthic',
    clutchSize: [1, 3],
    colorLine: 'red',
    basePriceCents: 1600,
    shopPriceCents: 2400,
    requiresRodiUnlock: true,
    assetKey: 'shrimp_sulawesi_cardinal',
    priceTraits: { orangeEyeBonusMultiplier: 1 },
    bands: SULAWESI_CARDINAL_BANDS,
    gestationHours: 14,
    maturationHours: 54,
    algaeReduction: 0,
    canBreedInFreshwater: true,
    isWhimsical: false,
    description: 'Endangered Lake Matano Caridina with white dancing forelegs. Thrives on instant Sulawesi 7.5 + 28°C heater; huge Conservation Grants!',
    discoveryHint: 'Requires RO + Sulawesi 7.5 Mineral + Adjustable Heater at 28°C.',
  },
  {
    speciesId: 'sulawesi_harlequin',
    displayName: 'Sulawesi Harlequin',
    scientificName: 'Caridina woltereckae',
    genus: 'caridina',
    speciesGroup: 'caridina_sulawesi',
    gradingSystem: 'specialty',
    hatchlingType: 'benthic',
    clutchSize: [1, 3],
    colorLine: 'red',
    basePriceCents: 4500,
    shopPriceCents: 6500,
    requiresRodiUnlock: true,
    assetKey: 'shrimp_sulawesi_harlequin',
    priceTraits: { orangeEyeBonusMultiplier: 1 },
    bands: SULAWESI_HARLEQUIN_BANDS,
    gestationHours: 14,
    maturationHours: 54,
    algaeReduction: 0,
    canBreedInFreshwater: true,
    isWhimsical: false,
    description: 'Lake Towuti Endgame Boss! Requires CO₂-prepped Sulawesi 8.5 (pH 8.4, 28.5°C) and zero ammonia.',
    discoveryHint: 'Requires RO + CO₂-prepped Sulawesi 8.5 Mineral + Adjustable Heater at 28.5°C.',
  },

  // --- D. Whimsical Easter-Egg Collectibles ---
  whimsicalSpecies({
    speciesId: 'whim_matcha',
    displayName: 'Matcha Shrimp',
    colorLine: 'green',
    basePriceCents: 3500,
    shopPriceCents: null,
    assetKey: 'shrimp_whim_matcha',
    description: 'Rare whimsical pastel-green collectible with a frothy matcha sheen.',
    discoveryHint: 'Rare mutation in a thriving tank with 3+ moss decor items.',
  }),
  whimsicalSpecies({
    speciesId: 'whim_starlight',
    displayName: 'Starlight Shrimp',
    colorLine: 'blue',
    basePriceCents: 4500,
    shopPriceCents: null,
    assetKey: 'shrimp_whim_starlight',
    description: 'Rare twilight-violet collectible speckled with golden pixel stardust.',
    discoveryHint: 'Rare mutation when breeding Blue lines near a Glowing Moon Pebble.',
  }),
  whimsicalSpecies({
    speciesId: 'whim_boba',
    displayName: 'Boba Shrimp',
    colorLine: 'black',
    basePriceCents: 4000,
    shopPriceCents: null,
    assetKey: 'shrimp_whim_boba',
    description: 'Charming milk-tea collectible with dark tapioca-pearl markings.',
    discoveryHint: 'Rare mutation in a well-fed thriving tank with a Ceramic Teacup Hide.',
  }),
];

export const SPECIES_BY_ID: Readonly<Record<string, SpeciesDef>> = Object.fromEntries(
  SPECIES_CATALOG.map((s) => [s.speciesId, s]),
);

export function getSpeciesDef(speciesId: string): SpeciesDef | undefined {
  return SPECIES_BY_ID[speciesId];
}
