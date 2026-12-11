import { execSync } from 'node:child_process';
import { TEST_DATABASE_URL } from '../vitest.config';

/** Applies migrations to the test database once before the suite runs. */
export default function setup() {
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
  });
}
