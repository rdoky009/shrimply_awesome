import {
  WATER_MIX_PROFILES,
  getConsumableDef,
  getDecorItem,
  getEquipmentDef,
  getHatItem,
  getSubstrateDef,
  type SimulationEvent,
  type SimulationEventType,
  type TankAction,
} from '@shrimply/shared';

export const MAX_ACTIVITY_ENTRIES = 80;
export const ACTIVITY_DEDUPE_WINDOW_MS = 5_000;

export type ActivityKind = 'success' | 'warning' | 'danger' | 'info';

export interface ActivityEntry {
  id: string;
  type: SimulationEventType | 'CLIENT_CONFIRM';
  kind: ActivityKind;
  message: string;
  timestamp: string;
  tankId?: string;
  tankName?: string;
  fingerprint: string;
}

export interface ActivityContext {
  tankId?: string | null;
  tankName?: string | null;
  /** Optional id → name map for rack events that carry their own event.tankId. */
  tankNames?: Readonly<Record<string, string>>;
  timestamp: string;
  maxEntries?: number;
}

const DANGER_EVENTS: ReadonlySet<SimulationEventType> = new Set([
  'SHRIMP_DIED',
  'WROD_WARNING',
  'EGGS_DROPPED',
  'OSMOTIC_SHOCK',
  'OFFLINE_SAFETY_CLAMPED',
  'AMMONIA_STALL',
]);

const WARNING_EVENTS: ReadonlySet<SimulationEventType> = new Set(['SOIL_EXHAUSTED']);

const SUCCESS_EVENTS: ReadonlySet<SimulationEventType> = new Set([
  'TANK_COMMISSIONED',
  'TANK_CYCLED',
  'SPONGE_SEEDED',
  'SPONGE_RINSED',
  'SULAWESI_85_PREP_STARTED',
  'UGF_HOT_SWAPPED',
  'STARTER_RESCUE',
  'SHRIMP_BERRIED',
  'SHRIMP_HATCHED',
  'WHIMSICAL_MUTATION',
  'SHRIMP_MATURED',
  'CULL_TANK_SET',
]);

export function activityKindForEvent(type: SimulationEventType): ActivityKind {
  if (DANGER_EVENTS.has(type)) return 'danger';
  if (WARNING_EVENTS.has(type)) return 'warning';
  if (SUCCESS_EVENTS.has(type)) return 'success';
  return 'info';
}

function fingerprintForEvent(event: SimulationEvent): string {
  return `${event.type}|${event.message}|${event.shrimpId ?? ''}|${event.speciesId ?? ''}`;
}

function capEntries(
  entries: readonly ActivityEntry[],
  maxEntries: number | undefined,
): ActivityEntry[] {
  const limit = Math.max(1, Math.floor(maxEntries ?? MAX_ACTIVITY_ENTRIES));
  if (entries.length <= limit) return [...entries];
  return entries.slice(entries.length - limit);
}

export interface AppendSimulationEventsResult {
  entries: ActivityEntry[];
  appended: SimulationEvent[];
}

function eventOccurredAt(event: SimulationEvent, fallback: string): string {
  if (!event.occurredAt) return fallback;
  const parsed = Date.parse(event.occurredAt);
  if (Number.isNaN(parsed)) return fallback;
  return new Date(parsed).toISOString();
}

export function appendSimulationEventsDetailed(
  existing: readonly ActivityEntry[],
  events: readonly SimulationEvent[],
  context: ActivityContext,
): AppendSimulationEventsResult {
  if (events.length === 0) {
    return { entries: existing as ActivityEntry[], appended: [] };
  }

  const usedExistingIds = new Set<string>();
  const toAppend: Array<{ event: SimulationEvent; fingerprint: string; timestamp: string }> = [];
  for (const event of events) {
    const fingerprint = fingerprintForEvent(event);
    const eventTimestamp = eventOccurredAt(event, context.timestamp);
    const eventTimeMs = Date.parse(eventTimestamp);
    const matched = existing.find((entry) => {
      if (entry.fingerprint !== fingerprint || usedExistingIds.has(entry.id)) return false;
      if (!Number.isFinite(eventTimeMs)) return entry.timestamp === eventTimestamp;
      const entryTimeMs = Date.parse(entry.timestamp);
      return (
        Number.isFinite(entryTimeMs) &&
        Math.abs(entryTimeMs - eventTimeMs) <= ACTIVITY_DEDUPE_WINDOW_MS
      );
    });
    if (matched) {
      usedExistingIds.add(matched.id);
      continue;
    }
    toAppend.push({ event, fingerprint, timestamp: eventTimestamp });
  }

  if (toAppend.length === 0) {
    return { entries: existing as ActivityEntry[], appended: [] };
  }

  const appendedEntries = toAppend.map(
    ({ event, fingerprint, timestamp }, index): ActivityEntry => {
      const tankId = event.tankId ?? context.tankId ?? undefined;
      const tankName =
        (tankId ? context.tankNames?.[tankId] : undefined) ??
        (event.tankId && event.tankId !== context.tankId ? undefined : context.tankName) ??
        undefined;
      return {
        id: `${context.timestamp}-${existing.length + index}-${event.type}`,
        type: event.type,
        kind: activityKindForEvent(event.type),
        message: event.message,
        timestamp,
        tankId,
        tankName,
        fingerprint,
      };
    },
  );

  return {
    entries: capEntries([...existing, ...appendedEntries], context.maxEntries),
    appended: toAppend.map(({ event }) => event),
  };
}

export function appendSimulationEvents(
  existing: readonly ActivityEntry[],
  events: readonly SimulationEvent[],
  context: ActivityContext,
): ActivityEntry[] {
  return appendSimulationEventsDetailed(existing, events, context).entries;
}

export function appendClientConfirmation(
  existing: readonly ActivityEntry[],
  params: {
    message: string;
    kind?: ActivityKind;
    tankId?: string | null;
    tankName?: string | null;
    timestamp: string;
    maxEntries?: number;
  },
): ActivityEntry[] {
  const entry: ActivityEntry = {
    id: `${params.timestamp}-${existing.length}-CLIENT_CONFIRM`,
    type: 'CLIENT_CONFIRM',
    kind: params.kind ?? 'info',
    message: params.message,
    timestamp: params.timestamp,
    tankId: params.tankId ?? undefined,
    tankName: params.tankName ?? undefined,
    fingerprint: `CLIENT_CONFIRM|${params.message}`,
  };
  return capEntries([...existing, entry], params.maxEntries);
}

export function describeActionConfirmation(action: TankAction): string | null {
  switch (action.type) {
    case 'TEST_WATER':
      return action.kitType === 'master'
        ? 'Water test complete — TAN, NO2, NO3, and pH updated.'
        : 'GH/KH test complete — readings updated.';
    case 'CHECK_TDS':
      return 'TDS check complete — reading updated.';
    case 'CHECK_SALINITY':
      return 'Refractometer reading complete — salinity updated.';
    case 'WATER_CHANGE': {
      const mixName =
        WATER_MIX_PROFILES[action.waterMix]?.displayName ?? action.waterMix;
      return `Performed ${action.percent}% water change (${mixName}).`;
    }
    case 'TOP_OFF':
      return action.waterMix === 'RO_PURE'
        ? 'Topped off evaporation with pure RO water.'
        : 'Topped off evaporation with dechlorinated tap water.';
    case 'DOSE_AMMONIA':
      return 'Dosed liquid ammonia (+2.0 ppm TAN).';
    case 'DOSE_BACTERIA':
      return 'Dosed bottled nitrifying bacteria.';
    case 'FEED':
      return `Dropped ${
        getConsumableDef(action.foodItemId)?.displayName ?? 'food'
      } into the tank.`;
    case 'SCRAPE_ALGAE':
      return 'Scrubbed algae from the glass.';
    case 'INSTALL_EQUIPMENT':
      return `${getEquipmentDef(action.itemId)?.displayName ?? 'Equipment'} installed.`;
    case 'SET_TEMP':
      return `Thermostat target set to ${action.targetTemp}°C.`;
    case 'ADD_BOTANICAL':
      return `${
        getConsumableDef(action.itemId)?.displayName ?? 'Botanical'
      } added to the tank.`;
    case 'RESET_SUBSTRATE':
      return `Substrate reset to ${
        getSubstrateDef(action.substrateId)?.displayName ?? action.substrateId
      }.`;
    case 'TRANSFER_SHRIMP':
      return action.useDripAcclimation
        ? 'Shrimp transferred with drip acclimation.'
        : 'Shrimp transferred.';
    case 'REMOVE_DEAD_SHRIMP':
      return 'Removed dead shrimp from the tank.';
    case 'RENAME_TANK':
      return `Tank renamed to ${action.name}.`;
    case 'RENAME_SHRIMP':
      return 'Shrimp nickname saved.';
    case 'PLACE_DECOR':
      return `Placed ${
        getDecorItem(action.itemId)?.displayName ?? 'decor'
      } in the tank.`;
    case 'MOVE_DECOR':
      return 'Decor moved.';
    case 'FLIP_DECOR':
      return 'Decor flipped.';
    case 'REMOVE_DECOR':
      return 'Decor returned to inventory.';
    case 'EQUIP_HAT':
      return action.hatId === null
        ? 'Shrimp hat removed.'
        : `Equipped ${getHatItem(action.hatId)?.displayName ?? 'hat'}.`;
    case 'EAT_PELLET':
    case 'PREP_SULAWESI_85':
    case 'SEED_SPONGE':
    case 'RINSE_SPONGE':
    case 'HOT_SWAP_UGF':
    case 'SET_CULL_TANK':
      return null;
    default:
      return null;
  }
}
