import {
  getRequiredTestParams,
  getSubstrateDef,
  isMarketplaceBrackish,
  isTestReadingFresh,
  type SimulationEventType,
  type TankSnapshot,
  type TankSummary,
  type UserProfile,
} from '@shrimply/shared';
import {
  activityKindForEvent,
  type ActivityEntry,
  type ActivityKind,
} from './activityLog';
import {
  LOW_WATER_LEVEL_PCT,
  deriveRankedNextSteps,
  type NextStep,
} from './nextSteps';
import { formatAwayDuration } from './time';
import {
  BRIEFING_LONG_ABSENCE_MS,
  BRIEFING_MIN_ABSENCE_MS,
} from './visitPrefs';

export const MAX_BRIEFING_ITEMS_PER_TANK = 5;
export const BRIEFING_ALGAE_THRESHOLD = 40;
export const BRIEFING_CLARITY_THRESHOLD = 70;
export const BRIEFING_SOIL_LOW_THRESHOLD = 15;

export type BriefingCategory = 'colony' | 'tank' | 'safety';
export type BriefingTone = ActivityKind;

export interface BriefingItem {
  id: string;
  category: BriefingCategory;
  tone: BriefingTone;
  text: string;
}

export interface BriefingTankSection {
  tankId: string;
  tankName: string;
  rackSlot: number;
  isActive: boolean;
  items: BriefingItem[];
}

export interface ReturnBriefingPrimaryAction {
  tankId: string;
  tankName: string;
  step: NextStep;
}

export interface ReturnBriefingCounts {
  hatches: number;
  losses: number;
  warnings: number;
  events: number;
}

export interface ReturnBriefingData {
  awayMs: number;
  awayStartMs: number;
  isCalm: boolean;
  headline: string;
  counts: ReturnBriefingCounts;
  rackLivingCount: number;
  tankCount: number;
  tankSections: BriefingTankSection[];
  primaryAction: ReturnBriefingPrimaryAction | null;
}

export interface ReturnBriefingInput {
  awayMs: number;
  awayStartMs: number;
  nowMs: number;
  entries: readonly ActivityEntry[];
  tanks: readonly TankSummary[];
  snapshots: readonly TankSnapshot[];
  activeTankId: string | null;
  user: UserProfile;
  selectedFoodId: string;
  inspectedTankIds: ReadonlySet<string>;
}

export interface RackPrimaryActionInput {
  snapshots: readonly TankSnapshot[];
  tanks: readonly TankSummary[];
  activeTankId: string | null;
  user: UserProfile;
  selectedFoodId: string;
  nowMs: number;
  inspectedTankIds: ReadonlySet<string>;
}

interface TankRecord {
  id: string;
  name: string;
  rackSlot: number;
  summary?: TankSummary;
  snapshot?: TankSnapshot;
}

const EVENT_CATEGORIES: Partial<Record<SimulationEventType, BriefingCategory>> = {
  OFFLINE_SAFETY_CLAMPED: 'safety',
  SHRIMP_BERRIED: 'colony',
  SHRIMP_HATCHED: 'colony',
  WHIMSICAL_MUTATION: 'colony',
  SHRIMP_MATURED: 'colony',
  WROD_WARNING: 'colony',
  SHRIMP_DIED: 'colony',
  EGGS_DROPPED: 'colony',
  OSMOTIC_SHOCK: 'colony',
  TANK_CYCLED: 'tank',
  SOIL_EXHAUSTED: 'tank',
  AMMONIA_STALL: 'tank',
};

const TONE_RANK: Record<BriefingTone, number> = {
  danger: 0,
  warning: 1,
  success: 2,
  info: 3,
};

function categoryForEvent(type: SimulationEventType): BriefingCategory {
  return EVENT_CATEGORIES[type] ?? 'tank';
}

function classifyWarningReason(reason: string): BriefingCategory {
  if (/offline safety/i.test(reason)) return 'safety';
  if (/wrod|stressed|uncycled|dead/i.test(reason)) return 'colony';
  return 'tank';
}

function isSnapshotTestStale(snapshot: TankSnapshot, nowMs: number): boolean {
  const brackish = isMarketplaceBrackish(snapshot.shrimp, snapshot.lastTestedReadings);
  return getRequiredTestParams(brackish).some(
    (param) => !isTestReadingFresh(snapshot.lastTestedReadings, param, nowMs),
  );
}

function describeEventGroup(
  type: SimulationEventType,
  group: readonly ActivityEntry[],
): { text: string; tone: BriefingTone; category: BriefingCategory; isLoss: boolean } {
  const count = group.length;
  const first = group[0]!;
  const tone = activityKindForEvent(type);
  const category = categoryForEvent(type);

  switch (type) {
    case 'SHRIMP_MATURED':
      return {
        text: count === 1 ? first.message : `${count} juveniles matured into adults`,
        tone,
        category,
        isLoss: false,
      };
    case 'SHRIMP_BERRIED':
      return {
        text: count === 1 ? first.message : `${count} females became berried`,
        tone,
        category,
        isLoss: false,
      };
    case 'SHRIMP_HATCHED':
      return {
        text: count === 1 ? first.message : `${count} clutches hatched`,
        tone,
        category,
        isLoss: false,
      };
    case 'WHIMSICAL_MUTATION':
      return {
        text:
          count === 1
            ? first.message
            : `${count} rare whimsical mutations hatched!`,
        tone,
        category,
        isLoss: false,
      };
    case 'SHRIMP_DIED':
      return {
        text: count === 1 ? first.message : `${count} shrimp died`,
        tone,
        category,
        isLoss: true,
      };
    case 'WROD_WARNING':
      return {
        text:
          count === 1
            ? first.message
            : `${count} shrimp show White Ring of Death warnings`,
        tone,
        category,
        isLoss: false,
      };
    case 'EGGS_DROPPED':
      return {
        text:
          count === 1
            ? first.message
            : `${count} females dropped their egg clutches`,
        tone,
        category,
        isLoss: false,
      };
    default:
      return {
        text: count === 1 ? first.message : `${first.message} (+${count - 1} more)`,
        tone,
        category,
        isLoss: false,
      };
  }
}

export function deriveRackPrimaryAction(
  input: RackPrimaryActionInput,
): ReturnBriefingPrimaryAction | null {
  if (input.snapshots.length === 0) return null;
  const nameById = new Map(input.tanks.map((tank) => [tank.id, tank.name]));
  const rackLivingCount = input.snapshots.reduce(
    (sum, snapshot) =>
      sum + snapshot.shrimp.filter((shrimp) => shrimp.status !== 'dead').length,
    0,
  );
  const ordered = [...input.snapshots].sort(
    (a, b) => a.rackSlot - b.rackSlot || a.id.localeCompare(b.id),
  );

  let best: {
    tankId: string;
    tankName: string;
    priority: number;
    step: NextStep;
  } | null = null;

  for (const snapshot of ordered) {
    const ranked = deriveRankedNextSteps({
      tank: snapshot,
      user: input.user,
      selectedFoodId: input.selectedFoodId,
      nowMs: input.nowMs,
      hasInspectedColony: input.inspectedTankIds.has(snapshot.id),
      rackLivingCount,
    });
    const top = ranked[0];
    if (!top) continue;
    const { priority: _priority, ...step } = top;
    const candidate = {
      tankId: snapshot.id,
      tankName: nameById.get(snapshot.id) ?? snapshot.name,
      priority: top.priority,
      step,
    };
    const candidateIsActive = snapshot.id === input.activeTankId;
    const bestIsActive = best?.tankId === input.activeTankId;
    if (
      !best ||
      candidate.priority < best.priority ||
      (candidate.priority === best.priority && candidateIsActive && !bestIsActive)
    ) {
      best = candidate;
    }
  }

  if (!best) return null;
  return { tankId: best.tankId, tankName: best.tankName, step: best.step };
}

export function deriveReturnBriefing(input: ReturnBriefingInput): ReturnBriefingData {
  const { awayMs, awayStartMs, nowMs } = input;

  const recordsById = new Map<string, TankRecord>();
  for (const tank of input.tanks) {
    recordsById.set(tank.id, {
      id: tank.id,
      name: tank.name,
      rackSlot: tank.rackSlot,
      summary: tank,
    });
  }
  for (const snapshot of input.snapshots) {
    const existing = recordsById.get(snapshot.id);
    if (existing) {
      existing.snapshot = snapshot;
      existing.rackSlot = snapshot.rackSlot;
      if (!existing.name) existing.name = snapshot.name;
    } else {
      recordsById.set(snapshot.id, {
        id: snapshot.id,
        name: snapshot.name,
        rackSlot: snapshot.rackSlot,
        snapshot,
      });
    }
  }

  const relevantEvents = input.entries.filter((entry) => {
    if (entry.type === 'CLIENT_CONFIRM') return false;
    const ms = Date.parse(entry.timestamp);
    return Number.isFinite(ms) && ms >= awayStartMs && ms <= nowMs + 60_000;
  });

  // Ensure tanks mentioned by events but missing from summaries/snapshots still appear.
  for (const entry of relevantEvents) {
    if (entry.tankId && !recordsById.has(entry.tankId)) {
      recordsById.set(entry.tankId, {
        id: entry.tankId,
        name: entry.tankName ?? entry.tankId,
        rackSlot: 9999,
      });
    }
  }

  const records = [...recordsById.values()].sort(
    (a, b) => a.rackSlot - b.rackSlot || a.id.localeCompare(b.id),
  );
  const nameToId = new Map(records.map((record) => [record.name, record.id]));

  const eventsByTank = new Map<string, ActivityEntry[]>();
  for (const entry of relevantEvents) {
    let tankId: string | null = null;
    if (entry.tankId && recordsById.has(entry.tankId)) {
      tankId = entry.tankId;
    } else if (entry.tankName) {
      tankId = nameToId.get(entry.tankName) ?? null;
    } else if (records.length === 1) {
      tankId = records[0]!.id;
    }
    if (!tankId) continue;
    const bucket = eventsByTank.get(tankId);
    if (bucket) bucket.push(entry);
    else eventsByTank.set(tankId, [entry]);
  }

  const hatches = relevantEvents.filter((entry) => entry.type === 'SHRIMP_HATCHED').length;
  const losses = relevantEvents.filter((entry) => entry.type === 'SHRIMP_DIED').length;
  let warnings = 0;
  const tankSections: BriefingTankSection[] = [];

  for (const record of records) {
    const tankEvents = eventsByTank.get(record.id) ?? [];
    const grouped = new Map<SimulationEventType, ActivityEntry[]>();
    for (const event of tankEvents) {
      if (event.type === 'CLIENT_CONFIRM') continue;
      const bucket = grouped.get(event.type);
      if (bucket) bucket.push(event);
      else grouped.set(event.type, [event]);
    }
    const eventTypesPresent = new Set<SimulationEventType>(grouped.keys());
    const rawItems: Array<{ item: BriefingItem; order: number; signal: boolean }> = [];
    let order = 0;

    const pushItem = (
      idSuffix: string,
      category: BriefingCategory,
      tone: BriefingTone,
      text: string,
      countsAsWarning: boolean,
    ) => {
      rawItems.push({
        item: {
          id: `${record.id}-${idSuffix}`,
          category,
          tone,
          text,
        },
        order,
        signal: countsAsWarning,
      });
      order += 1;
      if (countsAsWarning) warnings += 1;
    };

    for (const [type, group] of grouped) {
      const described = describeEventGroup(type, group);
      rawItems.push({
        item: {
          id: `${record.id}-event-${type}`,
          category: described.category,
          tone: described.tone,
          text: described.text,
        },
        order,
        signal: false,
      });
      order += 1;
      if (
        !described.isLoss &&
        (described.tone === 'warning' || described.tone === 'danger')
      ) {
        warnings += 1;
      }
    }

    const { snapshot, summary } = record;
    if (snapshot) {
      const living = snapshot.shrimp.filter((shrimp) => shrimp.status !== 'dead');
      const deadCount = snapshot.shrimp.length - living.length;
      if (deadCount > 0 && !eventTypesPresent.has('SHRIMP_DIED')) {
        pushItem(
          'dead',
          'colony',
          'danger',
          deadCount === 1
            ? 'Dead shrimp needs removal.'
            : `${deadCount} dead shrimp need removal.`,
          true,
        );
      }
      const wrodCount = living.filter((shrimp) => shrimp.status === 'wrod_warning').length;
      if (wrodCount > 0 && !eventTypesPresent.has('WROD_WARNING')) {
        pushItem(
          'wrod',
          'colony',
          'danger',
          wrodCount === 1
            ? 'A shrimp shows a White Ring of Death warning.'
            : `${wrodCount} shrimp show White Ring of Death warnings.`,
          true,
        );
      }
      const stressedCount = living.filter((shrimp) => shrimp.status === 'stressed').length;
      if (stressedCount > 0) {
        pushItem(
          'stressed',
          'colony',
          'warning',
          stressedCount === 1
            ? 'A shrimp is stressed and hiding.'
            : `${stressedCount} shrimp are stressed and hiding.`,
          true,
        );
      }
      if (!snapshot.isCycled && living.length > 0) {
        pushItem(
          'uncycled',
          'tank',
          'warning',
          'Tank is not fully cycled with shrimp inside.',
          true,
        );
      }
      const graceUntilMs = snapshot.loginGraceUntil
        ? Date.parse(snapshot.loginGraceUntil)
        : NaN;
      if (
        Number.isFinite(graceUntilMs) &&
        graceUntilMs > nowMs &&
        !eventTypesPresent.has('OFFLINE_SAFETY_CLAMPED')
      ) {
        pushItem(
          'offline-grace',
          'safety',
          'danger',
          'Offline Safety Cap is active — act within the grace window.',
          true,
        );
      }
      if (snapshot.waterVolumePct < LOW_WATER_LEVEL_PCT) {
        const tone: BriefingTone = snapshot.waterVolumePct < 88 ? 'warning' : 'info';
        pushItem(
          'low-water',
          'tank',
          tone,
          `Water level is ${Math.round(snapshot.waterVolumePct)}% — top-off recommended.`,
          tone === 'warning',
        );
      }
      if (isSnapshotTestStale(snapshot, nowMs)) {
        pushItem(
          'stale-tests',
          'tank',
          'warning',
          'Water tests are missing or stale (>24h).',
          true,
        );
      }
      if (snapshot.algaeLevel >= BRIEFING_ALGAE_THRESHOLD) {
        pushItem('algae', 'tank', 'info', 'Algae is building on the glass.', false);
      }
      if (snapshot.waterClarity < BRIEFING_CLARITY_THRESHOLD) {
        const tone: BriefingTone =
          snapshot.waterClarity < 60 ? 'warning' : 'info';
        pushItem(
          'clarity',
          'tank',
          tone,
          `Water clarity is down to ${Math.round(snapshot.waterClarity)}%.`,
          tone === 'warning',
        );
      }
      const activeSoil =
        getSubstrateDef(snapshot.substrateId)?.type === 'active';
      if (
        activeSoil &&
        snapshot.soilBuffering <= BRIEFING_SOIL_LOW_THRESHOLD &&
        !eventTypesPresent.has('SOIL_EXHAUSTED')
      ) {
        pushItem(
          'soil',
          'tank',
          'warning',
          'Active aquasoil buffer is nearly exhausted.',
          true,
        );
      }
    } else if (summary) {
      if (summary.hasWarning && summary.warningReason) {
        const tone: BriefingTone =
          summary.warningSeverity === 'red'
            ? 'danger'
            : summary.warningSeverity === 'amber'
              ? 'warning'
              : 'info';
        pushItem(
          'warning',
          classifyWarningReason(summary.warningReason),
          tone,
          summary.warningReason,
          tone === 'danger' || tone === 'warning',
        );
      }
      if (summary.hasStaleTests && summary.warningReason !== 'Tests stale (>24h)') {
        pushItem(
          'stale-tests',
          'tank',
          'warning',
          'Water tests are missing or stale (>24h).',
          true,
        );
      }
    }

    const visibleItems = rawItems
      .sort(
        (a, b) =>
          TONE_RANK[a.item.tone] - TONE_RANK[b.item.tone] || a.order - b.order,
      )
      .slice(0, MAX_BRIEFING_ITEMS_PER_TANK)
      .map((entry) => entry.item);

    if (visibleItems.length > 0) {
      tankSections.push({
        tankId: record.id,
        tankName: record.name,
        rackSlot: record.rackSlot,
        isActive: record.id === input.activeTankId,
        items: visibleItems,
      });
    }
  }

  const rackLivingCount = records.reduce((sum, record) => {
    if (record.snapshot) {
      return (
        sum +
        record.snapshot.shrimp.filter((shrimp) => shrimp.status !== 'dead').length
      );
    }
    return sum + (record.summary?.livingCount ?? 0);
  }, 0);

  const isCalm = losses === 0 && warnings === 0;
  const parts = [`Away ${formatAwayDuration(awayMs)}`];
  if (hatches > 0) parts.push(`${hatches} ${hatches === 1 ? 'hatch' : 'hatches'}`);
  if (losses > 0) parts.push(`${losses} ${losses === 1 ? 'loss' : 'losses'}`);
  if (warnings > 0) parts.push(`${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`);
  if (parts.length === 1) {
    parts.push(
      isCalm
        ? 'all calm'
        : `${relevantEvents.length} ${relevantEvents.length === 1 ? 'update' : 'updates'}`,
    );
  }

  return {
    awayMs,
    awayStartMs,
    isCalm,
    headline: parts.join(' · '),
    counts: {
      hatches,
      losses,
      warnings,
      events: relevantEvents.length,
    },
    rackLivingCount,
    tankCount: records.length,
    tankSections,
    primaryAction: deriveRackPrimaryAction({
      snapshots: input.snapshots,
      tanks: input.tanks,
      activeTankId: input.activeTankId,
      user: input.user,
      selectedFoodId: input.selectedFoodId,
      nowMs,
      inspectedTankIds: input.inspectedTankIds,
    }),
  };
}

export function shouldShowReturnBriefing(params: {
  awayMs: number;
  briefing: Pick<ReturnBriefingData, 'counts'>;
}): boolean {
  const { awayMs, briefing } = params;
  if (!Number.isFinite(awayMs) || awayMs < BRIEFING_MIN_ABSENCE_MS) return false;
  if (awayMs >= BRIEFING_LONG_ABSENCE_MS) return true;
  return briefing.counts.events > 0 || briefing.counts.warnings > 0;
}
