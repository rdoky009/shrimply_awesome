import { Router } from 'express';
import { MAX_RACK_SLOTS, STARTER_CASH_CENTS } from '@shrimply/shared';
import {
  clearSessionCookie,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from '../auth/crypto.js';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import { withClient, withTransaction } from '../db/pool.js';
import { provisionStarterTank } from '../services/starterService.js';
import { getUserProfile } from '../services/userService.js';

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const raw = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const email = typeof raw.email === 'string' ? raw.email : '';
  const username = typeof raw.username === 'string' ? raw.username : '';
  const password = typeof raw.password === 'string' ? raw.password : '';

  if (!email.trim() || !username.trim() || !password) {
    res.status(400).json({ error: 'email, username, and password are required' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedUsername = username.trim();
  const passwordHash = hashPassword(password);
  const nowIso = new Date().toISOString();

  try {
    const { userId, profile } = await withTransaction(async (client) => {
      const userRes = await client.query<{ id: string }>(
        `INSERT INTO users (email, username, password_hash, cash_cents, max_rack_slots)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [normalizedEmail, normalizedUsername, passwordHash, STARTER_CASH_CENTS, MAX_RACK_SLOTS],
      );
      const userId = userRes.rows[0]!.id;

      // Provision pre-cycled Tank #1 (5-gal starter, inert gravel, sponge filter, 4 Red Cherries)
      await provisionStarterTank(client, userId, normalizedUsername, nowIso);

      const profile = await getUserProfile(client, userId);
      return { userId, profile };
    });

    setSessionCookie(res, userId);
    res.status(201).json({ user: profile });
  } catch (err) {
    const pgErr = err as { code?: string };
    if (pgErr.code === '23505') {
      res.status(409).json({ error: 'Email or username already exists' });
      return;
    }
    console.error('[auth/register]', err);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

authRouter.post('/login', async (req, res) => {
  const raw = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const email = typeof raw.email === 'string' ? raw.email : '';
  const password = typeof raw.password === 'string' ? raw.password : '';
  if (!email.trim() || !password) {
    res.status(400).json({ error: 'email and password are required' });
    return;
  }

  try {
    const authResult = await withClient(async (client) => {
      const result = await client.query<{ id: string; password_hash: string }>(
        `SELECT id, password_hash FROM users WHERE email = $1`,
        [email.trim().toLowerCase()],
      );
      const row = result.rows[0];
      if (!row || !verifyPassword(password, row.password_hash)) {
        return null;
      }
      const profile = await getUserProfile(client, row.id);
      return { userId: row.id, profile };
    });

    if (!authResult) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    setSessionCookie(res, authResult.userId);
    res.json({ user: authResult.profile });
  } catch (err) {
    console.error('[auth/login]', err);
    res.status(500).json({ error: 'Failed to log in' });
  }
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const profile = await withClient((client) => getUserProfile(client, req.userId!));
    res.json({ user: profile });
  } catch (err) {
    if (err instanceof Error && err.message === 'USER_NOT_FOUND') {
      res.status(401).json({ error: 'User not found' });
      return;
    }
    console.error('[auth/me]', err);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});
