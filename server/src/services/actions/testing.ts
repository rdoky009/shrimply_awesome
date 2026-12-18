import {
  applyCheckSalinity,
  applyCheckTds,
  applyTestWater,
} from '@shrimply/shared';
import { ServiceError } from '../../errors.js';
import { consumeOrThrow, type ActionHandlerMap } from './types.js';

type TestingHandlers = Pick<ActionHandlerMap, 'TEST_WATER' | 'CHECK_TDS' | 'CHECK_SALINITY'>;

export const TESTING_HANDLERS: TestingHandlers = {
  async TEST_WATER(ctx, action) {
    const { client, userId, nowIso } = ctx;
    const itemId =
      action.kitType === 'master' ? 'tool_liquid_test_kit' : 'tool_gh_kh_kit';
    await consumeOrThrow(
      client,
      userId,
      itemId,
      `Out of ${action.kitType === 'master' ? 'Master Liquid Test Kit' : 'GH/KH Drop Kit'} reagents! Buy more in the Shop.`,
    );
    ctx.tank = applyTestWater(ctx.tank, action.kitType, nowIso);
  },

  async CHECK_TDS(ctx) {
    if (!ctx.user.hasTdsPen) {
      throw new ServiceError(400, 'Buy a Digital TDS Pen in the Shop to measure TDS.');
    }
    ctx.tank = applyCheckTds(ctx.tank, ctx.nowIso);
  },

  async CHECK_SALINITY(ctx) {
    if (!ctx.user.hasRefractometer) {
      throw new ServiceError(
        400,
        'Buy an Optical Salinity Refractometer in the Shop to measure brackish Specific Gravity.',
      );
    }
    ctx.tank = applyCheckSalinity(ctx.tank, ctx.nowIso);
  },
};
