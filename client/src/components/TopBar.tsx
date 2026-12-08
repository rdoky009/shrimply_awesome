import { APP_NAME, JAR_BY_ID, type TankState } from '@shrimply/shared';
import type { AuthUser } from '../api/client';

interface TopBarProps {
  tank: TankState;
  user: AuthUser | null;
  soundEnabled: boolean;
  onOpenShop: () => void;
  onOpenJournal: () => void;
  onToggleSound: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onTimeSkip: (hours: number) => void;
}

export function TopBar({
  tank,
  user,
  soundEnabled,
  onOpenShop,
  onOpenJournal,
  onToggleSound,
  onOpenAuth,
  onLogout,
  onTimeSkip,
}: TopBarProps) {
  const jarDef = JAR_BY_ID[tank.jarId];

  return (
    <header className="top-bar">
      <div className="brand-group">
        <h1 className="brand-title" title={APP_NAME}>
          {tank.name}
        </h1>
        <span className="badge">{jarDef?.displayName ?? 'Starter Jar'}</span>
        <span className={`badge badge-${tank.tankMood}`}>Mood: {tank.tankMood}</span>
      </div>
      <div className="top-actions">
        <span className="pearl-pill">Pearls: {tank.pearls}</span>
        <button type="button" className="btn-small" onClick={onOpenShop}>
          Shop
        </button>
        <button type="button" className="btn-small" onClick={onOpenJournal}>
          Journal ({tank.discoveredSpecies.length})
        </button>
        <button
          type="button"
          className="btn-small"
          onClick={onToggleSound}
          title="Toggle cozy ambient bubbles and tool sounds"
        >
          {soundEnabled ? 'Sound: On' : 'Sound: Off'}
        </button>
        {user ? (
          <>
            <span className="badge">@{user.username}</span>
            <button type="button" className="btn-small" onClick={onLogout}>
              Log Out
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn-small" onClick={onOpenAuth}>
              Cloud Sync / Sign In
            </button>
            <button
              type="button"
              className="btn-small"
              onClick={() => onTimeSkip(12)}
              title="Preview 12 hours of real-time catch-up"
            >
              +12h Preview
            </button>
          </>
        )}
      </div>
    </header>
  );
}
