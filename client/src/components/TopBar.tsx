import { useEffect, useId, useRef, useState } from 'react';
import type { UserProfile } from '@shrimply/shared';
import { formatCash } from '../utils/format';
import { MenuIcon, ShrimpIcon } from './icons';

interface TopBarProps {
  user: UserProfile | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenGuide: () => void;
  onOpenShop: () => void;
  onOpenMarket: () => void;
  onOpenJournal: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function TopBar({
  user,
  soundEnabled,
  onToggleSound,
  onOpenGuide,
  onOpenShop,
  onOpenMarket,
  onOpenJournal,
  onOpenAuth,
  onLogout,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      if (
        headerRef.current &&
        event.target instanceof Node &&
        !headerRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!user) setMenuOpen(false);
  }, [user]);

  const runMenuAction = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  const roomBadges = user ? (
    <>
      {user.hasRodiUnit && (
        <span className="badge badge-owned" title="Under-Sink RO/DI Unit owned">
          RO/DI
        </span>
      )}
      {user.hasTdsPen && (
        <span className="badge badge-tool" title="Digital TDS Pen owned">
          TDS
        </span>
      )}
      {user.hasDripKit && (
        <span className="badge badge-tool" title="Drip Acclimation Kit owned">
          DRIP
        </span>
      )}
      {user.hasRefractometer && (
        <span className="badge badge-tool" title="Optical Refractometer owned">
          SG
        </span>
      )}
    </>
  ) : null;

  const soundLabel = soundEnabled ? 'Sound: On' : 'Sound: Off';

  return (
    <header className="top-bar" ref={headerRef}>
      <div className="brand-group">
        <span className="brand-mark" aria-hidden="true">
          <ShrimpIcon size={19} />
        </span>
        <div className="brand-copy">
          <h1 className="brand-title">SHRIMPLY AWESOME</h1>
          <span className="brand-subtitle">BREEDER ROOM</span>
        </div>
      </div>

      {user ? (
        <>
          <div className="top-stats">
            <span className="cash-pill" title="Breeder Cash Balance">
              {formatCash(user.cashCents)}
            </span>
            <span className="badge top-rep" title="Breeder Reputation">
              REP {user.reputation}
            </span>
          </div>

          <button
            type="button"
            className="btn-small top-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? 'Close room menu' : 'Open room menu'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MenuIcon size={18} />
            <span>Room</span>
          </button>

          <div className="room-badges room-badges-desktop">{roomBadges}</div>

          <div className="top-actions top-actions-desktop">
            <button
              type="button"
              className={`btn-small ${soundEnabled ? 'btn-accent' : ''}`}
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              title="Toggle ambient bubble soundscape"
            >
              {soundLabel}
            </button>
            <button
              type="button"
              className="btn-small"
              onClick={onOpenGuide}
              title="Open the Breeder's Handbook"
            >
              Guide
            </button>
            <button type="button" className="btn-small" onClick={onOpenShop}>
              Shop
            </button>
            <button type="button" className="btn-small btn-accent" onClick={onOpenMarket}>
              Market (Sell)
            </button>
            <button type="button" className="btn-small" onClick={onOpenJournal}>
              Journal
            </button>
            <button
              type="button"
              className="btn-small btn-signout"
              onClick={onLogout}
              title={`Sign out @${user.username}`}
            >
              Sign Out
            </button>
          </div>

          {menuOpen && (
            <div className="top-menu-panel" id={menuId}>
              <div className="top-menu-meta">
                <span className="top-menu-username">@{user.username}</span>
                <span className="badge">REP {user.reputation}</span>
                {roomBadges}
              </div>
              <div className="top-menu-actions">
                <button
                  type="button"
                  className={`btn-small ${soundEnabled ? 'btn-accent' : ''}`}
                  onClick={() => runMenuAction(onToggleSound)}
                  aria-pressed={soundEnabled}
                >
                  {soundLabel}
                </button>
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => runMenuAction(onOpenGuide)}
                >
                  Guide
                </button>
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => runMenuAction(onOpenShop)}
                >
                  Shop
                </button>
                <button
                  type="button"
                  className="btn-small btn-accent"
                  onClick={() => runMenuAction(onOpenMarket)}
                >
                  Market (Sell)
                </button>
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => runMenuAction(onOpenJournal)}
                >
                  Journal
                </button>
                <button
                  type="button"
                  className="btn-small btn-signout top-menu-signout"
                  onClick={() => runMenuAction(onLogout)}
                  aria-label={`Sign out ${user.username}`}
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <button type="button" className="btn-small btn-accent top-auth-btn" onClick={onOpenAuth}>
          Sign In
        </button>
      )}
    </header>
  );
}
