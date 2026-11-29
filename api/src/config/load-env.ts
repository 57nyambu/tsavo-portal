import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Loads KEY=value pairs from an env file (default `./.env`, override with ENV_FILE).
 * Variables that are already set in the process environment always win.
 */
export function loadEnvFile(file = process.env.ENV_FILE ?? '.env'): string | null {
  const resolved = path.resolve(file);
  if (!existsSync(resolved)) return null;

  const parsed = parseEnv(readFileSync(resolved, 'utf8')) as Record<string, string>;
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
  return resolved;
}
