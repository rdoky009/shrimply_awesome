import { SIM_CONFIG, type TankAction } from '@shrimply/shared';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Validates and normalizes an incoming HTTP request body into a strict `TankAction`.
 * Returns `null` if the payload is malformed or contains invalid field types/bounds.
 */
export function parseTankAction(body: unknown): TankAction | null {
  if (!isRecord(body) || typeof body.type !== 'string') {
    return null;
  }

  switch (body.type) {
    case 'FEED': {
      if (body.amount !== undefined) return null;
      if (body.x !== undefined && !isFiniteNumber(body.x)) return null;
      // Intentionally ignore client-supplied `pelletId` so the DB always assigns a fresh UUID.
      return body.x !== undefined ? { type: 'FEED', x: body.x } : { type: 'FEED' };
    }
    case 'EAT_PELLET': {
      if (!isNonEmptyString(body.pelletId) || !isNonEmptyString(body.shrimpId)) return null;
      if (body.bites !== undefined) {
        if (
          typeof body.bites !== 'number' ||
          !Number.isInteger(body.bites) ||
          body.bites < 1 ||
          body.bites > SIM_CONFIG.PELLET_INITIAL_BITES
        ) {
          return null;
        }
        return {
          type: 'EAT_PELLET',
          pelletId: body.pelletId,
          shrimpId: body.shrimpId,
          bites: body.bites,
        };
      }
      return { type: 'EAT_PELLET', pelletId: body.pelletId, shrimpId: body.shrimpId };
    }
    case 'REFRESH_WATER': {
      if (body.amount !== undefined) return null;
      return { type: 'REFRESH_WATER' };
    }
    case 'SCRAPE_ALGAE': {
      if (!isFiniteNumber(body.amount) || body.amount <= 0 || body.amount > 100) return null;
      return { type: 'SCRAPE_ALGAE', amount: body.amount };
    }
    case 'COLLECT_PEARL': {
      if (!isNonEmptyString(body.collectibleId)) return null;
      return { type: 'COLLECT_PEARL', collectibleId: body.collectibleId };
    }
    case 'EQUIP_HAT': {
      if (!isNonEmptyString(body.shrimpId)) return null;
      if (body.hatId !== null && !isNonEmptyString(body.hatId)) return null;
      return { type: 'EQUIP_HAT', shrimpId: body.shrimpId, hatId: body.hatId };
    }
    case 'PLACE_DECOR': {
      if (!isNonEmptyString(body.decorId)) return null;
      if (!isFiniteNumber(body.x) || !isFiniteNumber(body.y)) return null;
      // Intentionally ignore client-supplied `placedDecorId` so the DB always assigns a fresh UUID.
      return { type: 'PLACE_DECOR', decorId: body.decorId, x: body.x, y: body.y };
    }
    case 'MOVE_DECOR': {
      if (!isNonEmptyString(body.placedDecorId)) return null;
      if (!isFiniteNumber(body.x) || !isFiniteNumber(body.y)) return null;
      return { type: 'MOVE_DECOR', placedDecorId: body.placedDecorId, x: body.x, y: body.y };
    }
    case 'FLIP_DECOR': {
      if (!isNonEmptyString(body.placedDecorId)) return null;
      return { type: 'FLIP_DECOR', placedDecorId: body.placedDecorId };
    }
    case 'REMOVE_DECOR': {
      if (!isNonEmptyString(body.placedDecorId)) return null;
      return { type: 'REMOVE_DECOR', placedDecorId: body.placedDecorId };
    }
    default:
      return null;
  }
}
