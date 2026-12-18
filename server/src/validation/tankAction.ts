import { WATER_MIX_PROFILES, type TankAction, type WaterMixType } from '@shrimply/shared';

const VALID_WATER_MIXES = new Set<string>(Object.keys(WATER_MIX_PROFILES));
const VALID_LAYERS = new Set(['background', 'midground', 'surface']);

export function parseTankAction(body: unknown): TankAction | null {
  if (!body || typeof body !== 'object') return null;
  const raw = body as Record<string, unknown>;
  const type = raw.type;
  if (typeof type !== 'string') return null;

  switch (type) {
    case 'TEST_WATER':
      if (raw.kitType !== 'master' && raw.kitType !== 'gh_kh') return null;
      return { type, kitType: raw.kitType };

    case 'CHECK_TDS':
    case 'CHECK_SALINITY':
    case 'PREP_SULAWESI_85':
      return { type };

    case 'WATER_CHANGE':
      if (
        typeof raw.percent !== 'number' ||
        !Number.isFinite(raw.percent) ||
        raw.percent < 5 ||
        raw.percent > 80 ||
        typeof raw.waterMix !== 'string' ||
        !VALID_WATER_MIXES.has(raw.waterMix) ||
        (raw.useConditioner !== undefined && typeof raw.useConditioner !== 'boolean')
      ) {
        return null;
      }
      if (raw.useConditioner === true) {
        return {
          type,
          percent: Math.round(raw.percent),
          waterMix: raw.waterMix as WaterMixType,
          useConditioner: true,
        };
      }
      return {
        type,
        percent: Math.round(raw.percent),
        waterMix: raw.waterMix as WaterMixType,
      };

    case 'TOP_OFF':
      if (raw.waterMix !== 'RO_PURE' && raw.waterMix !== 'TAP_DECHLORINATED') return null;
      return { type, waterMix: raw.waterMix };

    case 'DOSE_AMMONIA':
    case 'DOSE_BACTERIA':
    case 'RINSE_SPONGE':
      return { type };

    case 'SEED_SPONGE':
      if (typeof raw.sourceTankId !== 'string' || !raw.sourceTankId) return null;
      return { type, sourceTankId: raw.sourceTankId };

    case 'FEED':
      if (typeof raw.foodItemId !== 'string' || !raw.foodItemId) return null;
      return {
        type,
        foodItemId: raw.foodItemId,
        x: typeof raw.x === 'number' && Number.isFinite(raw.x) ? raw.x : undefined,
        y: typeof raw.y === 'number' && Number.isFinite(raw.y) ? raw.y : undefined,
      };

    case 'EAT_PELLET':
      if (typeof raw.pelletId !== 'string' || typeof raw.shrimpId !== 'string') return null;
      return { type, pelletId: raw.pelletId, shrimpId: raw.shrimpId };

    case 'SCRAPE_ALGAE':
      return {
        type,
        amount: typeof raw.amount === 'number' && Number.isFinite(raw.amount) ? raw.amount : undefined,
      };

    case 'INSTALL_EQUIPMENT':
      if (typeof raw.itemId !== 'string' || !raw.itemId) return null;
      return {
        type,
        itemId: raw.itemId,
        targetTemp:
          typeof raw.targetTemp === 'number' && Number.isFinite(raw.targetTemp)
            ? raw.targetTemp
            : undefined,
      };

    case 'SET_TEMP':
      if (typeof raw.targetTemp !== 'number' || !Number.isFinite(raw.targetTemp)) return null;
      return {
        type,
        targetTemp: raw.targetTemp,
        slot: raw.slot === 'heater' || raw.slot === 'cooler' ? raw.slot : undefined,
      };

    case 'ADD_BOTANICAL':
      if (typeof raw.itemId !== 'string' || !raw.itemId) return null;
      return { type, itemId: raw.itemId };

    case 'RESET_SUBSTRATE':
    case 'HOT_SWAP_UGF':
      if (typeof raw.substrateId !== 'string' || !raw.substrateId) return null;
      return { type, substrateId: raw.substrateId };

    case 'TRANSFER_SHRIMP':
      if (
        typeof raw.shrimpId !== 'string' ||
        typeof raw.targetTankId !== 'string' ||
        typeof raw.useDripAcclimation !== 'boolean'
      ) {
        return null;
      }
      return {
        type,
        shrimpId: raw.shrimpId,
        targetTankId: raw.targetTankId,
        useDripAcclimation: raw.useDripAcclimation,
      };

    case 'REMOVE_DEAD_SHRIMP':
      if (typeof raw.shrimpId !== 'string' || !raw.shrimpId) return null;
      return { type, shrimpId: raw.shrimpId };

    case 'RENAME_TANK':
      if (typeof raw.name !== 'string' || raw.name.trim().length < 1 || raw.name.trim().length > 40) {
        return null;
      }
      return { type, name: raw.name.trim() };

    case 'RENAME_SHRIMP':
      if (typeof raw.shrimpId !== 'string' || typeof raw.nickname !== 'string') return null;
      return { type, shrimpId: raw.shrimpId, nickname: raw.nickname.trim().slice(0, 24) };

    case 'SET_CULL_TANK':
      if (typeof raw.isCull !== 'boolean') return null;
      return { type, isCull: raw.isCull };

    case 'PLACE_DECOR':
      if (
        typeof raw.itemId !== 'string' ||
        typeof raw.x !== 'number' ||
        !Number.isFinite(raw.x) ||
        typeof raw.y !== 'number' ||
        !Number.isFinite(raw.y)
      ) {
        return null;
      }
      return {
        type,
        itemId: raw.itemId,
        x: Math.round(raw.x),
        y: Math.round(raw.y),
        layer:
          typeof raw.layer === 'string' && VALID_LAYERS.has(raw.layer)
            ? (raw.layer as 'background' | 'midground' | 'surface')
            : undefined,
      };

    case 'MOVE_DECOR':
      if (
        typeof raw.placedDecorId !== 'string' ||
        typeof raw.x !== 'number' ||
        !Number.isFinite(raw.x) ||
        typeof raw.y !== 'number' ||
        !Number.isFinite(raw.y)
      ) {
        return null;
      }
      return { type, placedDecorId: raw.placedDecorId, x: Math.round(raw.x), y: Math.round(raw.y) };

    case 'FLIP_DECOR':
    case 'REMOVE_DECOR':
      if (typeof raw.placedDecorId !== 'string' || !raw.placedDecorId) return null;
      return { type, placedDecorId: raw.placedDecorId };

    case 'EQUIP_HAT':
      if (
        typeof raw.shrimpId !== 'string' ||
        (raw.hatId !== null && typeof raw.hatId !== 'string')
      ) {
        return null;
      }
      return { type, shrimpId: raw.shrimpId, hatId: raw.hatId };

    default:
      return null;
  }
}
