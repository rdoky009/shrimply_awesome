import { describe, expect, it } from 'vitest';
import type {
  LastTestedReadings,
  ShrimpEntity,
  TankSnapshot,
  TankSummary,
  UserProfile,
} from '@shrimply/shared';
import type { ActivityEntry } from './activityLog';
import {
  deriveRackPrimaryAction,
  deriveReturnBriefing,
  shouldShowReturnBriefing,
  type ReturnBriefingInput,
} from './returnBriefing';

const NOW_MS = Date.parse('2026-01-01T12:00:00.000Z');
const NOW_ISO = new Date(NOW_MS).toISOString();
const FRESH_ISO = new Date(NOW_MS - 60_000).toISOString();
const AWAY_START_MS = NOW_MS - 2 * 3_600_000;

function freshReadings(overrides: Partial<LastTestedReadings> = {}): LastTestedReadings {
  return {
    ammonia: { value: 0, testedAt: FRESH_ISO },
    nitrite: { value: 0, testedAt: FRESH_ISO },
    nitrate: { value: 5, testedAt: FRESH_ISO },
    ph: { value: 7.2, testedAt: FRESH_ISO },
    gh: { value: 7, testedAt: FRESH_ISO },
    kh: { value: 4, testedAt: FRESH_ISO },
    tds: { value: 185, testedAt: FRESH_ISO },
    ...overrides,
  };
}

function makeShrimp(overrides: Partial<ShrimpEntity> = {}): ShrimpEntity {
  return {
    id: 's1',
    speciesId: 'neo_red_cherry',
    nickname: 'Ruby',
    sex: 'female',
    colorLine: 'red',
    gradeScore: 55,
    beeAlleles: null,
    tigerAlleles: null,
    eyeAlleles: null,
    patternGene: null,
    motherId: null,
    fatherId: null,
    lifeStage: 'adult',
    health: 100,
    stress: 5,
    foodLevel: 75,
    status: 'thriving',
    wrodWarningUntil: null,
    isSaddled: false,
    isBerried: false,
    berriedUntil: null,
    berriedFatherId: null,
    acclimatingUntil: null,
    hatId: null,
    bornAt: FRESH_ISO,
    ...overrides,
  };
}

function makeSnapshot(overrides: Partial<TankSnapshot> = {}): TankSnapshot {
  return {
    id: 't1',
    rackSlot: 1,
    name: 'Tank #1',
    vesselId: 'tank_5gal_starter',
    substrateId: 'sub_inert_gravel',
    isCycled: true,
    waterVolumePct: 100,
    algaeLevel: 10,
    waterClarity: 95,
    soilBuffering: 0,
    biofilm: 65,
    liveTemp: 22,
    isHeaterActive: false,
    hasActiveZoomies: false,
    lastTestedReadings: freshReadings(),
    equipment: [],
    botanicals: [],
    shrimp: [makeShrimp()],
    pellets: [],
    exuviae: [],
    decor: [],
    isPublic: false,
    shareSlug: null,
    isCullTank: false,
    loginGraceUntil: null,
    lastSimulatedAt: NOW_ISO,
    ...overrides,
  };
}

function makeSummary(
  snapshot: TankSnapshot,
  overrides: Partial<TankSummary> = {},
): TankSummary {
  const living = snapshot.shrimp.filter((s) => s.status !== 'dead').length;
  return {
    id: snapshot.id,
    rackSlot: snapshot.rackSlot,
    name: snapshot.name,
    vesselId: snapshot.vesselId,
    substrateId: snapshot.substrateId,
    isCycled: snapshot.isCycled,
    shrimpCount: snapshot.shrimp.length,
    livingCount: living,
    hasWarning: false,
    warningSeverity: 'none',
    warningReason: null,
    hasStaleTests: false,
    liveTemp: snapshot.liveTemp,
    hasMatureSponge: false,
    isCullTank: false,
    loginGraceUntil: snapshot.loginGraceUntil ?? null,
    ...overrides,
  };
}

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'u1',
    email: 'breeder@example.com',
    username: 'Breeder',
    cashCents: 3500,
    reputation: 0,
    hasRodiUnit: false,
    hasTdsPen: false,
    hasDripKit: false,
    hasRefractometer: false,
    sulawesi85PrepReadyAt: null,
    sulawesi85BatchesReady: 0,
    maxRackSlots: 8,
    lastRescueAt: null,
    inventory: {
      tool_liquid_test_kit: 5,
      tool_gh_kh_kit: 5,
      food_basic_pellet: 10,
    },
    ...overrides,
  };
}

function entry(overrides: Partial<ActivityEntry>): ActivityEntry {
  return {
    id: `e-${Math.random()}`,
    type: 'SHRIMP_MATURED',
    kind: 'success',
    message: 'A shrimplet matured into an adult!',
    timestamp: new Date(AWAY_START_MS + 30 * 60_000).toISOString(),
    tankId: 't1',
    tankName: 'Tank #1',
    fingerprint: `fp-${Math.random()}`,
    ...overrides,
  };
}

function makeInput(overrides: Partial<ReturnBriefingInput> = {}): ReturnBriefingInput {
  const snapshot = makeSnapshot();
  const summary = makeSummary(snapshot);
  return {
    awayMs: NOW_MS - AWAY_START_MS,
    awayStartMs: AWAY_START_MS,
    nowMs: NOW_MS,
    entries: [],
    tanks: [summary],
    snapshots: [snapshot],
    activeTankId: snapshot.id,
    user: makeUser(),
    selectedFoodId: 'food_basic_pellet',
    inspectedTankIds: new Set(['t1']),
    ...overrides,
  };
}

describe('shouldShowReturnBriefing', () => {
  it('suppresses absences under 30 minutes', () => {
    expect(
      shouldShowReturnBriefing({
        awayMs: 29 * 60_000,
        briefing: { counts: { hatches: 3, losses: 1, warnings: 2, events: 5 } },
      }),
    ).toBe(false);
  });

  it('shows at 30m+ only when events or warnings are notable', () => {
    expect(
      shouldShowReturnBriefing({
        awayMs: 30 * 60_000,
        briefing: { counts: { hatches: 0, losses: 0, warnings: 0, events: 0 } },
      }),
    ).toBe(false);
    expect(
      shouldShowReturnBriefing({
        awayMs: 30 * 60_000,
        briefing: { counts: { hatches: 0, losses: 0, warnings: 0, events: 1 } },
      }),
    ).toBe(true);
    expect(
      shouldShowReturnBriefing({
        awayMs: 45 * 60_000,
        briefing: { counts: { hatches: 0, losses: 0, warnings: 1, events: 0 } },
      }),
    ).toBe(true);
  });

  it('always shows at 8h+, even when quiet', () => {
    expect(
      shouldShowReturnBriefing({
        awayMs: 8 * 3_600_000,
        briefing: { counts: { hatches: 0, losses: 0, warnings: 0, events: 0 } },
      }),
    ).toBe(true);
  });
});

describe('deriveReturnBriefing', () => {
  it('aggregates away events per tank, ignores old/confirm entries, and counts outcomes', () => {
    const t1 = makeSnapshot({ shrimp: [makeShrimp({ id: 'a' })] });
    const t2 = makeSnapshot({
      id: 't2',
      rackSlot: 2,
      name: 'Tank #2',
      shrimp: [],
    });
    const briefing = deriveReturnBriefing(
      makeInput({
        tanks: [makeSummary(t1), makeSummary(t2)],
        snapshots: [t1, t2],
        entries: [
          entry({
            type: 'SHRIMP_HATCHED',
            kind: 'success',
            message: 'Ruby hatched 3 shrimplets!',
            tankId: 't1',
            tankName: 'Tank #1',
          }),
          entry({
            type: 'SHRIMP_MATURED',
            message: 'A Red Cherry shrimplet matured into an adult!',
            tankId: 't1',
            tankName: 'Tank #1',
          }),
          entry({
            type: 'SHRIMP_MATURED',
            message: 'A Red Cherry shrimplet matured into an adult!',
            tankId: 't1',
            tankName: 'Tank #1',
          }),
          entry({
            type: 'SHRIMP_DIED',
            kind: 'danger',
            message: 'A Red Cherry shrimp died.',
            tankId: 't2',
            tankName: 'Tank #2',
          }),
          entry({
            timestamp: new Date(AWAY_START_MS - 60_000).toISOString(),
            tankId: 't1',
            message: 'Old event before absence',
          }),
          entry({
            type: 'CLIENT_CONFIRM',
            message: 'Dropped food.',
            tankId: 't1',
          }),
        ],
      }),
    );

    expect(briefing.counts).toEqual({ hatches: 1, losses: 1, warnings: 0, events: 4 });
    expect(briefing.headline).toBe('Away 2h · 1 hatch · 1 loss');
    expect(briefing.isCalm).toBe(false);
    expect(briefing.tankSections.map((s) => s.tankId)).toEqual(['t1', 't2']);
    const t1Texts = briefing.tankSections[0]!.items.map((i) => i.text);
    expect(t1Texts).toContain('Ruby hatched 3 shrimplets!');
    expect(t1Texts).toContain('2 juveniles matured into adults');
    expect(briefing.tankSections[1]!.items[0]).toMatchObject({
      tone: 'danger',
      text: 'A Red Cherry shrimp died.',
    });
  });

  it('derives urgent current visible-state flags without leaking untested chemistry', () => {
    const snapshot = makeSnapshot({
      waterVolumePct: 84,
      lastTestedReadings: {},
      shrimp: [
        makeShrimp({ id: 'dead', status: 'dead' }),
        makeShrimp({ id: 'wrod', status: 'wrod_warning' }),
        makeShrimp({ id: 'stress', status: 'stressed' }),
      ],
    });
    const summary = makeSummary(snapshot, {
      hasWarning: true,
      warningSeverity: 'red',
      warningReason: 'WROD Warning!',
      hasStaleTests: true,
    });
    const briefing = deriveReturnBriefing(
      makeInput({
        tanks: [summary],
        snapshots: [snapshot],
        entries: [],
      }),
    );
    const texts = briefing.tankSections[0]!.items.map((i) => i.text).join(' | ');
    expect(texts).toContain('Dead shrimp needs removal.');
    expect(texts).toContain('White Ring of Death warning');
    expect(texts).toContain('stressed and hiding');
    expect(texts).toContain('Water level is 84%');
    expect(texts).toContain('Water tests are missing or stale');
    expect(texts.toLowerCase()).not.toContain('ammonia');
    expect(texts).not.toContain('7.2');
    expect(briefing.counts.warnings).toBeGreaterThan(0);
  });

  it('reports visible tank drift (algae, clarity, exhausted soil) without treating it as raw chemistry', () => {
    const snapshot = makeSnapshot({
      algaeLevel: 55,
      waterClarity: 55,
      substrateId: 'sub_active_stratum',
      soilBuffering: 10,
    });
    const briefing = deriveReturnBriefing(
      makeInput({
        tanks: [makeSummary(snapshot)],
        snapshots: [snapshot],
        entries: [],
      }),
    );
    const texts = briefing.tankSections[0]!.items.map((i) => i.text).join(' | ');
    expect(texts).toContain('Algae is building');
    expect(texts).toContain('clarity is down');
    expect(texts).toContain('aquasoil buffer');
  });

  it('produces a calm long-absence summary with colony counts and empty sections', () => {
    const briefing = deriveReturnBriefing(
      makeInput({ awayMs: 9 * 3_600_000, awayStartMs: NOW_MS - 9 * 3_600_000 }),
    );
    expect(briefing.isCalm).toBe(true);
    expect(briefing.headline).toBe('Away 9h · all calm');
    expect(briefing.tankSections).toEqual([]);
    expect(briefing.rackLivingCount).toBe(1);
    expect(briefing.tankCount).toBe(1);
    expect(
      shouldShowReturnBriefing({
        awayMs: 9 * 3_600_000,
        briefing,
      }),
    ).toBe(true);
  });

  it('falls back to summary warnings when a snapshot is unavailable', () => {
    const snapshot = makeSnapshot();
    const summary = makeSummary(snapshot, {
      hasWarning: true,
      warningSeverity: 'amber',
      warningReason: 'Tests stale (>24h)',
      hasStaleTests: true,
    });
    const briefing = deriveReturnBriefing(
      makeInput({ tanks: [summary], snapshots: [], activeTankId: null }),
    );
    expect(briefing.tankSections[0]!.items).toHaveLength(1);
    expect(briefing.tankSections[0]!.items[0]!.text).toBe('Tests stale (>24h)');
  });
});

describe('deriveRackPrimaryAction', () => {
  it('picks the highest-priority step across tanks and strips the internal priority', () => {
    const t1 = makeSnapshot({ id: 't1', rackSlot: 1, name: 'Tank #1' });
    const t2 = makeSnapshot({
      id: 't2',
      rackSlot: 2,
      name: 'Tank #2',
      shrimp: [makeShrimp({ id: 'dead', status: 'dead' })],
    });
    const action = deriveRackPrimaryAction({
      snapshots: [t1, t2],
      tanks: [makeSummary(t1), makeSummary(t2)],
      activeTankId: 't1',
      user: makeUser(),
      selectedFoodId: 'food_basic_pellet',
      nowMs: NOW_MS,
      inspectedTankIds: new Set(['t1', 't2']),
    });
    expect(action?.tankId).toBe('t2');
    expect(action?.tankName).toBe('Tank #2');
    expect(action?.step.id).toBe('remove-dead');
    expect(action?.step).not.toHaveProperty('priority');
  });

  it('prefers the active tank on equal priority ties', () => {
    const t1 = makeSnapshot({
      id: 't1',
      rackSlot: 1,
      name: 'Tank #1',
      shrimp: [makeShrimp({ id: 'wrod1', status: 'wrod_warning' })],
    });
    const t2 = makeSnapshot({
      id: 't2',
      rackSlot: 2,
      name: 'Tank #2',
      shrimp: [makeShrimp({ id: 'wrod2', status: 'wrod_warning' })],
    });
    const action = deriveRackPrimaryAction({
      snapshots: [t1, t2],
      tanks: [makeSummary(t1), makeSummary(t2)],
      activeTankId: 't2',
      user: makeUser(),
      selectedFoodId: 'food_basic_pellet',
      nowMs: NOW_MS,
      inspectedTankIds: new Set(['t1', 't2']),
    });
    expect(action?.tankId).toBe('t2');
    expect(action?.step.id).toBe('wrod');
  });
});
