import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// During development `/api` is proxied to the NestJS API (default http://127.0.0.1:4310).
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:4310';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: apiTarget } },
  },
  preview: {
    port: 4173,
    proxy: { '/api': { target: apiTarget } },
  },
  build: {
    // Older Android phones are common among applicants.
    target: 'es2020',
    sourcemap: false,
  },
});
