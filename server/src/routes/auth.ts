import crypto from 'node:crypto';
import { Router } from 'express';
import {
  MAX_RACK_SLOTS,
  STARTER_CASH_CENTS,
  createBroodstockShrimp,
  createInitialTankChemistry,
} from '@shrimply/shared';
import {
  clearSessionCookie,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from '../auth/crypto.js';
import { type AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import { withClient, withTransaction } from '../db/pool.js';
import {
  addInventory,
  getUserProfile,
  recordJournalDiscoveries,
} from '../services/userService.js';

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

      // Provision pre-cycled Tank #1 (5-gal starter, inert gravel, sponge filter, 4 low-grade Red Cherries)
      const starterChem = createInitialTankChemistry('sub_inert_gravel', { isCycled: true });
      const initialTested = {
        ammonia: { value: starterChem.ammonia, testedAt: nowIso },
        nitrite: { value: starterChem.nitrite, testedAt: nowIso },
        nitrate: { value: starterChem.nitrate, testedAt: nowIso },
        ph: { value: starterChem.ph, testedAt: nowIso },
        gh: { value: starterChem.gh, testedAt: nowIso },
        kh: { value: starterChem.kh, testedAt: nowIso },
      };

      const tankRes = await client.query<{ id: string }>(
        `INSERT INTO tanks (
           user_id, rack_slot, name, vessel_id, substrate_id,
           ammonia, nitrite, nitrate, ph, gh, kh, non_hardness_tds, tds, temperature, water_volume_pct,
           aob_colony, nob_colony, biofilter_ph_affinity, biofilm, algae_level, water_clarity, is_cycled,
           last_tested_json, last_simulated_at
         )
         VALUES (
           $1, 1, $2, 'tank_5gal_starter', 'sub_inert_gravel',
           $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
           $13, $14, $15, $16, $17, $18, $19,
           $20::jsonb, $21
         )
         RETURNING id`,
        [
          userId,
          `${normalizedUsername}'s Tank #1`,
          starterChem.ammonia,
          starterChem.nitrite,
          starterChem.nitrate,
          starterChem.ph,
          starterChem.gh,
          starterChem.kh,
          starterChem.nonHardnessTds,
          starterChem.tds,
          starterChem.temperature,
          starterChem.waterVolumePct,
          starterChem.aobColony,
          starterChem.nobColony,
          starterChem.biofilterPhAffinity,
          starterChem.biofilm,
          starterChem.algaeLevel,
          starterChem.waterClarity,
          starterChem.isCycled,
          JSON.stringify(initialTested),
          nowIso,
        ],
      );
      const tankId = tankRes.rows[0]!.id;

      // Starter Sponge Filter
      await client.query(
        `INSERT INTO tank_equipment (tank_id, slot, item_id)
         VALUES ($1, 'filter', 'filter_sponge_sm')`,
        [tankId],
      );

      // Starter Marimo Moss Ball
      await client.query(
        `INSERT INTO placed_decor (tank_id, item_id, x, y, layer, flipped)
         VALUES ($1, 'marimo_moss_ball', 105, 144, 'midground', FALSE)`,
        [tankId],
      );

      // 4 Low-Grade Red Cherry Shrimp (2 female, 2 male) so breeding can begin right away
      const starterShrimp = [
        createBroodstockShrimp({ id: crypto.randomUUID(), speciesId: 'neo_red_cherry', sex: 'female', gradeScore: 34, nowIso, nickname: 'Ruby' }),
        createBroodstockShrimp({ id: crypto.randomUUID(), speciesId: 'neo_red_cherry', sex: 'female', gradeScore: 28, nowIso, nickname: 'Pip' }),
        createBroodstockShrimp({ id: crypto.randomUUID(), speciesId: 'neo_red_cherry', sex: 'male', gradeScore: 32, nowIso, nickname: 'Rusty' }),
        createBroodstockShrimp({ id: crypto.randomUUID(), speciesId: 'neo_red_cherry', sex: 'male', gradeScore: 25, nowIso, nickname: 'Chip' }),
      ];

      for (const s of starterShrimp) {
        await client.query(
          `INSERT INTO shrimp (
             id, tank_id, species_id, nickname, sex, color_line, grade_score,
             eye_alleles, pattern_gene, life_stage, health, stress, food_level, status, born_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
          [
            s.id,
            tankId,
            s.speciesId,
            s.nickname,
            s.sex,
            s.colorLine,
            s.gradeScore,
            s.eyeAlleles ? [...s.eyeAlleles] : null,
            s.patternGene,
            s.lifeStage,
            s.health,
            s.stress,
            s.foodLevel,
            s.status,
            s.bornAt,
          ],
        );
      }

      await recordJournalDiscoveries(client, userId, starterShrimp);

      // Starter reagents & food
      await addInventory(client, userId, 'tool_liquid_test_kit', 15);
      await addInventory(client, userId, 'tool_gh_kh_kit', 10);
      await addInventory(client, userId, 'food_basic_pellet', 20);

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
