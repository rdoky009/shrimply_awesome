export const SIM_CONFIG = {
  /** Per-shrimp food & pellet constants. */
  STARTING_SHRIMP_FOOD_LEVEL: 65,
  ADULT_FOOD_DECAY_PER_HOUR: 2.5,
  SHRIMPLET_FOOD_DECAY_PER_HOUR: 3.5,
  /** Shrimp ignore pellets at >= 85; hungry shrimp (< 85) nibble up to 100. */
  SHRIMP_HUNGRY_THRESHOLD: 85,
  PELLET_INITIAL_BITES: 3,
  PELLET_FOOD_PER_BITE: 10,
  MAX_PELLETS: 24,
  PELLET_SPOIL_SECONDS: 2 * 3600,
  PELLET_SPOIL_CLARITY_PENALTY_PER_BITE: 2.0,
  PELLET_SPOIL_ALGAE_BONUS_PER_BITE: 1.5,
  /** Short live ticks (< 60s) leave fresh pellets for client visual AI; longer catch-ups auto-eat. */
  PELLET_AUTO_EAT_ELAPSED_THRESHOLD_SECONDS: 60,

  /** Base hourly environment rates (tunable in one place). */
  WATER_CLARITY_DECAY_PER_HOUR: 1.2,
  WATER_CLARITY_OVERCROWD_DECAY_PER_HOUR: 1.0,
  /** Minimum water clarity floor (murky, never completely dead/unrecoverable). */
  MIN_WATER_CLARITY: 5,

  ALGAE_GROWTH_PER_HOUR: 1.8,
  /** Maximum fractional reduction in algae growth from plants + Amano shrimp. */
  MAX_ALGAE_REDUCTION_BONUS: 0.65,
  THICK_ALGAE_THRESHOLD: 80,

  /** Sweet spots. */
  FOOD_SWEET_MIN: 40,
  ALGAE_SWEET_MIN: 10,
  ALGAE_SWEET_MAX: 35,
  ALGAE_NOTICEABLE_THRESHOLD: 50,

  /** Wellness weights (must sum to 1.0). */
  WELLNESS_WEIGHT_WATER: 0.3,
  WELLNESS_WEIGHT_FOOD: 0.25,
  WELLNESS_WEIGHT_ALGAE: 0.25,
  WELLNESS_WEIGHT_COMFORT: 0.2,

  /** Mood thresholds. */
  THRIVING_THRESHOLD: 75,
  CONTENT_THRESHOLD: 40,

  /** Comfort calculation. */
  BASE_COMFORT_SCORE: 45,
  OVERCROWD_COMFORT_PENALTY_PER_SHRIMP: 15,

  /** Economy: Molts & Pearls. */
  STARTING_PEARLS: 50,
  MAX_COLLECTIBLES: 10,
  MOLT_ROLL_INTERVAL_SECONDS: 3600, // Roll once per hour
  BASE_MOLT_CHANCE_PER_SHRIMP_PER_HOUR: 0.12,
  THRIVING_MOLT_MULTIPLIER: 1.5,
  BASE_PEARL_VALUE: 5,
  RESTORATION_BONUS_PEARLS: 15,
  ALGAE_SCRAPE_BONUS_THRESHOLD: 25,
  ALGAE_SCRAPE_BONUS_PEARLS: 5,

  /** Breeding & Shrimplets. */
  BREEDING_ROLL_INTERVAL_SECONDS: 3600, // Roll once per hour
  THRIVING_BREEDING_CHANCE_PER_HOUR: 0.08,
  CONTENT_BREEDING_CHANCE_PER_HOUR: 0.015,
  BERRIED_INCUBATION_SECONDS: 5 * 3600, // 5 hours
  SHRIMPLET_MATURITY_SECONDS: 18 * 3600, // 18 hours
  WHIMSICAL_MUTATION_CHANCE: 0.45,

  /** Player action defaults. */
  DEFAULT_WATER_REFRESH_AMOUNT: 30,
  WATER_REFRESH_COOLDOWN_SECONDS: 30,

  /** Step integration bounds. */
  FINE_STEP_SECONDS: 60, // 1-minute steps
  COARSE_STEP_SECONDS: 300, // 5-minute steps
  FINE_STEP_CUTOFF_SECONDS: 7 * 24 * 3600, // Use 1-min steps up to 7 days
  FAST_FORWARD_CUTOFF_SECONDS: 30 * 24 * 3600, // Analytical fast-forward beyond 30 days
} as const;

/** Logical water & substrate bounds inside the jar in virtual pixels. */
export const TANK_WATER_BOUNDS = {
  waterX: 76,
  waterY: 42,
  waterWidth: 168,
  substrateY: 146,
} as const;

/** Default virtual-pixel footprint when a placed decor ID is missing from the catalog. */
export const DEFAULT_DECOR_DIMENSIONS = {
  width: 16,
  height: 16,
} as const;
