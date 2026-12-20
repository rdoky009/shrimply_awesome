import { describe, expect, it } from 'vitest';
import type { SimulationEvent, TankAction } from '@shrimply/shared';
import { pickActionCue, pickEventSting } from './audioCues';

function event(type: SimulationEvent['type']): SimulationEvent {
  return { type, message: type };
}

describe('pickActionCue', () => {
  it('maps core tactile actions to cues and leaves other actions silent', () => {
    const cases: Array<[TankAction, string | null]> = [
      [{ type: 'FEED', foodItemId: 'food_basic_pellet' }, 'feed'],
      [{ type: 'SCRAPE_ALGAE', amount: 12 }, 'scrape'],
      [{ type: 'WATER_CHANGE', percent: 20, waterMix: 'TAP_DECHLORINATED' }, 'pour'],
      [{ type: 'TOP_OFF', waterMix: 'RO_PURE' }, 'pour'],
      [{ type: 'TEST_WATER', kitType: 'master' }, 'vial'],
      [{ type: 'CHECK_TDS' }, 'vial'],
      [{ type: 'CHECK_SALINITY' }, 'vial'],
      [{ type: 'DOSE_AMMONIA' }, null],
      [{ type: 'RENAME_TANK', name: 'Shrimp Town' }, null],
    ];
    for (const [action, expected] of cases) {
      expect(pickActionCue(action)).toBe(expected);
    }
  });
});

describe('pickEventSting', () => {
  it('returns positive for hatching, whimsical mutation and cycling', () => {
    expect(pickEventSting([event('SHRIMP_HATCHED')])).toBe('positive');
    expect(pickEventSting([event('WHIMSICAL_MUTATION')])).toBe('positive');
    expect(pickEventSting([event('TANK_CYCLED')])).toBe('positive');
  });

  it('prefers danger when a batch contains both danger and positive events', () => {
    expect(
      pickEventSting([event('SHRIMP_HATCHED'), event('SHRIMP_DIED')]),
    ).toBe('danger');
    expect(pickEventSting([event('WROD_WARNING')])).toBe('danger');
    expect(pickEventSting([event('OFFLINE_SAFETY_CLAMPED')])).toBe('danger');
  });

  it('returns null for neutral or unrelated events', () => {
    expect(pickEventSting([])).toBeNull();
    expect(pickEventSting([event('SHRIMP_MATURED'), event('SOIL_EXHAUSTED')])).toBeNull();
  });
});
