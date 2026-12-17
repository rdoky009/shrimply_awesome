import type { UserProfile } from '@shrimply/shared';
import { formatCash } from '../utils/format';

interface TopBarProps {
  user: UserProfile | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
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
  onOpenShop,
  onOpenMarket,
  onOpenJournal,
  onOpenAuth,
  onLogout,
}: TopBarProps) {
  return (
    <header className="top-bar">
      <div className="brand-group">
        <h1 className="brand-title">SHRIMPLY AWESOME</h1>
        <span className="badge badge-hardcore">BREEDER ROOM</span>
        {user && (
          <div className="room-badges">
            {user.hasRodiUnit && <span className="badge badge-thriving">RO/DI</span>}
            {user.hasTdsPen && <span className="badge badge-content">TDS PEN</span>}
            {user.hasDripKit && <span className="badge badge-content">DRIP KIT</span>}
            {user.hasRefractometer && <span className="badge badge-content">REFRACT</span>}
          </div>
        )}
      </div>

      <div className="top-actions">
        <button
          type="button"
          className={`btn-small ${soundEnabled ? 'btn-accent' : ''}`}
          onClick={onToggleSound}
          title="Toggle ambient bubble soundscape"
        >
          {soundEnabled ? 'Sound: On' : 'Sound: Off'}
        </button>
        {user ? (
          <>
            <span className="pearl-pill" title="Breeder Cash Balance">
              {formatCash(user.cashCents)}
            </span>
            <span className="badge" title="Breeder Reputation">
              REP {user.reputation}
            </span>
            <button type="button" className="btn-small" onClick={onOpenShop}>
              Shop
            </button>
            <button type="button" className="btn-small btn-accent" onClick={onOpenMarket}>
              Market (Sell)
            </button>
            <button type="button" className="btn-small" onClick={onOpenJournal}>
              Journal
            </button>
            <button type="button" className="btn-small" onClick={onLogout}>
              {user.username} (Sign Out)
            </button>
          </>
        ) : (
          <button type="button" className="btn-small btn-accent" onClick={onOpenAuth}>
            Sign In / Register
          </button>
        )}
      </div>
    </header>
  );
}
