import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { APP_NAME } from '@shrimply/shared';
import { checkDbHealth } from './db/pool.js';
import { authRouter } from './routes/auth.js';
import { tanksRouter } from './routes/tanks.js';
import { shopRouter } from './routes/shop.js';
import { marketRouter } from './routes/market.js';
import { journalRouter } from './routes/journal.js';

const app = express();
const port = Number(process.env.PORT ?? 3001);

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    credentials: true,
  }),
);
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  const db = await checkDbHealth();
  res.json({
    status: 'ok',
    app: APP_NAME,
    db,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/tanks', tanksRouter);
app.use('/api/shop', shopRouter);
app.use('/api/market', marketRouter);
app.use('/api/journal', journalRouter);

app.listen(port, () => {
  console.log(`[server] ${APP_NAME} API listening on http://localhost:${port}`);
});
