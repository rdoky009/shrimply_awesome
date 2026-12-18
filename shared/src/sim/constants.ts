export const APP_NAME = 'Shrimply Awesome';

export const VIRTUAL_WIDTH = 320;
export const VIRTUAL_HEIGHT = 200;

export const SIM_STEP_SECONDS = 300; // 5-minute fixed simulation buckets
export const MAX_CATCHUP_SECONDS = 7 * 24 * 3600; // cap catch-up at 7 real days

export const OFFLINE_HEALTH_FLOOR = 20;
export const POST_LOGIN_GRACE_MINUTES = 10;
export const WROD_GRACE_HOURS = 3;
export const DRIP_ACCLIMATION_MINUTES = 15;
export const STALE_TEST_HOURS = 24;
export const EXUVIA_RECYCLE_HOURS = 48;

export const AMBIENT_ROOM_TEMP_C = 22.0;
export const EVAPORATION_PCT_PER_DAY = 4.0;

// Cycled threshold & nitrifier stall
export const CYCLED_AOB_MIN = 80;
export const CYCLED_NOB_MIN = 80;
export const CYCLED_NH3_MAX = 0.05;
export const CYCLED_NO2_MAX = 0.05;
// Brackish Opae Ula ecospheres have tiny bioloads and cycle at 80% of the filterless 20-colony cap
export const CYCLED_BRACKISH_MIN = 16;

// Market payout configuration (single source of truth for pricing, validation, and UI)
export const LFS_BUYBACK_PERCENT = 40;
export const MARKETPLACE_PAYOUT_PERCENT = 100;
export const MARKETPLACE_PACK_SIZES = [5, 10] as const;
export const NITRIFIER_STALL_THRESHOLD = 5.0; // >5 ppm TAN or NO2 stalls nitrifiers

// Sulawesi 8.5 external CO2 + aeration prep loop
export const SULAWESI_85_PREP_HOURS = 4;
export const SULAWESI_85_BATCHES_PER_PREP = 3;

// Brackish / TDS meter constants
export const BRACKISH_TDS_THRESHOLD = 1500;
export const TDS_PEN_MAX_PPM = 999;
export const SG_TDS_DIVISOR = 1_350_000;

// Emerson (1975) un-ionized NH3 toxicity thresholds (mg/L)
export const NH3_CHRONIC_THRESHOLD = 0.015;
export const NH3_ACUTE_THRESHOLD = 0.03;
export const NH3_SEVERE_THRESHOLD = 0.05;

// Osmotic shock thresholds
export const SHOCK_WATER_CHANGE_PCT = 30;
export const SHOCK_TDS_DELTA = 35;
export const SHOCK_SG_DELTA = 0.002;
export const SHOCK_PH_DELTA = 0.4;
export const SHOCK_TEMP_DELTA = 3.0;

// Starter economy & anti-soft-lock
export const STARTER_CASH_CENTS = 3500; // $35.00
export const RESCUE_CASH_THRESHOLD_CENTS = 1500; // $15.00
export const RESCUE_COOLDOWN_HOURS = 24;
export const MAX_RACK_SLOTS = 8;

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function getRackSlotLimit(maxRackSlots: number): number {
  return clamp(Math.floor(maxRackSlots), 1, MAX_RACK_SLOTS);
}
