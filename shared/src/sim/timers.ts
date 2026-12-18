import type { TankSnapshot } from '../types/index.js';
import { EXUVIA_RECYCLE_HOURS } from './constants.js';
import { isPelletSpoiled } from './nitrogen.js';

/**
 * Pure 1Hz client-side timer tick for TankSnapshot:
 * expires finished drip acclimation cups, expired botanicals, and spoiled pellets locally
 * without leaking or modifying authoritative water chemistry.
 */
export function tickTankSnapshotTimers(
  snapshot: TankSnapshot,
  nowMs: number,
): {
  snapshot: TankSnapshot;
  changed: boolean;
  acclimationCompleted: boolean;
  pelletsSpoiled: boolean;
} {
  let acclimationCompleted = false;
  let shrimpChanged = false;
  const nextShrimp = snapshot.shrimp.map((s) => {
    if (s.acclimatingUntil && Date.parse(s.acclimatingUntil) <= nowMs) {
      shrimpChanged = true;
      acclimationCompleted = true;
      return { ...s, acclimatingUntil: null };
    }
    return s;
  });

  let pelletsSpoiled = false;
  const nextPellets = snapshot.pellets.filter((p) => {
    if (isPelletSpoiled(p, nowMs)) {
      pelletsSpoiled = true;
      return false;
    }
    return true;
  });

  const nextBotanicals = snapshot.botanicals.filter((b) => Date.parse(b.expiresAt) > nowMs);
  const botanicalsChanged = nextBotanicals.length !== snapshot.botanicals.length;

  const exuviaCutoffMs = nowMs - EXUVIA_RECYCLE_HOURS * 3_600_000;
  const nextExuviae = (snapshot.exuviae ?? []).filter(
    (e) => Date.parse(e.spawnedAt) > exuviaCutoffMs,
  );
  const exuviaeChanged = nextExuviae.length !== (snapshot.exuviae ?? []).length;

  const changed = shrimpChanged || pelletsSpoiled || botanicalsChanged || exuviaeChanged;
  if (!changed) {
    return { snapshot, changed: false, acclimationCompleted: false, pelletsSpoiled: false };
  }

  return {
    snapshot: {
      ...snapshot,
      shrimp: shrimpChanged ? nextShrimp : snapshot.shrimp,
      pellets: pelletsSpoiled ? nextPellets : snapshot.pellets,
      botanicals: botanicalsChanged ? nextBotanicals : snapshot.botanicals,
      exuviae: exuviaeChanged ? nextExuviae : (snapshot.exuviae ?? []),
    },
    changed: true,
    acclimationCompleted,
    pelletsSpoiled,
  };
}
