import { getEquipmentDef, getSpeciesDef, getVesselDef } from '../catalog/index.js';
import type {
  SimulationEvent,
  TankSnapshot,
  TankState,
  TankSummary,
  TestableParam,
} from '../types/index.js';
import { isBrackishTds, stepChemistryAndClimate } from './chemistry.js';
import {
  MAX_CATCHUP_SECONDS,
  POST_LOGIN_GRACE_MINUTES,
  SIM_STEP_SECONDS,
  STALE_TEST_HOURS,
  roundTo,
} from './constants.js';
import { areCompatibleMates, breedOffspring, rollClutchWhimsicalMutation } from './genetics.js';
import { stepShrimpHealthAndMortality } from './mortality.js';
import { stepNitrogenAndBiology } from './nitrogen.js';
import { createRng, hashStringToSeed } from './rng.js';

export interface SimulateOptions {
  isOfflineCatchup: boolean;
  idFactory?: () => string;
  seedOverride?: number;
}

export interface SimulationResult {
  tank: TankState;
  events: SimulationEvent[];
  elapsedSeconds: number;
  offlineClamped: boolean;
}

function cloneTankState(tank: TankState): TankState {
  return {
    ...tank,
    chemistry: { ...tank.chemistry },
    equipment: tank.equipment.map((e) => ({ ...e })),
    botanicals: tank.botanicals.map((b) => ({ ...b })),
    shrimp: tank.shrimp.map((s) => ({
      ...s,
      beeAlleles: s.beeAlleles ? ([...s.beeAlleles] as [typeof s.beeAlleles[0], typeof s.beeAlleles[1]]) : null,
      tigerAlleles: s.tigerAlleles ? ([...s.tigerAlleles] as [typeof s.tigerAlleles[0], typeof s.tigerAlleles[1]]) : null,
      eyeAlleles: s.eyeAlleles ? ([...s.eyeAlleles] as [typeof s.eyeAlleles[0], typeof s.eyeAlleles[1]]) : null,
    })),
    pellets: tank.pellets.map((p) => ({ ...p })),
    decor: tank.decor.map((d) => ({ ...d })),
    lastTestedReadings: { ...tank.lastTestedReadings },
  };
}

export function simulateElapsedTime(
  inputTank: TankState,
  nowIso: string,
  options: SimulateOptions,
): SimulationResult {
  const tank = cloneTankState(inputTank);
  const startMs = Date.parse(tank.lastSimulatedAt);
  const endMs = Date.parse(nowIso);
  const rawElapsedSec = Math.max(0, (endMs - startMs) / 1000);
  const elapsedSeconds = Math.min(rawElapsedSec, MAX_CATCHUP_SECONDS);

  const events: SimulationEvent[] = [];
  let offlineClamped = false;

  if (elapsedSeconds < 1) {
    tank.lastSimulatedAt = nowIso;
    return { tank, events, elapsedSeconds: 0, offlineClamped: false };
  }

  const seed =
    options.seedOverride ??
    hashStringToSeed(`${tank.id}:${tank.lastSimulatedAt}:${nowIso}`);
  const rng = createRng(seed);

  let idCounter = 0;
  const makeId =
    options.idFactory ??
    (() => {
      idCounter += 1;
      return `sim-${hashStringToSeed(`${tank.id}:${endMs}:${idCounter}`).toString(16)}`;
    });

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
    stepNitrogenAndBiology(tank, dtHours, currentMs);
    if (!wasCycled && tank.chemistry.isCycled) {
      wasCycled = true;
      events.push({
        type: 'TANK_CYCLED',
        message: `${tank.name} has finished cycling! TAN and NO2 are now safely processed.`,
      });
    }

    // 2. Chemistry, evaporation, active soil CEC, aragonite, climate
    const { soilJustExhausted } = stepChemistryAndClimate(tank, dtHours, currentMs);
    if (soilJustExhausted) {
      events.push({
        type: 'SOIL_EXHAUSTED',
        message: `${tank.name}'s active aquasoil buffer is exhausted! Perform a UGF Hot-Swap or Substrate Reset soon.`,
      });
    }

    // 3. Shrimp health, stress, Emerson NH3, WROD, mortality (respecting Offline Safety Cap)
    const healthRes = stepShrimpHealthAndMortality(
      tank,
      dtHours,
      currentMs,
      options.isOfflineCatchup,
      rng,
    );
    events.push(...healthRes.events);
    if (healthRes.clampedOffline) {
      offlineClamped = true;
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
          events.push({
            type: 'SHRIMP_MATURED',
            shrimpId: s.id,
            speciesId: s.speciesId,
            message: `A ${sp.displayName} ${sp.hatchlingType === 'planktonic_zoea' ? 'larva' : 'shrimplet'} matured into an adult!`,
          });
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
              events.push({
                type: 'WHIMSICAL_MUTATION',
                shrimpId: offspring.id,
                speciesId: offspring.speciesId,
                message: `Rare whimsical mutation! A ${wSp?.displayName ?? offspring.speciesId} hatched!`,
              });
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
            events.push({
              type: 'SHRIMP_HATCHED',
              shrimpId: s.id,
              speciesId: s.speciesId,
              message: `${s.nickname ?? sp.displayName} hatched ${actualHatched} ${hatchWord}!`,
            });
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
            events.push({
              type: 'SHRIMP_BERRIED',
              shrimpId: s.id,
              speciesId: s.speciesId,
              message: `${s.nickname ?? sp.displayName} molted (breeding zoomies!) and is now berried!`,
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

  if (offlineClamped) {
    tank.loginGraceUntil = new Date(endMs + POST_LOGIN_GRACE_MINUTES * 60_000).toISOString();
    events.push({
      type: 'OFFLINE_SAFETY_CLAMPED',
      message: `${tank.name} hit critical conditions while you were away — Offline Safety Cap protected your colony (${POST_LOGIN_GRACE_MINUTES}m active grace window). Test water & act soon!`,
    });
  }

  // Round chemistry numbers cleanly for storage
  tank.chemistry.ammonia = roundTo(tank.chemistry.ammonia, 3);
  tank.chemistry.nitrite = roundTo(tank.chemistry.nitrite, 3);
  tank.chemistry.nitrate = roundTo(tank.chemistry.nitrate, 1);
  tank.chemistry.ph = roundTo(tank.chemistry.ph, 2);
  tank.chemistry.gh = roundTo(tank.chemistry.gh, 2);
  tank.chemistry.kh = roundTo(tank.chemistry.kh, 2);
  tank.chemistry.nonHardnessTds = roundTo(tank.chemistry.nonHardnessTds, 1);
  tank.chemistry.tds = roundTo(tank.chemistry.tds, 1);
  tank.chemistry.temperature = roundTo(tank.chemistry.temperature, 1);
  tank.chemistry.waterVolumePct = roundTo(tank.chemistry.waterVolumePct, 1);
  tank.chemistry.aobColony = roundTo(tank.chemistry.aobColony, 1);
  tank.chemistry.nobColony = roundTo(tank.chemistry.nobColony, 1);
  tank.chemistry.biofilterPhAffinity = roundTo(tank.chemistry.biofilterPhAffinity, 2);
  tank.chemistry.biofilm = roundTo(tank.chemistry.biofilm, 1);
  tank.chemistry.algaeLevel = roundTo(tank.chemistry.algaeLevel, 1);
  tank.chemistry.waterClarity = roundTo(tank.chemistry.waterClarity, 1);
  tank.chemistry.soilBuffering = roundTo(tank.chemistry.soilBuffering, 1);
  tank.lastSimulatedAt = nowIso;

  return {
    tank,
    events,
    elapsedSeconds,
    offlineClamped,
  };
}

export function isTankTestedRecently(tank: TankState, nowMs: number): boolean {
  const cutoff = nowMs - STALE_TEST_HOURS * 3_600_000;
  const fresh = (param: TestableParam) => {
    const reading = tank.lastTestedReadings[param];
    return reading !== undefined && Date.parse(reading.testedAt) >= cutoff;
  };
  const baseOk = fresh('ph') && fresh('gh') && fresh('kh');
  if (!baseOk) return false;
  return isBrackishTds(tank.chemistry.tds) ? fresh('salinity') : fresh('tds');
}

export function hasStaleTests(tank: TankState, nowMs: number): boolean {
  const cutoff = nowMs - STALE_TEST_HOURS * 3_600_000;
  const keys: TestableParam[] = ['ammonia', 'nitrite', 'nitrate', 'ph'];
  return keys.some((k) => {
    const r = tank.lastTestedReadings[k];
    return !r || Date.parse(r.testedAt) < cutoff;
  });
}

export function toTankSnapshot(tank: TankState): TankSnapshot {
  const hasThermometer = tank.equipment.some((e) => e.slot === 'thermometer');
  const heater = tank.equipment.find((e) => e.slot === 'heater');
  const heaterDef = heater ? getEquipmentDef(heater.itemId) : undefined;
  const heaterTarget = heater
    ? Math.max(
        heaterDef?.minTargetTemp ?? 22,
        Math.min(heaterDef?.maxTargetTemp ?? 29.5, heater.targetTemp ?? 25),
      )
    : null;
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
    liveTemp: hasThermometer ? tank.chemistry.temperature : null,
    isHeaterActive,
    hasActiveZoomies,
    lastTestedReadings: { ...tank.lastTestedReadings },
    equipment: tank.equipment,
    botanicals: tank.botanicals,
    shrimp: tank.shrimp,
    pellets: tank.pellets,
    decor: tank.decor,
    isPublic: tank.isPublic,
    shareSlug: tank.shareSlug,
    loginGraceUntil: tank.loginGraceUntil ?? null,
    lastSimulatedAt: tank.lastSimulatedAt,
  };
}

export function toTankSummary(tank: TankState, nowMs: number): TankSummary {
  const hasThermometer = tank.equipment.some((e) => e.slot === 'thermometer');
  const living = tank.shrimp.filter((s) => s.status !== 'dead');
  const hasDead = tank.shrimp.some((s) => s.status === 'dead');
  const hasWrod = living.some((s) => s.status === 'wrod_warning');
  const hasStressed = living.some((s) => s.status === 'stressed');
  const stale = hasStaleTests(tank, nowMs);

  let warningReason: string | null = null;
  let warningSeverity: 'none' | 'amber' | 'red' = 'none';
  if (hasWrod) {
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
    liveTemp: hasThermometer ? tank.chemistry.temperature : null,
  };
}
