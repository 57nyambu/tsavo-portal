/**
 * Creates (or promotes) an administrator account.
 *
 *   npm run admin:create -- --email jane@example.com --name "Jane Doe" [--password '…']
 *
 * Without --password a strong one is generated and printed once.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { loadConfig } from '../config/app-config.js';
import { loadEnvFile } from '../config/load-env.js';
import { ensureAdmin } from './admin-user.js';
import { createPool, runMigrations } from './db.service.js';
import * as schema from './schema.js';

const args = process.argv.slice(2);
const option = (name: string) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? undefined : args[index + 1];
};

const email = option('email');
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
  console.error('Usage: npm run admin:create -- --email jane@example.com --name "Jane Doe" [--password <password>]');
  process.exit(1);
}
const password = option('password');
if (password && password.length < 8) {
  console.error('The password must have at least 8 characters.');
  process.exit(1);
}

loadEnvFile();
const config = loadConfig();
const pool = createPool(config);
try {
  const db = drizzle(pool, { schema });
  await runMigrations(db);
  const result = await ensureAdmin(db, { email, name: option('name') ?? 'Administrator', password, resetPassword: Boolean(password), reactivate: true });
  console.log(result.created ? `Created administrator ${result.email}` : result.promoted ? `Promoted ${result.email} to administrator` : `${result.email} is already an administrator`);
  if (result.generatedPassword) console.log(`Generated password (shown once): ${result.generatedPassword}`);
} finally {
  await pool.end();
}
