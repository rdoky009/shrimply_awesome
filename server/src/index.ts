import 'dotenv/config';
import { APP_NAME } from '@shrimply/shared';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3001);
const app = createApp();

app.listen(port, () => {
  console.log(`[server] ${APP_NAME} API listening on http://localhost:${port}`);
});
