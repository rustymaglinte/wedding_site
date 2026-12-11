import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts', 'src/scripts/backup.ts', 'src/scripts/create-admin.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  sourcemap: true,
  clean: true,
  // Bundle the workspace package (it ships TypeScript source, not built JS).
  noExternal: ['@wedding/shared'],
});
