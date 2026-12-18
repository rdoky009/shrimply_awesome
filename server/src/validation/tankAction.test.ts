import { describe, expect, it } from 'vitest';
import { parseTankAction } from './tankAction.js';

describe('parseTankAction (Hardcore Breeder actions)', () => {
  it('accepts valid TEST_WATER, WATER_CHANGE, TRANSFER_SHRIMP, and FEED payloads', () => {
    expect(parseTankAction({ type: 'TEST_WATER', kitType: 'master' })).toEqual({
      type: 'TEST_WATER',
      kitType: 'master',
    });
    expect(
      parseTankAction({ type: 'WATER_CHANGE', percent: 20, waterMix: 'RO_GH_ONLY' }),
    ).toEqual({
      type: 'WATER_CHANGE',
      percent: 20,
      waterMix: 'RO_GH_ONLY',
    });
    expect(
      parseTankAction({
        type: 'TRANSFER_SHRIMP',
        shrimpId: 's1',
        targetTankId: 't2',
        useDripAcclimation: true,
      }),
    ).toEqual({
      type: 'TRANSFER_SHRIMP',
      shrimpId: 's1',
      targetTankId: 't2',
      useDripAcclimation: true,
    });
    expect(parseTankAction({ type: 'FEED', foodItemId: 'food_snowflake', x: 140, y: 150 })).toEqual({
      type: 'FEED',
      foodItemId: 'food_snowflake',
      x: 140,
      y: 150,
    });
    expect(parseTankAction({ type: 'CHECK_SALINITY' })).toEqual({ type: 'CHECK_SALINITY' });
    expect(parseTankAction({ type: 'PREP_SULAWESI_85' })).toEqual({ type: 'PREP_SULAWESI_85' });
    expect(parseTankAction({ type: 'HOT_SWAP_UGF', substrateId: 'sub_active_amazonia' })).toEqual({
      type: 'HOT_SWAP_UGF',
      substrateId: 'sub_active_amazonia',
    });
    expect(
      parseTankAction({ type: 'WATER_CHANGE', percent: 20, waterMix: 'RO_SULAWESI_75' }),
    ).toEqual({
      type: 'WATER_CHANGE',
      percent: 20,
      waterMix: 'RO_SULAWESI_75',
    });
  });

  it('accepts optional water conditioner and cull tank designation payloads', () => {
    expect(
      parseTankAction({
        type: 'WATER_CHANGE',
        percent: 20,
        waterMix: 'TAP_DECHLORINATED',
        useConditioner: true,
      }),
    ).toEqual({
      type: 'WATER_CHANGE',
      percent: 20,
      waterMix: 'TAP_DECHLORINATED',
      useConditioner: true,
    });
    expect(parseTankAction({ type: 'SET_CULL_TANK', isCull: true })).toEqual({
      type: 'SET_CULL_TANK',
      isCull: true,
    });
    expect(parseTankAction({ type: 'SET_CULL_TANK', isCull: 'yes' })).toBeNull();
  });

  it('rejects out-of-range water changes and invalid mixes', () => {
    expect(parseTankAction({ type: 'WATER_CHANGE', percent: 95, waterMix: 'RO_PURE' })).toBeNull();
    expect(parseTankAction({ type: 'WATER_CHANGE', percent: 20, waterMix: 'INVALID' })).toBeNull();
    expect(parseTankAction({ type: 'TEST_WATER', kitType: 'unknown' })).toBeNull();
  });
});
