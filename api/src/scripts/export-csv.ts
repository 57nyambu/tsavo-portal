/**
 * Exports submitted applications to a CSV file for the vetting committee.
 *
 *   npm run export:csv              # configured INTAKE_YEAR → STORAGE_DIR/exports/
 *   npm run export:csv -- --all     # every intake year
 *   npm run export:csv -- --out /path/to/file.csv
 *
 * (The admin portal's "Export CSV" button produces the same file, with filters.)
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { loadConfig } from '../config/app-config.js';
import { loadEnvFile } from '../config/load-env.js';
import { fetchExportRows } from '../admin/applications-query.js';
import { buildApplicationsCsv } from '../admin/csv.js';
import { createPool } from '../db/db.service.js';
import * as schema from '../db/schema.js';

loadEnvFile();
const config = loadConfig({ ...process.env, NODE_ENV: 'development' });
const args = process.argv.slice(2);
const all = args.includes('--all');
const outIndex = args.indexOf('--out');

const pool = createPool(config);
try {
  const selected = await fetchExportRows(drizzle(pool, { schema }), all ? {} : { intakeYear: config.intakeYear });
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const target =
    outIndex !== -1 && args[outIndex + 1]
      ? path.resolve(args[outIndex + 1])
      : path.join(config.storageDir, 'exports', `ignite-applications-${all ? 'all' : config.intakeYear}-${stamp}.csv`);
  writeFileSync(target, buildApplicationsCsv(selected), { mode: 0o640 });
  console.log(`Exported ${selected.length} application(s) to ${target}`);
} finally {
  await pool.end();
}
