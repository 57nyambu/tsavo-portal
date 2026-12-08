/** Applies pending SQL migrations from ./drizzle:  npm run db:migrate */
import { drizzle } from 'drizzle-orm/node-postgres';
import { loadConfig } from '../config/app-config.js';
import { loadEnvFile } from '../config/load-env.js';
import { createPool, runMigrations } from './db.service.js';
import * as schema from './schema.js';

loadEnvFile();
const config = loadConfig();
const pool = createPool(config);
try {
  await runMigrations(drizzle(pool, { schema }));
  console.log('Migrations applied.');
} finally {
  await pool.end();
}
