import { useCallback, useEffect, useRef, useState } from 'react';
import {
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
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
import { GradingCupModal } from './components/GradingCupModal';
import { HardwareModal } from './components/HardwareModal';
import { JournalModal } from './components/JournalModal';
import { MarketModal } from './components/MarketModal';
import { OfflineGraceBanner } from './components/OfflineGraceBanner';
import { RackSwitcher } from './components/RackSwitcher';
import { ShopModal } from './components/ShopModal';
import { TestKitModal } from './components/TestKitModal';
import { TopBar } from './components/TopBar';
import { ToolDock } from './components/ToolDock';
import { WaterLogClipboard } from './components/WaterLogClipboard';
import { WaterPrepModal } from './components/WaterPrepModal';
import { useTankCanvas, type ActiveTool } from './hooks/useTankCanvas';
import { formatCash } from './utils/format';
import './styles.css';

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tanks, setTanks] = useState<TankSummary[]>([]);
  const [activeTank, setActiveTank] = useState<TankSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [activeTool, setActiveTool] = useState<ActiveTool>('net');
  const [selectedFoodId, setSelectedFoodId] = useState('food_basic_pellet');
  const [selectedShrimpId, setSelectedShrimpId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const activeTankRef = useRef<TankSnapshot | null>(null);
  activeTankRef.current = activeTank;

  const [showAuth, setShowAuth] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [showTestKit, setShowTestKit] = useState(false);
  const [showWaterPrep, setShowWaterPrep] = useState(false);
  const [showHardware, setShowHardware] = useState(false);
  const [marketData, setMarketData] = useState<MarketResponse | null>(null);
  const [queuedSaleIds, setQueuedSaleIds] = useState<string[]>([]);
  const [journalData, setJournalData] = useState<JournalResponse | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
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
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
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
        notify(err instanceof Error ? err.message : 'Failed to load tank');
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
        notify(err instanceof Error ? err.message : 'Action failed');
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
        notify(err instanceof Error ? err.message : 'Failed to commission tank');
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
        notify(err instanceof Error ? err.message : 'Purchase failed');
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
      notify(err instanceof Error ? err.message : 'Failed to load market');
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
        notify(err instanceof Error ? err.message : 'Sale failed');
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
      notify(err instanceof Error ? err.message : 'Rescue failed');
    }
  }, [notify, notifyLastEvent]);

  const handleOpenJournal = useCallback(async () => {
    try {
      const j = await api.getJournal();
      setJournalData(j);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load journal');
    }
  }, [notify]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      cozyAudio.setEnabled(next);
      return next;
    });
  }, []);

  const handleLogout = useCallback(async () => {
    await api.logout();
    setUser(null);
    setTanks([]);
    setActiveTank(null);
    setSelectedShrimpId(null);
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
    onSelectShrimp: setSelectedShrimpId,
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

  return (
    <div className="app-shell">
      <TopBar
        user={user}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onOpenShop={() => setShowShop(true)}
        onOpenMarket={() => void handleOpenMarket()}
        onOpenJournal={handleOpenJournal}
        onOpenAuth={() => setShowAuth(true)}
        onLogout={handleLogout}
      />

      {toast && <div className="toast-banner">{toast}</div>}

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
              <div className="workbench-layout">
                <div className="stage-wrap">
                  <div className="canvas-frame">
                    <canvas
                      ref={canvasRef}
                      width={VIRTUAL_WIDTH}
                      height={VIRTUAL_HEIGHT}
                      className="pixel-canvas"
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerLeave={handlePointerLeave}
                    />
                  </div>
                  <div className="stage-caption">
                    <span>
                      <strong>{activeTank.name}</strong> ·{' '}
                      {activeTank.shrimp.filter((s) => s.status !== 'dead').length} living shrimp
                      {activeTank.hasActiveZoomies ? ' · Breeding Zoomies!' : ''}
                    </span>
                    <span className="muted-note">
                      Active Tool: <strong>{activeTool.toUpperCase()}</strong>
                    </span>
                  </div>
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

      {showAuth && (
        <AuthModal
          onSuccess={async (u) => {
            setUser(u);
            setShowAuth(false);
            await loadRackAndSelect();
          }}
          onClose={() => setShowAuth(false)}
        />
      )}

      {user && activeTank && showTestKit && (
        <TestKitModal
          user={user}
          tank={activeTank}
          onAction={handleAction}
          onClose={() => setShowTestKit(false)}
        />
      )}

      {user && activeTank && showWaterPrep && (
        <WaterPrepModal
          user={user}
          tank={activeTank}
          allTanks={tanks}
          onAction={handleAction}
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
          onBuy={handleBuy}
          onCommissionTank={handleCommissionTank}
          onClose={() => setShowShop(false)}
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
