import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  getConsumableDef,
  tickTankSnapshotTimers,
  type BuyItemRequest,
  type CommissionTankRequest,
  type JournalResponse,
  type MarketResponse,
  type RackResponse,
  type SellRequest,
  type SimulationEvent,
  type TankAction,
  type TankSnapshot,
  type TankSummary,
  type UserProfile,
} from '@shrimply/shared';
import { api } from './api/client';
import { pickActionCue, pickEventSting } from './audio/audioCues';
import { cozyAudio } from './audio/cozyAudio';
import { AuthModal } from './components/AuthModal';
import { CloseIcon } from './components/icons';
import { DayBook } from './components/DayBook';
import { FirstDayChecklist } from './components/FirstDayChecklist';
import { GradingCupModal } from './components/GradingCupModal';
import { HandbookModal } from './components/HandbookModal';
import { HardwareModal } from './components/HardwareModal';
import { JournalModal } from './components/JournalModal';
import { MarketModal } from './components/MarketModal';
import { OfflineGraceBanner } from './components/OfflineGraceBanner';
import { RackSwitcher } from './components/RackSwitcher';
import { ReturnBriefing } from './components/ReturnBriefing';
import { ShopModal } from './components/ShopModal';
import { SpotlightTour } from './components/SpotlightTour';
import { TankActivityFeed } from './components/TankActivityFeed';
import { TankRosterPanel } from './components/TankRosterPanel';
import { TestKitModal } from './components/TestKitModal';
import { TopBar } from './components/TopBar';
import { ToolDock } from './components/ToolDock';
import { WaterLogClipboard } from './components/WaterLogClipboard';
import { WaterPrepModal } from './components/WaterPrepModal';
import { WelcomeModal } from './components/WelcomeModal';
import { useTankCanvas, type ActiveTool } from './hooks/useTankCanvas';
import { createActionGate } from './utils/actionGate';
import {
  appendClientConfirmation,
  appendSimulationEventsDetailed,
  describeActionConfirmation,
  type ActivityEntry,
  type ActivityKind,
} from './utils/activityLog';
import {
  loadDayBookCollapsed,
  loadInspectedTankIds,
  saveDayBookCollapsed,
  saveInspectedTankIds,
} from './utils/dayBookPrefs';
import { isFirstDayComplete, type FirstDayTaskId } from './utils/firstDayChecklist';
import { formatCash } from './utils/format';
import { deriveNextSteps, type NextStep } from './utils/nextSteps';
import {
  completeFirstDayTask,
  createDefaultOnboardingState,
  hideFirstDayChecklist,
  loadOnboardingState,
  markTourCompleted,
  markWelcomeSeen,
  saveOnboardingState,
  type OnboardingState,
} from './utils/onboardingPrefs';
import { createRequestEpoch } from './utils/requestEpoch';
import {
  deriveReturnBriefing,
  shouldShowReturnBriefing,
  type ReturnBriefingData,
} from './utils/returnBriefing';
import type { ShopTab } from './utils/shopTabs';
import {
  BRIEFING_MIN_ABSENCE_MS,
  loadLastSeenMs,
  saveLastSeenMs,
} from './utils/visitPrefs';
import './styles.css';

type ToastKind = 'info' | 'error';

const ACTIVE_TANK_POLL_MS = 12_000;
const IDLE_TANK_POLL_MS = 45_000;
const VISIT_PERSIST_THROTTLE_MS = 15_000;

function mergeActiveTankSnapshot(
  snapshots: readonly TankSnapshot[],
  activeTank: TankSnapshot | null,
): TankSnapshot[] {
  if (!activeTank) return [...snapshots];
  if (!snapshots.some((snapshot) => snapshot.id === activeTank.id)) {
    return [...snapshots, activeTank];
  }
  return snapshots.map((snapshot) =>
    snapshot.id === activeTank.id ? activeTank : snapshot,
  );
}

interface ToastNotification {
  id: number;
  message: string;
  kind: ToastKind;
}

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tanks, setTanks] = useState<TankSummary[]>([]);
  const [rackSnapshots, setRackSnapshots] = useState<TankSnapshot[]>([]);
  const [activeTank, setActiveTank] = useState<TankSnapshot | null>(null);
  const [returnBriefing, setReturnBriefing] = useState<ReturnBriefingData | null>(null);
  const [pourEffectNonce, setPourEffectNonce] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastNotification | null>(null);
  const toastIdRef = useRef(0);

  const [activeTool, setActiveTool] = useState<ActiveTool>('net');
  const [selectedFoodId, setSelectedFoodId] = useState('food_basic_pellet');
  const [selectedShrimpId, setSelectedShrimpId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [dayBookCollapsed, setDayBookCollapsed] = useState<boolean>(() =>
    loadDayBookCollapsed(),
  );
  const [inspectedTankIds, setInspectedTankIds] = useState<Set<string>>(
    () => new Set(loadInspectedTankIds()),
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activityEntries, setActivityEntries] = useState<ActivityEntry[]>([]);
  const activityEntriesRef = useRef<ActivityEntry[]>([]);
  const [actionPending, setActionPending] = useState(false);
  const actionGateRef = useRef(createActionGate());
  const requestEpochRef = useRef(createRequestEpoch());
  const lastScrapeConfirmRef = useRef(0);
  const pollInFlightRef = useRef(false);
  const activeTankRef = useRef<TankSnapshot | null>(null);
  const userRef = useRef<UserProfile | null>(null);
  const tanksRef = useRef<TankSummary[]>([]);
  const rackSnapshotsRef = useRef<TankSnapshot[]>([]);
  const selectedFoodIdRef = useRef(selectedFoodId);
  const inspectedTankIdsRef = useRef<Set<string>>(inspectedTankIds);
  const visitUserIdRef = useRef<string | null>(null);
  const lastSeenAtRef = useRef<number | null>(null);
  const hiddenSinceRef = useRef<number | null>(null);
  const lastVisitPersistRef = useRef(0);
  const absenceRefreshInFlightRef = useRef(false);
  const presenceHandlerRef = useRef<() => void>(() => {});
  activeTankRef.current = activeTank;
  userRef.current = user;
  tanksRef.current = tanks;
  rackSnapshotsRef.current = rackSnapshots;
  selectedFoodIdRef.current = selectedFoodId;
  inspectedTankIdsRef.current = inspectedTankIds;
  const userId = user?.id ?? null;
  const activeTankId = activeTank?.id ?? null;

  const [showAuth, setShowAuth] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [shopTab, setShopTab] = useState<ShopTab | undefined>(undefined);
  const [showTestKit, setShowTestKit] = useState(false);
  const [showWaterPrep, setShowWaterPrep] = useState(false);
  const [showHardware, setShowHardware] = useState(false);
  const [marketData, setMarketData] = useState<MarketResponse | null>(null);
  const [queuedSaleIds, setQueuedSaleIds] = useState<string[]>([]);
  const [journalData, setJournalData] = useState<JournalResponse | null>(null);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showHandbook, setShowHandbook] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [onboarding, setOnboarding] = useState<OnboardingState>(() =>
    createDefaultOnboardingState(),
  );
  const [onboardingUserId, setOnboardingUserId] = useState<string | null>(null);
  const onboardingUserIdRef = useRef<string | null>(null);
  const onboardingRef = useRef<OnboardingState>(createDefaultOnboardingState());

  const applyOnboarding = useCallback(
    (updater: (state: OnboardingState) => OnboardingState): OnboardingState | null => {
      const uid = onboardingUserIdRef.current;
      if (!uid) return null;
      const prev = onboardingRef.current;
      const next = updater(prev);
      if (next === prev) return prev;
      onboardingRef.current = next;
      saveOnboardingState(uid, next);
      setOnboarding(next);
      return next;
    },
    [],
  );

  const onboardingReady = userId !== null && onboardingUserId === userId;
  const currentOnboarding = onboardingReady ? onboarding : createDefaultOnboardingState();

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    onboardingUserIdRef.current = userId;
    if (!userId) {
      const fresh = createDefaultOnboardingState();
      onboardingRef.current = fresh;
      setOnboardingUserId(null);
      setOnboarding(fresh);
      setShowWelcome(false);
      setShowHandbook(false);
      setTourActive(false);
      return;
    }
    const loaded = loadOnboardingState(userId);
    onboardingRef.current = loaded;
    setOnboardingUserId(userId);
    setOnboarding(loaded);
  }, [userId]);

  const notify = useCallback((msg: string, kind: ToastKind = 'info') => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, message: msg, kind });
  }, []);

  const recordFirstDayTask = useCallback(
    (taskId: FirstDayTaskId) => {
      const prev = onboardingRef.current;
      const next = applyOnboarding((state) => completeFirstDayTask(state, taskId));
      if (!next || next === prev) return;
      if (
        !isFirstDayComplete(prev.firstDay.completedTaskIds) &&
        isFirstDayComplete(next.firstDay.completedTaskIds) &&
        !next.firstDay.checklistHidden
      ) {
        notify('First Day complete! You know your way around the shrimp room.');
      }
    },
    [applyOnboarding, notify],
  );

  const closeWelcome = useCallback(() => {
    applyOnboarding(markWelcomeSeen);
    setShowWelcome(false);
  }, [applyOnboarding]);

  const startTour = useCallback(() => {
    applyOnboarding(markWelcomeSeen);
    setShowWelcome(false);
    setShowHandbook(false);
    setTourActive(true);
  }, [applyOnboarding]);

  const openHandbook = useCallback(() => {
    setShowWelcome(false);
    setShowHandbook(true);
  }, []);

  const openHandbookFromWelcome = useCallback(() => {
    applyOnboarding(markWelcomeSeen);
    setShowWelcome(false);
    setShowHandbook(true);
  }, [applyOnboarding]);

  const closeHandbook = useCallback(() => {
    setShowHandbook(false);
  }, []);

  const closeTour = useCallback(
    (completed: boolean) => {
      setTourActive(false);
      applyOnboarding(markTourCompleted);
      if (completed) {
        notify('Tour complete! Press Guide anytime to open the Handbook or replay the tour.');
      }
    },
    [applyOnboarding, notify],
  );

  const dismissFirstDayChecklist = useCallback(() => {
    applyOnboarding(hideFirstDayChecklist);
  }, [applyOnboarding]);

  useEffect(() => {
    if (!userId || !activeTankId) return;
    if (onboardingUserId !== userId) return;
    if (onboarding.welcomeSeen) return;
    if (showAuth || showHandbook || tourActive) return;
    setShowWelcome(true);
  }, [
    userId,
    activeTankId,
    onboardingUserId,
    onboarding.welcomeSeen,
    showAuth,
    showHandbook,
    tourActive,
  ]);

  const applyRackTanks = useCallback(
    (nextTanks: TankSummary[], nextSnapshots?: TankSnapshot[]) => {
      tanksRef.current = nextTanks;
      setTanks(nextTanks);
      if (nextSnapshots) {
        rackSnapshotsRef.current = nextSnapshots;
        setRackSnapshots(nextSnapshots);
      }
    },
    [],
  );

  const recordEvents = useCallback(
    (
      events: readonly SimulationEvent[] | null | undefined,
      context?: {
        tankId?: string | null;
        tankName?: string | null;
        tankNames?: Readonly<Record<string, string>>;
      },
    ): SimulationEvent[] => {
      if (!events || events.length === 0) return [];
      const timestamp = new Date().toISOString();
      const tankNames =
        context?.tankNames ??
        Object.fromEntries(tanksRef.current.map((tank) => [tank.id, tank.name]));
      const { entries, appended } = appendSimulationEventsDetailed(
        activityEntriesRef.current,
        events,
        { ...context, tankNames, timestamp },
      );
      if (appended.length > 0) {
        activityEntriesRef.current = entries;
        setActivityEntries(entries);
      }
      return appended;
    },
    [],
  );

  const recordConfirmation = useCallback(
    (
      message: string,
      kind: ActivityKind = 'info',
      context?: { tankId?: string | null; tankName?: string | null },
    ) => {
      const timestamp = new Date().toISOString();
      const entries = appendClientConfirmation(activityEntriesRef.current, {
        message,
        kind,
        ...context,
        timestamp,
      });
      activityEntriesRef.current = entries;
      setActivityEntries(entries);
    },
    [],
  );

  const clearActivity = useCallback(() => {
    activityEntriesRef.current = [];
    setActivityEntries([]);
  }, []);

  const setVisitSeen = useCallback((lastSeenMs: number, forcePersist = false) => {
    lastSeenAtRef.current = lastSeenMs;
    const uid = visitUserIdRef.current;
    if (!uid) return;
    const now = Date.now();
    if (!forcePersist && now - lastVisitPersistRef.current < VISIT_PERSIST_THROTTLE_MS) {
      return;
    }
    lastVisitPersistRef.current = now;
    saveLastSeenMs(uid, lastSeenMs);
  }, []);

  const ensureVisitUser = useCallback((uid: string): number | null => {
    if (visitUserIdRef.current === uid) return lastSeenAtRef.current;
    visitUserIdRef.current = uid;
    hiddenSinceRef.current = null;
    lastVisitPersistRef.current = 0;
    const stored = loadLastSeenMs(uid);
    lastSeenAtRef.current = stored;
    return stored;
  }, []);

  const evaluateReturnBriefing = useCallback(
    (params: {
      nowMs: number;
      awayStartMs: number | null;
      tanks: readonly TankSummary[];
      snapshots: readonly TankSnapshot[];
      activeTank: TankSnapshot | null;
      user: UserProfile;
      entries: readonly ActivityEntry[];
    }) => {
      if (!visitUserIdRef.current) return;
      const { nowMs, awayStartMs, activeTank } = params;
      if (awayStartMs === null || !activeTank) {
        setVisitSeen(nowMs, true);
        return;
      }
      const awayMs = nowMs - awayStartMs;
      if (awayMs < BRIEFING_MIN_ABSENCE_MS) {
        setVisitSeen(nowMs, true);
        return;
      }
      const briefing = deriveReturnBriefing({
        awayMs,
        awayStartMs,
        nowMs,
        entries: params.entries,
        tanks: params.tanks,
        snapshots: params.snapshots,
        activeTankId: activeTank.id,
        user: params.user,
        selectedFoodId: selectedFoodIdRef.current,
        inspectedTankIds: inspectedTankIdsRef.current,
      });
      if (shouldShowReturnBriefing({ awayMs, briefing })) {
        setReturnBriefing(briefing);
      }
      setVisitSeen(nowMs, true);
    },
    [setVisitSeen],
  );

  const evaluatePresenceAfterGap = useCallback(
    (nowMs: number, gapStartMs: number | null) => {
      const uid = visitUserIdRef.current;
      const currentUser = userRef.current;
      if (!uid || !currentUser || !activeTankRef.current) return;
      if (gapStartMs !== null && nowMs - gapStartMs >= BRIEFING_MIN_ABSENCE_MS) {
        const active = activeTankRef.current;
        const snapshots = mergeActiveTankSnapshot(rackSnapshotsRef.current, active);
        evaluateReturnBriefing({
          nowMs,
          awayStartMs: gapStartMs,
          tanks: tanksRef.current,
          snapshots,
          activeTank: active,
          user: currentUser,
          entries: activityEntriesRef.current,
        });
      } else {
        setVisitSeen(nowMs, false);
      }
    },
    [evaluateReturnBriefing, setVisitSeen],
  );

  useEffect(() => {
    if (userId) return;
    visitUserIdRef.current = null;
    lastSeenAtRef.current = null;
    hiddenSinceRef.current = null;
    lastVisitPersistRef.current = 0;
    absenceRefreshInFlightRef.current = false;
    setReturnBriefing(null);
  }, [userId]);

  const notifyEvents = useCallback(
    (events: readonly SimulationEvent[] | null | undefined) => {
      if (!events || events.length === 0) return;
      const sting = pickEventSting(events);
      if (sting) cozyAudio.playCue(sting);
      const last = events[events.length - 1]!;
      const suffix =
        events.length > 1 ? ` (+${events.length - 1} more in Tank Activity)` : '';
      notify(`${last.message}${suffix}`);
    },
    [notify],
  );

  // Returning after a qualifying Absence refreshes the whole rack so other tanks'
  // catch-up events/snapshots (not just the active tank's hidden-tab polls) inform the briefing.
  const refreshRackForAbsenceReturn = useCallback(
    async (gapStartMs: number) => {
      if (absenceRefreshInFlightRef.current) return;
      absenceRefreshInFlightRef.current = true;
      try {
        const rack = await api.listTanks({ active: true });
        if (
          visitUserIdRef.current !== rack.user.id ||
          !userRef.current ||
          !activeTankRef.current
        ) {
          return;
        }
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return;
        }
        requestEpochRef.current.bump();
        userRef.current = rack.user;
        setUser(rack.user);
        applyRackTanks(rack.tanks, rack.tankSnapshots ?? []);
        const snapshots = rack.tankSnapshots ?? [];
        const currentActiveId = activeTankRef.current.id;
        const refreshedActive =
          snapshots.find((snapshot) => snapshot.id === currentActiveId) ??
          snapshots[0] ??
          activeTankRef.current;
        if (refreshedActive) {
          activeTankRef.current = refreshedActive;
          setActiveTank(refreshedActive);
        }
        const appended = recordEvents(rack.events ?? []);
        if (appended.length > 0) notifyEvents(appended);
        const mergedSnapshots = mergeActiveTankSnapshot(
          snapshots,
          activeTankRef.current,
        );
        evaluateReturnBriefing({
          nowMs: Date.now(),
          awayStartMs: gapStartMs,
          tanks: rack.tanks,
          snapshots: mergedSnapshots,
          activeTank: activeTankRef.current,
          user: rack.user,
          entries: activityEntriesRef.current,
        });
      } catch {
        evaluatePresenceAfterGap(Date.now(), gapStartMs);
      } finally {
        absenceRefreshInFlightRef.current = false;
      }
    },
    [
      applyRackTanks,
      evaluatePresenceAfterGap,
      evaluateReturnBriefing,
      notifyEvents,
      recordEvents,
    ],
  );

  presenceHandlerRef.current = () => {
    if (!visitUserIdRef.current || !userRef.current || !activeTankRef.current) return;
    if (absenceRefreshInFlightRef.current) return;
    const now = Date.now();
    const prev = lastSeenAtRef.current;
    if (prev !== null && now - prev >= BRIEFING_MIN_ABSENCE_MS) {
      void refreshRackForAbsenceReturn(prev);
    } else {
      setVisitSeen(now, false);
    }
  };

  // A visible tab counts as active play only while the player has interacted recently.
  // Idle visible tabs (e.g. left open overnight) and hidden tabs fall back to the server's
  // offline safety cap, so unattended colonies never run live lethal rolls.
  const lastActivityRef = useRef<number>(Date.now());
  useEffect(() => {
    const markActivity = () => {
      lastActivityRef.current = Date.now();
      presenceHandlerRef.current();
    };
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'pointermove',
      'keydown',
      'wheel',
      'touchstart',
    ];
    for (const eventName of events) {
      window.addEventListener(eventName, markActivity, { passive: true });
    }
    return () => {
      for (const eventName of events) {
        window.removeEventListener(eventName, markActivity);
      }
    };
  }, []);

  const isUserActive = useCallback((): boolean => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
    return Date.now() - lastActivityRef.current <= 5 * 60_000;
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        hiddenSinceRef.current = now;
        if (visitUserIdRef.current && userRef.current) setVisitSeen(now, true);
        return;
      }
      const hiddenSince = hiddenSinceRef.current;
      hiddenSinceRef.current = null;
      if (!visitUserIdRef.current || !userRef.current) return;
      if (hiddenSince !== null && now - hiddenSince >= BRIEFING_MIN_ABSENCE_MS) {
        if (!absenceRefreshInFlightRef.current) {
          void refreshRackForAbsenceReturn(hiddenSince);
        }
      } else if (hiddenSince !== null) {
        setVisitSeen(now, true);
      }
    };
    const handlePageHide = () => {
      const uid = visitUserIdRef.current;
      const stamp = lastSeenAtRef.current;
      if (uid && stamp !== null) saveLastSeenMs(uid, stamp);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [refreshRackForAbsenceReturn, setVisitSeen]);

  useEffect(() => {
    if (!toast || toast.kind !== 'info') return;
    const toastId = toast.id;
    const t = window.setTimeout(() => {
      setToast((current) => (current && current.id === toastId ? null : current));
    }, 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const loadRackAndSelect = useCallback(
    async (preferredTankId?: string) => {
      const rack: RackResponse = await api.listTanks();
      requestEpochRef.current.bump();
      const previousSeenMs = ensureVisitUser(rack.user.id);
      userRef.current = rack.user;
      setUser(rack.user);
      applyRackTanks(rack.tanks, rack.tankSnapshots ?? []);
      const rackEvents = rack.events ?? [];
      const targetId = preferredTankId ?? rack.tanks[0]?.id;
      if (targetId) {
        const detail = await api.getTank(targetId);
        requestEpochRef.current.bump();
        userRef.current = detail.user;
        activeTankRef.current = detail.tank;
        setUser(detail.user);
        setActiveTank(detail.tank);
        const appendedRack = recordEvents(rackEvents);
        const appendedDetail = recordEvents(detail.events, {
          tankId: detail.tank.id,
          tankName: detail.tank.name,
        });
        notifyEvents([...appendedRack, ...appendedDetail]);
        const snapshots = mergeActiveTankSnapshot(rack.tankSnapshots ?? [], detail.tank);
        evaluateReturnBriefing({
          nowMs: Date.now(),
          awayStartMs: previousSeenMs,
          tanks: rack.tanks,
          snapshots,
          activeTank: detail.tank,
          user: detail.user,
          entries: activityEntriesRef.current,
        });
      } else {
        notifyEvents(recordEvents(rackEvents));
        setActiveTank(null);
        if (previousSeenMs === null) setVisitSeen(Date.now(), true);
        else setVisitSeen(Date.now(), false);
      }
    },
    [
      applyRackTanks,
      ensureVisitUser,
      evaluateReturnBriefing,
      notifyEvents,
      recordEvents,
      setVisitSeen,
    ],
  );

  // Initial session check
  useEffect(() => {
    api
      .me()
      .then(() => loadRackAndSelect())
      .catch(() => {
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [loadRackAndSelect]);

  // Lightweight 1Hz local tick via shared/sim for acclimation timers, pellet expiry & botanicals
  useEffect(() => {
    if (!user || !activeTank) return;
    const tankId = activeTank.id;
    const id = window.setInterval(() => {
      const current = activeTankRef.current;
      if (!current || current.id !== tankId) return;
      const tick = tickTankSnapshotTimers(current, Date.now());
      if (tick.changed) {
        setActiveTank(tick.snapshot);
      }
      if (
        (tick.acclimationCompleted || tick.pelletsSpoiled) &&
        !actionGateRef.current.hasActiveRequests()
      ) {
        const epochToken = requestEpochRef.current.current();
        api
          .getTank(tankId, { active: isUserActive() })
          .then((detail) => {
            if (
              !requestEpochRef.current.isCurrent(epochToken) ||
              actionGateRef.current.hasActiveRequests()
            ) {
              return;
            }
            requestEpochRef.current.bump();
            setUser(detail.user);
            setActiveTank(detail.tank);
            const appended = recordEvents(detail.events, {
              tankId: detail.tank.id,
              tankName: detail.tank.name,
            });
            notifyEvents(appended);
          })
          .catch(() => {});
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [user, activeTank?.id, isUserActive, notifyEvents, recordEvents]);

  // Background sync: ~12s while actively playing, 45s while idle/hidden (never overlapping).
  useEffect(() => {
    if (!userId || !activeTankId) return;
    let cancelled = false;
    let timerId = 0;

    function scheduleNext(): void {
      if (cancelled) return;
      const delay = isUserActive() ? ACTIVE_TANK_POLL_MS : IDLE_TANK_POLL_MS;
      timerId = window.setTimeout(() => {
        void runPoll();
      }, delay);
    }

    async function runPoll(): Promise<void> {
      if (cancelled) return;
      const active = isUserActive();
      if (!pollInFlightRef.current && !actionGateRef.current.hasActiveRequests()) {
        pollInFlightRef.current = true;
        const epochToken = requestEpochRef.current.current();
        try {
          const detail = await api.getTank(activeTankId!, { active });
          if (
            !cancelled &&
            requestEpochRef.current.isCurrent(epochToken) &&
            !actionGateRef.current.hasActiveRequests()
          ) {
            requestEpochRef.current.bump();
            setUser(detail.user);
            setActiveTank(detail.tank);
            const appended = recordEvents(detail.events, {
              tankId: detail.tank.id,
              tankName: detail.tank.name,
            });
            notifyEvents(appended);
          }
        } catch {
          // Ignore transient poll failures; the next tick will retry.
        } finally {
          pollInFlightRef.current = false;
        }
      }
      scheduleNext();
    }

    scheduleNext();
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [userId, activeTankId, isUserActive, notifyEvents, recordEvents]);

  const handleSelectTank = useCallback(
    async (tankId: string): Promise<boolean> => {
      actionGateRef.current.tryBegin(true);
      try {
        const detail = await api.getTank(tankId, { active: true });
        requestEpochRef.current.bump();
        setUser(detail.user);
        activeTankRef.current = detail.tank;
        setActiveTank(detail.tank);
        setSelectedShrimpId(null);
        const appended = recordEvents(detail.events, {
          tankId: detail.tank.id,
          tankName: detail.tank.name,
        });
        notifyEvents(appended);
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to load tank', 'error');
        return false;
      } finally {
        actionGateRef.current.end(true);
      }
    },
    [notify, notifyEvents, recordEvents],
  );

  const handleAction = useCallback(
    async (action: TankAction, options?: { background?: boolean }): Promise<boolean> => {
      if (!activeTank) return false;
      const background = options?.background === true;
      if (!actionGateRef.current.tryBegin(background)) return false;
      if (!background) setActionPending(true);
      try {
        const detail = await api.sendAction(activeTank.id, action);
        requestEpochRef.current.bump();
        setUser(detail.user);
        activeTankRef.current = detail.tank;
        setActiveTank(detail.tank);
        const rack = await api.listTanks({ active: true });
        applyRackTanks(rack.tanks, rack.tankSnapshots);
        const rackEvents = rack.events ?? [];
        const appendedDetail = recordEvents(detail.events, {
          tankId: detail.tank.id,
          tankName: detail.tank.name,
        });
        const appendedRack = recordEvents(rackEvents);
        const appendedEvents = [...appendedDetail, ...appendedRack];
        notifyEvents(appendedEvents);
        const actionCue = pickActionCue(action);
        if (actionCue) cozyAudio.playCue(actionCue);
        if (action.type === 'WATER_CHANGE' || action.type === 'TOP_OFF') {
          setPourEffectNonce((nonce) => nonce + 1);
        }
        if (appendedEvents.length === 0) {
          const confirmation = describeActionConfirmation(action);
          if (confirmation) {
            const shouldConfirm =
              action.type !== 'SCRAPE_ALGAE' ||
              Date.now() - lastScrapeConfirmRef.current >= 5000;
            if (shouldConfirm) {
              if (action.type === 'SCRAPE_ALGAE') {
                lastScrapeConfirmRef.current = Date.now();
              }
              recordConfirmation(confirmation, 'info', {
                tankId: detail.tank.id,
                tankName: detail.tank.name,
              });
              notify(confirmation);
            }
          }
        }
        if (
          action.type === 'TEST_WATER' ||
          action.type === 'CHECK_TDS' ||
          action.type === 'CHECK_SALINITY'
        ) {
          recordFirstDayTask('test-water');
        } else if (action.type === 'FEED') {
          recordFirstDayTask('feed');
        }
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Action failed', 'error');
        return false;
      } finally {
        actionGateRef.current.end(background);
        if (!background) setActionPending(false);
      }
    },
    [
      activeTank,
      applyRackTanks,
      notify,
      notifyEvents,
      recordConfirmation,
      recordEvents,
      recordFirstDayTask,
    ],
  );

  const handleCommissionTank = useCallback(
    async (payload: CommissionTankRequest) => {
      actionGateRef.current.tryBegin(true);
      try {
        const detail = await api.commissionTank(payload);
        requestEpochRef.current.bump();
        setUser(detail.user);
        activeTankRef.current = detail.tank;
        setActiveTank(detail.tank);
        const rack = await api.listTanks({ active: true });
        applyRackTanks(rack.tanks, rack.tankSnapshots);
        const appendedRack = recordEvents(rack.events);
        const appendedDetail = recordEvents(detail.events, {
          tankId: detail.tank.id,
          tankName: detail.tank.name,
        });
        const appendedEvents = [...appendedRack, ...appendedDetail];
        if (appendedEvents.length > 0) {
          notifyEvents(appendedEvents);
        } else {
          notify(`Commissioned ${detail.tank.name} (Uncycled)!`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to commission tank';
        notify(message, 'error');
        throw err instanceof Error ? err : new Error(message);
      } finally {
        actionGateRef.current.end(true);
      }
    },
    [applyRackTanks, notify, notifyEvents, recordEvents],
  );

  const handleBuy = useCallback(
    async (payload: BuyItemRequest) => {
      actionGateRef.current.tryBegin(true);
      try {
        const res = await api.buyShopItem(payload);
        requestEpochRef.current.bump();
        setUser(res.user);
        if (res.tank) {
          activeTankRef.current = res.tank;
          setActiveTank(res.tank);
        }
        const rack = await api.listTanks({ active: true });
        applyRackTanks(rack.tanks, rack.tankSnapshots);
        const appendedRack = recordEvents(rack.events);
        if (appendedRack.length > 0) notifyEvents(appendedRack);
        notify(res.message);
        recordConfirmation(
          res.message,
          'success',
          res.tank
            ? { tankId: res.tank.id, tankName: res.tank.name }
            : undefined,
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Purchase failed', 'error');
      } finally {
        actionGateRef.current.end(true);
      }
    },
    [applyRackTanks, notify, notifyEvents, recordConfirmation, recordEvents],
  );

  const handleOpenMarket = useCallback(async (preselectIds?: string[]) => {
    try {
      const m = await api.getMarket();
      setQueuedSaleIds(preselectIds ?? []);
      setMarketData(m);
      notifyEvents(recordEvents(m.events));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load market', 'error');
    }
  }, [notify, notifyEvents, recordEvents]);

  const handleSell = useCallback(
    async (req: SellRequest): Promise<boolean> => {
      actionGateRef.current.tryBegin(true);
      try {
        const res = await api.sellShrimp(req);
        requestEpochRef.current.bump();
        setUser(res.user);
        activeTankRef.current = res.tank;
        setActiveTank(res.tank);
        const [rack, m] = await Promise.all([api.listTanks({ active: true }), api.getMarket()]);
        applyRackTanks(rack.tanks, rack.tankSnapshots);
        setMarketData(m);
        const appendedRack = recordEvents(rack.events);
        const appendedMarket = recordEvents(m.events);
        const appendedEvents = [...appendedRack, ...appendedMarket];
        if (appendedEvents.length > 0) notifyEvents(appendedEvents);
        cozyAudio.playCue('cash');
        const saleMessage = `Sold ${res.soldCount} shrimp for ${formatCash(res.payoutCents)}${
          res.reputationGain > 0 ? ` (+${res.reputationGain} Rep)` : ''
        }!`;
        recordConfirmation(saleMessage, 'success', {
          tankId: res.tank.id,
          tankName: res.tank.name,
        });
        notify(saleMessage);
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Sale failed', 'error');
        return false;
      } finally {
        actionGateRef.current.end(true);
      }
    },
    [notify, notifyEvents, recordConfirmation, recordEvents],
  );

  const handleRescue = useCallback(async () => {
    actionGateRef.current.tryBegin(true);
    try {
      const res = await api.triggerRescue();
      requestEpochRef.current.bump();
      setUser(res.user);
      activeTankRef.current = res.tank;
      setActiveTank(res.tank);
      const [rack, m] = await Promise.all([api.listTanks({ active: true }), api.getMarket()]);
      applyRackTanks(rack.tanks, rack.tankSnapshots);
      setMarketData(m);
      const appendedRack = recordEvents(rack.events);
      const appendedMarket = recordEvents(m.events);
      const appendedRescue = recordEvents(res.events, {
        tankId: res.tank.id,
        tankName: res.tank.name,
      });
      notifyEvents([...appendedRack, ...appendedMarket, ...appendedRescue]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Rescue failed', 'error');
    } finally {
      actionGateRef.current.end(true);
    }
  }, [applyRackTanks, notify, notifyEvents, recordEvents]);

  const handleOpenJournal = useCallback(async () => {
    try {
      const j = await api.getJournal();
      setJournalData(j);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load journal', 'error');
    }
  }, [notify]);

  const openShop = useCallback((tab?: ShopTab) => {
    setShowTestKit(false);
    setShowWaterPrep(false);
    setShowHardware(false);
    setSelectedShrimpId(null);
    setShopTab(tab);
    setShowShop(true);
  }, []);

  const toggleDayBook = useCallback(() => {
    setDayBookCollapsed((prev) => {
      const next = !prev;
      saveDayBookCollapsed(next);
      return next;
    });
  }, []);

  const handleInspectShrimp = useCallback(
    (shrimpId: string | null, tankIdOverride?: string) => {
      setSelectedShrimpId(shrimpId);
      if (!shrimpId) return;
      cozyAudio.playCue('net');
      recordFirstDayTask('inspect');
      const tankId = tankIdOverride ?? activeTankRef.current?.id;
      if (!tankId) return;
      setInspectedTankIds((prev) => {
        if (prev.has(tankId)) return prev;
        const next = new Set(prev);
        next.add(tankId);
        inspectedTankIdsRef.current = next;
        saveInspectedTankIds([...next]);
        return next;
      });
    },
    [recordFirstDayTask],
  );

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      cozyAudio.setEnabled(next);
      return next;
    });
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to log out', 'error');
      return;
    }
    setUser(null);
    userRef.current = null;
    applyRackTanks([], []);
    activeTankRef.current = null;
    setActiveTank(null);
    setSelectedShrimpId(null);
    setShowWelcome(false);
    setShowHandbook(false);
    setTourActive(false);
    visitUserIdRef.current = null;
    lastSeenAtRef.current = null;
    hiddenSinceRef.current = null;
    lastVisitPersistRef.current = 0;
    setReturnBriefing(null);
    setPourEffectNonce(0);
    clearActivity();
    requestEpochRef.current.bump();
  }, [applyRackTanks, clearActivity, notify]);

  const handleRunNextStep = useCallback(
    async (step: NextStep, targetTankId?: string) => {
      if (targetTankId && targetTankId !== activeTankRef.current?.id) {
        const switched = await handleSelectTank(targetTankId);
        if (!switched) return;
      }
      recordFirstDayTask('day-book');
      switch (step.action.kind) {
        case 'open_test_kit':
          setShowTestKit(true);
          break;
        case 'open_water_prep':
          setShowWaterPrep(true);
          break;
        case 'open_hardware':
          setShowHardware(true);
          break;
        case 'open_market':
          void handleOpenMarket();
          break;
        case 'open_shop':
          openShop(step.action.tab);
          break;
        case 'select_tool':
          setActiveTool(step.action.tool);
          break;
        case 'inspect_shrimp':
          handleInspectShrimp(step.action.shrimpId, targetTankId);
          break;
      }
    },
    [
      handleInspectShrimp,
      handleOpenMarket,
      handleSelectTank,
      openShop,
      recordFirstDayTask,
    ],
  );

  const dismissReturnBriefing = useCallback(() => {
    setReturnBriefing(null);
  }, []);

  const handleBriefingOpenTank = useCallback(
    (tankId: string) => {
      if (tankId !== activeTankRef.current?.id) {
        void handleSelectTank(tankId);
      }
    },
    [handleSelectTank],
  );

  const handleBriefingPrimaryAction = useCallback(() => {
    const primary = returnBriefing?.primaryAction;
    if (!primary) return;
    void handleRunNextStep(primary.step, primary.tankId);
  }, [handleRunNextStep, returnBriefing]);

  const handleViewTankActivity = useCallback(() => {
    const el = document.getElementById('tank-activity-feed');
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.focus({ preventScroll: true });
  }, []);

  const {
    canvasRef,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
  } = useTankCanvas({
    tank: activeTank,
    activeTool,
    selectedShrimpId,
    onSelectShrimp: handleInspectShrimp,
    onFeedAt: (x, y) => {
      void handleAction({ type: 'FEED', foodItemId: selectedFoodId, x, y });
    },
    onEatPellet: (pelletId, shrimpId) => {
      void handleAction({ type: 'EAT_PELLET', pelletId, shrimpId }, { background: true });
    },
    onScrapeAlgae: () => {
      void handleAction({ type: 'SCRAPE_ALGAE', amount: 12 }, { background: true });
    },
    pourEffectNonce,
  });

  const selectedShrimp =
    activeTank?.shrimp.find((s) => s.id === selectedShrimpId) ?? null;
  const livingCount = activeTank
    ? activeTank.shrimp.filter((s) => s.status !== 'dead').length
    : 0;
  const rackLivingCount = tanks.reduce((sum, t) => sum + t.livingCount, 0);
  const nextSteps = useMemo(
    () =>
      activeTank && user
        ? deriveNextSteps({
            tank: activeTank,
            user,
            selectedFoodId,
            nowMs,
            hasInspectedColony: inspectedTankIds.has(activeTank.id),
            rackLivingCount,
          })
        : [],
    [
      activeTank,
      user,
      selectedFoodId,
      nowMs,
      inspectedTankIds,
      rackLivingCount,
    ],
  );

  const hasMobileModeBar = Boolean(
    user && activeTank && (activeTool === 'feed' || activeTool === 'scrape'),
  );

  return (
    <div className={`app-shell${hasMobileModeBar ? ' has-mobile-mode-bar' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <TopBar
        user={user}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onOpenGuide={openHandbook}
        onOpenShop={() => openShop()}
        onOpenMarket={() => void handleOpenMarket()}
        onOpenJournal={handleOpenJournal}
        onOpenAuth={() => setShowAuth(true)}
        onLogout={handleLogout}
      />

      <main id="main-content" tabIndex={-1}>
        {toast && (
          <div
            className={`toast-banner${toast.kind === 'error' ? ' toast-error' : ''}`}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
            aria-atomic="true"
          >
            <span className="toast-message">{toast.message}</span>
            <button
              type="button"
              className="btn-small toast-dismiss"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        )}

        {loading ? (
          <div className="empty-card">Loading Shrimp Room...</div>
        ) : !user ? (
          <div className="empty-card welcome-card">
            <span className="badge badge-hardcore">HARDCORE BREEDER EDITION</span>
            <h2>Build your shrimp rack.</h2>
            <p>
              Cycle tanks, balance real water chemistry, breed show-grade lines, and sell colonies —
              starting with a pre-cycled tank and 4 Red Cherry shrimp.
            </p>
            <div className="welcome-points" aria-label="Game features">
              <span className="badge">8-tank rack</span>
              <span className="badge">Real water chemistry</span>
              <span className="badge">Genetics &amp; grading</span>
            </div>
            <button
              type="button"
              className="btn-small btn-accent btn-large welcome-cta"
              onClick={() => setShowAuth(true)}
            >
              Create Breeder Account / Sign In
            </button>
          </div>
        ) : (
          <>
            <RackSwitcher
              user={user}
              tanks={tanks}
              activeTankId={activeTank?.id ?? null}
              onSelectTank={handleSelectTank}
              onCommissionTank={handleCommissionTank}
            />

            {activeTank && (
              <>
                <OfflineGraceBanner loginGraceUntil={activeTank.loginGraceUntil} />
                <div className="workbench-layout">
                  <div className="stage-wrap">
                    <div className="stage-card">
                      <div className="canvas-frame" data-tour="tank">
                        <canvas
                          ref={canvasRef}
                          width={VIRTUAL_WIDTH}
                          height={VIRTUAL_HEIGHT}
                          className="pixel-canvas"
                          data-tool={activeTool}
                          role="img"
                          aria-label={`${activeTank.name} aquarium view with ${livingCount} living shrimp. Use the tank roster below to inspect shrimp, feed, or scrape algae.`}
                          onPointerDown={handlePointerDown}
                          onPointerMove={handlePointerMove}
                          onPointerUp={handlePointerUp}
                          onPointerCancel={handlePointerLeave}
                          onPointerLeave={handlePointerLeave}
                        />
                      </div>
                      <div className="stage-caption">
                        <span>
                          <strong>{activeTank.name}</strong> · {livingCount} living shrimp
                          {activeTank.hasActiveZoomies ? ' · Breeding Zoomies!' : ''}
                          {actionPending ? ' · Syncing…' : ''}
                        </span>
                        <span className="stage-tool-chip">
                          Tool: <strong>{activeTool.toUpperCase()}</strong>
                        </span>
                      </div>
                    </div>
                    <TankRosterPanel
                      shrimp={activeTank.shrimp}
                      selectedShrimpId={selectedShrimpId}
                      actionPending={actionPending}
                      onInspect={handleInspectShrimp}
                      onFeed={() => {
                        void handleAction({ type: 'FEED', foodItemId: selectedFoodId });
                      }}
                      onScrape={() => {
                        void handleAction({ type: 'SCRAPE_ALGAE', amount: 12 });
                      }}
                      foodLabel={getConsumableDef(selectedFoodId)?.displayName}
                    />
                  </div>

                  <div className="workbench-side">
                    {returnBriefing && (
                      <ReturnBriefing
                        briefing={returnBriefing}
                        onRunPrimaryAction={handleBriefingPrimaryAction}
                        onOpenTank={handleBriefingOpenTank}
                        onViewActivity={handleViewTankActivity}
                        onDismiss={dismissReturnBriefing}
                      />
                    )}
                    <DayBook
                      steps={nextSteps}
                      collapsed={dayBookCollapsed}
                      onToggleCollapsed={toggleDayBook}
                      onRunStep={(step) => {
                        void handleRunNextStep(step);
                      }}
                    />
                    <FirstDayChecklist
                      completedTaskIds={currentOnboarding.firstDay.completedTaskIds}
                      hidden={!onboardingReady || currentOnboarding.firstDay.checklistHidden}
                      onDismiss={dismissFirstDayChecklist}
                    />
                    <WaterLogClipboard
                      tank={activeTank}
                      nowMs={nowMs}
                      onOpenTestKit={() => setShowTestKit(true)}
                    />
                    <TankActivityFeed
                      entries={activityEntries}
                      nowMs={nowMs}
                      onClear={clearActivity}
                    />
                  </div>
                </div>

                <ToolDock
                  user={user}
                  activeTool={activeTool}
                  selectedFoodId={selectedFoodId}
                  onSelectTool={setActiveTool}
                  onSelectFood={setSelectedFoodId}
                  onOpenTestKit={() => setShowTestKit(true)}
                  onOpenWaterPrep={() => setShowWaterPrep(true)}
                  onOpenHardware={() => setShowHardware(true)}
                />
              </>
            )}
          </>
        )}
      </main>

      {showAuth && (
        <AuthModal
          onSuccess={async (u) => {
            setUser(u);
            setShowAuth(false);
            try {
              await loadRackAndSelect();
            } catch (err) {
              notify(err instanceof Error ? err.message : 'Failed to load your shrimp rack', 'error');
            }
          }}
          onClose={() => setShowAuth(false)}
        />
      )}

      {showWelcome && (
        <WelcomeModal
          onStartTour={startTour}
          onOpenHandbook={openHandbookFromWelcome}
          onClose={closeWelcome}
        />
      )}

      {user && showHandbook && (
        <HandbookModal onStartTour={startTour} onClose={closeHandbook} />
      )}

      {user && activeTank && showTestKit && (
        <TestKitModal
          user={user}
          tank={activeTank}
          actionPending={actionPending}
          onAction={handleAction}
          onOpenShop={openShop}
          onClose={() => setShowTestKit(false)}
        />
      )}

      {user && activeTank && showWaterPrep && (
        <WaterPrepModal
          user={user}
          tank={activeTank}
          allTanks={tanks}
          actionPending={actionPending}
          onAction={handleAction}
          onOpenShop={openShop}
          onClose={() => setShowWaterPrep(false)}
        />
      )}

      {user && activeTank && showHardware && (
        <HardwareModal
          user={user}
          tank={activeTank}
          actionPending={actionPending}
          onAction={handleAction}
          onClose={() => setShowHardware(false)}
        />
      )}

      {user && activeTank && selectedShrimp && (
        <GradingCupModal
          user={user}
          shrimp={selectedShrimp}
          tankShrimp={activeTank.shrimp}
          currentTankId={activeTank.id}
          allTanks={tanks}
          actionPending={actionPending}
          onAction={handleAction}
          onOpenShop={openShop}
          onQueueForSale={(id) => {
            setSelectedShrimpId(null);
            void handleOpenMarket([id]);
          }}
          onClose={() => setSelectedShrimpId(null)}
        />
      )}

      {user && showShop && (
        <ShopModal
          user={user}
          activeTank={activeTank}
          tankCount={tanks.length}
          initialTab={shopTab}
          onBuy={handleBuy}
          onCommissionTank={handleCommissionTank}
          onClose={() => {
            setShowShop(false);
            setShopTab(undefined);
          }}
        />
      )}

      {user && activeTank && marketData && (
        <MarketModal
          tank={activeTank}
          market={marketData}
          initialSelectedIds={queuedSaleIds}
          onSell={handleSell}
          onTriggerRescue={handleRescue}
          onClose={() => {
            setMarketData(null);
            setQueuedSaleIds([]);
          }}
        />
      )}

      {journalData && (
        <JournalModal
          journal={journalData}
          onClose={() => setJournalData(null)}
        />
      )}

      {tourActive && <SpotlightTour onClose={closeTour} />}
    </div>
  );
}

export default App;
