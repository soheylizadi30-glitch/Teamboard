/**
 * Environment for the e2e tests. Runs before any test file (jest "setupFiles")
 * and in globalSetup. Real environment variables win over .env in ConfigModule,
 * so these values replace the developer's .env without touching it.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://teamboard:teamboard@localhost:5432/teamboard_test?schema=public';

export function applyTestEnv(): void {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.JWT_ACCESS_SECRET = 'test-only-access-secret';
  process.env.JWT_ACCESS_EXPIRES_IN = '15m';
  process.env.REFRESH_TOKEN_TTL_DAYS = '7';
}

applyTestEnv();
