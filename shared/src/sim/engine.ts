import { getDecorItem, getHatItem, getJarTier, getShrimpSpecies } from '../catalog/index.js';
import type {
  DecorItemDef,
  DecorLayer,
  PlacedDecor,
  ShopPurchaseKind,
  ShopPurchaseResult,
  ShrimpEntity,
  ShrimpMood,
  SimulateElapsedTimeOptions,
  SimulationEvent,
  SimulationResult,
  TankAction,
  TankCollectible,
  TankPellet,
  TankState,
  TankStats,
} from '../types.js';
import { DEFAULT_DECOR_DIMENSIONS, SIM_CONFIG, TANK_WATER_BOUNDS } from './constants.js';
import { createRng, hashStringToSeed, type SeededRng } from './rng.js';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Clamps a decor item's virtual-pixel position inside the jar's valid bounds for its layer. */
export function clampDecorPosition(
  decorDef: Pick<DecorItemDef, 'width' | 'height' | 'layer'>,
  x: number,
  y: number,
): { x: number; y: number } {
  const minX = TANK_WATER_BOUNDS.waterX + 2;
  const maxX = Math.max(
    minX,
    TANK_WATER_BOUNDS.waterX + TANK_WATER_BOUNDS.waterWidth - decorDef.width - 2,
  );
  const minY =
    decorDef.layer === 'surface' ? TANK_WATER_BOUNDS.waterY - 2 : TANK_WATER_BOUNDS.waterY + 6;
  const maxY =
    decorDef.layer === 'surface'
      ? TANK_WATER_BOUNDS.waterY + 2
      : Math.max(minY, TANK_WATER_BOUNDS.substrateY - decorDef.height + 2);

  return {
    x: Math.round(clamp(x, minX, maxX)),
    y: Math.round(clamp(y, minY, maxY)),
  };
}

/** Returns the catalog footprint for a decor ID, falling back to default dimensions for unknown IDs. */
export function getDecorFootprint(
  decorId: string,
  fallbackLayer: DecorLayer = 'midground',
): Pick<DecorItemDef, 'width' | 'height' | 'layer'> {
  return getDecorItem(decorId) ?? { ...DEFAULT_DECOR_DIMENSIONS, layer: fallbackLayer };
}

/** Clamps a placed decor item's coordinates into valid jar bounds for its layer. */
export function clampPlacedDecor(placed: PlacedDecor): PlacedDecor {
  const clamped = clampDecorPosition(
    getDecorFootprint(placed.decorId, placed.layer),
    placed.x,
    placed.y,
  );
  return { ...placed, x: clamped.x, y: clamped.y };
}

/** Clamps every placed decor item in a list into valid jar bounds. */
export function clampPlacedDecorList(placedDecor: readonly PlacedDecor[]): PlacedDecor[] {
  return placedDecor.map(clampPlacedDecor);
}

/** Clamps a 5x5 molt pearl collectible onto the substrate inside the jar glass. */
export function clampCollectiblePosition(x: number, y: number): { x: number; y: number } {
  const minX = TANK_WATER_BOUNDS.waterX + 8;
  const maxX = TANK_WATER_BOUNDS.waterX + TANK_WATER_BOUNDS.waterWidth - 13;
  const minY = TANK_WATER_BOUNDS.substrateY - 5;
  const maxY = TANK_WATER_BOUNDS.substrateY + 2;
  return {
    x: Math.round(clamp(x, minX, maxX)),
    y: Math.round(clamp(y, minY, maxY)),
  };
}

/** Clamps a food pellet's virtual-pixel position inside the jar's water column. */
export function clampPelletPosition(x: number, y: number): { x: number; y: number } {
  const minX = TANK_WATER_BOUNDS.waterX + 6;
  const maxX = TANK_WATER_BOUNDS.waterX + TANK_WATER_BOUNDS.waterWidth - 6;
  const minY = TANK_WATER_BOUNDS.waterY + 1;
  const maxY = TANK_WATER_BOUNDS.substrateY - 1;
  return {
    x: Math.round(clamp(x, minX, maxX)),
    y: Math.round(clamp(y, minY, maxY)),
  };
}

export function computeComfortScore(
  placedDecor: readonly PlacedDecor[],
  shrimpCount: number,
  jarId: string,
): number {
  const jar = getJarTier(jarId);
  const maxShrimp = jar?.maxShrimp ?? 6;

  let comfort = SIM_CONFIG.BASE_COMFORT_SCORE;
  for (const placed of placedDecor) {
    const def = getDecorItem(placed.decorId);
    if (def) {
      comfort += def.comfortBonus;
    }
  }

  if (shrimpCount > maxShrimp) {
    comfort -= (shrimpCount - maxShrimp) * SIM_CONFIG.OVERCROWD_COMFORT_PENALTY_PER_SHRIMP;
  }

  return clamp(Math.round(comfort), 0, 100);
}

export function computeFoodSatisfaction(foodLevel: number): number {
  const f = clamp(
    foodLevel,
    SIM_CONFIG.MIN_SHRIMP_FOOD_LEVEL,
    SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL,
  );
  if (f >= SIM_CONFIG.FOOD_SWEET_MIN) {
    return 100;
  }
  return clamp((f / SIM_CONFIG.FOOD_SWEET_MIN) * 100, 0, 100);
}

export function computeAlgaeHealth(algaeLevel: number): number {
  const a = clamp(algaeLevel, 0, 100);
  if (a >= SIM_CONFIG.ALGAE_SWEET_MIN && a <= SIM_CONFIG.ALGAE_SWEET_MAX) {
    return 100;
  }
  if (a < SIM_CONFIG.ALGAE_SWEET_MIN) {
    // Spotless glass is still healthy (85-100), just slightly less natural biofilm
    return 85 + (a / SIM_CONFIG.ALGAE_SWEET_MIN) * 15;
  }
  if (a <= SIM_CONFIG.ALGAE_NOTICEABLE_THRESHOLD) {
    // Gentle dip between 35 and 50 (100 -> 85)
    const ratio =
      (a - SIM_CONFIG.ALGAE_SWEET_MAX) /
      (SIM_CONFIG.ALGAE_NOTICEABLE_THRESHOLD - SIM_CONFIG.ALGAE_SWEET_MAX);
    return 100 - ratio * 15;
  }
  // Falls off steeper above 50 (85 -> 0 at 100)
  const ratio =
    (a - SIM_CONFIG.ALGAE_NOTICEABLE_THRESHOLD) / (100 - SIM_CONFIG.ALGAE_NOTICEABLE_THRESHOLD);
  return clamp(85 * (1 - ratio), 0, 85);
}

export function computeShrimpWellness(stats: TankStats, foodLevel: number): number {
  const waterScore = clamp(stats.waterClarity, 0, 100);
  const foodScore = computeFoodSatisfaction(foodLevel);
  const algaeScore = computeAlgaeHealth(stats.algaeLevel);
  const comfortScore = clamp(stats.comfortScore, 0, 100);

  const weighted =
    waterScore * SIM_CONFIG.WELLNESS_WEIGHT_WATER +
    foodScore * SIM_CONFIG.WELLNESS_WEIGHT_FOOD +
    algaeScore * SIM_CONFIG.WELLNESS_WEIGHT_ALGAE +
    comfortScore * SIM_CONFIG.WELLNESS_WEIGHT_COMFORT;

  return clamp(Math.round(weighted), 0, 100);
}

export function computeTankWellness(
  stats: TankStats,
  shrimp: readonly Pick<ShrimpEntity, 'foodLevel'>[],
): number {
  if (shrimp.length === 0) {
    return computeShrimpWellness(stats, SIM_CONFIG.STARTING_SHRIMP_FOOD_LEVEL);
  }
  let total = 0;
  for (const s of shrimp) {
    total += computeShrimpWellness(stats, s.foodLevel);
  }
  return clamp(Math.round(total / shrimp.length), 0, 100);
}

export function getMoodFromWellness(wellness: number, sulkingResilience = 0): ShrimpMood {
  if (wellness >= SIM_CONFIG.THRIVING_THRESHOLD) {
    return 'thriving';
  }
  const effectiveContentThreshold = Math.max(0, SIM_CONFIG.CONTENT_THRESHOLD - sulkingResilience);
  if (wellness >= effectiveContentThreshold) {
    return 'content';
  }
  return 'sulking';
}

export function computeAlgaeReductionBonus(
  shrimp: readonly ShrimpEntity[],
  placedDecor: readonly PlacedDecor[],
): number {
  let total = 0;
  for (const s of shrimp) {
    const def = getShrimpSpecies(s.speciesId);
    if (def) {
      total += def.algaeReductionBonus;
    }
  }
  for (const d of placedDecor) {
    const def = getDecorItem(d.decorId);
    if (def) {
      total += def.algaeReductionBonus;
    }
  }
  return clamp(total, 0, SIM_CONFIG.MAX_ALGAE_REDUCTION_BONUS);
}

/**
 * Returns all whimsical speciesIds whose unlock conditions are currently met.
 */
export function getEligibleWhimsicalSpecies(state: TankState): string[] {
  const eligible: string[] = [];
  const isThriving = state.tankWellness >= SIM_CONFIG.THRIVING_THRESHOLD;
  const speciesSet = new Set(state.shrimp.map((s) => s.speciesId));
  const decorSet = new Set(state.placedDecor.map((d) => d.decorId));

  // 1. Matcha Shrimp: comfortScore >= 85 + at least 3 Moss/Plant items while Thriving
  const plantCount = state.placedDecor.filter(
    (d) => getDecorItem(d.decorId)?.category === 'plants',
  ).length;
  if (isThriving && state.stats.comfortScore >= 85 && plantCount >= 3) {
    eligible.push('matcha');
  }

  // 2. Sakura Shrimp: Red Cherry + Crystal Red + mini_torii while Thriving
  if (
    isThriving &&
    speciesSet.has('red_cherry') &&
    speciesSet.has('crystal_red') &&
    decorSet.has('mini_torii')
  ) {
    eligible.push('sakura_blossom');
  }

  // 3. Starlight Shrimp: Blue Dream + moon_pebble + waterClarity >= 90
  if (
    speciesSet.has('blue_dream') &&
    decorSet.has('moon_pebble') &&
    state.stats.waterClarity >= 90
  ) {
    eligible.push('starlight');
  }

  // 4. Boba Shrimp: all shrimp well-fed (>= 40) + teacup_hide
  if (
    state.shrimp.length > 0 &&
    state.shrimp.every((s) => s.foodLevel >= SIM_CONFIG.FOOD_SWEET_MIN) &&
    decorSet.has('teacup_hide')
  ) {
    eligible.push('boba_pearl');
  }

  // 5. Moss-Back Shrimp: restored from thick algae (>= 80) back to Thriving
  if (isThriving && state.hadThickAlgae) {
    eligible.push('moss_back');
  }

  return eligible;
}

function cloneState(state: TankState): TankState {
  return {
    ...state,
    stats: { ...state.stats },
    shrimp: state.shrimp.map((s) => ({ ...s })),
    placedDecor: state.placedDecor.map((d) => ({ ...d })),
    collectibles: state.collectibles.map((c) => ({ ...c })),
    pellets: state.pellets.map((p) => ({ ...p })),
    discoveredSpecies: [...state.discoveredSpecies],
    discoveredAt: { ...(state.discoveredAt ?? {}) },
    ownedDecor: { ...(state.ownedDecor ?? {}) },
    ownedHats: { ...(state.ownedHats ?? {}) },
  };
}

function recordDiscovery(
  state: TankState,
  speciesId: string,
  nowIso: string,
  events: SimulationEvent[],
): void {
  if (state.discoveredSpecies.includes(speciesId)) return;
  state.discoveredSpecies.push(speciesId);
  state.discoveredAt[speciesId] = nowIso;
  const def = getShrimpSpecies(speciesId);
  const bonusPearls = def?.discoveryBonusPearls ?? 10;
  state.pearls += bonusPearls;
  events.push({ type: 'species_discovered', speciesId, bonusPearls });
}

function refreshDerivedTankState(state: TankState, events: SimulationEvent[]): void {
  state.stats.comfortScore = computeComfortScore(
    state.placedDecor,
    state.shrimp.length,
    state.jarId,
  );

  for (const s of state.shrimp) {
    const def = getShrimpSpecies(s.speciesId);
    const shrimpWellness = computeShrimpWellness(state.stats, s.foodLevel);
    s.mood = getMoodFromWellness(shrimpWellness, def?.sulkingResilience ?? 0);
  }

  state.tankWellness = computeTankWellness(state.stats, state.shrimp);
  state.tankMood = getMoodFromWellness(state.tankWellness);

  if (state.stats.algaeLevel >= SIM_CONFIG.THICK_ALGAE_THRESHOLD) {
    state.hadThickAlgae = true;
  }

  if (state.tankMood === 'sulking') {
    state.wasSulking = true;
  } else if (state.tankMood === 'thriving' && state.wasSulking) {
    state.wasSulking = false;
    state.pearls += SIM_CONFIG.RESTORATION_BONUS_PEARLS;
    events.push({
      type: 'restoration_bonus',
      bonusPearls: SIM_CONFIG.RESTORATION_BONUS_PEARLS,
    });
  }
}

export function getPelletAgeSeconds(
  pellet: Pick<TankPellet, 'spawnedAt'>,
  nowMs: number,
): number {
  const spawnedMs = Date.parse(pellet.spawnedAt);
  return Number.isFinite(spawnedMs) && Number.isFinite(nowMs)
    ? Math.max(0, (nowMs - spawnedMs) / 1000)
    : 0;
}

function applyPelletBites(
  shrimp: ShrimpEntity,
  pellet: TankPellet,
  maxBites: number,
): number {
  const limit = Math.min(maxBites, pellet.bitesRemaining);
  let bitesTaken = 0;
  while (bitesTaken < limit && shrimp.foodLevel < SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL) {
    shrimp.foodLevel = clamp(
      shrimp.foodLevel + SIM_CONFIG.PELLET_FOOD_PER_BITE,
      SIM_CONFIG.MIN_SHRIMP_FOOD_LEVEL,
      SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL,
    );
    bitesTaken += 1;
  }
  if (bitesTaken > 0) {
    pellet.bitesRemaining -= bitesTaken;
    pellet.lastEatenByShrimpId = shrimp.id;
  }
  return bitesTaken;
}

function autoFeedHungryShrimpFromPellets(state: TankState, nowMs: number): void {
  for (const pellet of state.pellets) {
    const ageSec = getPelletAgeSeconds(pellet, nowMs);
    if (ageSec >= SIM_CONFIG.PELLET_SPOIL_SECONDS) continue;

    while (pellet.bitesRemaining > 0) {
      let hungriest: ShrimpEntity | null = null;
      for (const s of state.shrimp) {
        if (s.foodLevel < SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD) {
          if (!hungriest || s.foodLevel < hungriest.foodLevel) {
            hungriest = s;
          }
        }
      }
      if (!hungriest) break;

      const taken = applyPelletBites(hungriest, pellet, pellet.bitesRemaining);
      if (taken === 0) break;
    }
  }
  state.pellets = state.pellets.filter((p) => p.bitesRemaining > 0);
}

function spoilExpiredPellets(state: TankState, nowMs: number): void {
  const remainingPellets: TankPellet[] = [];
  for (const pellet of state.pellets) {
    const ageSec = getPelletAgeSeconds(pellet, nowMs);
    if (ageSec >= SIM_CONFIG.PELLET_SPOIL_SECONDS) {
      state.stats.waterClarity = clamp(
        state.stats.waterClarity -
          pellet.bitesRemaining * SIM_CONFIG.PELLET_SPOIL_CLARITY_PENALTY_PER_BITE,
        SIM_CONFIG.MIN_WATER_CLARITY,
        100,
      );
      state.stats.algaeLevel = clamp(
        state.stats.algaeLevel +
          pellet.bitesRemaining * SIM_CONFIG.PELLET_SPOIL_ALGAE_BONUS_PER_BITE,
        0,
        100,
      );
    } else {
      remainingPellets.push(pellet);
    }
  }
  state.pellets = remainingPellets;
}

function advanceSingleStep(
  state: TankState,
  stepSeconds: number,
  stepTimestampIso: string,
  rng: SeededRng,
  events: SimulationEvent[],
  autoEatPellets: boolean,
): void {
  const hours = stepSeconds / 3600;
  const jar = getJarTier(state.jarId);
  const maxShrimp = jar?.maxShrimp ?? 6;
  const isOvercrowded = state.shrimp.length > maxShrimp;

  // 1. Per-shrimp hunger decay (adults -2.5/hr, shrimplets -3.5/hr)
  for (const s of state.shrimp) {
    const decayPerHour =
      s.lifeStage === 'shrimplet'
        ? SIM_CONFIG.SHRIMPLET_FOOD_DECAY_PER_HOUR
        : SIM_CONFIG.ADULT_FOOD_DECAY_PER_HOUR;
    s.foodLevel = clamp(
      s.foodLevel - decayPerHour * hours,
      SIM_CONFIG.MIN_SHRIMP_FOOD_LEVEL,
      SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL,
    );
  }

  // 1b. Offline deterministic pellet feeding (when autoEatPellets) & 2-hour pellet spoilage (always)
  if (state.pellets.length > 0) {
    const stepMs = Date.parse(stepTimestampIso);
    if (autoEatPellets) {
      autoFeedHungryShrimpFromPellets(state, stepMs);
    }
    spoilExpiredPellets(state, stepMs);
  }

  // 2. Water Clarity decay
  let waterDecayPerHour = SIM_CONFIG.WATER_CLARITY_DECAY_PER_HOUR;
  if (isOvercrowded) {
    waterDecayPerHour += SIM_CONFIG.WATER_CLARITY_OVERCROWD_DECAY_PER_HOUR;
  }
  state.stats.waterClarity = clamp(
    state.stats.waterClarity - waterDecayPerHour * hours,
    SIM_CONFIG.MIN_WATER_CLARITY,
    100,
  );

  // 3. Algae growth
  const algaeReduction = computeAlgaeReductionBonus(state.shrimp, state.placedDecor);
  const effectiveAlgaeGrowth = SIM_CONFIG.ALGAE_GROWTH_PER_HOUR * (1 - algaeReduction);
  state.stats.algaeLevel = clamp(state.stats.algaeLevel + effectiveAlgaeGrowth * hours, 0, 100);

  // Recompute wellness and moods
  refreshDerivedTankState(state, events);

  // 4. Shrimplet growth & berried incubation
  const newlyHatched: ShrimpEntity[] = [];
  for (const s of state.shrimp) {
    s.ageSeconds += stepSeconds;
    if (s.lifeStage === 'shrimplet' && s.ageSeconds >= SIM_CONFIG.SHRIMPLET_MATURITY_SECONDS) {
      s.lifeStage = 'adult';
      events.push({ type: 'shrimp_matured', shrimpId: s.id, speciesId: s.speciesId });
    }

    if (s.isBerried) {
      // Incubation pauses while this shrimp is sulking (cozy non-lethal invariant: eggs are not lost)
      if (s.mood !== 'sulking') {
        s.berriedRemainingSeconds = Math.max(0, s.berriedRemainingSeconds - stepSeconds);
        if (s.berriedRemainingSeconds <= 0) {
          s.isBerried = false;
          const remainingCapacity = maxShrimp - (state.shrimp.length + newlyHatched.length);
          const hatchCount = Math.min(remainingCapacity, rng.int(1, 2));
          const eligibleWhimsical = getEligibleWhimsicalSpecies(state);

          for (let i = 0; i < hatchCount; i++) {
            let hatchSpeciesId = s.speciesId;
            let isWhimsical = false;

            if (
              eligibleWhimsical.length > 0 &&
              rng.next() < SIM_CONFIG.WHIMSICAL_MUTATION_CHANCE
            ) {
              const picked = rng.pick(eligibleWhimsical);
              if (picked) {
                hatchSpeciesId = picked;
                isWhimsical = true;
              }
            }

            const shrimpletId = `shrimp_${state.id}_${Math.floor(rng.next() * 1e9)}`;
            const shrimpletWellness = computeShrimpWellness(
              state.stats,
              SIM_CONFIG.STARTING_SHRIMP_FOOD_LEVEL,
            );
            const shrimplet: ShrimpEntity = {
              id: shrimpletId,
              speciesId: hatchSpeciesId,
              lifeStage: 'shrimplet',
              ageSeconds: 0,
              foodLevel: SIM_CONFIG.STARTING_SHRIMP_FOOD_LEVEL,
              mood: getMoodFromWellness(
                shrimpletWellness,
                getShrimpSpecies(hatchSpeciesId)?.sulkingResilience ?? 0,
              ),
              isBerried: false,
              berriedRemainingSeconds: 0,
              x: clamp(Math.round(s.x + rng.range(-12, 12)), 40, 280),
              y: clamp(Math.round(s.y + rng.range(-8, 8)), 60, 175),
              facing: rng.next() < 0.5 ? 'left' : 'right',
              hatId: null,
            };
            newlyHatched.push(shrimplet);
            events.push({
              type: 'shrimplet_hatched',
              shrimpId: shrimpletId,
              speciesId: hatchSpeciesId,
              isWhimsical,
            });
            recordDiscovery(state, hatchSpeciesId, stepTimestampIso, events);
          }
        }
      }
    }
  }

  if (newlyHatched.length > 0) {
    state.shrimp.push(...newlyHatched);
    refreshDerivedTankState(state, events);
  }

  // 5. Periodic Molt / Pearl spawning (per-shrimp mood & multiplier; paused for sulking shrimp)
  state.moltAccumulatorSeconds += stepSeconds;
  while (state.moltAccumulatorSeconds >= SIM_CONFIG.MOLT_ROLL_INTERVAL_SECONDS) {
    state.moltAccumulatorSeconds -= SIM_CONFIG.MOLT_ROLL_INTERVAL_SECONDS;
    if (state.collectibles.length < SIM_CONFIG.MAX_COLLECTIBLES) {
      for (const s of state.shrimp) {
        if (state.collectibles.length >= SIM_CONFIG.MAX_COLLECTIBLES) break;
        if (s.mood === 'sulking') continue;
        const moodMultiplier =
          s.mood === 'thriving' ? SIM_CONFIG.THRIVING_MOLT_MULTIPLIER : 1.0;
        const chance = SIM_CONFIG.BASE_MOLT_CHANCE_PER_SHRIMP_PER_HOUR * moodMultiplier;
        if (rng.next() < chance) {
          const collectibleId = `pearl_${state.id}_${Math.floor(rng.next() * 1e9)}`;
          const pos = clampCollectiblePosition(
            rng.range(
              TANK_WATER_BOUNDS.waterX + 8,
              TANK_WATER_BOUNDS.waterX + TANK_WATER_BOUNDS.waterWidth - 13,
            ),
            rng.range(TANK_WATER_BOUNDS.substrateY - 5, TANK_WATER_BOUNDS.substrateY + 2),
          );
          const collectible: TankCollectible = {
            id: collectibleId,
            kind: 'molt_pearl',
            pearlValue: SIM_CONFIG.BASE_PEARL_VALUE,
            x: pos.x,
            y: pos.y,
            spawnedAt: stepTimestampIso,
          };
          state.collectibles.push(collectible);
          events.push({
            type: 'pearl_spawned',
            collectibleId,
            pearlValue: collectible.pearlValue,
          });
        }
      }
    }
  }

  // 6. Periodic Breeding roll (requires >= 2 adults, available capacity, non-sulking unberried adult)
  state.breedingAccumulatorSeconds += stepSeconds;
  while (state.breedingAccumulatorSeconds >= SIM_CONFIG.BREEDING_ROLL_INTERVAL_SECONDS) {
    state.breedingAccumulatorSeconds -= SIM_CONFIG.BREEDING_ROLL_INTERVAL_SECONDS;
    const adults = state.shrimp.filter((s) => s.lifeStage === 'adult');
    const eligibleBreeders = adults.filter((s) => !s.isBerried && s.mood !== 'sulking');
    const hasCapacity = state.shrimp.length < maxShrimp;

    if (adults.length >= 2 && eligibleBreeders.length > 0 && hasCapacity) {
      const chosen = rng.pick(eligibleBreeders);
      if (chosen) {
        const breedingChance =
          chosen.mood === 'thriving'
            ? SIM_CONFIG.THRIVING_BREEDING_CHANCE_PER_HOUR
            : SIM_CONFIG.CONTENT_BREEDING_CHANCE_PER_HOUR;

        if (rng.next() < breedingChance) {
          chosen.isBerried = true;
          chosen.berriedRemainingSeconds = SIM_CONFIG.BERRIED_INCUBATION_SECONDS;
          events.push({
            type: 'shrimp_berried',
            shrimpId: chosen.id,
            speciesId: chosen.speciesId,
          });
        }
      }
    }
  }
}

/**
 * Pure, deterministic 24/7 real-time elapsed simulation.
 * Never kills shrimp; integrates in fixed discrete steps with analytical fast-forward for >30 day absences.
 */
export function simulateElapsedTime(
  inputState: TankState,
  nowIso: string,
  seedOrOptions?: number | SimulateElapsedTimeOptions,
): SimulationResult {
  const state = cloneState(inputState);
  const events: SimulationEvent[] = [];

  const lastMs = Date.parse(state.lastSimulatedAt);
  const nowMs = Date.parse(nowIso);
  const elapsedSeconds = Number.isFinite(lastMs) && Number.isFinite(nowMs)
    ? Math.max(0, (nowMs - lastMs) / 1000)
    : 0;

  if (elapsedSeconds === 0) {
    refreshDerivedTankState(state, events);
    return { state, elapsedSeconds: 0, events };
  }

  const options: SimulateElapsedTimeOptions =
    typeof seedOrOptions === 'number' ? { seed: seedOrOptions } : (seedOrOptions ?? {});
  const autoEatPellets = options.autoEatPellets ?? true;
  const rngSeed = options.seed ?? hashStringToSeed(`${state.id}:${state.lastSimulatedAt}:${nowIso}`);
  const rng = createRng(rngSeed);

  let remainingSeconds = elapsedSeconds;
  let currentMs = lastMs;

  // Analytical fast-forward for very long absences (> 30 days)
  if (remainingSeconds > SIM_CONFIG.FAST_FORWARD_CUTOFF_SECONDS) {
    const fastForwardSeconds = remainingSeconds - SIM_CONFIG.FINE_STEP_CUTOFF_SECONDS;
    const ffHours = fastForwardSeconds / 3600;

    if (state.pellets.length > 0) {
      if (autoEatPellets) {
        autoFeedHungryShrimpFromPellets(state, currentMs);
      }
      spoilExpiredPellets(state, currentMs + fastForwardSeconds * 1000);
    }
    state.stats.waterClarity = SIM_CONFIG.MIN_WATER_CLARITY;
    const algaeReduction = computeAlgaeReductionBonus(state.shrimp, state.placedDecor);
    const algaeDelta = SIM_CONFIG.ALGAE_GROWTH_PER_HOUR * (1 - algaeReduction) * ffHours;
    state.stats.algaeLevel = clamp(state.stats.algaeLevel + algaeDelta, 0, 100);

    for (const s of state.shrimp) {
      s.foodLevel = SIM_CONFIG.MIN_SHRIMP_FOOD_LEVEL;
      s.ageSeconds += fastForwardSeconds;
      if (s.lifeStage === 'shrimplet' && s.ageSeconds >= SIM_CONFIG.SHRIMPLET_MATURITY_SECONDS) {
        s.lifeStage = 'adult';
        events.push({ type: 'shrimp_matured', shrimpId: s.id, speciesId: s.speciesId });
      }
    }

    refreshDerivedTankState(state, events);
    currentMs += fastForwardSeconds * 1000;
    remainingSeconds = SIM_CONFIG.FINE_STEP_CUTOFF_SECONDS;
  }

  const stepSize =
    remainingSeconds <= SIM_CONFIG.FINE_STEP_CUTOFF_SECONDS
      ? SIM_CONFIG.FINE_STEP_SECONDS
      : SIM_CONFIG.COARSE_STEP_SECONDS;

  while (remainingSeconds > 0) {
    const dt = Math.min(stepSize, remainingSeconds);
    currentMs += dt * 1000;
    advanceSingleStep(state, dt, new Date(currentMs).toISOString(), rng, events, autoEatPellets);
    remainingSeconds -= dt;
  }

  state.lastSimulatedAt = nowIso;
  return { state, elapsedSeconds, events };
}

/**
 * Applies a player caretaking action to the tank state and returns the updated state + events.
 */
export function applyPlayerAction(
  inputState: TankState,
  action: TankAction,
  nowIso: string,
): { state: TankState; events: SimulationEvent[] } {
  const state = cloneState(inputState);
  const events: SimulationEvent[] = [];

  switch (action.type) {
    case 'FEED': {
      if (action.x !== undefined && !Number.isFinite(action.x)) break;
      if (state.pellets.length >= SIM_CONFIG.MAX_PELLETS) break;

      const defaultX = TANK_WATER_BOUNDS.waterX + TANK_WATER_BOUNDS.waterWidth / 2;
      const pos = clampPelletPosition(action.x ?? defaultX, TANK_WATER_BOUNDS.waterY + 2);

      const existingIds = new Set(state.pellets.map((p) => p.id));
      const requestedId =
        typeof action.pelletId === 'string' && action.pelletId.length > 0
          ? action.pelletId
          : undefined;
      const baseId = `pellet_${state.id}_${state.pellets.length + 1}_${Date.parse(nowIso) || 0}`;
      let id = requestedId && !existingIds.has(requestedId) ? requestedId : baseId;
      let suffix = 1;
      while (existingIds.has(id)) {
        id = `${baseId}_${suffix++}`;
      }

      state.pellets.push({
        id,
        x: pos.x,
        y: pos.y,
        bitesRemaining: SIM_CONFIG.PELLET_INITIAL_BITES,
        spawnedAt: nowIso,
        lastEatenByShrimpId: null,
      });
      break;
    }
    case 'EAT_PELLET': {
      const pelletIdx = state.pellets.findIndex((p) => p.id === action.pelletId);
      if (pelletIdx === -1) break;
      const pellet = state.pellets[pelletIdx]!;
      const shrimp = state.shrimp.find((s) => s.id === action.shrimpId);
      if (!shrimp || shrimp.foodLevel >= SIM_CONFIG.MAX_SHRIMP_FOOD_LEVEL) break;

      const nowMs = Date.parse(nowIso);
      const ageSec = getPelletAgeSeconds(pellet, nowMs);
      if (
        !Number.isFinite(nowMs) ||
        ageSec < SIM_CONFIG.PELLET_MIN_EAT_AGE_SECONDS ||
        ageSec >= SIM_CONFIG.PELLET_SPOIL_SECONDS
      ) {
        break;
      }

      if (
        shrimp.foodLevel >= SIM_CONFIG.SHRIMP_HUNGRY_THRESHOLD &&
        pellet.lastEatenByShrimpId !== shrimp.id
      ) {
        break;
      }

      applyPelletBites(shrimp, pellet, 1);
      if (pellet.bitesRemaining <= 0) {
        state.pellets.splice(pelletIdx, 1);
      }
      break;
    }
    case 'REFRESH_WATER': {
      if (action.amount !== undefined && !Number.isFinite(action.amount)) break;
      const nowMs = Date.parse(nowIso);
      const lastRefreshMs = state.lastWaterRefreshAt ? Date.parse(state.lastWaterRefreshAt) : 0;
      const elapsedSinceRefresh = (nowMs - lastRefreshMs) / 1000;
      if (!state.lastWaterRefreshAt || elapsedSinceRefresh >= SIM_CONFIG.WATER_REFRESH_COOLDOWN_SECONDS) {
        const amount = action.amount ?? SIM_CONFIG.DEFAULT_WATER_REFRESH_AMOUNT;
        state.stats.waterClarity = clamp(state.stats.waterClarity + Math.max(0, amount), 0, 100);
        state.lastWaterRefreshAt = nowIso;
      }
      break;
    }
    case 'SCRAPE_ALGAE': {
      if (!Number.isFinite(action.amount)) break;
      const scrapeAmount = Math.max(0, action.amount);
      const before = state.stats.algaeLevel;
      state.stats.algaeLevel = clamp(state.stats.algaeLevel - scrapeAmount, 0, 100);
      const actuallyScraped = before - state.stats.algaeLevel;
      if (actuallyScraped >= SIM_CONFIG.ALGAE_SCRAPE_BONUS_THRESHOLD) {
        state.pearls += SIM_CONFIG.ALGAE_SCRAPE_BONUS_PEARLS;
        events.push({
          type: 'algae_scrape_bonus',
          bonusPearls: SIM_CONFIG.ALGAE_SCRAPE_BONUS_PEARLS,
        });
      }
      break;
    }
    case 'COLLECT_PEARL': {
      const idx = state.collectibles.findIndex((c) => c.id === action.collectibleId);
      if (idx !== -1) {
        const [collected] = state.collectibles.splice(idx, 1);
        if (collected) {
          state.pearls += collected.pearlValue;
        }
      }
      break;
    }
    case 'EQUIP_HAT': {
      const targetShrimp = state.shrimp.find((s) => s.id === action.shrimpId);
      if (!targetShrimp) break;

      const currentHatId = targetShrimp.hatId ?? null;
      const nextHatId = action.hatId ?? null;
      if (currentHatId === nextHatId) break;

      if (nextHatId !== null) {
        if (!getHatItem(nextHatId)) break;
        const available = state.ownedHats[nextHatId] ?? 0;
        if (available <= 0) break;

        if (available <= 1) {
          delete state.ownedHats[nextHatId];
        } else {
          state.ownedHats[nextHatId] = available - 1;
        }
      }

      if (currentHatId !== null && getHatItem(currentHatId)) {
        state.ownedHats[currentHatId] = (state.ownedHats[currentHatId] ?? 0) + 1;
      }

      targetShrimp.hatId = nextHatId;
      break;
    }
    case 'PLACE_DECOR': {
      if (!Number.isFinite(action.x) || !Number.isFinite(action.y)) break;
      const def = getDecorItem(action.decorId);
      const jar = getJarTier(state.jarId);
      if (!def || !jar || state.placedDecor.length >= jar.maxDecorSlots) break;

      const available = state.ownedDecor[action.decorId] ?? 0;
      if (available <= 0) break;

      if (available <= 1) {
        delete state.ownedDecor[action.decorId];
      } else {
        state.ownedDecor[action.decorId] = available - 1;
      }

      const existingIds = new Set(state.placedDecor.map((d) => d.id));
      const requestedId =
        typeof action.placedDecorId === 'string' && action.placedDecorId.length > 0
          ? action.placedDecorId
          : undefined;
      const baseId = `decor_${state.id}_${state.placedDecor.length + 1}_${Date.parse(nowIso) || 0}`;
      let id = requestedId && !existingIds.has(requestedId) ? requestedId : baseId;
      let suffix = 1;
      while (existingIds.has(id)) {
        id = `${baseId}_${suffix++}`;
      }

      const clamped = clampDecorPosition(def, action.x, action.y);
      state.placedDecor.push({
        id,
        decorId: def.decorId,
        x: clamped.x,
        y: clamped.y,
        layer: def.layer,
        flipped: false,
      });
      break;
    }
    case 'MOVE_DECOR': {
      if (!Number.isFinite(action.x) || !Number.isFinite(action.y)) break;
      const target = state.placedDecor.find((d) => d.id === action.placedDecorId);
      if (target) {
        const clamped = clampDecorPosition(
          getDecorFootprint(target.decorId, target.layer),
          action.x,
          action.y,
        );
        target.x = clamped.x;
        target.y = clamped.y;
      }
      break;
    }
    case 'FLIP_DECOR': {
      const target = state.placedDecor.find((d) => d.id === action.placedDecorId);
      if (target) {
        target.flipped = !target.flipped;
      }
      break;
    }
    case 'REMOVE_DECOR': {
      const idx = state.placedDecor.findIndex((d) => d.id === action.placedDecorId);
      if (idx !== -1) {
        const [removed] = state.placedDecor.splice(idx, 1);
        if (removed && getDecorItem(removed.decorId)) {
          state.ownedDecor[removed.decorId] = (state.ownedDecor[removed.decorId] ?? 0) + 1;
        }
      }
      break;
    }
  }

  refreshDerivedTankState(state, events);
  return { state, events };
}

/**
 * Pure, deterministic shop purchase validator & state transition shared by server and offline client.
 */
export function applyShopPurchase(
  inputState: TankState,
  purchase: { kind: ShopPurchaseKind; itemId: string },
  nowIso: string,
): ShopPurchaseResult {
  const state = cloneState(inputState);
  const events: SimulationEvent[] = [];
  const currentJar = getJarTier(state.jarId);
  const currentTier = currentJar?.tier ?? 1;

  switch (purchase.kind) {
    case 'shrimp': {
      const species = getShrimpSpecies(purchase.itemId);
      if (!species || species.shopPrice === null) {
        return { ok: false, error: 'This shrimp species cannot be purchased directly' };
      }
      if (currentTier < species.requiredJarTier) {
        return { ok: false, error: `Requires Jar Tier ${species.requiredJarTier}` };
      }
      if (state.pearls < species.shopPrice) {
        return { ok: false, error: 'Not enough Pearls' };
      }
      if (currentJar && state.shrimp.length >= currentJar.maxShrimp) {
        return { ok: false, error: 'Your jar is at full shrimp capacity — upgrade your jar!' };
      }

      state.pearls -= species.shopPrice;
      const newShrimp: ShrimpEntity = {
        id: `shrimp_${state.id}_${state.shrimp.length + 1}_${Date.parse(nowIso) || 0}`,
        speciesId: species.speciesId,
        lifeStage: 'adult',
        ageSeconds: SIM_CONFIG.SHRIMPLET_MATURITY_SECONDS,
        foodLevel: SIM_CONFIG.STARTING_SHRIMP_FOOD_LEVEL,
        mood: state.tankMood,
        isBerried: false,
        berriedRemainingSeconds: 0,
        x: 150,
        y: 125,
        facing: 'right',
        hatId: null,
      };
      state.shrimp.push(newShrimp);
      recordDiscovery(state, species.speciesId, nowIso, events);
      refreshDerivedTankState(state, events);
      return { ok: true, state, events };
    }
    case 'decor': {
      const decor = getDecorItem(purchase.itemId);
      if (!decor) {
        return { ok: false, error: 'Unknown decor item' };
      }
      if (state.pearls < decor.shopPrice) {
        return { ok: false, error: 'Not enough Pearls' };
      }
      state.pearls -= decor.shopPrice;
      state.ownedDecor[decor.decorId] = (state.ownedDecor[decor.decorId] ?? 0) + 1;
      return { ok: true, state, events };
    }
    case 'hat': {
      const hat = getHatItem(purchase.itemId);
      if (!hat) {
        return { ok: false, error: 'Unknown hat item' };
      }
      if (state.pearls < hat.shopPrice) {
        return { ok: false, error: 'Not enough Pearls' };
      }
      state.pearls -= hat.shopPrice;
      state.ownedHats[hat.hatId] = (state.ownedHats[hat.hatId] ?? 0) + 1;
      return { ok: true, state, events };
    }
    case 'jar': {
      const targetJar = getJarTier(purchase.itemId);
      if (!targetJar) {
        return { ok: false, error: 'Unknown jar tier' };
      }
      if (targetJar.tier <= currentTier) {
        return { ok: false, error: 'You already own this jar tier or higher' };
      }
      if (state.pearls < targetJar.unlockCost) {
        return { ok: false, error: 'Not enough Pearls' };
      }
      state.pearls -= targetJar.unlockCost;
      state.jarId = targetJar.jarId;
      refreshDerivedTankState(state, events);
      return { ok: true, state, events };
    }
  }
}

export function createStarterTank(params: {
  id: string;
  name?: string;
  nowIso: string;
}): TankState {
  const { id, name = 'Cozy Mason Jar', nowIso } = params;
  const starterShrimp: ShrimpEntity[] = [
    {
      id: `${id}_shrimp_1`,
      speciesId: 'red_cherry',
      name: 'Pip',
      lifeStage: 'adult',
      ageSeconds: SIM_CONFIG.SHRIMPLET_MATURITY_SECONDS,
      foodLevel: SIM_CONFIG.STARTING_SHRIMP_FOOD_LEVEL,
      mood: 'thriving',
      isBerried: false,
      berriedRemainingSeconds: 0,
      x: 130,
      y: 140,
      facing: 'right',
    },
    {
      id: `${id}_shrimp_2`,
      speciesId: 'red_cherry',
      name: 'Mochi',
      lifeStage: 'adult',
      ageSeconds: SIM_CONFIG.SHRIMPLET_MATURITY_SECONDS,
      foodLevel: SIM_CONFIG.STARTING_SHRIMP_FOOD_LEVEL,
      mood: 'thriving',
      isBerried: false,
      berriedRemainingSeconds: 0,
      x: 165,
      y: 150,
      facing: 'left',
    },
    {
      id: `${id}_shrimp_3`,
      speciesId: 'red_cherry',
      name: 'Coral',
      lifeStage: 'adult',
      ageSeconds: SIM_CONFIG.SHRIMPLET_MATURITY_SECONDS,
      foodLevel: SIM_CONFIG.STARTING_SHRIMP_FOOD_LEVEL,
      mood: 'thriving',
      isBerried: false,
      berriedRemainingSeconds: 0,
      x: 195,
      y: 135,
      facing: 'left',
    },
  ];

  const starterDecor: PlacedDecor[] = [
    {
      id: `${id}_decor_1`,
      decorId: 'marimo_moss_ball',
      x: 120,
      y: 136,
      layer: 'midground',
      flipped: false,
    },
    {
      id: `${id}_decor_2`,
      decorId: 'river_pebbles',
      x: 185,
      y: 138,
      layer: 'midground',
      flipped: false,
    },
  ];

  const stats: TankStats = {
    waterClarity: 92,
    algaeLevel: 18,
    comfortScore: computeComfortScore(starterDecor, starterShrimp.length, 'mason_jar'),
  };
  const tankWellness = computeTankWellness(stats, starterShrimp);
  const tankMood = getMoodFromWellness(tankWellness);

  return {
    id,
    name,
    jarId: 'mason_jar',
    stats,
    tankWellness,
    tankMood,
    shrimp: starterShrimp,
    placedDecor: starterDecor,
    collectibles: [],
    pellets: [],
    pearls: SIM_CONFIG.STARTING_PEARLS,
    hadThickAlgae: false,
    wasSulking: false,
    moltAccumulatorSeconds: 0,
    breedingAccumulatorSeconds: 0,
    lastWaterRefreshAt: null,
    lastSimulatedAt: nowIso,
    discoveredSpecies: ['red_cherry'],
    discoveredAt: { red_cherry: nowIso },
    ownedDecor: { java_moss_clump: 1 },
    ownedHats: {},
  };
}
