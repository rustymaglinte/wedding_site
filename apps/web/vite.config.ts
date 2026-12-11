import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The SPA is served from the site root by the API in production, so no `base` is needed.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Forward API and sign-in calls to the Express server during development.
    // Keep the browser's Host (localhost:5173) and send X-Forwarded-* headers, so links
    // the API builds (e.g. emailed sign-in links) point at this dev site, not at :3000.
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: false, xfwd: true },
      '/auth': { target: 'http://localhost:3000', changeOrigin: false, xfwd: true },
    },
  },
});
