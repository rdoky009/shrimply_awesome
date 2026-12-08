import { Router } from 'express';
import { SIM_CONFIG, createStarterTank } from '@shrimply/shared';
import { getPool } from '../db/pool.js';
import {
  clearSessionCookie,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from '../auth/crypto.js';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const { email, username, password } = req.body as {
    email?: string;
    username?: string;
    password?: string;
  };

  if (!email || !username || !password) {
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

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    const userRes = await client.query<{
      id: string;
      email: string;
      username: string;
      pearls: number;
    }>(
      `INSERT INTO users (email, username, password_hash, pearls)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, username, pearls`,
      [normalizedEmail, normalizedUsername, passwordHash, SIM_CONFIG.STARTING_PEARLS],
    );
    const user = userRes.rows[0]!;

    // Seed starter tank using shared simulation defaults
    const starter = createStarterTank({
      id: 'seed',
      name: `${normalizedUsername}'s Cozy Jar`,
      nowIso,
    });

    const tankRes = await client.query<{ id: string }>(
      `INSERT INTO tanks (user_id, name, jar_tier_id, water_clarity, food_level, algae_level, last_simulated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        user.id,
        starter.name,
        starter.jarId,
        starter.stats.waterClarity,
        starter.stats.foodLevel,
        starter.stats.algaeLevel,
        nowIso,
      ],
    );
    const tankId = tankRes.rows[0]!.id;

    for (const s of starter.shrimp) {
      await client.query(
        `INSERT INTO shrimp (tank_id, species_id, nickname, life_stage, age_seconds, is_berried, berried_remaining_seconds, x, y, facing)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          tankId,
          s.speciesId,
          s.name ?? null,
          s.lifeStage,
          s.ageSeconds,
          s.isBerried,
          s.berriedRemainingSeconds,
          Math.round(s.x),
          Math.round(s.y),
          s.facing,
        ],
      );
    }

    for (const d of starter.placedDecor) {
      await client.query(
        `INSERT INTO placed_decor (tank_id, item_id, x, y, layer, flipped)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tankId, d.decorId, Math.round(d.x), Math.round(d.y), d.layer, d.flipped],
      );
    }

    for (const speciesId of starter.discoveredSpecies) {
      await client.query(
        `INSERT INTO journal_entries (user_id, species_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [user.id, speciesId],
      );
    }

    const starterInventory = {
      ...starter.ownedDecor,
      ...starter.ownedHats,
    };
    for (const [itemId, quantity] of Object.entries(starterInventory)) {
      if (quantity > 0) {
        await client.query(
          `INSERT INTO user_inventory (user_id, item_id, quantity)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
          [user.id, itemId, quantity],
        );
      }
    }

    await client.query('COMMIT');
    setSessionCookie(res, user.id);
    res.status(201).json({ user });
  } catch (err) {
    await client.query('ROLLBACK');
    const pgErr = err as { code?: string };
    if (pgErr.code === '23505') {
      res.status(409).json({ error: 'Email or username already exists' });
      return;
    }
    console.error('[auth/register]', err);
    res.status(500).json({ error: 'Failed to register user' });
  } finally {
    client.release();
  }
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'email and password are required' });
    return;
  }

  try {
    const result = await getPool().query<{
      id: string;
      email: string;
      username: string;
      password_hash: string;
      pearls: number;
    }>(
      `SELECT id, email, username, password_hash, pearls
       FROM users
       WHERE email = $1`,
      [email.trim().toLowerCase()],
    );

    const user = result.rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    setSessionCookie(res, user.id);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        pearls: user.pearls,
      },
    });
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
    const result = await getPool().query<{
      id: string;
      email: string;
      username: string;
      pearls: number;
    }>(`SELECT id, email, username, pearls FROM users WHERE id = $1`, [req.userId]);

    const user = result.rows[0];
    if (!user) {
      res.status(401).json({ error: 'User not found' });
      return;
    }
    res.json({ user });
  } catch (err) {
    console.error('[auth/me]', err);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});
