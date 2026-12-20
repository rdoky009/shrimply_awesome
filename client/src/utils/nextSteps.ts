import {
  CONSUMABLE_CATALOG,
  EQUIPMENT_CATALOG,
  RESCUE_CASH_THRESHOLD_CENTS,
  RESCUE_COOLDOWN_HOURS,
  getConsumableDef,
  getRequiredTestParams,
  getSpeciesDef,
  isMarketplaceBrackish,
  isTestReadingFresh,
  type ShrimpEntity,
  type TankSnapshot,
  type TestableParam,
  type UserProfile,
} from '@shrimply/shared';
import type { ShopTab } from './shopTabs';

export const DAY_BOOK_MAX_STEPS = 3;
export const HUNGRY_FOOD_THRESHOLD = 40;
export const LOW_WATER_LEVEL_PCT = 92;
export const SURPLUS_SHRIMP_COUNT = 8;
export const TEST_AMMONIA_ALERT_PPM = 0.25;
export const TEST_NITRITE_ALERT_PPM = 0.25;
export const TEST_NITRATE_ALERT_PPM = 40;

export type NextStepAction =
  | { kind: 'open_test_kit' }
  | { kind: 'open_water_prep' }
  | { kind: 'open_hardware' }
  | { kind: 'open_market' }
  | { kind: 'open_shop'; tab?: ShopTab }
  | { kind: 'select_tool'; tool: 'feed' | 'net' }
  | { kind: 'inspect_shrimp'; shrimpId: string };

export interface NextStep {
  id: string;
  title: string;
  detail: string;
  tone: 'danger' | 'warning' | 'info';
  actionLabel: string;
  action: NextStepAction;
}

export interface NextStepsInput {
  tank: TankSnapshot;
  user: UserProfile;
  selectedFoodId: string;
  nowMs: number;
  hasInspectedColony: boolean;
  rackLivingCount?: number;
}

interface Candidate {
  priority: number;
  step: NextStep;
}

export interface RankedNextStep extends NextStep {
  /** Lower numbers are higher priority (matching Day Book ordering). */
  priority: number;
}

function shrimpName(shrimp: ShrimpEntity): string {
  return (
    shrimp.nickname?.trim() ||
    getSpeciesDef(shrimp.speciesId)?.displayName ||
    shrimp.speciesId
  );
}

export function deriveRankedNextSteps(input: NextStepsInput): RankedNextStep[] {
  const { tank, user, selectedFoodId, nowMs, hasInspectedColony } = input;
  const living = tank.shrimp.filter((s) => s.status !== 'dead');
  const dead = tank.shrimp.filter((s) => s.status === 'dead');
  const rackLivingCount = input.rackLivingCount ?? living.length;
  const readings = tank.lastTestedReadings;
  const candidates: Candidate[] = [];

  const wrodShrimp = living.find((s) => s.status === 'wrod_warning');
  if (wrodShrimp) {
    candidates.push({
      priority: 10,
      step: {
        id: 'wrod',
        title: 'Stabilize a molting shrimp',
        detail: `${shrimpName(wrodShrimp)} shows a White Ring of Death warning — test GH/KH and stabilize the water immediately.`,
        tone: 'danger',
        actionLabel: 'Open Water Prep',
        action: { kind: 'open_water_prep' },
      },
    });
  }

  if (dead.length > 0) {
    candidates.push({
      priority: 20,
      step: {
        id: 'remove-dead',
        title: 'Remove dead shrimp',
        detail:
          dead.length === 1
            ? 'A dead shrimp is fouling the water — inspect and remove it to prevent an ammonia spike.'
            : `${dead.length} dead shrimp are fouling the water — inspect and remove them to prevent an ammonia spike.`,
        tone: 'danger',
        actionLabel: 'Inspect Dead Shrimp',
        action: { kind: 'inspect_shrimp', shrimpId: dead[0]!.id },
      },
    });
  }

  if (living.length === 0) {
    const rescueCooldownElapsed =
      user.lastRescueAt === null ||
      nowMs - Date.parse(user.lastRescueAt) >= RESCUE_COOLDOWN_HOURS * 3_600_000;
    const canRescueLikely =
      rackLivingCount === 0 &&
      user.cashCents < RESCUE_CASH_THRESHOLD_CENTS &&
      rescueCooldownElapsed;
    candidates.push({
      priority: 45,
      step: canRescueLikely
        ? {
            id: 'restock-colony',
            title: 'Claim a Starter Rescue',
            detail:
              'No living shrimp and cash is low — open the Market to claim a free LFS Starter Rescue.',
            tone: 'warning',
            actionLabel: 'Open Market',
            action: { kind: 'open_market' },
          }
        : {
            id: 'restock-colony',
            title: 'Restock this tank',
            detail: 'No living shrimp here — buy broodstock for this tank in the Shop.',
            tone: 'warning',
            actionLabel: 'Open Shop',
            action: { kind: 'open_shop', tab: 'broodstock' },
          },
    });
  }

  const fresh = (param: TestableParam): boolean =>
    isTestReadingFresh(readings, param, nowMs);
  const ammoniaReading = fresh('ammonia') ? readings.ammonia : undefined;
  const nitriteReading = fresh('nitrite') ? readings.nitrite : undefined;
  const nitrateReading = fresh('nitrate') ? readings.nitrate : undefined;
  const toxinParts: string[] = [];
  if (ammoniaReading && ammoniaReading.value >= TEST_AMMONIA_ALERT_PPM) {
    toxinParts.push(`TAN ${ammoniaReading.value} ppm`);
  }
  if (nitriteReading && nitriteReading.value >= TEST_NITRITE_ALERT_PPM) {
    toxinParts.push(`NO2 ${nitriteReading.value} ppm`);
  }
  if (nitrateReading && nitrateReading.value >= TEST_NITRATE_ALERT_PPM) {
    toxinParts.push(`NO3 ${nitrateReading.value} ppm`);
  }
  if (toxinParts.length > 0) {
    const severe =
      (ammoniaReading?.value ?? 0) >= 0.5 || (nitriteReading?.value ?? 0) >= 0.5;
    candidates.push({
      priority: 30,
      step: {
        id: 'water-quality',
        title: 'Dilute water toxins',
        detail: `Latest tests show ${toxinParts.join(', ')}. A partial water change dilutes them.`,
        tone: severe ? 'danger' : 'warning',
        actionLabel: 'Open Water Prep',
        action: { kind: 'open_water_prep' },
      },
    });
  }

  if (!tank.isCycled) {
    const filterInstalled = tank.equipment.some((e) => e.slot === 'filter');
    const ownedFilter = EQUIPMENT_CATALOG.find(
      (eq) => eq.slot === 'filter' && (user.inventory[eq.itemId] ?? 0) > 0,
    );
    if (!filterInstalled && ownedFilter) {
      candidates.push({
        priority: 40,
        step: {
          id: 'install-filter',
          title: 'Install a filter',
          detail: `Install your ${ownedFilter.displayName} from inventory to support beneficial nitrifiers.`,
          tone: 'warning',
          actionLabel: 'Open Hardware & Scape',
          action: { kind: 'open_hardware' },
        },
      });
    } else if (!filterInstalled) {
      candidates.push({
        priority: 40,
        step: {
          id: 'buy-filter',
          title: 'Buy a filter for this tank',
          detail:
            'New tanks need a filter installed before they can cycle — pick up a Sponge Filter in the Shop.',
          tone: 'warning',
          actionLabel: 'Open Shop',
          action: { kind: 'open_shop', tab: 'hardware' },
        },
      });
    } else {
      candidates.push({
        priority: 40,
        step: {
          id: 'cycle-tank',
          title: 'Cycle this tank',
          detail:
            'Dose bottled bacteria or seed a mature sponge, then wait for TAN and NO2 to clear before adding shrimp.',
          tone: 'warning',
          actionLabel: 'Open Cycling Tools',
          action: { kind: 'open_water_prep' },
        },
      });
    }
  }

  const brackish = isMarketplaceBrackish(living, readings);
  const requiredParams = getRequiredTestParams(brackish);
  const hasStaleOrMissing = requiredParams.some((param) => !fresh(param));
  if (hasStaleOrMissing) {
    const hasTestCapability =
      (user.inventory['tool_liquid_test_kit'] ?? 0) > 0 ||
      (user.inventory['tool_gh_kh_kit'] ?? 0) > 0 ||
      user.hasTdsPen ||
      user.hasRefractometer;
    candidates.push({
      priority: 50,
      step: hasTestCapability
        ? {
            id: 'water-tests',
            title: 'Test your water',
            detail:
              'Water Log readings are missing or stale (>24h). Test to reveal exact parameters and free NH3.',
            tone: 'warning',
            actionLabel: 'Open Test Kit',
            action: { kind: 'open_test_kit' },
          }
        : {
            id: 'water-tests',
            title: 'Restock water tests',
            detail:
              'Water Log readings are missing or stale and no test reagents are left — pick up a Master Kit or GH/KH refill in the Shop.',
            tone: 'warning',
            actionLabel: 'Open Shop',
            action: { kind: 'open_shop', tab: 'chem' },
          },
    });
  }

  if (tank.waterVolumePct < LOW_WATER_LEVEL_PCT) {
    candidates.push({
      priority: 60,
      step: {
        id: 'top-off',
        title: 'Top off evaporation',
        detail: `Water level is ${Math.round(tank.waterVolumePct)}% — evaporation concentrates TDS, GH, and KH.`,
        tone: tank.waterVolumePct < 88 ? 'warning' : 'info',
        actionLabel: 'Open Water Prep',
        action: { kind: 'open_water_prep' },
      },
    });
  }

  const hungryShrimp = living.filter((s) => s.foodLevel < HUNGRY_FOOD_THRESHOLD);
  if (hungryShrimp.length > 0) {
    const anyFoodOwned = CONSUMABLE_CATALOG.some(
      (c) => c.category === 'food' && (user.inventory[c.itemId] ?? 0) > 0,
    );
    if (anyFoodOwned) {
      const selectedFoodDef = getConsumableDef(selectedFoodId);
      const selectedFoodQty =
        selectedFoodDef?.category === 'food'
          ? (user.inventory[selectedFoodId] ?? 0)
          : 0;
      const n = hungryShrimp.length;
      const feedDetail =
        `${n} shrimp ${n === 1 ? 'is' : 'are'} below ${HUNGRY_FOOD_THRESHOLD}% food. ` +
        (selectedFoodQty > 0
          ? `Drop ${selectedFoodDef?.displayName ?? 'food'} by selecting Feed and clicking the tank.`
          : 'Your selected food is empty — pick another food in the Feed selector.');
      candidates.push({
        priority: 70,
        step: {
          id: 'feed-hungry',
          title: 'Feed hungry shrimp',
          detail: feedDetail,
          tone: 'info',
          actionLabel: 'Select Feed',
          action: { kind: 'select_tool', tool: 'feed' },
        },
      });
    } else {
      candidates.push({
        priority: 70,
        step: {
          id: 'feed-hungry',
          title: 'Restock shrimp food',
          detail:
            'Shrimp are getting hungry and no food is left — pick up pellets or snowflake in the Shop.',
          tone: 'warning',
          actionLabel: 'Open Shop',
          action: { kind: 'open_shop', tab: 'food' },
        },
      });
    }
  }

  const breedingShrimp = living.find(
    (s) => s.lifeStage === 'adult' && (s.isSaddled || s.isBerried),
  );
  if (breedingShrimp) {
    candidates.push({
      priority: 80,
      step: {
        id: 'inspect-breeding',
        title: 'Inspect breeding stock',
        detail: `${shrimpName(breedingShrimp)} is ${
          breedingShrimp.isBerried ? 'berried with eggs' : 'saddled and ready to molt'
        }. Open the Grading Cup to check lineage and plan your line.`,
        tone: 'info',
        actionLabel: 'Inspect',
        action: { kind: 'inspect_shrimp', shrimpId: breedingShrimp.id },
      },
    });
  }

  if (!hasInspectedColony && living.length > 0) {
    candidates.push({
      priority: 90,
      step: {
        id: 'meet-colony',
        title: 'Meet your colony',
        detail:
          'Click a shrimp in the tank or pick one from the roster to open its Grading Cup and check sex, grade, and lineage.',
        tone: 'info',
        actionLabel: 'Select Net',
        action: { kind: 'select_tool', tool: 'net' },
      },
    });
  }

  if (living.length >= SURPLUS_SHRIMP_COUNT) {
    candidates.push({
      priority: 100,
      step: {
        id: 'sell-surplus',
        title: 'Turn surplus shrimp into cash',
        detail: `This tank has ${living.length} living shrimp. Select culls or a graded pack in the Market to sell.`,
        tone: 'info',
        actionLabel: 'Open Market',
        action: { kind: 'open_market' },
      },
    });
  }

  return candidates
    .sort((a, b) => a.priority - b.priority)
    .slice(0, DAY_BOOK_MAX_STEPS)
    .map((c) => ({ ...c.step, priority: c.priority }));
}

export function deriveNextSteps(input: NextStepsInput): NextStep[] {
  return deriveRankedNextSteps(input).map(({ priority: _priority, ...step }) => step);
}
