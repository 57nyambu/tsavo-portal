import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { client, signup, startServer } from './helpers.mjs';

let server;
before(async () => {
  server = await startServer({ env: { RATE_LIMIT_DISABLED: 'false' } });
});
after(() => server?.stop());

test('sign-ups are limited per IP address', async () => {
  const statuses = [];
  for (let attempt = 0; attempt < 12; attempt += 1) statuses.push((await signup(client(server.api))).status);
  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(201));
  assert.deepEqual(statuses.slice(10), [429, 429]);
});
