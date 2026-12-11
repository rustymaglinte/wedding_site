import { createApp } from './app';
import { loadEnv } from './config/env';
import { createPrisma } from './lib/prisma';

const env = loadEnv();
const db = createPrisma(env.DATABASE_URL);
const app = createApp({ env, db });

const server = app.listen(env.PORT, () => {
  console.log(`${env.AGENCY_NAME} API listening on http://localhost:${env.PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(async () => {
      await db.$disconnect();
      process.exit(0);
    });
  });
}
