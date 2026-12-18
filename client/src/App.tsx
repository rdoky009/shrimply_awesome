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
  type SellRequest,
  type SimulationEvent,
  type TankAction,
  type TankSnapshot,
  type TankSummary,
  type UserProfile,
} from '@shrimply/shared';
import { api } from './api/client';
import { cozyAudio } from './audio/cozyAudio';
import { AuthModal } from './components/AuthModal';
import { DayBook } from './components/DayBook';
import { GradingCupModal } from './components/GradingCupModal';
import { HardwareModal } from './components/HardwareModal';
import { JournalModal } from './components/JournalModal';
import { MarketModal } from './components/MarketModal';
import { OfflineGraceBanner } from './components/OfflineGraceBanner';
import { RackSwitcher } from './components/RackSwitcher';
import { ShopModal } from './components/ShopModal';
import { TankRosterPanel } from './components/TankRosterPanel';
import { TestKitModal } from './components/TestKitModal';
import { TopBar } from './components/TopBar';
import { ToolDock } from './components/ToolDock';
import { WaterLogClipboard } from './components/WaterLogClipboard';
import { WaterPrepModal } from './components/WaterPrepModal';
import { useTankCanvas, type ActiveTool } from './hooks/useTankCanvas';
import {
  loadDayBookCollapsed,
  loadInspectedTankIds,
  saveDayBookCollapsed,
  saveInspectedTankIds,
} from './utils/dayBookPrefs';
import { formatCash } from './utils/format';
import { deriveNextSteps, type NextStep } from './utils/nextSteps';
import type { ShopTab } from './utils/shopTabs';
import './styles.css';

type ToastKind = 'info' | 'error';

interface ToastNotification {
  id: number;
  message: string;
  kind: ToastKind;
}

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tanks, setTanks] = useState<TankSummary[]>([]);
  const [activeTank, setActiveTank] = useState<TankSnapshot | null>(null);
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
  const activeTankRef = useRef<TankSnapshot | null>(null);
  activeTankRef.current = activeTank;

  const [showAuth, setShowAuth] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [shopTab, setShopTab] = useState<ShopTab | undefined>(undefined);
  const [showTestKit, setShowTestKit] = useState(false);
  const [showWaterPrep, setShowWaterPrep] = useState(false);
  const [showHardware, setShowHardware] = useState(false);
  const [marketData, setMarketData] = useState<MarketResponse | null>(null);
  const [queuedSaleIds, setQueuedSaleIds] = useState<string[]>([]);
  const [journalData, setJournalData] = useState<JournalResponse | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const notify = useCallback((msg: string, kind: ToastKind = 'info') => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, message: msg, kind });
  }, []);

  const notifyLastEvent = useCallback(
    (events?: SimulationEvent[] | null) => {
      const last = events && events.length > 0 ? events[events.length - 1] : undefined;
      if (last) notify(last.message);
    },
    [notify],
  );

  // A visible tab counts as active play only while the player has interacted recently.
  // Idle visible tabs (e.g. left open overnight) and hidden tabs fall back to the server's
  // offline safety cap, so unattended colonies never run live lethal rolls.
  const lastActivityRef = useRef<number>(Date.now());
  useEffect(() => {
    const markActivity = () => {
      lastActivityRef.current = Date.now();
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
    if (!toast || toast.kind !== 'info') return;
    const toastId = toast.id;
    const t = window.setTimeout(() => {
      setToast((current) => (current && current.id === toastId ? null : current));
    }, 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const loadRackAndSelect = useCallback(
    async (preferredTankId?: string) => {
      const rack = await api.listTanks();
      setUser(rack.user);
      setTanks(rack.tanks);
      const targetId = preferredTankId ?? rack.tanks[0]?.id;
      if (targetId) {
        const detail = await api.getTank(targetId);
        setUser(detail.user);
        setActiveTank(detail.tank);
        notifyLastEvent([...(rack.events ?? []), ...detail.events]);
      } else {
        notifyLastEvent(rack.events);
        setActiveTank(null);
      }
    },
    [notifyLastEvent],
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
      if (tick.acclimationCompleted || tick.pelletsSpoiled) {
        api
          .getTank(tankId, { active: isUserActive() })
          .then((detail) => {
            setUser(detail.user);
            setActiveTank(detail.tank);
          })
          .catch(() => {});
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [user, activeTank?.id, isUserActive]);

  // Periodic background sync every 45s — active only while the player is present
  useEffect(() => {
    if (!user || !activeTank) return;
    const id = window.setInterval(() => {
      api
        .getTank(activeTank.id, { active: isUserActive() })
        .then((detail) => {
          setUser(detail.user);
          setActiveTank(detail.tank);
          notifyLastEvent(detail.events);
        })
        .catch(() => {});
    }, 45_000);
    return () => window.clearInterval(id);
  }, [user, activeTank?.id, notifyLastEvent, isUserActive]);

  const handleSelectTank = useCallback(
    async (tankId: string) => {
      try {
        const detail = await api.getTank(tankId, { active: true });
        setUser(detail.user);
        setActiveTank(detail.tank);
        setSelectedShrimpId(null);
        notifyLastEvent(detail.events);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to load tank', 'error');
      }
    },
    [notify, notifyLastEvent],
  );

  const handleAction = useCallback(
    async (action: TankAction): Promise<boolean> => {
      if (!activeTank) return false;
      try {
        const detail = await api.sendAction(activeTank.id, action);
        setUser(detail.user);
        setActiveTank(detail.tank);
        const rack = await api.listTanks({ active: true });
        setTanks(rack.tanks);
        notifyLastEvent(detail.events);
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Action failed', 'error');
        return false;
      }
    },
    [activeTank, notify, notifyLastEvent],
  );

  const handleCommissionTank = useCallback(
    async (payload: CommissionTankRequest) => {
      try {
        const detail = await api.commissionTank(payload);
        setUser(detail.user);
        setActiveTank(detail.tank);
        const rack = await api.listTanks({ active: true });
        setTanks(rack.tanks);
        notify(`Commissioned ${detail.tank.name} (Uncycled)!`);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to commission tank';
        notify(message, 'error');
        throw err instanceof Error ? err : new Error(message);
      }
    },
    [notify],
  );

  const handleBuy = useCallback(
    async (payload: BuyItemRequest) => {
      try {
        const res = await api.buyShopItem(payload);
        setUser(res.user);
        if (res.tank) setActiveTank(res.tank);
        const rack = await api.listTanks({ active: true });
        setTanks(rack.tanks);
        notify(res.message);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Purchase failed', 'error');
      }
    },
    [notify],
  );

  const handleOpenMarket = useCallback(async (preselectIds?: string[]) => {
    try {
      const m = await api.getMarket();
      setQueuedSaleIds(preselectIds ?? []);
      setMarketData(m);
      notifyLastEvent(m.events);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load market', 'error');
    }
  }, [notify, notifyLastEvent]);

  const handleSell = useCallback(
    async (req: SellRequest): Promise<boolean> => {
      try {
        const res = await api.sellShrimp(req);
        setUser(res.user);
        setActiveTank(res.tank);
        const [rack, m] = await Promise.all([api.listTanks({ active: true }), api.getMarket()]);
        setTanks(rack.tanks);
        setMarketData(m);
        notify(
          `Sold ${res.soldCount} shrimp for ${formatCash(res.payoutCents)}${
            res.reputationGain > 0 ? ` (+${res.reputationGain} Rep)` : ''
          }!`,
        );
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Sale failed', 'error');
        return false;
      }
    },
    [notify],
  );

  const handleRescue = useCallback(async () => {
    try {
      const res = await api.triggerRescue();
      setUser(res.user);
      setActiveTank(res.tank);
      const [rack, m] = await Promise.all([api.listTanks({ active: true }), api.getMarket()]);
      setTanks(rack.tanks);
      setMarketData(m);
      notifyLastEvent(res.events);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Rescue failed', 'error');
    }
  }, [notify, notifyLastEvent]);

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

  const handleInspectShrimp = useCallback((shrimpId: string | null) => {
    setSelectedShrimpId(shrimpId);
    if (!shrimpId) return;
    const tankId = activeTankRef.current?.id;
    if (!tankId) return;
    setInspectedTankIds((prev) => {
      if (prev.has(tankId)) return prev;
      const next = new Set(prev);
      next.add(tankId);
      saveInspectedTankIds([...next]);
      return next;
    });
  }, []);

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
    setTanks([]);
    setActiveTank(null);
    setSelectedShrimpId(null);
  }, [notify]);

  const handleRunNextStep = useCallback(
    (step: NextStep) => {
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
          handleInspectShrimp(step.action.shrimpId);
          break;
      }
    },
    [handleInspectShrimp, handleOpenMarket, openShop],
  );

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
      void handleAction({ type: 'EAT_PELLET', pelletId, shrimpId });
    },
    onScrapeAlgae: () => {
      void handleAction({ type: 'SCRAPE_ALGAE', amount: 12 });
    },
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

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <TopBar
        user={user}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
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
            <span>{toast.message}</span>
            <button
              type="button"
              className="btn-small"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="empty-card">Loading Shrimp Room...</div>
        ) : !user ? (
          <div className="empty-card">
            <h2>Welcome to Shrimply Awesome (Hardcore Breeder Edition)</h2>
            <p>
              Build an 8-tank pixel-art shrimp rack, cycle fresh tanks, balance real water chemistry
              (NH3, NO2, NO3, pH, GH, KH, TDS), selectively breed Neocaridina &amp; Caridina lines,
              and sell graded colonies on the breeder market.
            </p>
            <button
              type="button"
              className="btn-small btn-accent"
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
                <DayBook
                  steps={nextSteps}
                  collapsed={dayBookCollapsed}
                  onToggleCollapsed={toggleDayBook}
                  onRunStep={handleRunNextStep}
                />
                <div className="workbench-layout">
                  <div className="stage-wrap">
                    <div className="canvas-frame">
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
                        onPointerLeave={handlePointerLeave}
                      />
                    </div>
                    <div className="stage-caption">
                      <span>
                        <strong>{activeTank.name}</strong> · {livingCount} living shrimp
                        {activeTank.hasActiveZoomies ? ' · Breeding Zoomies!' : ''}
                      </span>
                      <span className="muted-note">
                        Active Tool: <strong>{activeTool.toUpperCase()}</strong>
                      </span>
                    </div>
                    <TankRosterPanel
                      shrimp={activeTank.shrimp}
                      selectedShrimpId={selectedShrimpId}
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

                  <WaterLogClipboard
                    tank={activeTank}
                    onOpenTestKit={() => setShowTestKit(true)}
                  />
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

      {user && activeTank && showTestKit && (
        <TestKitModal
          user={user}
          tank={activeTank}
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
          onAction={handleAction}
          onOpenShop={openShop}
          onClose={() => setShowWaterPrep(false)}
        />
      )}

      {user && activeTank && showHardware && (
        <HardwareModal
          user={user}
          tank={activeTank}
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
    </div>
  );
}

export default App;
