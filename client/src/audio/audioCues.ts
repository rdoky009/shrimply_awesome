import type { SimulationEvent, TankAction } from '@shrimply/shared';

export type CozyCue =
  | 'feed'
  | 'net'
  | 'scrape'
  | 'vial'
  | 'pour'
  | 'cash'
  | 'positive'
  | 'danger';

/** Maps player-initiated tank actions to a single optional synthesized sound cue. */
export function pickActionCue(action: TankAction): CozyCue | null {
  switch (action.type) {
    case 'FEED':
      return 'feed';
    case 'SCRAPE_ALGAE':
      return 'scrape';
    case 'WATER_CHANGE':
    case 'TOP_OFF':
      return 'pour';
    case 'TEST_WATER':
    case 'CHECK_TDS':
    case 'CHECK_SALINITY':
      return 'vial';
    default:
      return null;
  }
}

const POSITIVE_EVENT_TYPES: ReadonlySet<SimulationEvent['type']> = new Set([
  'SHRIMP_HATCHED',
  'WHIMSICAL_MUTATION',
  'TANK_CYCLED',
]);

const DANGER_EVENT_TYPES: ReadonlySet<SimulationEvent['type']> = new Set([
  'SHRIMP_DIED',
  'WROD_WARNING',
  'EGGS_DROPPED',
  'OSMOTIC_SHOCK',
  'OFFLINE_SAFETY_CLAMPED',
  'AMMONIA_STALL',
]);

/** Picks at most one sting per appended event batch; danger wins over positive. */
export function pickEventSting(
  events: readonly SimulationEvent[],
): 'positive' | 'danger' | null {
  let positive = false;
  for (const event of events) {
    if (DANGER_EVENT_TYPES.has(event.type)) return 'danger';
    if (POSITIVE_EVENT_TYPES.has(event.type)) positive = true;
  }
  return positive ? 'positive' : null;
}
