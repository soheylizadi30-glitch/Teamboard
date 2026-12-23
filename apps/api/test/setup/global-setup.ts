import { execSync } from 'node:child_process';
import path from 'node:path';
import { Client } from 'pg';
import { applyTestEnv, TEST_DATABASE_URL } from './test-env';

/**
 * Runs once before all e2e tests: makes sure the test database exists
 * and has every migration applied, so its schema matches the app's.
 */
export default async function globalSetup(): Promise<void> {
  applyTestEnv();

  const testUrl = new URL(TEST_DATABASE_URL);
  const dbName = testUrl.pathname.slice(1);

  // Connect to the default "postgres" database to create the test database.
  const adminUrl = new URL(TEST_DATABASE_URL);
  adminUrl.pathname = '/postgres';
  adminUrl.search = '';
  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbName],
    );
    if (!rowCount) {
      // Identifiers cannot be query parameters; dbName comes from our own config.
      await client.query(`CREATE DATABASE "${dbName}"`);
    }
  } finally {
    await client.end();
  }

  execSync('npx prisma migrate deploy', {
    cwd: path.resolve(__dirname, '../..'),
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'inherit',
  });
}
