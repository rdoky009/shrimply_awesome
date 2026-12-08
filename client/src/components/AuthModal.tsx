import { useState } from 'react';
import { type AuthUser, loginUser, registerUser } from '../api/client';

interface AuthModalProps {
  initialMode: 'login' | 'register';
  onSuccess: (user: AuthUser) => Promise<void>;
  onClose: () => void;
}

export function AuthModal({ initialMode, onSuccess, onClose }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res =
        mode === 'register'
          ? await registerUser({ email, username, password })
          : await loginUser({ email, password });
      await onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2>{mode === 'login' ? 'Sign In to Cloud Sync' : 'Create Cozy Account'}</h2>
        <form className="modal-form" onSubmit={handleSubmit}>
          <input
            type="email"
            className="modal-input"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {mode === 'register' && (
            <input
              type="text"
              className="modal-input"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          )}
          <input
            type="password"
            className="modal-input"
            placeholder="Password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
          {error && <div className="modal-error">{error}</div>}
          <div className="modal-actions">
            <button
              type="button"
              className="btn-small"
              onClick={() => {
                setError(null);
                setMode(mode === 'login' ? 'register' : 'login');
              }}
            >
              {mode === 'login' ? 'Need an account?' : 'Have an account?'}
            </button>
            <button type="submit" className="tool-btn active" disabled={busy}>
              {busy ? 'Saving...' : mode === 'login' ? 'Sign In' : 'Register'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
