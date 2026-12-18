import {
  WATER_MIX_PROFILES,
  getConsumableDef,
  getEquipmentDef,
  getSubstrateDef,
  getVesselDef,
} from '../catalog/index.js';
import type {
  InstalledEquipment,
  TankChemistry,
  TankState,
  WaterMixType,
} from '../types/index.js';
import { cloneTankState } from './clone.js';
import {
  AMBIENT_ROOM_TEMP_C,
  BRACKISH_TDS_THRESHOLD,
  EVAPORATION_PCT_PER_DAY,
  SG_TDS_DIVISOR,
  SHOCK_PH_DELTA,
  SHOCK_SG_DELTA,
  SHOCK_TDS_DELTA,
  SHOCK_TEMP_DELTA,
  SHOCK_WATER_CHANGE_PCT,
  TDS_PEN_MAX_PPM,
  clamp,
  roundTo,
} from './constants.js';
import { isTankCycled } from './nitrogen.js';

/**
 * Emerson et al. (1975) aqueous ammonia dissociation equilibrium.
 * Computes toxic un-ionized NH3 (mg/L) from Total Ammonia Nitrogen (TAN, ppm),
 * water pH, and temperature (°C).
 */
export function computeUnionizedNh3(tanPpm: number, ph: number, tempC: number): number {
  if (tanPpm <= 0) return 0;
  const tempK = tempC + 273.15;
  const pKa = 0.09018 + 2729.92 / tempK;
  const fractionNh3 = 1 / (1 + 10 ** (pKa - ph));
  return tanPpm * fractionNh3;
}

/**
 * Stoichiometrically derives conductivity-equivalent TDS (ppm on a 0.64× meter)
 * from General Hardness (GH), Carbonate Hardness (KH), non-hardness dissolved salts
 * (sodium, chloride, sulfates, marine salts), and Nitrate (NO3).
 */
export function computeDerivedTds(
  gh: number,
  kh: number,
  nonHardnessTds: number,
  nitrate = 0,
): number {
  return Math.max(0, gh * 15.5 + kh * 13.5 + nonHardnessTds + nitrate * 0.4);
}

/**
 * Derives brackish/marine Specific Gravity (SG) from total dissolved solids.
 * Freshwater (~0-500 ppm) reads ~1.000; half-strength brackish (~13,500 ppm) reads 1.010 SG.
 */
export function computeSpecificGravity(tds: number): number {
  return roundTo(1.0 + Math.max(0, tds) / SG_TDS_DIVISOR, 4);
}

export function isBrackishTds(tds: number): boolean {
  return tds >= BRACKISH_TDS_THRESHOLD;
}

/**
 * Pure factory for initial tank chemistry based on substrate and cycling status.
 */
export function createInitialTankChemistry(
  substrateId: string,
  options?: { isCycled?: boolean },
): TankChemistry {
  const sub = getSubstrateDef(substrateId);
  if (options?.isCycled) {
    const gh = 7.0;
    const kh = 4.0;
    const nonHardnessTds = 20.0;
    const nitrate = 5.0;
    return {
      ammonia: 0,
      nitrite: 0,
      nitrate,
      ph: 7.2,
      gh,
      kh,
      nonHardnessTds,
      tds: roundTo(computeDerivedTds(gh, kh, nonHardnessTds, nitrate), 1),
      temperature: AMBIENT_ROOM_TEMP_C,
      waterVolumePct: 100,
      aobColony: 90,
      nobColony: 90,
      biofilterPhAffinity: 7.2,
      biofilm: 65,
      algaeLevel: 12,
      waterClarity: 96,
      soilBuffering: sub?.type === 'active' ? 100 : 0,
      soilLeachHours: 0,
      isCycled: true,
      planariaLevel: 0,
    };
  }

  const isActive = sub?.type === 'active';
  const isAlkaline = sub?.type === 'alkaline';
  const ph = isActive ? (sub.targetPh ?? 6.0) : isAlkaline ? (sub.targetPh ?? 8.1) : 7.4;
  const gh = isActive ? 5 : isAlkaline ? 8 : 7;
  const kh = isActive ? 0 : isAlkaline ? 8 : 4;
  const nonHardnessTds = isActive ? 52 : isAlkaline ? 30 : 25;

  return {
    ammonia: 0,
    nitrite: 0,
    nitrate: 0,
    ph,
    gh,
    kh,
    nonHardnessTds,
    tds: roundTo(computeDerivedTds(gh, kh, nonHardnessTds, 0), 1),
    temperature: AMBIENT_ROOM_TEMP_C,
    waterVolumePct: 100,
    aobColony: 2,
    nobColony: 2,
    biofilterPhAffinity: ph,
    biofilm: 5,
    algaeLevel: 5,
    waterClarity: 98,
    soilBuffering: isActive ? 100 : 0,
    soilLeachHours: isActive ? (sub?.leachHours ?? 0) : 0,
    isCycled: false,
    planariaLevel: 0,
  };
}

export interface ShockDeltas {
  deltaTds: number;
  deltaSg: number;
  deltaPh: number;
  deltaTemp: number;
}

export interface ReadingDeltas {
  deltaTds: number | null;
  deltaSg: number | null;
  deltaPh: number | null;
  deltaTemp: number | null;
}

export interface WaterChangeShockReport extends ShockDeltas {
  isShock: boolean;
  stressPenalty: number;
  reasons: string[];
}

export interface PartialReadingsPreview extends ReadingDeltas {
  brackishContext: boolean;
  isShock: boolean;
  reasons: string[];
}

export function getThermostatRange(eq: InstalledEquipment): {
  min: number;
  max: number;
  defaultTemp: number;
} {
  const def = getEquipmentDef(eq.itemId);
  const isHeater = eq.slot === 'heater';
  return {
    min: def?.minTargetTemp ?? (isHeater ? 22 : 19),
    max: def?.maxTargetTemp ?? (isHeater ? 29.5 : 23),
    defaultTemp: isHeater ? 25 : 21,
  };
}

export function resolveThermostatTarget(eq: InstalledEquipment, overrideTemp?: number): number {
  const { min, max, defaultTemp } = getThermostatRange(eq);
  return clamp(overrideTemp ?? eq.targetTemp ?? defaultTemp, min, max);
}

function blendLinear(current: number, incoming: number, fraction: number): number {
  return current * (1 - fraction) + incoming * fraction;
}

export interface ShockInputs {
  tds: number;
  ph: number;
  temperature: number;
}

function optionalAbsoluteDelta(
  before: number | null,
  after: number | null,
  decimals: number,
): number | null {
  if (before == null || after == null) return null;
  return roundTo(Math.abs(after - before), decimals);
}

export function computeShockDeltas(before: ShockInputs, after: ShockInputs): ShockDeltas {
  return {
    deltaTds: Math.abs(after.tds - before.tds),
    deltaSg: roundTo(
      Math.abs(computeSpecificGravity(after.tds) - computeSpecificGravity(before.tds)),
      4,
    ),
    deltaPh: Math.abs(after.ph - before.ph),
    deltaTemp: Math.abs(after.temperature - before.temperature),
  };
}

export function evaluateShockThresholds(
  percent: number,
  deltas: ReadingDeltas,
  brackishContext: boolean,
): { isShock: boolean; stressPenalty: number; reasons: string[] } {
  const { deltaTds, deltaSg, deltaPh, deltaTemp } = deltas;
  const reasons: string[] = [];
  let stressPenalty = 0;

  if (percent > SHOCK_WATER_CHANGE_PCT) {
    reasons.push(`Large water change (${percent}% > ${SHOCK_WATER_CHANGE_PCT}%)`);
    stressPenalty += 18 + (percent - SHOCK_WATER_CHANGE_PCT) * 0.6;
  }
  if (brackishContext) {
    if (deltaSg !== null && deltaSg > SHOCK_SG_DELTA) {
      reasons.push(`ΔSG ${deltaSg.toFixed(4)} (> ${SHOCK_SG_DELTA.toFixed(3)})`);
      stressPenalty += 24;
    }
  } else if (deltaTds !== null && deltaTds > SHOCK_TDS_DELTA) {
    reasons.push(`ΔTDS ${Math.round(deltaTds)} ppm (> ${SHOCK_TDS_DELTA} ppm)`);
    stressPenalty += 22;
  }
  if (deltaPh !== null && deltaPh > SHOCK_PH_DELTA) {
    reasons.push(`ΔpH ${deltaPh.toFixed(2)} (> ${SHOCK_PH_DELTA})`);
    stressPenalty += 24;
  }
  if (deltaTemp !== null && deltaTemp > SHOCK_TEMP_DELTA) {
    reasons.push(`ΔTemp ${deltaTemp.toFixed(1)}°C (> ${SHOCK_TEMP_DELTA}°C)`);
    stressPenalty += 20;
  }

  return {
    isShock: reasons.length > 0,
    stressPenalty: clamp(Math.round(stressPenalty), 0, 60),
    reasons,
  };
}

/**
 * Pure client-safe shock preview using only last-tested readings (and optional liveTemp).
 * Never exposes untested tank chemistry.
 */
export function previewWaterChangeFromReadings(
  readings: { tds?: number | null; salinity?: number | null; ph?: number | null; temp?: number | null },
  percent: number,
  waterMix: WaterMixType,
): PartialReadingsPreview {
  const mix = WATER_MIX_PROFILES[waterMix];
  const frac = clamp(percent, 5, 80) / 100;

  const mixSg = computeSpecificGravity(mix.tds);
  const tdsOverRange = readings.tds != null && readings.tds > TDS_PEN_MAX_PPM;
  const validTds = readings.tds != null && !tdsOverRange ? readings.tds : null;
  const currentTds =
    validTds != null
      ? validTds
      : readings.salinity != null
        ? (readings.salinity - 1.0) * SG_TDS_DIVISOR
        : null;
  const currentSg =
    readings.salinity != null
      ? readings.salinity
      : validTds != null
        ? computeSpecificGravity(validTds)
        : null;

  const nextTds =
    currentTds != null ? roundTo(blendLinear(currentTds, mix.tds, frac), 1) : null;
  const nextSg =
    currentSg != null ? roundTo(blendLinear(currentSg, mixSg, frac), 4) : null;
  const nextPh =
    readings.ph != null ? roundTo(blendLinear(readings.ph, mix.ph, frac), 2) : null;
  const nextTemp =
    readings.temp != null ? roundTo(blendLinear(readings.temp, mix.temperature, frac), 1) : null;

  const deltaTds = optionalAbsoluteDelta(currentTds, nextTds, 1);
  const deltaSg = optionalAbsoluteDelta(currentSg, nextSg, 4);
  const deltaPh = optionalAbsoluteDelta(readings.ph ?? null, nextPh, 2);
  const deltaTemp = optionalAbsoluteDelta(readings.temp ?? null, nextTemp, 1);

  const brackishContext =
    isBrackishTds(mix.tds) ||
    tdsOverRange ||
    (currentTds !== null && isBrackishTds(currentTds));

  const evalResult = evaluateShockThresholds(
    percent,
    { deltaTds, deltaSg, deltaPh, deltaTemp },
    brackishContext,
  );

  return {
    deltaTds,
    deltaSg,
    deltaPh,
    deltaTemp,
    brackishContext,
    isShock: evalResult.isShock,
    reasons: evalResult.reasons,
  };
}

/**
 * Computes water evaporation, stoichiometrically derived ionic TDS, active soil CEC
 * buffering & UGF box depletion, aragonite CaCO3 buffering, botanical tannins (effective
 * in low-KH water), and climate control for a single step of `dtHours`.
 */
export function stepChemistryAndClimate(
  inputTank: TankState,
  dtHours: number,
  nowMs: number,
): { tank: TankState; soilJustExhausted: boolean } {
  const tank = cloneTankState(inputTank);
  const c = tank.chemistry;
  const substrate = getSubstrateDef(tank.substrateId);
  const vessel = getVesselDef(tank.vesselId);
  const stability = vessel?.stabilityFactor ?? 1.0;

  // Prune expired botanicals
  tank.botanicals = tank.botanicals.filter((b) => Date.parse(b.expiresAt) > nowMs);

  // 1. Evaporation concentrates GH, KH, and non-hardness dissolved salts proportionally
  let extraEvapPerDay = 0;
  for (const eq of tank.equipment) {
    extraEvapPerDay += getEquipmentDef(eq.itemId)?.extraEvaporationPctPerDay ?? 0;
  }
  const evapDrop = ((EVAPORATION_PCT_PER_DAY + extraEvapPerDay) / 24) * dtHours;
  const prevVol = c.waterVolumePct;
  const nextVol = clamp(prevVol - evapDrop, 60, 100);
  if (nextVol < prevVol && nextVol > 0) {
    const concentrationRatio = prevVol / nextVol;
    c.gh = clamp(c.gh * concentrationRatio, 0, 40);
    c.kh = clamp(c.kh * concentrationRatio, 0, 25);
    c.nonHardnessTds = clamp(c.nonHardnessTds * concentrationRatio, 0, 35000);
  }
  c.waterVolumePct = nextVol;

  // 2. Botanical tannins (tannins only measurably lower pH in soft, low-KH water < 3 dKH)
  let totalTanninPhDelta = 0;
  for (const bot of tank.botanicals) {
    const def = getConsumableDef(bot.itemId);
    if (def?.tanninPhDelta) {
      totalTanninPhDelta += def.tanninPhDelta;
    }
  }
  const lowKhFactor = clamp((3.0 - c.kh) / 3.0, 0, 1);
  totalTanninPhDelta = clamp(totalTanninPhDelta * lowKhFactor, -0.4, 0);

  // 3. Substrate buffering (Active Aquasoil CEC vs Alkaline Aragonite CaCO3)
  let soilJustExhausted = false;
  if (substrate?.type === 'active') {
    const prevBuffer = c.soilBuffering;
    if (c.soilBuffering > 0) {
      const filter = tank.equipment.find((e) => e.slot === 'filter');
      const depletionMult = filter ? (getEquipmentDef(filter.itemId)?.soilDepletionMult ?? 1.0) : 1.0;
      // UGF boxes run continuous flow through a compact 0.5-1L charge -> faster depletion (2.2x)
      const effectiveDays = Math.max(1, substrate.bufferLifeDays / depletionMult);
      const baseDrainPerHour = 100 / (effectiveDays * 24);

      // CEC sites pull divalent Ca/Mg and release H+ which reacts with bicarbonate (HCO3- + H+ -> H2O + CO2)
      const khNeutralized = Math.min(c.kh, 0.35 * dtHours);
      c.kh = clamp(c.kh - khNeutralized, 0, 20);
      const khDrain = khNeutralized * 3.8 * depletionMult;

      c.soilBuffering = clamp(c.soilBuffering - (baseDrainPerHour * dtHours + khDrain), 0, 100);

      // Buffer pH toward substrate targetPh + tannins
      const targetPh = (substrate.targetPh ?? 6.0) + totalTanninPhDelta * 0.5;
      c.ph = clamp(c.ph + (targetPh - c.ph) * Math.min(1, 0.18 * dtHours), 4.5, 9.0);

      if (prevBuffer > 0 && c.soilBuffering <= 0) {
        soilJustExhausted = true;
      }
    } else {
      // Exhausted active soil drifts slowly back toward neutral ~7.2
      const driftTarget = 7.2 + totalTanninPhDelta;
      c.ph = clamp(c.ph + (driftTarget - c.ph) * Math.min(1, 0.03 * dtHours), 4.5, 9.0);
    }
  } else if (substrate?.type === 'alkaline') {
    // Crushed Aragonite dissolves CaCO3 to hold 8-12 dKH and pH ~8.1 (essential for Opae Ula & Sulawesi!)
    const targetPh = (substrate.targetPh ?? 8.1) + totalTanninPhDelta * 0.25;
    c.ph = clamp(c.ph + (targetPh - c.ph) * Math.min(1, 0.08 * dtHours), 4.5, 9.0);
    const targetKh = 9.5; // Midpoint of the documented 8–12 dKH aragonite buffer range
    if (c.kh < targetKh) {
      c.kh = clamp(c.kh + (targetKh - c.kh) * Math.min(1, 0.12 * dtHours), 0, 20);
    }
  } else if (totalTanninPhDelta < 0) {
    // Inert substrate with botanical tannins gently softens low-KH water
    const targetPh = clamp(7.2 + totalTanninPhDelta, 6.4, 7.6);
    c.ph = clamp(c.ph + (targetPh - c.ph) * Math.min(1, 0.04 * dtHours), 4.5, 9.0);
  }

  // Recompute stoichiometrically derived TDS from current ionic components
  c.tds = computeDerivedTds(c.gh, c.kh, c.nonHardnessTds, c.nitrate);

  // 4. Temperature control (Heater, Chiller, Cooling Fan, Ambient Room Temp)
  const heater = tank.equipment.find((e) => e.slot === 'heater');
  const cooler = tank.equipment.find((e) => e.slot === 'cooler');
  const coolerDef = cooler ? getEquipmentDef(cooler.itemId) : undefined;

  const heaterTarget = heater ? resolveThermostatTarget(heater) : null;

  let targetTemp = AMBIENT_ROOM_TEMP_C;
  if (cooler && coolerDef?.tempControl) {
    const chillerTarget = resolveThermostatTarget(cooler);
    if (heaterTarget !== null) {
      if (heaterTarget <= chillerTarget) {
        targetTemp = clamp(AMBIENT_ROOM_TEMP_C, heaterTarget, chillerTarget);
      } else {
        // Conflicting heater/chiller setpoints settle at their midpoint
        targetTemp = (heaterTarget + chillerTarget) / 2;
      }
    } else {
      targetTemp = Math.min(AMBIENT_ROOM_TEMP_C, chillerTarget);
    }
  } else {
    if (cooler && coolerDef?.tempDelta) {
      targetTemp += coolerDef.tempDelta;
    }
    if (heaterTarget !== null) {
      targetTemp = Math.max(targetTemp, heaterTarget);
    }
  }

  const tempLerp = Math.min(1, (0.28 / stability) * dtHours);
  c.temperature = clamp(c.temperature + (targetTemp - c.temperature) * tempLerp, 14, 34);

  return { tank, soilJustExhausted };
}

/**
 * Previews or applies a partial water change, returning an osmotic shock report.
 */
export function previewWaterChange(
  tank: TankState,
  percent: number,
  waterMix: WaterMixType,
): {
  nextPh: number;
  nextGh: number;
  nextKh: number;
  nextNonHardnessTds: number;
  nextTds: number;
  nextTemp: number;
  nextNitrate: number;
  nextAmmonia: number;
  nextNitrite: number;
  shock: WaterChangeShockReport;
} {
  const c = tank.chemistry;
  const mix = WATER_MIX_PROFILES[waterMix];
  const frac = clamp(percent, 5, 80) / 100;

  const nextPh = roundTo(blendLinear(c.ph, mix.ph, frac), 2);
  const nextGh = roundTo(blendLinear(c.gh, mix.gh, frac), 2);
  const nextKh = roundTo(blendLinear(c.kh, mix.kh, frac), 2);
  const nextNonHardnessTds = roundTo(blendLinear(c.nonHardnessTds, mix.nonHardnessTds, frac), 1);
  const nextTemp = roundTo(blendLinear(c.temperature, mix.temperature, frac), 2);
  const nextNitrate = roundTo(blendLinear(c.nitrate, 0, frac), 2);
  const nextAmmonia = roundTo(blendLinear(c.ammonia, 0, frac), 3);
  const nextNitrite = roundTo(blendLinear(c.nitrite, 0, frac), 3);
  const nextTds = roundTo(
    computeDerivedTds(nextGh, nextKh, nextNonHardnessTds, nextNitrate),
    1,
  );

  const { deltaTds, deltaSg, deltaPh, deltaTemp } = computeShockDeltas(
    { tds: c.tds, ph: c.ph, temperature: c.temperature },
    { tds: nextTds, ph: nextPh, temperature: nextTemp },
  );

  const brackishContext = isBrackishTds(c.tds) || isBrackishTds(mix.tds);
  const evalResult = evaluateShockThresholds(
    percent,
    { deltaTds, deltaSg, deltaPh, deltaTemp },
    brackishContext,
  );

  return {
    nextPh,
    nextGh,
    nextKh,
    nextNonHardnessTds,
    nextTds,
    nextTemp,
    nextNitrate,
    nextAmmonia,
    nextNitrite,
    shock: {
      isShock: evalResult.isShock,
      deltaTds,
      deltaSg,
      deltaPh,
      deltaTemp,
      stressPenalty: evalResult.stressPenalty,
      reasons: evalResult.reasons,
    },
  };
}

export function applyWaterChange(
  tank: TankState,
  percent: number,
  waterMix: WaterMixType,
): { tank: TankState; shock: WaterChangeShockReport } {
  const result = previewWaterChange(tank, percent, waterMix);
  const next = cloneTankState(tank);
  const c = next.chemistry;
  c.ph = result.nextPh;
  c.gh = result.nextGh;
  c.kh = result.nextKh;
  c.nonHardnessTds = result.nextNonHardnessTds;
  c.tds = result.nextTds;
  c.temperature = result.nextTemp;
  c.nitrate = result.nextNitrate;
  c.ammonia = result.nextAmmonia;
  c.nitrite = result.nextNitrite;
  // A partial water change replaces water at the current level; it does not top off evaporation.
  c.waterClarity = clamp(c.waterClarity + percent * 0.4, 0, 100);
  c.isCycled = isTankCycled(next);

  if (result.shock.isShock) {
    for (const s of next.shrimp) {
      if (s.status !== 'dead') {
        s.stress = clamp(s.stress + result.shock.stressPenalty, 0, 100);
      }
    }
  }
  return { tank: next, shock: result.shock };
}

/**
 * Tops off evaporated water back to 100%.
 * Pure RO water dilutes GH/KH/non-hardness ions back to pre-evaporation levels;
 * Tap water adds minerals on top, causing steady TDS creep!
 */
export function applyTopOff(
  tank: TankState,
  waterMix: 'RO_PURE' | 'TAP_DECHLORINATED',
): TankState {
  const next = cloneTankState(tank);
  const c = next.chemistry;
  const currentVol = clamp(c.waterVolumePct, 60, 100);
  if (currentVol >= 99.9) {
    c.waterVolumePct = 100;
    return next;
  }
  const missingFrac = (100 - currentVol) / 100;
  const keepFrac = currentVol / 100;
  const mix = WATER_MIX_PROFILES[waterMix];

  c.gh = roundTo(blendLinear(c.gh, mix.gh, missingFrac), 2);
  c.kh = roundTo(blendLinear(c.kh, mix.kh, missingFrac), 2);
  c.nonHardnessTds = roundTo(blendLinear(c.nonHardnessTds, mix.nonHardnessTds, missingFrac), 1);
  // Evaporation does not shift pH in this model; a pure RO top-off restores the pre-evaporation
  // ionic baseline without dragging alkaline/Sulawesi tanks toward the RO profile's 6.6 pH.
  c.ph =
    waterMix === 'RO_PURE'
      ? roundTo(c.ph, 2)
      : roundTo(blendLinear(c.ph, mix.ph, missingFrac), 2);
  c.tds = roundTo(computeDerivedTds(c.gh, c.kh, c.nonHardnessTds, c.nitrate), 1);
  c.waterVolumePct = 100;
  c.isCycled = isTankCycled(next);
  return next;
}
