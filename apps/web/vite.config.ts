import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';

// The SPA is served from the site root by the API in production, so no `base` is needed.
// (The old config nested `base` under `build`, where Vite silently ignored it.)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Forward API and auth calls to the Express server during development.
    proxy: {
      '/api': 'http://localhost:3000',
      '/auth': 'http://localhost:3000',
    },
  },
});
