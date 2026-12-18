import type { EquipmentDef } from '../types/index.js';

// Defaults shared by nearly every hardware item; each item only spells out what differs.
const EQUIPMENT_DEFAULTS = {
  bioCapacity: 0,
  biofilmBonus: 0,
  soilDepletionMult: 1.0,
  enablesHotSwap: false,
  shrimpletHazard: false,
  preventsHobHazard: false,
  tempDelta: 0,
  tempControl: false,
  enablesLiveTemp: false,
  halvesSpoilage: false,
  enablesPlantNitrate: false,
} satisfies Partial<EquipmentDef>;

type EquipmentInput = Omit<EquipmentDef, keyof typeof EQUIPMENT_DEFAULTS> &
  Partial<Pick<EquipmentDef, keyof typeof EQUIPMENT_DEFAULTS>>;

function defineEquipment(def: EquipmentInput): EquipmentDef {
  return { ...EQUIPMENT_DEFAULTS, ...def };
}

export const EQUIPMENT_CATALOG: readonly EquipmentDef[] = [
  defineEquipment({
    itemId: 'filter_sponge_sm',
    displayName: 'Basic Sponge Filter + Air Pump',
    slot: 'filter',
    priceCents: 1500,
    assetKey: 'equip_filter_sponge_sm',
    bioCapacity: 100,
    biofilmBonus: 0.5,
    isSeedableSponge: true,
    nitrifierGrowthMult: 1.0,
    clarityRecoveryPerHour: 0.9,
    airDriven: true,
    visualVariant: 'sponge',
    description: 'Shrimp-safe bio-filtration, steady biofilm growth, and seedable to new tanks (pH-affinity aware).',
  }),
  defineEquipment({
    itemId: 'filter_sponge_dual',
    displayName: 'Dual-Arm Pro Sponge Filter',
    slot: 'filter',
    priceCents: 3200,
    assetKey: 'equip_filter_sponge_dual',
    bioCapacity: 200,
    biofilmBonus: 1.1,
    isSeedableSponge: true,
    nitrifierGrowthMult: 1.35,
    clarityRecoveryPerHour: 0.9,
    airDriven: true,
    visualVariant: 'sponge_dual',
    description: 'Dual bio-sponges with rapid AOA/nitrifier colonization and lush biofilm.',
  }),
  defineEquipment({
    itemId: 'filter_hob',
    displayName: 'Hang-On-Back (HOB) Filter',
    slot: 'filter',
    priceCents: 4000,
    assetKey: 'equip_filter_hob',
    bioCapacity: 100,
    biofilmBonus: 0.3,
    isSeedableSponge: false,
    nitrifierGrowthMult: 1.0,
    clarityRecoveryPerHour: 1.8,
    shrimpletHazard: true,
    visualVariant: 'hob',
    description: 'Strong clarity and flow, but risks shrimplet & planktonic larva loss without an Intake Pre-Filter Sponge!',
  }),
  defineEquipment({
    itemId: 'addon_prefilter_sponge',
    displayName: 'Intake Pre-Filter Sponge',
    slot: 'prefilter',
    priceCents: 800,
    assetKey: 'equip_addon_prefilter_sponge',
    biofilmBonus: 0.25,
    preventsHobHazard: true,
    description: 'Slips over an HOB intake to eliminate shrimplet suction loss and grow biofilm.',
  }),
  defineEquipment({
    itemId: 'filter_ugf_box',
    displayName: 'Undergravel Filter (UGF) Box',
    slot: 'filter',
    priceCents: 5500,
    assetKey: 'equip_filter_ugf_box',
    bioCapacity: 160,
    biofilmBonus: 0.85,
    isSeedableSponge: false,
    nitrifierGrowthMult: 1.25,
    clarityRecoveryPerHour: 0.9,
    soilDepletionMult: 2.2,
    enablesHotSwap: true,
    airDriven: true,
    visualVariant: 'ugf',
    description: 'Pro Caridina modular box. Compact flow depletes soil 2.2× faster, but unlocks instant zero-shock Soil Hot-Swapping!',
  }),
  defineEquipment({
    itemId: 'heater_mini',
    displayName: 'Adjustable Mini Heater',
    slot: 'heater',
    priceCents: 2500,
    assetKey: 'equip_heater_mini',
    tempControl: true,
    minTargetTemp: 22,
    maxTargetTemp: 29.5,
    description: 'Holds steady warmth (22–29.5°C). Mandatory for Sulawesi; unnecessary for indoor Neo/Bee/Opae Ula.',
  }),
  defineEquipment({
    itemId: 'cooler_fan',
    displayName: 'Clip-On Cooling Fan',
    slot: 'cooler',
    priceCents: 3000,
    assetKey: 'equip_cooler_fan',
    tempDelta: -2.0,
    extraEvaporationPctPerDay: 2.5,
    description: 'Drops water temperature by ~2°C for Caridina (accelerates evaporation — top off with 0 TDS RO!).',
  }),
  defineEquipment({
    itemId: 'cooler_chiller',
    displayName: 'Nano Aquarium Chiller',
    slot: 'cooler',
    priceCents: 14000,
    assetKey: 'equip_cooler_chiller',
    tempControl: true,
    minTargetTemp: 19,
    maxTargetTemp: 23,
    description: 'Locks exact cool temperature (19–23°C) for elite Caridina with zero extra evaporation.',
  }),
  defineEquipment({
    itemId: 'light_led_basic',
    displayName: 'Clip-On LED Light',
    slot: 'light',
    priceCents: 2000,
    assetKey: 'equip_light_led_basic',
    biofilmBonus: 0.15,
    enablesPlantNitrate: true,
    description: 'Powers live plant nitrate absorption and natural biofilm/algae growth.',
  }),
  defineEquipment({
    itemId: 'thermometer_glass',
    displayName: 'Glass Tank Thermometer',
    slot: 'thermometer',
    priceCents: 800,
    assetKey: 'equip_thermometer_glass',
    enablesLiveTemp: true,
    description: 'Unlocks continuous live temperature readout on this tank.',
  }),
  defineEquipment({
    itemId: 'dish_glass_feeder',
    displayName: 'Glass Feeding Dish + Tube',
    slot: 'feeding_dish',
    priceCents: 1200,
    assetKey: 'equip_dish_glass_feeder',
    halvesSpoilage: true,
    description: 'Catches sinking pellets off the substrate, halving spoilage ammonia.',
  }),
];

export const EQUIPMENT_BY_ID: Readonly<Record<string, EquipmentDef>> = Object.fromEntries(
  EQUIPMENT_CATALOG.map((item) => [item.itemId, item]),
);

export function getEquipmentDef(itemId: string): EquipmentDef | undefined {
  return EQUIPMENT_BY_ID[itemId];
}
