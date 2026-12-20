import { describe, expect, it } from 'vitest';
import type { SimulationEvent, SimulationEventType, TankAction } from '@shrimply/shared';
import {
  ACTIVITY_DEDUPE_WINDOW_MS,
  MAX_ACTIVITY_ENTRIES,
  activityKindForEvent,
  appendClientConfirmation,
  appendSimulationEvents,
  appendSimulationEventsDetailed,
  describeActionConfirmation,
} from './activityLog';

const T0 = '2026-01-01T00:00:00.000Z';

function event(overrides: Partial<SimulationEvent> = {}): SimulationEvent {
  return {
    type: 'TANK_CYCLED',
    message: 'Tank #1 has finished cycling!',
    ...overrides,
  };
}

function atOffset(ms: number): string {
  return new Date(Date.parse(T0) + ms).toISOString();
}

describe('activityKindForEvent', () => {
  it('maps event types to activity kinds', () => {
    expect(activityKindForEvent('SHRIMP_DIED')).toBe('danger');
    expect(activityKindForEvent('WROD_WARNING')).toBe('danger');
    expect(activityKindForEvent('SOIL_EXHAUSTED')).toBe('warning');
    expect(activityKindForEvent('TANK_CYCLED')).toBe('success');
    expect(activityKindForEvent('SHRIMP_HATCHED')).toBe('success');
    expect(activityKindForEvent('TANK_COMMISSIONED')).toBe('success');
    expect(activityKindForEvent('CULL_TANK_SET')).toBe('success');
    expect(activityKindForEvent('UNKNOWN_EVENT' as SimulationEventType)).toBe('info');
  });
});

describe('appendSimulationEvents', () => {
  it('appends events in order with context and timestamp', () => {
    const events = [
      event({ type: 'TANK_CYCLED', message: 'First' }),
      event({ type: 'SPONGE_SEEDED', message: 'Second', shrimpId: 's1', speciesId: 'neo_red_cherry' }),
    ];
    const result = appendSimulationEvents([], events, {
      tankId: 't1',
      tankName: 'Tank #1',
      timestamp: T0,
    });
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      type: 'TANK_CYCLED',
      kind: 'success',
      message: 'First',
      timestamp: T0,
      tankId: 't1',
      tankName: 'Tank #1',
    });
    expect(result[1]?.fingerprint).toContain('s1');
    expect(result[0]?.id).not.toBe(result[1]?.id);

    const existing = result;
    expect(appendSimulationEvents(existing, [], { timestamp: atOffset(1000) })).toBe(existing);
  });

  it('dedupes repeated events within window even when interleaved', () => {
    const a = event({ type: 'SHRIMP_HATCHED', message: 'Ruby hatched 2 shrimplets!' });
    const c = event({ type: 'TANK_CYCLED', message: 'Tank #1 cycled.' });
    let log = appendSimulationEvents([], [a, c], { timestamp: T0 });
    expect(log).toHaveLength(2);

    // Same event arrives again after an intervening entry (e.g. overlapping responses).
    log = appendSimulationEvents(log, [a], { timestamp: atOffset(1000) });
    expect(log).toHaveLength(2);

    const detailed = appendSimulationEventsDetailed(log, [c], {
      timestamp: atOffset(1500),
    });
    expect(detailed.entries).toHaveLength(2);
    expect(detailed.appended).toEqual([]);
  });

  it('preserves same-batch duplicates and allows repeats after the dedupe window', () => {
    const a = event({ type: 'SHRIMP_HATCHED', message: 'Ruby hatched 2 shrimplets!' });
    let log = appendSimulationEvents([], [a, a], { timestamp: T0 });
    expect(log).toHaveLength(2);

    const duplicate = appendSimulationEventsDetailed(log, [a, a], {
      timestamp: atOffset(1000),
    });
    expect(duplicate.entries).toHaveLength(2);
    expect(duplicate.appended).toEqual([]);

    const later = appendSimulationEventsDetailed(duplicate.entries, [a], {
      timestamp: atOffset(8000),
    });
    expect(later.entries).toHaveLength(3);
    expect(later.appended).toEqual([a]);
    expect(ACTIVITY_DEDUPE_WINDOW_MS).toBe(5000);
  });

  it('caps entries retaining newest', () => {
    const events = [1, 2, 3, 4, 5].map((n) =>
      event({ type: 'SHRIMP_MATURED', message: `Event ${n}` }),
    );
    const result = appendSimulationEvents([], events, {
      timestamp: T0,
      maxEntries: 3,
    });
    expect(result).toHaveLength(3);
    expect(result.map((e) => e.message)).toEqual(['Event 3', 'Event 4', 'Event 5']);
  });

  it('uses the default entry cap', () => {
    const events = Array.from({ length: 100 }, (_, i) =>
      event({ type: 'SHRIMP_MATURED', message: `Event ${i}` }),
    );
    const result = appendSimulationEvents([], events, { timestamp: T0 });
    expect(result).toHaveLength(MAX_ACTIVITY_ENTRIES);
    expect(result[result.length - 1]?.message).toBe('Event 99');
  });

  it('prefers occurredAt and event tankId while resolving names from the rack map', () => {
    const occurredAt = atOffset(-3 * 3_600_000);
    const result = appendSimulationEvents(
      [],
      [
        event({
          type: 'SHRIMP_HATCHED',
          message: 'Tank #2 hatched shrimplets!',
          tankId: 't2',
          occurredAt,
        }),
      ],
      {
        timestamp: T0,
        tankId: 't1',
        tankName: 'Tank #1',
        tankNames: { t2: 'Tank #2' },
      },
    );
    expect(result[0]).toMatchObject({
      timestamp: occurredAt,
      tankId: 't2',
      tankName: 'Tank #2',
    });
  });

  it('dedupes delayed historical events by occurredAt, not arrival time', () => {
    const occurredAt = atOffset(-2 * 3_600_000);
    const delayed = event({
      type: 'SHRIMP_MATURED',
      message: 'A shrimplet matured into an adult!',
      tankId: 't1',
      occurredAt,
    });
    const first = appendSimulationEvents([], [delayed], { timestamp: T0 });
    expect(first).toHaveLength(1);

    const redelivered = appendSimulationEventsDetailed(first, [delayed], {
      timestamp: atOffset(20_000),
    });
    expect(redelivered.entries).toHaveLength(1);
    expect(redelivered.appended).toEqual([]);
  });
});

describe('appendClientConfirmation', () => {
  it('appends client confirmations with kind and context', () => {
    const defaultKind = appendClientConfirmation([], {
      message: 'Dropped Basic Shrimp Pellets into the tank.',
      timestamp: T0,
      tankId: 't1',
      tankName: 'Tank #1',
    });
    expect(defaultKind).toHaveLength(1);
    expect(defaultKind[0]).toMatchObject({
      type: 'CLIENT_CONFIRM',
      kind: 'info',
      message: 'Dropped Basic Shrimp Pellets into the tank.',
      tankId: 't1',
      tankName: 'Tank #1',
      timestamp: T0,
    });

    const success = appendClientConfirmation(defaultKind, {
      message: 'Sold 3 shrimp!',
      kind: 'success',
      timestamp: atOffset(1000),
      maxEntries: 2,
    });
    expect(success).toHaveLength(2);
    expect(success[1]?.kind).toBe('success');
    expect(success[0]?.message).toBe('Dropped Basic Shrimp Pellets into the tank.');
  });
});

describe('describeActionConfirmation', () => {
  it('describes confirmations for actions without server events', () => {
    const feed: TankAction = { type: 'FEED', foodItemId: 'food_basic_pellet' };
    expect(describeActionConfirmation(feed)).toContain('Basic Shrimp Pellets');

    expect(describeActionConfirmation({ type: 'TEST_WATER', kitType: 'master' })).toContain('TAN');
    expect(
      describeActionConfirmation({ type: 'TEST_WATER', kitType: 'gh_kh' }),
    ).toBe('GH/KH test complete — readings updated.');
    expect(describeActionConfirmation({ type: 'TOP_OFF', waterMix: 'RO_PURE' })).toContain(
      'pure RO',
    );
    expect(describeActionConfirmation({ type: 'SCRAPE_ALGAE', amount: 12 })).toBeTruthy();

    const silentActions: TankAction[] = [
      { type: 'EAT_PELLET', pelletId: 'p1', shrimpId: 's1' },
      { type: 'SEED_SPONGE', sourceTankId: 't2' },
      { type: 'HOT_SWAP_UGF', substrateId: 'sub_active_stratum' },
      { type: 'SET_CULL_TANK', isCull: true },
    ];
    for (const action of silentActions) {
      expect(describeActionConfirmation(action)).toBeNull();
    }
  });
});
