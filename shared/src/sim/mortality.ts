import {
  DEFAULT_VESSEL_BOUNDS,
  getConsumableDef,
  getDecorItem,
  getEquipmentDef,
  getSpeciesDef,
  getVesselDef,
} from '../catalog/index.js';
import type { ShrimpEntity, SimulationEvent, TankState } from '../types/index.js';
import {
  computeShockDeltas,
  computeSpecificGravity,
  computeUnionizedNh3,
  evaluateShockThresholds,
  isBrackishTds,
} from './chemistry.js';
import { cloneTankState } from './clone.js';
import {
  EXUVIA_RECYCLE_HOURS,
  NH3_ACUTE_THRESHOLD,
  NH3_CHRONIC_THRESHOLD,
  NH3_SEVERE_THRESHOLD,
  OFFLINE_HEALTH_FLOOR,
  WROD_GRACE_HOURS,
  clamp,
} from './constants.js';
import { deterministicUuidFromSeed, type SeededRng } from './rng.js';

function bandDeviation(value: number, min: number, max: number): number {
  if (value < min) return min - value;
  if (value > max) return value - max;
  return 0;
}

function markShrimpDead(
  s: ShrimpEntity,
  events: SimulationEvent[],
  message: string,
): void {
  s.health = 0;
  s.status = 'dead';
  s.isBerried = false;
  s.isSaddled = false;
  s.berriedUntil = null;
  s.berriedFatherId = null;
  s.wrodWarningUntil = null;
  events.push({
    type: 'SHRIMP_DIED',
    shrimpId: s.id,
    speciesId: s.speciesId,
    message,
  });
}

/**
 * Evaluates stress, health, Emerson un-ionized NH3 toxicity, species-specific NO3 limits,
 * asymmetric softwater cohabitation, brackish SG requirements, planktonic vs benthic shrimplet
 * survival, WROD failed-molt warnings, dropped eggs, and mortality.
 *
 * CRITICAL INVARIANT: When `isOfflineCatchup === true`, shrimp `health` is
 * clamped at `OFFLINE_HEALTH_FLOOR (20)` and lethal deaths are suspended so
 * colonies never silently wipe while the player is asleep or away.
 * Returns a cloned tank state and reports whether any hazard was present so
 * the caller can grant a post-login intervention grace window.
 */
export function stepShrimpHealthAndMortality(
  inputTank: TankState,
  dtHours: number,
  nowMs: number,
  isOfflineCatchup: boolean,
  rng: SeededRng,
): { tank: TankState; events: SimulationEvent[]; clampedOffline: boolean; hazardPresent: boolean } {
  const tank = cloneTankState(inputTank);
  tank.exuviae = tank.exuviae ?? [];
  const c = tank.chemistry;
  const events: SimulationEvent[] = [];
  let clampedOffline = false;
  let lethalHazardPresent = false;

  // Post-login grace window suspends lethal rolls during active play right after an offline clamp
  const inLoginGrace =
    tank.loginGraceUntil != null && Date.parse(tank.loginGraceUntil) > nowMs;
  if (tank.loginGraceUntil != null && !inLoginGrace) {
    tank.loginGraceUntil = null;
  }
  const lethalSuspended = isOfflineCatchup || inLoginGrace;

  // Environmental stress buffers from botanicals & decor
  let stressRelief = 0;
  for (const b of tank.botanicals) {
    if (Date.parse(b.expiresAt) > nowMs) {
      stressRelief += getConsumableDef(b.itemId)?.stressReduction ?? 0;
    }
  }
  for (const d of tank.decor) {
    stressRelief += getDecorItem(d.itemId)?.stressReduction ?? 0;
  }
  stressRelief = Math.min(stressRelief, 24);

  // Any food with a wrodReduction trait (e.g. Montmorillonite Mineral Ball) offers
  // a modest WROD risk reduction (never replaces proper GH/KH!)
  let mineralReduction = 0;
  for (const pellet of tank.pellets) {
    const reduction = getConsumableDef(pellet.foodItemId)?.wrodReduction ?? 0;
    if (reduction > mineralReduction) mineralReduction = reduction;
  }
  const activeExuviae = (tank.exuviae ?? []).filter(
    (e) => Date.parse(e.spawnedAt) > nowMs - EXUVIA_RECYCLE_HOURS * 3_600_000,
  ).length;
  const exuviaCalciumReduction = Math.min(0.15, activeExuviae * 0.05);
  const wrodRiskMult =
    (mineralReduction > 0 ? 1 - Math.min(0.5, mineralReduction) : 1.0) *
    (1 - exuviaCalciumReduction);

  // Check for unguarded HOB filter intake hazard
  const filter = tank.equipment.find((e) => e.slot === 'filter');
  const prefilter = tank.equipment.find((e) => e.slot === 'prefilter');
  const hasUnguardedHob =
    (filter ? getEquipmentDef(filter.itemId)?.shrimpletHazard === true : false) &&
    !(prefilter ? getEquipmentDef(prefilter.itemId)?.preventsHobHazard === true : false);

  // Emerson (1975) dynamic un-ionized NH3 (mg/L)
  const unionizedNh3 = computeUnionizedNh3(c.ammonia, c.ph, c.temperature);
  const currentSg = computeSpecificGravity(c.tds);

  for (const s of tank.shrimp) {
    if (s.status === 'dead') continue;

    // Skip hazards while safely inside drip acclimation cup
    if (s.acclimatingUntil && Date.parse(s.acclimatingUntil) > nowMs) {
      continue;
    } else if (s.acclimatingUntil && Date.parse(s.acclimatingUntil) <= nowMs) {
      s.acclimatingUntil = null;
    }

    const sp = getSpeciesDef(s.speciesId);
    if (!sp) continue;

    // 1. Hunger & biofilm grazing (planktonic Opae Ula zoea are yolk-fed!)
    if (s.lifeStage === 'shrimplet' && sp.hatchlingType === 'planktonic_zoea') {
      s.foodLevel = clamp(s.foodLevel + 0.5 * dtHours, 60, 100);
    } else {
      const grazingGain = (c.biofilm / 100) * 1.4 * dtHours;
      const hungerDrain = 2.1 * dtHours;
      s.foodLevel = clamp(s.foodLevel + grazingGain - hungerDrain, 0, 100);
    }

    // 2. Parameter mismatch & dynamic toxicity calculations
    const phDev = bandDeviation(c.ph, sp.bands.ph.min, sp.bands.ph.max);
    const ghDev = bandDeviation(c.gh, sp.bands.gh.min, sp.bands.gh.max);
    const khDev = bandDeviation(c.kh, sp.bands.kh.min, sp.bands.kh.max);
    const tempDev = bandDeviation(c.temperature, sp.bands.temperature.min, sp.bands.temperature.max);

    // Asymmetric cohabitation: Neocaridina tolerate soft acidic Caridina water with mild suboptimal stress
    const inToleratedSoftwater =
      sp.bands.softwaterTolerant === true &&
      c.ph >= 5.6 &&
      c.ph < sp.bands.ph.min &&
      c.gh >= 3.5 &&
      c.gh <= 9 &&
      c.kh <= 6 &&
      c.tds >= 90 &&
      c.tds <= 280;

    let stressDeltaPerHour = -4.5 - stressRelief * 0.25;
    let healthDeltaPerHour = 2.5;

    // Dynamic Un-ionized NH3 Toxicity (Emerson 1975)
    // Chronic stress > 0.015 mg/L, acute health drain > 0.03 mg/L, severe toxicity >= 0.05 mg/L
    if (unionizedNh3 > NH3_CHRONIC_THRESHOLD) {
      stressDeltaPerHour += 240 * unionizedNh3;
      if (unionizedNh3 > NH3_ACUTE_THRESHOLD) {
        healthDeltaPerHour -= 320 * (unionizedNh3 - 0.025);
      }
      if (unionizedNh3 >= NH3_SEVERE_THRESHOLD) {
        stressDeltaPerHour += 160 * (unionizedNh3 - NH3_SEVERE_THRESHOLD);
        healthDeltaPerHour -= 400 * (unionizedNh3 - 0.04);
      }
    }
    // Mild ammonium / osmotic strain only at very high raw TAN (> 2.0 ppm)
    if (c.ammonia > 2.0) {
      stressDeltaPerHour += (c.ammonia - 2.0) * 3.5;
    }

    // Nitrite toxicity (oxidizes hemocyanin copper in freshwater shrimp)
    if (c.nitrite > 0.25) {
      stressDeltaPerHour += 14 * c.nitrite;
      healthDeltaPerHour -= 12 * c.nitrite;
    }

    // Species-specific Nitrate tolerance
    const maxNo3 = sp.bands.maxNitrate;
    if (c.nitrate > maxNo3) {
      const excessNo3 = (c.nitrate - maxNo3) / Math.max(10, maxNo3);
      stressDeltaPerHour += 5.5 * excessNo3;
      if (c.nitrate > maxNo3 * 2.5) {
        healthDeltaPerHour -= 3.5 * excessNo3;
      }
    }

    // Brackish Specific Gravity vs Freshwater TDS evaluation
    let sgDev = 0;
    let tdsDev = 0;
    if (sp.bands.specificGravity) {
      sgDev = bandDeviation(
        currentSg,
        sp.bands.specificGravity.min,
        sp.bands.specificGravity.max,
      );
      if (sgDev > 0) {
        // Pure freshwater (SG < 1.004) is lethal to strictly brackish Opae Ula!
        const sgSteps = sgDev / 0.002;
        stressDeltaPerHour += sgSteps * 10;
        if (currentSg < 1.004 || sgDev > 0.004) {
          healthDeltaPerHour -= sgSteps * 6;
        }
      }
    } else {
      tdsDev = bandDeviation(c.tds, sp.bands.tds.min, sp.bands.tds.max);
      if (tdsDev > 0) {
        const mult = inToleratedSoftwater ? 0.2 : 1.0;
        stressDeltaPerHour += (tdsDev / 40) * 5 * mult;
        if (!inToleratedSoftwater && tdsDev > 100) {
          healthDeltaPerHour -= (tdsDev / 100) * 4;
        }
      }
    }

    // pH, GH, KH, Temperature band deviations
    if (phDev > 0) {
      if (inToleratedSoftwater) {
        stressDeltaPerHour += phDev * 3.5; // mildly suboptimal only
      } else {
        stressDeltaPerHour += phDev * 18;
        if (phDev > 0.5) healthDeltaPerHour -= phDev * 6;
      }
    }
    if (ghDev > 0 && !sp.bands.specificGravity) {
      stressDeltaPerHour += ghDev * (inToleratedSoftwater ? 1.0 : 4.5);
    }
    if (khDev > 0) {
      stressDeltaPerHour += khDev * (inToleratedSoftwater ? 1.0 : 4.5);
    }
    if (tempDev > 0) {
      stressDeltaPerHour += tempDev * 9;
      healthDeltaPerHour -= tempDev * 4.5;
    }

    // Benthic shrimplet biofilm starvation (planktonic Opae Ula larvae are yolk-fed & exempt!)
    if (
      s.lifeStage === 'shrimplet' &&
      sp.hatchlingType === 'benthic' &&
      c.biofilm < 25
    ) {
      stressDeltaPerHour += 10;
      healthDeltaPerHour -= 8;
    }

    // Starvation if foodLevel == 0
    if (s.foodLevel <= 2) {
      stressDeltaPerHour += 6;
      healthDeltaPerHour -= 3;
    }

    // Any hazard that can threaten health or indicates a neglected tank counts toward the
    // post-login grace window (not just NH3/NO2/raw TAN/WROD).
    const shrimpHazard =
      unionizedNh3 > NH3_CHRONIC_THRESHOLD ||
      c.ammonia > 2.0 ||
      c.nitrite > 0.25 ||
      c.nitrate > maxNo3 * 2.5 ||
      (sp.bands.specificGravity
        ? sgDev > 0 && (currentSg < 1.004 || sgDev > 0.004)
        : !inToleratedSoftwater && tdsDev > 100) ||
      (!inToleratedSoftwater && phDev > 0.5) ||
      tempDev > 0 ||
      (s.lifeStage === 'shrimplet' && sp.hatchlingType === 'benthic' && c.biofilm < 25) ||
      s.foodLevel <= 2 ||
      s.status === 'wrod_warning';
    if (shrimpHazard) lethalHazardPresent = true;

    s.stress = clamp(s.stress + stressDeltaPerHour * dtHours, 0, 100);
    s.health = clamp(s.health + healthDeltaPerHour * dtHours, 0, 100);

    // 3. Dropped eggs if berried female is highly stressed
    if (s.isBerried && s.stress > 75 && rng.next() < 0.25 * dtHours) {
      s.isBerried = false;
      s.berriedUntil = null;
      s.berriedFatherId = null;
      events.push({
        type: 'EGGS_DROPPED',
        shrimpId: s.id,
        speciesId: s.speciesId,
        message: `${s.nickname ?? sp.displayName} dropped her eggs due to high stress!`,
      });
    }

    // 4. WROD (White Ring of Death) failed-molt warning & grace window
    // Note: normal faint pre-molt seams & shed exuviae are healthy; WROD occurs when minerals
    // (or <4 dKH in brackish Opae Ula) or extreme stress cause a widened failed-molt carapace split.
    const brackishLowKh = sp.bands.specificGravity !== undefined && c.kh < 4.0;
    const mineralOutOfBand =
      !inToleratedSoftwater &&
      (brackishLowKh || (!sp.bands.specificGravity && (ghDev > 0.5 || khDev > 0.5)));

    if (s.status === 'wrod_warning') {
      if (!mineralOutOfBand && s.stress < 45) {
        // Player stabilized minerals in time — healthy molt completed; the shed exuvia remains
        // in-tank for calcium recycling (reducing WROD risk until it dissolves).
        s.wrodWarningUntil = null;
        s.status = s.stress < 35 ? 'normal' : 'stressed';
        s.health = clamp(s.health + 5, 0, 100);
        const bounds = getVesselDef(tank.vesselId)?.bounds ?? DEFAULT_VESSEL_BOUNDS;
        tank.exuviae.push({
          id: deterministicUuidFromSeed(`${tank.id}:exuvia:${s.id}:${nowMs}`),
          x: Math.round(rng.range(bounds.x + 12, bounds.x + bounds.width - 12)),
          y: Math.round(bounds.substrateY - 2),
          spawnedAt: new Date(nowMs).toISOString(),
        });
      } else if (s.wrodWarningUntil && nowMs >= Date.parse(s.wrodWarningUntil)) {
        if (lethalSuspended) {
          // Offline catch-up (or post-login grace) suppresses the expired WROD death roll.
          // Flag offline suppression so simulateElapsedTime grants the post-login grace window.
          if (isOfflineCatchup) {
            clampedOffline = true;
          }
        } else {
          // Grace window expired during active play
          markShrimpDead(
            s,
            events,
            `${s.nickname ?? sp.displayName} died from a failed molt (White Ring of Death).`,
          );
          continue;
        }
      }
    } else if (mineralOutOfBand || s.stress >= 65) {
      const wrodChancePerHour = (mineralOutOfBand ? 0.06 : 0.03) * wrodRiskMult;
      if (rng.next() < wrodChancePerHour * dtHours) {
        s.status = 'wrod_warning';
        s.wrodWarningUntil = new Date(nowMs + WROD_GRACE_HOURS * 3_600_000).toISOString();
        events.push({
          type: 'WROD_WARNING',
          shrimpId: s.id,
          speciesId: s.speciesId,
          message: `${s.nickname ?? sp.displayName} shows a widened White Ring of Death! Stabilize GH/KH within ${WROD_GRACE_HOURS}h.`,
        });
      }
    }

    // 5. Unguarded HOB filter suction hazard for benthic shrimplets & floating planktonic larvae
    if (hasUnguardedHob && s.lifeStage === 'shrimplet') {
      const suctionRate = sp.hatchlingType === 'planktonic_zoea' ? 0.14 : 0.08;
      if (rng.next() < suctionRate * dtHours) {
        if (lethalSuspended) {
          // Lethal suction death suppressed offline/grace — only flag clamp if a loss would have occurred.
          if (isOfflineCatchup) {
            clampedOffline = true;
          }
        } else {
          markShrimpDead(
            s,
            events,
            `A ${sp.displayName} ${sp.hatchlingType === 'planktonic_zoea' ? 'larva' : 'shrimplet'} was lost to the unguarded HOB filter intake!`,
          );
          continue;
        }
      }
    }

    // 6. Offline Safety Cap & Post-Login Grace vs Active Mortality
    if (lethalSuspended) {
      if (s.health < OFFLINE_HEALTH_FLOOR) {
        s.health = OFFLINE_HEALTH_FLOOR;
        if (isOfflineCatchup) {
          clampedOffline = true;
        }
      }
    } else if (s.health <= 0) {
      markShrimpDead(
        s,
        events,
        `${s.nickname ?? sp.displayName} perished from water conditions.`,
      );
      continue;
    }

    // 7. Update status badge if not in WROD warning
    if (s.status !== 'wrod_warning') {
      if (s.stress >= 50 || s.health < 50) {
        s.status = 'stressed';
      } else if (s.stress <= 20 && s.health >= 80 && s.foodLevel >= 40) {
        s.status = 'thriving';
      } else {
        s.status = 'normal';
      }
    }

  }

  // Once the player has stabilized every hazard (including temperature, nitrate, SG,
  // biofilm starvation, and WROD), end the post-login grace early so the banner/warning
  // do not claim lethal conditions are still paused.
  if (inLoginGrace && !lethalHazardPresent) {
    tank.loginGraceUntil = null;
  }

  return { tank, events, clampedOffline, hazardPresent: lethalHazardPresent };
}

/**
 * Computes osmotic shock deltas and returns a new ShrimpEntity with drip acclimation
 * or shock applied — never mutating the caller's shrimp or tank state.
 */
export function evaluateTransferShock(
  sourceTank: TankState,
  targetTank: TankState,
  shrimp: ShrimpEntity,
  useDripAcclimation: boolean,
  nowMs: number,
  dripMinutes: number,
): {
  shocked: boolean;
  shrimp: ShrimpEntity;
  deltaTds: number;
  deltaSg: number;
  deltaPh: number;
  deltaTemp: number;
} {
  const { deltaTds, deltaSg, deltaPh, deltaTemp } = computeShockDeltas(
    {
      tds: sourceTank.chemistry.tds,
      ph: sourceTank.chemistry.ph,
      temperature: sourceTank.chemistry.temperature,
    },
    {
      tds: targetTank.chemistry.tds,
      ph: targetTank.chemistry.ph,
      temperature: targetTank.chemistry.temperature,
    },
  );

  const brackishTransfer =
    isBrackishTds(sourceTank.chemistry.tds) || isBrackishTds(targetTank.chemistry.tds);

  const needsAcclimation = evaluateShockThresholds(
    0,
    { deltaTds, deltaSg, deltaPh, deltaTemp },
    brackishTransfer,
  ).isShock;

  if (useDripAcclimation) {
    return {
      shocked: false,
      shrimp: {
        ...shrimp,
        acclimatingUntil: new Date(nowMs + dripMinutes * 60_000).toISOString(),
      },
      deltaTds,
      deltaSg,
      deltaPh,
      deltaTemp,
    };
  }

  if (needsAcclimation) {
    return {
      shocked: true,
      shrimp: {
        ...shrimp,
        stress: clamp(shrimp.stress + 50, 0, 100),
        health: clamp(shrimp.health - 35, 5, 100),
        status: 'stressed',
      },
      deltaTds,
      deltaSg,
      deltaPh,
      deltaTemp,
    };
  }

  return { shocked: false, shrimp, deltaTds, deltaSg, deltaPh, deltaTemp };
}
