import { sql } from 'drizzle-orm';
import type { Executor } from './db.service.js';

/** Atomically allocates the next reference, e.g. IGN-2026-00017 (call inside the same transaction as the insert). */
export async function allocateReference(tx: Executor, prefix: string, intakeYear: number): Promise<string> {
  const result = await tx.execute<{ value: number }>(sql`
    INSERT INTO reference_counters (intake_year, value) VALUES (${intakeYear}, 1)
    ON CONFLICT (intake_year) DO UPDATE SET value = reference_counters.value + 1
    RETURNING value`);
  const value = result.rows[0].value;
  return `${prefix}-${intakeYear}-${String(value).padStart(5, '0')}`;
}
