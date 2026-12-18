import { useState } from 'react';
import type { UserProfile } from '@shrimply/shared';
import { api } from '../api/client';

interface AuthModalProps {
  onSuccess: (user: UserProfile) => void;
  onClose: () => void;
}

export function AuthModal({ onSuccess, onClose }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({ email, username, password })
          : await api.login({ email, password });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{mode === 'register' ? 'Create Breeder Account' : 'Sign In'}</h2>
          <button type="button" className="btn-small" onClick={onClose}>
            Close
          </button>
        </div>

        <p className="muted-note">
          {mode === 'register'
            ? 'Start with $35.00, a pre-cycled 5-gal tank, Sponge Filter, 4 Red Cherries, and Test Kits.'
            : 'Welcome back to your Shrimp Rack!'}
        </p>

        {error && <div className="alert-warning">{error}</div>}

        <form className="form-stack" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {mode === 'register' && (
            <label>
              Breeder Handle
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </label>
          )}
          <label>
            Password
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <div className="modal-footer-row">
            <button
              type="button"
              className="btn-small"
              onClick={() => setMode(mode === 'register' ? 'login' : 'register')}
            >
              {mode === 'register' ? 'Have an account? Sign In' : 'Need an account? Register'}
            </button>
            <button type="submit" className="btn-small btn-accent" disabled={busy}>
              {busy ? 'Working...' : mode === 'register' ? 'Start Breeding' : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
