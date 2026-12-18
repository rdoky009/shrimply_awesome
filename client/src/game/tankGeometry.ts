import type { VesselBounds } from '@shrimply/shared';

export const ALGAE_CELL_SIZE = 8;
const ALGAE_ROW_STRIDE = 100;

export function computeWaterlineY(bounds: VesselBounds, waterVolumePct: number): number {
  const evapDropPx = Math.round(((100 - waterVolumePct) / 40) * 24);
  return bounds.waterlineY + evapDropPx;
}

export function algaeCellKey(col: number, row: number): number {
  return col + row * ALGAE_ROW_STRIDE;
}

export function pointToAlgaeCell(
  x: number,
  y: number,
  bounds: VesselBounds,
  waterY: number,
): { col: number; row: number; key: number } {
  const col = Math.floor((x - bounds.x) / ALGAE_CELL_SIZE);
  const row = Math.floor((y - waterY) / ALGAE_CELL_SIZE);
  return { col, row, key: algaeCellKey(col, row) };
}
