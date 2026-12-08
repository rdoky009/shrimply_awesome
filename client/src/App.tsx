import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DECOR_BY_ID,
  HAT_BY_ID,
  JAR_BY_ID,
  SHRIMP_BY_ID,
  SIM_CONFIG,
  applyPlayerAction,
  applyShopPurchase,
  createStarterTank,
  simulateElapsedTime,
  type ShopPurchaseKind,
  type SimulationEvent,
  type TankAction,
  type TankState,
} from '@shrimply/shared';
import {
  type AuthUser,
  buyShopItem,
  getActiveTank,
  getMe,
  logoutUser,
  postTankAction,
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
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  addFloatingText,
  createTankVisualWorld,
  syncAlgaeGridToLevel,
} from './game/tankVisuals';
import { useTerrariumCanvas } from './hooks/useTerrariumCanvas';
import './styles.css';

function createLocalPreviewTank(): TankState {
  const starter = createStarterTank({
    id: 'local_starter_tank',
    name: 'Sunlit Desk Jar',
    nowIso: new Date().toISOString(),
  });
  // Seat starter decor cleanly on the jar's substrate floor
  starter.placedDecor = starter.placedDecor.map((d) => {
    const def = DECOR_BY_ID[d.decorId];
    const h = def?.height ?? 14;
    return { ...d, y: Math.min(d.y, JAR_RECT.substrateY - h + 2) };
  });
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
  const activeToolRef = useRef<ActiveTool>(activeTool);
  const selectedShrimpRef = useRef<string | null>(selectedShrimpId);
  const selectedDecorRef = useRef<string | null>(selectedDecorId);
  const worldRef = useRef(createTankVisualWorld(tank));

  tankRef.current = tank;
  activeToolRef.current = activeTool;
  selectedShrimpRef.current = selectedShrimpId;
  selectedDecorRef.current = selectedDecorId;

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

  const loadCloudTank = useCallback(async () => {
    const res = await getActiveTank();
    const clampedDecor = res.tank.placedDecor.map((d) => {
      const def = DECOR_BY_ID[d.decorId];
      const h = def?.height ?? 14;
      return { ...d, y: Math.min(d.y, JAR_RECT.substrateY - h + 2) };
    });
    const syncedTank = { ...res.tank, placedDecor: clampedDecor };
    setTank(syncedTank);
    syncAlgaeGridToLevel(worldRef.current, syncedTank.stats.algaeLevel);
    announceSimEvents(res.events);
    if (res.elapsedSeconds > 60 && res.events.length === 0) {
      const mins = Math.round(res.elapsedSeconds / 60);
      setStatusMessage(`Cloud synced! Caught up ${mins} min of real-time tank life.`);
    }
  }, [announceSimEvents]);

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

  const {
    canvasRef,
    scale,
    isPointerDownRef,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
  } = useTerrariumCanvas({
    tank,
    tankRef,
    worldRef,
    activeTool,
    activeToolRef,
    selectedShrimpRef,
    selectedDecorRef,
    setTank,
    setSelectedShrimpId,
    setSelectedDecorId,
    setStatusMessage,
    syncActionToCloud: async (action) => syncActionToCloud(action),
    announceSimEvents,
  });

  const syncActionToCloud = useCallback(
    async (action: TankAction): Promise<TankState | null> => {
      if (!user) return null;
      try {
        const res = await postTankAction(tankRef.current.id, action);
        setTank(res.tank);
        const isActivelyScraping =
          isPointerDownRef.current && activeToolRef.current === 'scraper';
        if (!isActivelyScraping) {
          const effectiveAlgae = Math.max(
            0,
            res.tank.stats.algaeLevel - worldRef.current.pendingAlgaeScrape,
          );
          syncAlgaeGridToLevel(worldRef.current, effectiveAlgae);
        }
        if (res.events.length > 0) {
          announceSimEvents(res.events);
        }
        return res.tank;
      } catch (err) {
        console.warn('[cloud-sync]', err);
        return null;
      }
    },
    [announceSimEvents, isPointerDownRef, user],
  );

  // Periodic local real-time simulation tick (every 10 seconds)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setTank((prev) => {
        const res = simulateElapsedTime(prev, new Date().toISOString());
        const isActivelyScraping =
          isPointerDownRef.current && activeToolRef.current === 'scraper';
        if (!isActivelyScraping) {
          const effectiveAlgae = Math.max(
            0,
            res.state.stats.algaeLevel - worldRef.current.pendingAlgaeScrape,
          );
          syncAlgaeGridToLevel(worldRef.current, effectiveAlgae);
        }
        return res.state;
      });
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [isPointerDownRef]);

  const handleTimeSkip = (hours: number) => {
    setTank((prev) => {
      const futureIso = new Date(Date.parse(prev.lastSimulatedAt) + hours * 3600 * 1000).toISOString();
      const res = simulateElapsedTime(prev, futureIso);
      syncAlgaeGridToLevel(worldRef.current, res.state.stats.algaeLevel);
      if (res.events.length > 0) {
        announceSimEvents(res.events);
      } else {
        setStatusMessage(`Simulated +${hours}h real-time catch-up. Tank mood is now ${res.state.tankMood}.`);
      }
      return res.state;
    });
  };

  const handleShopBuy = async (kind: ShopPurchaseKind, itemId: string) => {
    if (user) {
      const res = await buyShopItem({ kind, itemId });
      if (res.tank) {
        setTank(res.tank);
        syncAlgaeGridToLevel(worldRef.current, res.tank.stats.algaeLevel);
      }
      if (res.events && res.events.length > 0) {
        announceSimEvents(res.events);
      }
      if (kind === 'hat') {
        const hat = HAT_BY_ID[itemId];
        cozyAudio.playPearlChime();
        setStatusMessage(
          `Bought ${hat?.displayName ?? 'a shrimp hat'}! Click a shrimp in Inspect mode to dress them up.`,
        );
      } else if (kind === 'decor') {
        const d = DECOR_BY_ID[itemId];
        setStatusMessage(`Bought ${d?.displayName ?? 'decor'}! Switch to Decorate mode to place it.`);
      } else if (!res.events?.some((e) => e.type === 'species_discovered')) {
        setStatusMessage('Purchase complete!');
      }
      return;
    }

    // Local preview mode purchase via shared pure simulation logic
    const res = applyShopPurchase(tankRef.current, { kind, itemId }, new Date().toISOString());
    if (!res.ok) {
      throw new Error(res.error);
    }

    setTank(res.state);
    if (res.events.length > 0) {
      announceSimEvents(res.events);
    }

    if (kind === 'shrimp') {
      const sp = SHRIMP_BY_ID[itemId];
      if (!res.events.some((e) => e.type === 'species_discovered')) {
        setStatusMessage(`Welcomed a new ${sp?.displayName ?? itemId} to your jar!`);
      }
    } else if (kind === 'decor') {
      const d = DECOR_BY_ID[itemId];
      setStatusMessage(`Bought ${d?.displayName ?? itemId}! Switch to Decorate mode to place it.`);
    } else if (kind === 'hat') {
      const hat = HAT_BY_ID[itemId];
      cozyAudio.playPearlChime();
      setStatusMessage(
        `Bought ${hat?.displayName ?? itemId}! Click any shrimp in Inspect mode to put it on them.`,
      );
    } else if (kind === 'jar') {
      const j = JAR_BY_ID[itemId];
      setStatusMessage(`Upgraded to ${j?.displayName ?? itemId}!`);
    }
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
          new Date().toISOString(),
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

    const previousIds = new Set(currentTank.placedDecor.map((d) => d.id));
    const tempId = `decor_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const x = Math.round(JAR_RECT.waterX + 20 + Math.random() * (JAR_RECT.waterWidth - def.width - 40));
    const y = JAR_RECT.substrateY - def.height + 1;

    setTank((prev) => {
      const res = applyPlayerAction(
        prev,
        { type: 'PLACE_DECOR', decorId, x, y, placedDecorId: tempId },
        new Date().toISOString(),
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
          new Date().toISOString(),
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
        new Date().toISOString(),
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
    setUser(null);
    setSelectedShrimpId(null);
    setSelectedDecorId(null);
    setShowShop(false);
    setShowJournal(false);
    worldRef.current = createTankVisualWorld(freshLocalTank);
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
