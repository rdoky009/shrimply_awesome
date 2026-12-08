import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DECOR_BY_ID,
  HAT_BY_ID,
  JAR_BY_ID,
  SHRIMP_BY_ID,
  SIM_CONFIG,
  applyPlayerAction,
  applyShopPurchase,
  clampPlacedDecorList,
  createStarterTank,
  simulateElapsedTime,
  type ShopPurchaseKind,
  type SimulationEvent,
  type TankState,
} from '@shrimply/shared';
import {
  type AuthUser,
  buyShopItem,
  getActiveTank,
  getMe,
  logoutUser,
} from './api/client';
import { spriteLoader } from './assets/SpriteLoader';
import { cozyAudio } from './audio/cozyAudio';
import { AuthModal } from './components/AuthModal';
import { DecorTray } from './components/DecorTray';
import { JournalModal } from './components/JournalModal';
import { ShopModal, type ShopTab } from './components/ShopModal';
import { ShrimpInspectPanel } from './components/ShrimpInspectPanel';
import { TankMeters } from './components/TankMeters';
import { ToolDock } from './components/ToolDock';
import { TopBar } from './components/TopBar';
import type { ActiveTool } from './game/renderer';
import {
  JAR_RECT,
  type PelletBiteEvent,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  addFloatingText,
  clearTransientCrumbs,
  createTankVisualWorld,
  getDefaultDecorPlacement,
  reconcileAlgaeGrid,
  syncAlgaeGridToLevel,
  syncVisualWorldWithTank,
} from './game/tankVisuals';
import { useCloudTankSync } from './hooks/useCloudTankSync';
import { useTerrariumCanvas } from './hooks/useTerrariumCanvas';
import './styles.css';

function normalizeTank(tankState: TankState): TankState {
  return {
    ...tankState,
    placedDecor: clampPlacedDecorList(tankState.placedDecor),
  };
}

function createLocalPreviewTank(): TankState {
  const starter = normalizeTank(
    createStarterTank({
      id: 'local_starter_tank',
      name: 'Sunlit Desk Jar',
      nowIso: new Date().toISOString(),
    }),
  );
  // Start with a little algae and 1 collectible pearl so tools are immediately fun to try
  starter.stats.algaeLevel = 32;
  starter.collectibles.push({
    id: 'starter_pearl_1',
    kind: 'molt_pearl',
    pearlValue: SIM_CONFIG.BASE_PEARL_VALUE,
    x: JAR_RECT.waterX + 128,
    y: JAR_RECT.substrateY - 5,
    spawnedAt: starter.lastSimulatedAt,
  });
  return starter;
}

export function App() {
  const [tank, setTank] = useState<TankState>(createLocalPreviewTank);
  const [activeTool, setActiveTool] = useState<ActiveTool>('inspect');
  const [selectedShrimpId, setSelectedShrimpId] = useState<string | null>(null);
  const [selectedDecorId, setSelectedDecorId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Welcome to your cozy shrimp jar! Try scrubbing algae, feeding, or collecting the pearl.',
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [shopInitialTab, setShopInitialTab] = useState<ShopTab>('shrimp');
  const [showJournal, setShowJournal] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const tankRef = useRef<TankState>(tank);
  const worldRef = useRef(createTankVisualWorld(tank));
  const previewOffsetMsRef = useRef(0);

  tankRef.current = tank;

  const getSimNowIso = useCallback(() => {
    const candidateMs = Date.now() + previewOffsetMsRef.current;
    const lastSimMs = Date.parse(tankRef.current.lastSimulatedAt);
    const effectiveMs = Number.isFinite(lastSimMs) ? Math.max(candidateMs, lastSimMs) : candidateMs;
    return new Date(effectiveMs).toISOString();
  }, []);

  // Preload any author-supplied sprites
  useEffect(() => {
    spriteLoader.preloadAll();
  }, []);

  const announceSimEvents = useCallback((events: SimulationEvent[]) => {
    for (const ev of events) {
      if (ev.type === 'shrimp_berried') {
        addFloatingText(worldRef.current, 160, 62, 'Berried!', '#F2CC8F');
        setStatusMessage('One of your shrimp is berried with tiny golden eggs!');
      } else if (ev.type === 'shrimplet_hatched') {
        const sp = SHRIMP_BY_ID[ev.speciesId];
        addFloatingText(
          worldRef.current,
          160,
          52,
          ev.isWhimsical ? `Whimsical ${sp?.displayName ?? 'Hatch'}!` : 'New Shrimplet!',
          '#F2CC8F',
        );
        setStatusMessage(
          ev.isWhimsical
            ? `A rare whimsical ${sp?.displayName ?? ev.speciesId} shrimplet hatched!`
            : `A tiny ${sp?.displayName ?? ev.speciesId} shrimplet hatched!`,
        );
      } else if (ev.type === 'species_discovered') {
        const sp = SHRIMP_BY_ID[ev.speciesId];
        cozyAudio.playPearlChime();
        addFloatingText(worldRef.current, 160, 42, `Journal +${ev.bonusPearls}`, '#D8F3DC');
        setStatusMessage(
          `Discovered ${sp?.displayName ?? ev.speciesId} in your Shrimp Journal (+${ev.bonusPearls} Pearls)!`,
        );
      } else if (ev.type === 'restoration_bonus') {
        cozyAudio.playPearlChime();
        addFloatingText(worldRef.current, 160, 56, `Thriving! +${ev.bonusPearls}`, '#D8F3DC');
        setStatusMessage(`Your shrimp perked right up! +${ev.bonusPearls} restoration Pearls.`);
      } else if (ev.type === 'algae_scrape_bonus') {
        cozyAudio.playPearlChime();
        addFloatingText(worldRef.current, 160, 70, `+${ev.bonusPearls} Pearls!`, '#F2CC8F');
        setStatusMessage(`Sparkling glass! Earned +${ev.bonusPearls} bonus Pearls.`);
      }
    }
  }, []);

  const { syncActionToCloud, resetCloudSync, setKnownServerPellets } = useCloudTankSync({
    user,
    tankRef,
    worldRef,
    setTank,
    normalizeTank,
    announceSimEvents,
  });

  const loadCloudTank = useCallback(async () => {
    const res = await getActiveTank();
    const syncedTank = normalizeTank(res.tank);
    previewOffsetMsRef.current = 0;
    resetCloudSync(syncedTank.pellets);
    tankRef.current = syncedTank;
    setTank(syncedTank);
    syncAlgaeGridToLevel(worldRef.current, syncedTank.stats.algaeLevel);
    announceSimEvents(res.events);
    if (res.elapsedSeconds > 60 && res.events.length === 0) {
      const mins = Math.round(res.elapsedSeconds / 60);
      setStatusMessage(`Cloud synced! Caught up ${mins} min of real-time tank life.`);
    }
  }, [announceSimEvents, resetCloudSync]);

  // Check for existing cloud session on startup
  useEffect(() => {
    let active = true;
    getMe()
      .then(async ({ user: me }) => {
        if (!active) return;
        setUser(me);
        await loadCloudTank();
      })
      .catch(() => {
        // Offline or not logged in — stay in seamless local preview mode
      });
    return () => {
      active = false;
    };
  }, [loadCloudTank]);

  const handleFeedPellet = useCallback(
    (x: number, tempPelletId: string) => {
      const nowIso = getSimNowIso();
      const res = applyPlayerAction(
        tankRef.current,
        { type: 'FEED', x, pelletId: tempPelletId },
        nowIso,
      );
      tankRef.current = res.state;
      setTank(res.state);
      syncVisualWorldWithTank(worldRef.current, res.state);
      if (res.events.length > 0) {
        announceSimEvents(res.events);
      }
      void syncActionToCloud({ type: 'FEED', x }, { tempPelletId });
    },
    [announceSimEvents, getSimNowIso, syncActionToCloud],
  );

  const handlePelletBites = useCallback(
    (bites: PelletBiteEvent[]) => {
      if (bites.length === 0) return;
      const nowIso = getSimNowIso();
      let nextState = tankRef.current;
      const allEvents: SimulationEvent[] = [];
      for (const bite of bites) {
        const res = applyPlayerAction(
          nextState,
          { type: 'EAT_PELLET', pelletId: bite.pelletId, shrimpId: bite.shrimpId, bites: 1 },
          nowIso,
        );
        nextState = res.state;
        if (res.events.length > 0) {
          allEvents.push(...res.events);
        }
      }
      tankRef.current = nextState;
      setTank(nextState);
      if (allEvents.length > 0) {
        announceSimEvents(allEvents);
      }
      for (const bite of bites) {
        void syncActionToCloud({
          type: 'EAT_PELLET',
          pelletId: bite.pelletId,
          shrimpId: bite.shrimpId,
          bites: 1,
        });
      }
    },
    [announceSimEvents, getSimNowIso, syncActionToCloud],
  );

  const {
    canvasRef,
    scale,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
  } = useTerrariumCanvas({
    tank,
    tankRef,
    worldRef,
    activeTool,
    selectedShrimpId,
    selectedDecorId,
    setTank,
    setSelectedShrimpId,
    setSelectedDecorId,
    setStatusMessage,
    syncActionToCloud,
    announceSimEvents,
    onFeedPellet: handleFeedPellet,
    onPelletBites: handlePelletBites,
    getNowIso: getSimNowIso,
  });

  // Lightweight 1Hz local real-time simulation tick
  useEffect(() => {
    const interval = window.setInterval(() => {
      const res = simulateElapsedTime(tankRef.current, getSimNowIso());
      tankRef.current = res.state;
      setTank(res.state);
      reconcileAlgaeGrid(worldRef.current, res.state.stats.algaeLevel);
      if (res.events.length > 0) {
        announceSimEvents(res.events);
      }
    }, 1_000);
    return () => window.clearInterval(interval);
  }, [announceSimEvents, getSimNowIso]);

  const handleTimeSkip = (hours: number) => {
    if (hours > 0) {
      clearTransientCrumbs(worldRef.current);
    }
    const prev = tankRef.current;
    const baseMs = Math.max(
      Date.now() + previewOffsetMsRef.current,
      Date.parse(prev.lastSimulatedAt) || Date.now(),
    );
    const targetMs = baseMs + hours * 3600 * 1000;
    previewOffsetMsRef.current = targetMs - Date.now();
    const futureIso = new Date(targetMs).toISOString();
    const res = simulateElapsedTime(prev, futureIso);
    tankRef.current = res.state;
    setTank(res.state);
    syncVisualWorldWithTank(worldRef.current, res.state);
    syncAlgaeGridToLevel(worldRef.current, res.state.stats.algaeLevel);
    if (res.events.length > 0) {
      announceSimEvents(res.events);
    } else {
      setStatusMessage(`Simulated +${hours}h real-time catch-up. Tank mood is now ${res.state.tankMood}.`);
    }
  };

  const announceShopPurchase = (
    kind: ShopPurchaseKind,
    itemId: string,
    events: SimulationEvent[],
  ) => {
    if (events.length > 0) {
      announceSimEvents(events);
    }

    switch (kind) {
      case 'shrimp': {
        if (!events.some((e) => e.type === 'species_discovered')) {
          const sp = SHRIMP_BY_ID[itemId];
          setStatusMessage(`Welcomed a new ${sp?.displayName ?? itemId} to your jar!`);
        }
        break;
      }
      case 'decor': {
        const d = DECOR_BY_ID[itemId];
        setStatusMessage(`Bought ${d?.displayName ?? itemId}! Switch to Decorate mode to place it.`);
        break;
      }
      case 'hat': {
        const hat = HAT_BY_ID[itemId];
        cozyAudio.playPearlChime();
        setStatusMessage(
          `Bought ${hat?.displayName ?? itemId}! Click any shrimp in Inspect mode to dress them up.`,
        );
        break;
      }
      case 'jar': {
        const j = JAR_BY_ID[itemId];
        setStatusMessage(`Upgraded to ${j?.displayName ?? itemId}!`);
        break;
      }
    }
  };

  const handleShopBuy = async (kind: ShopPurchaseKind, itemId: string) => {
    if (user) {
      const res = await buyShopItem({ kind, itemId });
      if (res.tank) {
        const syncedTank = normalizeTank(res.tank);
        setKnownServerPellets(syncedTank.pellets);
        tankRef.current = syncedTank;
        setTank(syncedTank);
        syncAlgaeGridToLevel(worldRef.current, syncedTank.stats.algaeLevel);
      }
      announceShopPurchase(kind, itemId, res.events ?? []);
      return;
    }

    // Local preview mode purchase via shared pure simulation logic
    const res = applyShopPurchase(tankRef.current, { kind, itemId }, getSimNowIso());
    if (!res.ok) {
      throw new Error(res.error);
    }

    setTank(res.state);
    announceShopPurchase(kind, itemId, res.events);
  };

  const handleEquipHat = (shrimpId: string, hatId: string | null) => {
    const target = tank.shrimp.find((s) => s.id === shrimpId);
    if (!target) return;

    const hat = hatId ? HAT_BY_ID[hatId] : null;
    const shrimpName = target.name ?? SHRIMP_BY_ID[target.speciesId]?.displayName ?? 'Shrimp';

    setTank(
      (prev) =>
        applyPlayerAction(
          prev,
          { type: 'EQUIP_HAT', shrimpId, hatId },
          getSimNowIso(),
        ).state,
    );

    const vis = worldRef.current.shrimp.get(shrimpId);
    if (hat && vis) {
      cozyAudio.playPearlChime();
      addFloatingText(worldRef.current, vis.x + 5, vis.y - 8, 'Snazzy!', '#F2CC8F');
    }

    setStatusMessage(
      hat
        ? `${shrimpName} is now wearing the ${hat.displayName}!`
        : `Took off ${shrimpName}'s hat and returned it to your wardrobe.`,
    );
    void syncActionToCloud({ type: 'EQUIP_HAT', shrimpId, hatId });
  };

  const handlePlaceDecor = async (decorId: string) => {
    const currentTank = tankRef.current;
    const def = DECOR_BY_ID[decorId];
    const jar = JAR_BY_ID[currentTank.jarId];
    if (!def || !jar) return;
    if ((currentTank.ownedDecor[decorId] ?? 0) <= 0) {
      setStatusMessage(`You don't have any unplaced ${def.displayName} in your inventory.`);
      return;
    }
    if (currentTank.placedDecor.length >= jar.maxDecorSlots) {
      setStatusMessage(`This jar holds up to ${jar.maxDecorSlots} decor items. Stow one to add another.`);
      return;
    }

    const placement = getDefaultDecorPlacement(decorId);
    if (!placement) return;

    const previousIds = new Set(currentTank.placedDecor.map((d) => d.id));
    const tempId = `decor_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const { x, y } = placement;

    setTank((prev) => {
      const res = applyPlayerAction(
        prev,
        { type: 'PLACE_DECOR', decorId, x, y, placedDecorId: tempId },
        getSimNowIso(),
      );
      if (res.events.length > 0) announceSimEvents(res.events);
      return res.state;
    });
    setSelectedDecorId(tempId);
    setStatusMessage(`Placed ${def.displayName}! Drag it anywhere in the jar.`);

    const serverTank = await syncActionToCloud({ type: 'PLACE_DECOR', decorId, x, y });
    if (serverTank) {
      const created = serverTank.placedDecor.find((d) => !previousIds.has(d.id));
      if (created) {
        setSelectedDecorId((curr) => (curr === tempId ? created.id : curr));
      }
    }
  };

  const handleFlipSelectedDecor = () => {
    if (!selectedDecorId) return;
    const targetId = selectedDecorId;
    setTank(
      (prev) =>
        applyPlayerAction(
          prev,
          { type: 'FLIP_DECOR', placedDecorId: targetId },
          getSimNowIso(),
        ).state,
    );
    void syncActionToCloud({ type: 'FLIP_DECOR', placedDecorId: targetId });
  };

  const handleStowSelectedDecor = () => {
    if (!selectedDecorId) return;
    const toRemove = selectedDecorId;
    setTank((prev) => {
      const res = applyPlayerAction(
        prev,
        { type: 'REMOVE_DECOR', placedDecorId: toRemove },
        getSimNowIso(),
      );
      if (res.events.length > 0) announceSimEvents(res.events);
      return res.state;
    });
    setSelectedDecorId(null);
    setStatusMessage('Stowed decor back into your inventory.');
    void syncActionToCloud({ type: 'REMOVE_DECOR', placedDecorId: toRemove });
  };

  const handleAuthSuccess = async (authedUser: AuthUser) => {
    setUser(authedUser);
    setShowAuthModal(false);
    await loadCloudTank();
    setStatusMessage(`Welcome, ${authedUser.username}! Cloud sync is active.`);
  };

  const handleLogout = async () => {
    const freshLocalTank = createLocalPreviewTank();
    previewOffsetMsRef.current = 0;
    resetCloudSync([]);
    setUser(null);
    setSelectedShrimpId(null);
    setSelectedDecorId(null);
    setShowShop(false);
    setShowJournal(false);
    worldRef.current = createTankVisualWorld(freshLocalTank);
    tankRef.current = freshLocalTank;
    setTank(freshLocalTank);
    setStatusMessage('Signed out. Switched back to local preview mode.');

    try {
      await logoutUser();
    } catch (err) {
      console.warn('[auth/logout]', err);
    }
  };

  const selectedShrimp = useMemo(
    () => tank.shrimp.find((s) => s.id === selectedShrimpId) ?? null,
    [tank.shrimp, selectedShrimpId],
  );

  return (
    <div className="app-shell">
      <TopBar
        tank={tank}
        user={user}
        soundEnabled={soundEnabled}
        onOpenShop={() => {
          setShopInitialTab('shrimp');
          setShowShop(true);
        }}
        onOpenJournal={() => setShowJournal(true)}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          cozyAudio.setEnabled(next);
          if (next) cozyAudio.playPearlChime();
        }}
        onOpenAuth={() => setShowAuthModal(true)}
        onLogout={handleLogout}
        onTimeSkip={handleTimeSkip}
      />

      <section className="stage-wrap">
        <div className="canvas-frame">
          <canvas
            ref={canvasRef}
            width={VIRTUAL_WIDTH}
            height={VIRTUAL_HEIGHT}
            className="terrarium-canvas"
            style={{
              width: `${VIRTUAL_WIDTH * scale}px`,
              height: `${VIRTUAL_HEIGHT * scale}px`,
              cursor: activeTool === 'scraper' ? 'none' : activeTool === 'decorate' ? 'grab' : 'pointer',
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerLeave}
          />
        </div>
        <div className="status-banner">{statusMessage}</div>
      </section>

      <TankMeters stats={tank.stats} />

      <ToolDock
        activeTool={activeTool}
        onSelectTool={(tool, hint) => {
          setActiveTool(tool);
          setStatusMessage(hint);
        }}
      />

      {activeTool === 'decorate' && (
        <DecorTray
          tank={tank}
          selectedDecorId={selectedDecorId}
          onPlaceDecor={handlePlaceDecor}
          onFlipSelected={handleFlipSelectedDecor}
          onStowSelected={handleStowSelectedDecor}
          onBuyDecor={() => {
            setShopInitialTab('decor');
            setShowShop(true);
          }}
        />
      )}

      {selectedShrimp && activeTool === 'inspect' && (
        <ShrimpInspectPanel
          shrimp={selectedShrimp}
          ownedHats={tank.ownedHats}
          onEquipHat={handleEquipHat}
          onBuyHats={() => {
            setShopInitialTab('hats');
            setShowShop(true);
          }}
        />
      )}

      {showShop && (
        <ShopModal
          tank={tank}
          initialTab={shopInitialTab}
          onBuy={handleShopBuy}
          onClose={() => setShowShop(false)}
        />
      )}

      {showJournal && (
        <JournalModal
          discoveredSpecies={tank.discoveredSpecies}
          discoveredAt={tank.discoveredAt}
          isAuthenticated={Boolean(user)}
          onClose={() => setShowJournal(false)}
        />
      )}

      {showAuthModal && (
        <AuthModal
          initialMode="login"
          onSuccess={handleAuthSuccess}
          onClose={() => setShowAuthModal(false)}
        />
      )}
    </div>
  );
}
