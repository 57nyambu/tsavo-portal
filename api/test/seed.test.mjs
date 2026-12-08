import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import pg from 'pg';
import { createDatabase, root } from './helpers.mjs';

let database;
let storageDir;
let db;
const run = (script, extra = {}, database_ = database) =>
  spawnSync(process.execPath, [script], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: database_.url, STORAGE_DIR: storageDir, ENV_FILE: path.join(storageDir, 'none.env'), SEED_ADMIN_EMAIL: 'seed.admin@example.com', ...extra },
  });
const seed = (extra) => run('dist/db/seed.js', extra);
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];

before(async () => {
  database = await createDatabase();
  storageDir = mkdtempSync(path.join(tmpdir(), 'ignite-seed-'));
  db = new pg.Client({ connectionString: database.url });
  await db.connect();
});
after(async () => {
  await db?.end();
  rmSync(storageDir, { recursive: true, force: true });
  await database?.drop();
});

describe('migrations', () => {
  test('apply cleanly, and applying again is harmless', async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const result = run('dist/db/migrate.js');
      assert.equal(result.status, 0, result.stderr);
    }
    const tables = (await db.query("select table_name from information_schema.tables where table_schema = 'public' order by 1")).rows.map((r) => r.table_name);
    for (const table of ['users', 'sessions', 'auth_tokens', 'counties', 'applications', 'application_documents', 'application_status_history', 'application_notes', 'submission_tickets', 'reference_counters', 'audit_logs']) {
      assert.ok(tables.includes(table), `${table} exists`);
    }
    assert.equal((await one('select count(*)::int as n from counties')).n, 47, 'counties are reference data in a migration');
  });

  test('the database enforces the rules the app relies on', async () => {
    const owner = (await one("insert into users (email, name, password_hash) values ('constraints@example.com', 'C', 'x') returning id")).id;
    await assert.rejects(db.query("insert into users (email, name, password_hash) values ('constraints@example.com', 'C2', 'x')"), /duplicate key/, 'unique e-mail');
    await assert.rejects(db.query("insert into users (email, name, password_hash, role) values ('r@example.com', 'R', 'x', 'SUPERUSER')"), /invalid input value for enum/, 'role is an enum');
    await assert.rejects(db.query("insert into applications (reference, user_id) values ('X', $1)", [owner]), /null value/, 'required columns');
    await db.query('delete from users where id = $1', [owner]);
  });
});

describe('seed', () => {
  test('first run: reference data and an administrator with a generated password, shown once', async () => {
    const result = seed();
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.match(result.stdout, /✔ 47 counties/);
    assert.match(result.stdout, /administrator seed\.admin@example\.com \(created\)/);
    assert.match(result.stdout, /demo data skipped/);
    const password = /│\s+(\S{16})\s+│/.exec(result.stdout)?.[1];
    assert.ok(password, `generated password is printed:\n${result.stdout}`);

    const admin = await one("select role, email_verified_at, password_hash from users where email = 'seed.admin@example.com'");
    assert.equal(admin.role, 'ADMIN');
    assert.ok(admin.email_verified_at);
    const { PasswordService } = await import(path.join(root, 'dist/auth/password.service.js'));
    assert.equal(await new PasswordService().verify(password, admin.password_hash), true, 'the printed password works');
    assert.equal(await new PasswordService().verify('not-the-password', admin.password_hash), false);
    assert.equal((await one('select count(*)::int as n from applications')).n, 0, 'no demo data unless asked');
  });

  test('second run changes nothing and prints no password', async () => {
    const before = await one("select password_hash, updated_at from users where email = 'seed.admin@example.com'");
    const result = seed();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /already exists/);
    assert.equal(/│\s+\S{16}\s+│/.test(result.stdout), false);
    const after = await one("select password_hash, updated_at from users where email = 'seed.admin@example.com'");
    assert.deepEqual(after, before);
    assert.equal((await one('select count(*)::int as n from counties')).n, 47);
  });

  test('the seed never re-enables a disabled administrator', async () => {
    await db.query("update users set disabled_at = now() where email = 'seed.admin@example.com'");
    const result = seed();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /this account is disabled/);
    assert.ok((await one("select disabled_at from users where email = 'seed.admin@example.com'")).disabled_at, 'still disabled');
    const cli = run('dist/db/create-admin.js', { }).status; // no --email → usage error, changes nothing
    assert.notEqual(cli, 0);
    const fixed = spawnSync(process.execPath, ['dist/db/create-admin.js', '--email', 'seed.admin@example.com'], { cwd: root, encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: database.url, STORAGE_DIR: storageDir, ENV_FILE: path.join(storageDir, 'none.env') } });
    assert.equal(fixed.status, 0, fixed.stderr);
    assert.equal((await one("select disabled_at from users where email = 'seed.admin@example.com'")).disabled_at, null, 'the explicit CLI re-enables it');
  });

  test('SEED_ADMIN_PASSWORD is used as given and never echoed; an existing account is promoted', async () => {
    await db.query("insert into users (email, name, password_hash) values ('promote.me@example.com', 'Promote Me', 'x')");
    const result = seed({ SEED_ADMIN_EMAIL: 'promote.me@example.com', SEED_ADMIN_PASSWORD: 'Chosen-Pass-123' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /promoted/);
    assert.equal(result.stdout.includes('Chosen-Pass-123'), false);
    assert.equal((await one("select role from users where email = 'promote.me@example.com'")).role, 'ADMIN');
  });

  test('demo data: families, applications in every status, documents on disk — and re-running adds nothing', async () => {
    const first = seed({ SEED_DEMO: 'true' });
    assert.equal(first.status, 0, first.stderr + first.stdout);
    assert.match(first.stdout, /8 new application\(s\)/);

    const statuses = (await db.query('select status, count(*)::int as n from applications group by status order by status')).rows;
    assert.deepEqual(Object.fromEntries(statuses.map((r) => [r.status, r.n])), { AWARDED: 1, INTERVIEW_SCHEDULED: 1, NOT_SELECTED: 1, SHORTLISTED: 1, SUBMITTED: 3, UNDER_REVIEW: 1 });
    assert.equal((await one('select count(distinct reference)::int as n from applications')).n, 8);
    assert.equal((await one('select count(*)::int as n from applications a join users u on u.id = a.user_id where u.email like $1', ['demo.%'])).n, 8, 'every demo application belongs to a demo account');
    assert.equal((await one("select count(*)::int as n from applications where priority_county")).n, 5);
    assert.equal((await one("select count(distinct user_id)::int as n from applications")).n, 2);

    const docs = (await db.query('select path from application_documents')).rows;
    assert.equal(docs.length, 32);
    for (const doc of docs) assert.ok(existsSync(path.join(storageDir, doc.path)), doc.path);

    const awarded = await one("select id, score_total from applications where status = 'AWARDED'");
    assert.equal(awarded.score_total, 89.15); // 92*.40 + 88*.45 + 85*.15
    const history = (await db.query('select to_status from application_status_history where application_id = $1 order by created_at', [awarded.id])).rows.map((r) => r.to_status);
    assert.deepEqual(history, ['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'AWARDED']);

    const second = seed({ SEED_DEMO: 'true' });
    assert.equal(second.status, 0, second.stderr);
    assert.match(second.stdout, /0 new application\(s\), 8 already present/);
    assert.equal((await one('select count(*)::int as n from applications')).n, 8);
  });
});

describe('safety', () => {
  test('demo data is refused in production', async () => {
    const other = await createDatabase();
    try {
      const result = run('dist/db/seed.js', { NODE_ENV: 'production', SEED_DEMO: 'true', TURNSTILE_SITE_KEY: 'x', TURNSTILE_SECRET_KEY: 'x', RESEND_API_KEY: 'x', PORTAL_URL: 'https://example.com' }, other);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Refusing to seed demo data/);
      const client = new pg.Client({ connectionString: other.url });
      await client.connect();
      assert.equal((await client.query('select count(*)::int as n from applications')).rows[0].n, 0);
      await client.end();
    } finally {
      await other.drop();
    }
  });

  test('every county the form accepts has a database row', async () => {
    const { COUNTIES } = await import(path.join(root, 'dist/applications/application.schema.js'));
    const { COUNTY_CODES } = await import(path.join(root, 'dist/db/counties.js'));
    assert.equal(COUNTIES.length, 47);
    assert.deepEqual([...COUNTIES].sort(), Object.keys(COUNTY_CODES).sort());
    assert.equal(new Set(Object.values(COUNTY_CODES)).size, 47);
    const rows = (await db.query('select id, name from counties')).rows;
    for (const [name, id] of Object.entries(COUNTY_CODES)) assert.ok(rows.some((r) => r.id === id && r.name === name), name);
  });

  test('production refuses to start without its secrets or with throttling off', async () => {
    const result = run('dist/db/seed.js', { NODE_ENV: 'production' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Missing required environment variables for production: .*TURNSTILE_SITE_KEY/);
    const off = run('dist/db/seed.js', { NODE_ENV: 'production', RATE_LIMIT_DISABLED: 'true', TURNSTILE_SITE_KEY: 'x', TURNSTILE_SECRET_KEY: 'x', RESEND_API_KEY: 'x', PORTAL_URL: 'https://example.com' });
    assert.match(off.stderr, /RATE_LIMIT_DISABLED cannot be used with NODE_ENV=production/);
  });
});
