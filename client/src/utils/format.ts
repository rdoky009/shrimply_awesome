import {
  AMBIENT_ROOM_TEMP_C,
  TDS_PEN_MAX_PPM,
  computeUnionizedNh3,
  type TankSnapshot,
} from '@shrimply/shared';

export function formatCash(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function computeTestedNh3(tank: TankSnapshot): number | null {
  const r = tank.lastTestedReadings;
  if (!r.ammonia || !r.ph) return null;
  const temp = tank.liveTemp ?? AMBIENT_ROOM_TEMP_C;
  return computeUnionizedNh3(r.ammonia.value, r.ph.value, temp);
}

export function formatTdsReading(
  value: number,
  compact = false,
  overRange = false,
): string {
  if (overRange || value > TDS_PEN_MAX_PPM) {
    return compact ? '>999 ppm' : '>999 (Use Refract.)';
  }
  return `${value} ppm`;
}
