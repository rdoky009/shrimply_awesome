import { describe, expect, it } from 'vitest';
import { parseTankAction } from './tankAction.js';

describe('parseTankAction', () => {
  it('accepts valid actions and strips client-supplied IDs from FEED and PLACE_DECOR', () => {
    expect(parseTankAction({ type: 'FEED' })).toEqual({ type: 'FEED' });
    expect(parseTankAction({ type: 'FEED', x: 140, pelletId: 'spoofed-id' })).toEqual({
      type: 'FEED',
      x: 140,
    });
    expect(parseTankAction({ type: 'EAT_PELLET', pelletId: 'pel1', shrimpId: 's1' })).toEqual({
      type: 'EAT_PELLET',
      pelletId: 'pel1',
      shrimpId: 's1',
    });
    expect(
      parseTankAction({ type: 'EAT_PELLET', pelletId: 'pel1', shrimpId: 's1', bites: 2 }),
    ).toEqual({
      type: 'EAT_PELLET',
      pelletId: 'pel1',
      shrimpId: 's1',
      bites: 2,
    });
    expect(parseTankAction({ type: 'REFRESH_WATER' })).toEqual({ type: 'REFRESH_WATER' });
    expect(parseTankAction({ type: 'SCRAPE_ALGAE', amount: 15 })).toEqual({
      type: 'SCRAPE_ALGAE',
      amount: 15,
    });
    expect(parseTankAction({ type: 'COLLECT_PEARL', collectibleId: 'p1' })).toEqual({
      type: 'COLLECT_PEARL',
      collectibleId: 'p1',
    });
    expect(parseTankAction({ type: 'EQUIP_HAT', shrimpId: 's1', hatId: null })).toEqual({
      type: 'EQUIP_HAT',
      shrimpId: 's1',
      hatId: null,
    });
    expect(parseTankAction({ type: 'EQUIP_HAT', shrimpId: 's1', hatId: 'hat_top_hat' })).toEqual({
      type: 'EQUIP_HAT',
      shrimpId: 's1',
      hatId: 'hat_top_hat',
    });
    expect(
      parseTankAction({
        type: 'PLACE_DECOR',
        decorId: 'marimo_moss_ball',
        x: 120,
        y: 130,
        placedDecorId: 'spoofed-uuid',
      }),
    ).toEqual({
      type: 'PLACE_DECOR',
      decorId: 'marimo_moss_ball',
      x: 120,
      y: 130,
    });
    expect(
      parseTankAction({ type: 'MOVE_DECOR', placedDecorId: 'd1', x: 100, y: 120 }),
    ).toEqual({ type: 'MOVE_DECOR', placedDecorId: 'd1', x: 100, y: 120 });
    expect(parseTankAction({ type: 'FLIP_DECOR', placedDecorId: 'd1' })).toEqual({
      type: 'FLIP_DECOR',
      placedDecorId: 'd1',
    });
    expect(parseTankAction({ type: 'REMOVE_DECOR', placedDecorId: 'd1' })).toEqual({
      type: 'REMOVE_DECOR',
      placedDecorId: 'd1',
    });
  });

  it('rejects malformed, missing, out-of-range, and non-finite payloads', () => {
    expect(parseTankAction(null)).toBeNull();
    expect(parseTankAction([])).toBeNull();
    expect(parseTankAction({ type: 'UNKNOWN' })).toBeNull();
    expect(parseTankAction({ type: 'FEED', amount: 25 })).toBeNull();
    expect(parseTankAction({ type: 'FEED', amount: -1 })).toBeNull();
    expect(parseTankAction({ type: 'FEED', amount: Number.NaN })).toBeNull();
    expect(parseTankAction({ type: 'FEED', x: Number.NaN })).toBeNull();
    expect(parseTankAction({ type: 'FEED', x: Number.POSITIVE_INFINITY })).toBeNull();
    expect(parseTankAction({ type: 'EAT_PELLET', pelletId: '', shrimpId: 's1' })).toBeNull();
    expect(parseTankAction({ type: 'EAT_PELLET', pelletId: 'p1', shrimpId: '' })).toBeNull();
    expect(parseTankAction({ type: 'EAT_PELLET', pelletId: 'p1', shrimpId: 's1', bites: 0 })).toBeNull();
    expect(parseTankAction({ type: 'EAT_PELLET', pelletId: 'p1', shrimpId: 's1', bites: 4 })).toBeNull();
    expect(parseTankAction({ type: 'EAT_PELLET', pelletId: 'p1', shrimpId: 's1', bites: 1.5 })).toBeNull();
    expect(parseTankAction({ type: 'REFRESH_WATER', amount: 30 })).toBeNull();
    expect(parseTankAction({ type: 'REFRESH_WATER', amount: 150 })).toBeNull();
    expect(parseTankAction({ type: 'SCRAPE_ALGAE' })).toBeNull();
    expect(parseTankAction({ type: 'SCRAPE_ALGAE', amount: 0 })).toBeNull();
    expect(parseTankAction({ type: 'SCRAPE_ALGAE', amount: -5 })).toBeNull();
    expect(parseTankAction({ type: 'SCRAPE_ALGAE', amount: Number.POSITIVE_INFINITY })).toBeNull();
    expect(parseTankAction({ type: 'COLLECT_PEARL', collectibleId: '' })).toBeNull();
    expect(parseTankAction({ type: 'EQUIP_HAT', shrimpId: 's1', hatId: 123 })).toBeNull();
    expect(parseTankAction({ type: 'PLACE_DECOR', decorId: 'marimo_moss_ball', x: 100 })).toBeNull();
    expect(
      parseTankAction({ type: 'PLACE_DECOR', decorId: 'marimo_moss_ball', x: Number.NaN, y: 100 }),
    ).toBeNull();
    expect(parseTankAction({ type: 'MOVE_DECOR', placedDecorId: '', x: 10, y: 10 })).toBeNull();
    expect(parseTankAction({ type: 'FLIP_DECOR' })).toBeNull();
    expect(parseTankAction({ type: 'REMOVE_DECOR', placedDecorId: 42 })).toBeNull();
  });
});
