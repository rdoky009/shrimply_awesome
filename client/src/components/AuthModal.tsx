import { useState } from 'react';
import type { UserProfile } from '@shrimply/shared';
import { api } from '../api/client';
import { Modal } from './Modal';

interface AuthModalProps {
  onSuccess: (user: UserProfile) => void;
  onClose: () => void;
}

export function AuthModal({ onSuccess, onClose }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function toggleMode() {
    setError(null);
    setMode(mode === 'register' ? 'login' : 'register');
  }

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
    <Modal
      title={mode === 'register' ? 'Create Breeder Account' : 'Sign In'}
      onClose={onClose}
      closeOnBackdrop={false}
    >
      <p className="muted-note">
        {mode === 'register'
          ? 'Start with $35.00, a pre-cycled 5-gal tank, Sponge Filter, 4 Red Cherries, and Test Kits.'
          : 'Welcome back to your Shrimp Rack!'}
      </p>

      {error && (
        <div className="alert-danger" role="alert">
          {error}
        </div>
      )}

      <form className="form-stack" onSubmit={handleSubmit}>
        <label>
          Email
          <input
            type="email"
            autoComplete="email"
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
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
        )}
        <div className="inline-row" style={{ alignItems: 'flex-end' }}>
          <label style={{ flex: 1 }}>
            <span>
              Password <span className="muted-note">6+ characters</span>
            </span>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn-small"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
        <div className="modal-footer-row auth-footer">
          <button type="button" className="btn-small" onClick={toggleMode}>
            {mode === 'register' ? 'Have an account? Sign In' : 'Need an account? Register'}
          </button>
          <button type="submit" className="btn-small btn-accent" disabled={busy}>
            {busy ? 'Working...' : mode === 'register' ? 'Start Breeding' : 'Sign In'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
