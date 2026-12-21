import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
  const host = process.env.DEV_SERVER_HOST;
  const usePolling = process.env.DEV_SERVER_POLL === '1';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      ...(host ? { host } : {}),
      ...(usePolling ? { watch: { usePolling: true } } : {}),
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true,
        },
      },
    },
  };
});
