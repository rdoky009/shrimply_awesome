import {
  DEFAULT_VESSEL_BOUNDS,
  getEquipmentDef,
  getSpeciesDef,
  getVesselDef,
} from '../catalog/index.js';
import type {
  SimulationEvent,
  TankSnapshot,
  TankState,
  TankSummary,
} from '../types/index.js';
import {
  isBrackishTds,
  resolveThermostatTarget,
  stepChemistryAndClimate,
} from './chemistry.js';
import { getRequiredTestParams } from './eligibility.js';
import { cloneTankState } from './clone.js';
import { roundTankChemistry } from './chemistryFields.js';
import {
  MAX_CATCHUP_SECONDS,
  POST_LOGIN_GRACE_MINUTES,
  SIM_STEP_SECONDS,
  STALE_TEST_HOURS,
} from './constants.js';
import { areCompatibleMates, breedOffspring, rollClutchWhimsicalMutation } from './genetics.js';
import { stepShrimpHealthAndMortality } from './mortality.js';
import { hasMatureSpongeFilter, stepNitrogenAndBiology } from './nitrogen.js';
import { createRng, deterministicUuidFromSeed, hashStringToSeed } from './rng.js';

export interface SimulateOptions {
  isOfflineCatchup: boolean;
  seedOverride?: number;
}

export interface SimulationResult {
  tank: TankState;
  events: SimulationEvent[];
  elapsedSeconds: number;
  offlineClamped: boolean;
  offlineCatchup: boolean;
}

export function simulateElapsedTime(
  inputTank: TankState,
  nowIso: string,
  options: SimulateOptions,
): SimulationResult {
  let tank = cloneTankState(inputTank);
  tank.exuviae = tank.exuviae ?? [];
  const startMs = Date.parse(tank.lastSimulatedAt);
  const endMs = Date.parse(nowIso);
  const rawElapsedSec = Math.max(0, (endMs - startMs) / 1000);
  const elapsedSeconds = Math.min(rawElapsedSec, MAX_CATCHUP_SECONDS);

  const events: SimulationEvent[] = [];
  let offlineClamped = false;
  let offlineHazardSeen = false;
  const tankId = tank.id;
  const pushStampedEvent = (event: SimulationEvent, occurredAt: string): void => {
    events.push({
      ...event,
      tankId: event.tankId ?? tankId,
      occurredAt: event.occurredAt ?? occurredAt,
    });
  };

  if (elapsedSeconds < 1) {
    tank.lastSimulatedAt = nowIso;
    return {
      tank,
      events,
      elapsedSeconds: 0,
      offlineClamped: false,
      offlineCatchup: options.isOfflineCatchup,
    };
  }

  const seed =
    options.seedOverride ??
    hashStringToSeed(`${tank.id}:${tank.lastSimulatedAt}:${nowIso}`);
  const rng = createRng(seed);

  let idCounter = 0;
  const makeId = (): string => {
    idCounter += 1;
    // Deterministic UUID-shaped IDs keep offspring reproducible across server/client replays.
    return deterministicUuidFromSeed(`${tank.id}:${endMs}:${idCounter}`);
  };

  const vessel = getVesselDef(tank.vesselId);
  const maxShrimp = vessel?.maxShrimp ?? 15;

  let remainingSec = elapsedSeconds;
  let currentMs = startMs;
  let wasCycled = tank.chemistry.isCycled;

  while (remainingSec > 0) {
    const stepSec = Math.min(SIM_STEP_SECONDS, remainingSec);
    const dtHours = stepSec / 3600;
    currentMs += stepSec * 1000;
    const stepIso = new Date(currentMs).toISOString();

    // 1. Nitrogen cycle & biology
    tank = stepNitrogenAndBiology(tank, dtHours, currentMs);
    if (!wasCycled && tank.chemistry.isCycled) {
      wasCycled = true;
      pushStampedEvent(
        {
          type: 'TANK_CYCLED',
          message: `${tank.name} has finished cycling! TAN and NO2 are now safely processed.`,
        },
        stepIso,
      );
    }

    // 2. Chemistry, evaporation, active soil CEC, aragonite, climate
    const chemistryRes = stepChemistryAndClimate(tank, dtHours, currentMs);
    tank = chemistryRes.tank;
    if (chemistryRes.soilJustExhausted) {
      pushStampedEvent(
        {
          type: 'SOIL_EXHAUSTED',
          message: `${tank.name}'s active aquasoil buffer is exhausted! Perform a UGF Hot-Swap or Substrate Reset soon.`,
        },
        stepIso,
      );
    }

    // 3. Shrimp health, stress, Emerson NH3, WROD, mortality (respecting Offline Safety Cap)
    const healthRes = stepShrimpHealthAndMortality(
      tank,
      dtHours,
      currentMs,
      options.isOfflineCatchup,
      rng,
    );
    tank = healthRes.tank;
    for (const ev of healthRes.events) {
      pushStampedEvent(ev, stepIso);
    }
    if (healthRes.clampedOffline) {
      offlineClamped = true;
    }
    if (options.isOfflineCatchup && healthRes.hazardPresent) {
      offlineHazardSeen = true;
    }

    // 4. Life stage maturation & Breeding cycle
    const newlyHatched = [];
    const livingCount = tank.shrimp.filter((s) => s.status !== 'dead').length;

    for (const s of tank.shrimp) {
      if (s.status === 'dead') continue;
      if (s.acclimatingUntil && Date.parse(s.acclimatingUntil) > currentMs) continue;
      const sp = getSpeciesDef(s.speciesId);
      if (!sp) continue;

      // Shrimplet / Zoea -> Adult maturation
      if (s.lifeStage === 'shrimplet') {
        const ageHours = (currentMs - Date.parse(s.bornAt)) / 3_600_000;
        if (ageHours >= sp.maturationHours) {
          s.lifeStage = 'adult';
          pushStampedEvent(
            {
              type: 'SHRIMP_MATURED',
              shrimpId: s.id,
              speciesId: s.speciesId,
              message: `A ${sp.displayName} ${sp.hatchlingType === 'planktonic_zoea' ? 'larva' : 'shrimplet'} matured into an adult!`,
            },
            stepIso,
          );
        }
        continue;
      }

      // Female breeding stages
      if (s.sex === 'female' && sp.canBreedInFreshwater) {
        // Hatching check
        if (s.isBerried && s.berriedUntil && currentMs >= Date.parse(s.berriedUntil)) {
          const storedFatherId = s.berriedFatherId ?? null;
          s.isBerried = false;
          s.berriedUntil = null;
          s.berriedFatherId = null;

          const storedFather = storedFatherId
            ? tank.shrimp.find((m) => m.id === storedFatherId)
            : undefined;
          const fallbackFathers = tank.shrimp.filter((m) => areCompatibleMates(s, m));
          const father = storedFather ?? rng.pick(fallbackFathers) ?? s;
          const [minClutch, maxClutch] = sp.clutchSize;
          const clutchSize = maxClutch > 0 ? rng.int(minClutch, maxClutch) : 0;
          const slotsAvailable = Math.max(
            0,
            maxShrimp - (livingCount + newlyHatched.length),
          );
          const actualHatched = Math.min(clutchSize, slotsAvailable);

          // 2% mutation chance per hatched clutch for at most ONE shrimplet
          const clutchWhimsicalId =
            actualHatched > 0 ? rollClutchWhimsicalMutation(tank, s, father, rng) : null;

          for (let i = 0; i < actualHatched; i++) {
            const { offspring, isWhimsicalMutation } = breedOffspring(
              tank,
              s,
              father,
              rng,
              makeId(),
              stepIso,
              i === 0 ? clutchWhimsicalId : null,
            );
            newlyHatched.push(offspring);
            if (isWhimsicalMutation) {
              const wSp = getSpeciesDef(offspring.speciesId);
              pushStampedEvent(
                {
                  type: 'WHIMSICAL_MUTATION',
                  shrimpId: offspring.id,
                  speciesId: offspring.speciesId,
                  message: `Rare whimsical mutation! A ${wSp?.displayName ?? offspring.speciesId} hatched!`,
                },
                stepIso,
              );
            }
          }

          if (actualHatched > 0) {
            const hatchWord =
              sp.hatchlingType === 'planktonic_zoea'
                ? actualHatched === 1
                  ? 'planktonic larva'
                  : 'planktonic larvae'
                : actualHatched === 1
                  ? 'shrimplet'
                  : 'shrimplets';
            pushStampedEvent(
              {
                type: 'SHRIMP_HATCHED',
                shrimpId: s.id,
                speciesId: s.speciesId,
                message: `${s.nickname ?? sp.displayName} hatched ${actualHatched} ${hatchWord}!`,
              },
              stepIso,
            );
          }
          continue;
        }

        // Temperature extremes halt breeding (saddling & berrying)
        const inTempBand =
          tank.chemistry.temperature >= sp.bands.temperature.min &&
          tank.chemistry.temperature <= sp.bands.temperature.max;

        // Saddling check
        if (
          inTempBand &&
          !s.isBerried &&
          !s.isSaddled &&
          s.health >= 70 &&
          s.stress <= 35 &&
          s.foodLevel >= 40
        ) {
          // Opae Ula breed much slower (~1-2 broods/yr) than Neo/Caridina
          const saddleRate = sp.speciesGroup === 'opae_ula' ? 0.05 : 0.18;
          if (rng.next() < saddleRate * dtHours) {
            s.isSaddled = true;
          }
        }

        // Molt & Berried trigger (requires compatible adult male & safe temp band)
        if (
          inTempBand &&
          s.isSaddled &&
          !s.isBerried &&
          s.status !== 'wrod_warning' &&
          s.health >= 70 &&
          s.stress <= 35
        ) {
          const compatibleMales = tank.shrimp.filter((m) => areCompatibleMates(s, m));
          if (compatibleMales.length > 0 && rng.next() < 0.22 * dtHours) {
            const chosenFather = rng.pick(compatibleMales);
            s.isSaddled = false;
            s.isBerried = true;
            s.berriedFatherId = chosenFather?.id ?? null;
            s.berriedUntil = new Date(
              currentMs + sp.gestationHours * 3_600_000,
            ).toISOString();
            pushStampedEvent(
              {
                type: 'SHRIMP_BERRIED',
                shrimpId: s.id,
                speciesId: s.speciesId,
                message: `${s.nickname ?? sp.displayName} molted (breeding zoomies!) and is now berried!`,
              },
              stepIso,
            );
            // Healthy shed exuvia remains in-tank for calcium recycling.
            const bounds = vessel?.bounds ?? DEFAULT_VESSEL_BOUNDS;
            tank.exuviae.push({
              id: makeId(),
              x: Math.round(rng.range(bounds.x + 12, bounds.x + bounds.width - 12)),
              y: Math.round(bounds.substrateY - 2),
              spawnedAt: stepIso,
            });
          }
        }
      }
    }

    if (newlyHatched.length > 0) {
      tank.shrimp.push(...newlyHatched);
    }

    remainingSec -= stepSec;
  }

  if (offlineClamped || offlineHazardSeen) {
    tank.loginGraceUntil = new Date(endMs + POST_LOGIN_GRACE_MINUTES * 60_000).toISOString();
    pushStampedEvent(
      {
        type: 'OFFLINE_SAFETY_CLAMPED',
        message: `${tank.name} hit critical conditions while you were away — Offline Safety Cap protected your colony (${POST_LOGIN_GRACE_MINUTES}m active grace window). Test water & act soon!`,
      },
      nowIso,
    );
  }

  // Round chemistry numbers cleanly for storage
  roundTankChemistry(tank.chemistry);
  tank.lastSimulatedAt = nowIso;

  return {
    tank,
    events,
    elapsedSeconds,
    offlineClamped,
    offlineCatchup: options.isOfflineCatchup,
  };
}

export function hasStaleTests(tank: TankState, nowMs: number): boolean {
  const cutoff = nowMs - STALE_TEST_HOURS * 3_600_000;
  const keys = getRequiredTestParams(isBrackishTds(tank.chemistry.tds));
  return keys.some((k) => {
    const r = tank.lastTestedReadings[k];
    return !r || Date.parse(r.testedAt) < cutoff;
  });
}

function hasLiveTemperatureReadout(tank: TankState): boolean {
  return tank.equipment.some((e) => getEquipmentDef(e.itemId)?.enablesLiveTemp === true);
}

export function toTankSnapshot(tank: TankState): TankSnapshot {
  const hasLiveTemp = hasLiveTemperatureReadout(tank);
  const heater = tank.equipment.find((e) => e.slot === 'heater');
  const heaterTarget = heater ? resolveThermostatTarget(heater) : null;
  const isHeaterActive =
    heaterTarget !== null && tank.chemistry.temperature < heaterTarget - 0.15;

  const saddledFemales = tank.shrimp.filter(
    (s) => s.status !== 'dead' && s.lifeStage === 'adult' && s.sex === 'female' && s.isSaddled,
  );
  const adultMales = tank.shrimp.filter(
    (s) => s.status !== 'dead' && s.lifeStage === 'adult' && s.sex === 'male',
  );
  const hasActiveZoomies = saddledFemales.some((f) =>
    adultMales.some((m) => areCompatibleMates(f, m)),
  );

  return {
    id: tank.id,
    rackSlot: tank.rackSlot,
    name: tank.name,
    vesselId: tank.vesselId,
    substrateId: tank.substrateId,
    isCycled: tank.chemistry.isCycled,
    waterVolumePct: tank.chemistry.waterVolumePct,
    algaeLevel: tank.chemistry.algaeLevel,
    waterClarity: tank.chemistry.waterClarity,
    soilBuffering: tank.chemistry.soilBuffering,
    biofilm: tank.chemistry.biofilm,
    liveTemp: hasLiveTemp ? tank.chemistry.temperature : null,
    isHeaterActive,
    hasActiveZoomies,
    lastTestedReadings: { ...tank.lastTestedReadings },
    equipment: tank.equipment,
    botanicals: tank.botanicals,
    shrimp: tank.shrimp,
    pellets: tank.pellets,
    exuviae: tank.exuviae,
    decor: tank.decor,
    isPublic: tank.isPublic,
    shareSlug: tank.shareSlug,
    isCullTank: tank.isCullTank,
    loginGraceUntil: tank.loginGraceUntil ?? null,
    lastSimulatedAt: tank.lastSimulatedAt,
  };
}

export function toTankSummary(tank: TankState, nowMs: number): TankSummary {
  const hasLiveTemp = hasLiveTemperatureReadout(tank);
  const living = tank.shrimp.filter((s) => s.status !== 'dead');
  const hasDead = tank.shrimp.some((s) => s.status === 'dead');
  const hasWrod = living.some((s) => s.status === 'wrod_warning');
  const hasStressed = living.some((s) => s.status === 'stressed');
  const stale = hasStaleTests(tank, nowMs);
  const loginGraceActive =
    tank.loginGraceUntil != null && Date.parse(tank.loginGraceUntil) > nowMs;

  let warningReason: string | null = null;
  let warningSeverity: 'none' | 'amber' | 'red' = 'none';
  if (loginGraceActive) {
    warningReason = 'Offline Safety Cap active — intervene!';
    warningSeverity = 'red';
  } else if (hasWrod) {
    warningReason = 'WROD Warning!';
    warningSeverity = 'red';
  } else if (hasDead) {
    warningReason = 'Remove dead shrimp';
    warningSeverity = 'red';
  } else if (hasStressed) {
    warningReason = 'Stressed colony';
    warningSeverity = 'red';
  } else if (!tank.chemistry.isCycled && living.length > 0) {
    warningReason = 'Uncycled with shrimp!';
    warningSeverity = 'red';
  } else if (tank.chemistry.waterVolumePct < 88) {
    warningReason = 'Low water — Top off';
    warningSeverity = 'amber';
  } else if (stale) {
    warningReason = 'Tests stale (>24h)';
    warningSeverity = 'amber';
  }

  return {
    id: tank.id,
    rackSlot: tank.rackSlot,
    name: tank.name,
    vesselId: tank.vesselId,
    substrateId: tank.substrateId,
    isCycled: tank.chemistry.isCycled,
    shrimpCount: tank.shrimp.length,
    livingCount: living.length,
    hasWarning: warningReason !== null,
    warningSeverity,
    warningReason,
    hasStaleTests: stale,
    liveTemp: hasLiveTemp ? tank.chemistry.temperature : null,
    hasMatureSponge: hasMatureSpongeFilter(tank),
    isCullTank: tank.isCullTank,
    loginGraceUntil: tank.loginGraceUntil ?? null,
  };
}
