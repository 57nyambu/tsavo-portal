import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { PASSWORD, client, login, root, signup, startServer, submitApplication, uniqueEmail } from './helpers.mjs';

/** Splits one CSV line, honouring "quoted, fields" and "" escapes. */
function parseCsvLine(line) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') (cell += '"'), (i += 1);
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') (cells.push(cell), (cell = ''));
    else cell += char;
  }
  return [...cells, cell];
}

const ADMIN_EMAIL = 'admin.one@example.com';
const ADMIN_PASSWORD = 'Admin-Pass-2026';

let server;
let admin;
let familyA;
let familyB;
let familyBEmail;
const ref = {};

before(async () => {
  server = await startServer();
  // The administrator is created with the same CLI the README documents.
  execFileSync(process.execPath, ['dist/db/create-admin.js', '--email', ADMIN_EMAIL, '--name', 'Admin One', '--password', ADMIN_PASSWORD], { cwd: root, env: server.env });

  admin = client(server.api);
  assert.equal((await login(admin, ADMIN_EMAIL, ADMIN_PASSWORD)).status, 200);

  familyA = client(server.api);
  await signup(familyA, { name: 'Mary Mwakio' });
  familyB = client(server.api);
  familyBEmail = uniqueEmail('familyb');
  await signup(familyB, { name: 'Rehema Juma', email: familyBEmail });

  ref.one = (await submitApplication(familyA, '44440000001')).reference;
  ref.two = (
    await submitApplication(familyA, '44440000002', (d) => {
      d.applicant.firstName = 'Salma';
      d.applicant.residence.county = 'Kilifi';
      d.mother.address.county = 'Kilifi';
      d.kjsea.performanceLevel = 'EE2';
      d.kjsea.points = 52;
      d.declarations.applicant.fullName = 'Salma Wughanga Mwakio';
    })
  ).reference;
  ref.three = (
    await submitApplication(familyB, '44440000003', (d) => {
      d.applicant.firstName = 'Juma';
      d.applicant.gender = 'MALE';
      d.declarations.applicant.fullName = 'Juma Wughanga Mwakio';
    })
  ).reference;
});
after(() => server?.stop());

describe('access control', () => {
  const routes = [
    ['GET', '/admin/stats'],
    ['GET', '/admin/applications'],
    ['GET', '/admin/applications/export.csv'],
    ['GET', '/admin/users'],
  ];

  test('visitors get 401, applicants get 403', async () => {
    const visitor = client(server.api);
    for (const [method, route] of routes) {
      assert.equal((await visitor.raw(method, route)).status, 401, route);
      assert.equal((await familyA.raw(method, route)).status, 403, route);
    }
    const detail = `/admin/applications/${ref.one}`;
    assert.equal((await visitor.get(detail)).status, 401);
    assert.equal((await familyA.get(detail)).status, 403);
    assert.equal((await familyA.post(`${detail}/status`, { status: 'AWARDED' })).status, 403);
    assert.equal((await familyA.put(`${detail}/score`, { academic: 100, need: 100, endorsement: 100 })).status, 403);
    assert.equal((await familyA.post(`${detail}/notes`, { body: 'hi' })).status, 403);
    assert.equal((await familyA.post(`/admin/users/${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}/disable`)).status, 403);
  });

  test('administrator sessions are short', async () => {
    const c = client(server.api);
    const response = await login(c, ADMIN_EMAIL, ADMIN_PASSWORD);
    const cookie = response.setCookie.find((header) => header.startsWith('ignite_session='));
    const expires = new Date(/Expires=([^;]+)/i.exec(cookie)[1]).getTime();
    const hours = (expires - Date.now()) / 3_600_000;
    assert.ok(hours > 7 && hours <= 8.01, `expected about 8 hours, got ${hours.toFixed(2)}`);
    assert.equal((await c.get('/auth/me')).body.user.role, 'ADMIN');
  });
});

describe('overview and list', () => {
  test('stats', async () => {
    const { status, body } = await admin.get('/admin/stats');
    assert.equal(status, 200);
    assert.equal(body.totals.total, 3);
    assert.equal(body.totals.priority, 2);
    assert.equal(body.totals.accounts, 3);
    assert.deepEqual(body.byStatus, [{ key: 'SUBMITTED', value: 3 }]);
    assert.deepEqual(body.byCounty, [{ key: 'Taita-Taveta', value: 2 }, { key: 'Kilifi', value: 1 }]);
    assert.equal(body.last14Days.length, 14);
    assert.equal(body.last14Days.reduce((sum, day) => sum + day.value, 0), 3);
  });

  test('lists newest first, and filters', async () => {
    const all = await admin.get('/admin/applications');
    assert.equal(all.body.total, 3);
    assert.deepEqual(all.body.items.map((i) => i.reference), [ref.three, ref.two, ref.one]);
    assert.equal(all.body.items[0].county, 'Taita-Taveta');

    const ids = async (query) => (await admin.get(`/admin/applications?${query}`)).body.items.map((i) => i.reference);
    assert.deepEqual(await ids('county=Kilifi'), [ref.two]);
    assert.deepEqual((await ids('priority=true')).sort(), [ref.one, ref.three].sort());
    assert.deepEqual(await ids('level=EE2'), [ref.two]);
    assert.deepEqual(await ids('q=juma'), [ref.three]);
    assert.deepEqual(await ids(`q=${ref.one.toLowerCase()}`), [ref.one]);
    assert.deepEqual(await ids('q=44440000002'), [ref.two]);
    assert.deepEqual(await ids('status=SHORTLISTED'), []);
    assert.deepEqual(await ids('q=%25'), [], 'a % in the search box is text, not a wildcard');
    assert.deepEqual(await ids('county=&status=&q='), [ref.three, ref.two, ref.one], 'empty filters are ignored');
    assert.deepEqual(await ids('sort=name&order=asc'), [ref.three, ref.one, ref.two]);
    assert.equal((await admin.get('/admin/applications?status=NOPE')).status, 400);
    assert.equal((await admin.get('/admin/applications?pageSize=500')).status, 400);
  });
});

describe('application detail', () => {
  test('shows the full record and writes an audit entry', async () => {
    const { status, body } = await admin.get(`/admin/applications/${ref.one.toLowerCase()}`);
    assert.equal(status, 200);
    assert.equal(body.reference, ref.one);
    assert.equal(body.data.applicant.firstName, 'NEEMA');
    assert.equal(body.data.need.providers.mother.businessMonthlyIncome, 6000);
    assert.equal(body.summary.orphanStatus, 'PARTIAL_ORPHAN');
    assert.equal(body.documents.length, 12);
    assert.equal(body.history.length, 1);
    assert.equal(body.account.email.startsWith('user.'), true);
    assert.equal(body.score.total, null);
    assert.equal((await admin.get('/admin/applications/IGN-2026-99999')).status, 404);

    await new Promise((resolve) => setTimeout(resolve, 200));
    const { rows } = await server.db.query("select count(*)::int as n from audit_logs where action = 'application.view' and entity_id = $1", [ref.one]);
    assert.equal(rows[0].n >= 1, true);
  });
});

describe('status, e-mail, notes and scores', () => {
  test('changing the status records history, e-mails the family, and shows in their tracking page', async () => {
    const path = `/admin/applications/${ref.one}/status`;
    assert.equal((await admin.post(path, { status: 'BOGUS' })).status, 400);
    const same = await admin.post(path, { status: 'SUBMITTED' });
    assert.equal(same.status, 400);
    assert.equal(same.body.code, 'NO_CHANGE');

    const message = 'The vetting committee has started reviewing your application.';
    const changed = await admin.post(path, { status: 'UNDER_REVIEW', message, notify: true });
    assert.equal(changed.status, 200, JSON.stringify(changed.body));
    assert.equal(changed.body.emailStatus, 'SKIPPED', 'no Resend key in tests, so the e-mail is only logged');

    const body = await server.mail('mary.mwakio@example.com', 'Under review');
    assert.ok(body, 'status e-mail was produced');
    assert.match(body, new RegExp(ref.one));
    assert.match(body, /vetting committee has started/);
    assert.match(body, new RegExp(`/applications/${ref.one}`), 'links to the tracking page');

    const mine = await familyA.get(`/me/applications/${ref.one}`);
    assert.equal(mine.body.status, 'UNDER_REVIEW');
    assert.deepEqual(mine.body.timeline.map((entry) => entry.status), ['SUBMITTED', 'UNDER_REVIEW']);
    assert.equal(mine.body.timeline[1].message, message);

    const detail = (await admin.get(`/admin/applications/${ref.one}`)).body;
    assert.equal(detail.history[0].toStatus, 'UNDER_REVIEW');
    assert.equal(detail.history[0].fromStatus, 'SUBMITTED');
    assert.equal(detail.history[0].by, 'Admin One');
    assert.equal(detail.history[0].notified, true);
  });

  test('without "notify", nobody is e-mailed', async () => {
    const before = server.log().split('subject="Shortlisted').length;
    const response = await admin.post(`/admin/applications/${ref.one}/status`, { status: 'SHORTLISTED' });
    assert.equal(response.status, 200);
    assert.equal(response.body.emailStatus, null);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(server.log().split('subject="Shortlisted').length, before);
    assert.equal((await admin.get('/admin/applications?status=SHORTLISTED')).body.items.length, 1);
  });

  test('scores use the 40 / 45 / 15 rubric', async () => {
    const score = `/admin/applications/${ref.one}/score`;
    const saved = await admin.put(score, { academic: 80, need: 60, endorsement: 100 });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.total, 74); // 32 + 27 + 15
    assert.equal((await admin.put(score, { academic: 101, need: 60, endorsement: 100 })).status, 400);
    assert.equal((await admin.put(score, { academic: 80.5, need: 60, endorsement: 100 })).status, 400);
    assert.equal((await admin.put(score, { academic: 80, need: 60 })).status, 400);

    const detail = (await admin.get(`/admin/applications/${ref.one}`)).body;
    assert.deepEqual({ ...detail.score, at: undefined }, { academic: 80, need: 60, endorsement: 100, total: 74, by: 'Admin One', at: undefined });
    await admin.put(`/admin/applications/${ref.three}/score`, { academic: 50, need: 50, endorsement: 50 });
    const ranked = (await admin.get('/admin/applications?sort=score&order=desc')).body.items.map((i) => i.reference);
    assert.deepEqual(ranked, [ref.one, ref.three, ref.two], 'unscored applications sort last');
  });

  test('internal notes stay internal', async () => {
    const path = `/admin/applications/${ref.one}/notes`;
    assert.equal((await admin.post(path, { body: '   ' })).status, 400);
    const created = await admin.post(path, { body: 'Called the head teacher: confirms the family’s situation.' });
    assert.equal(created.status, 201);
    assert.equal(created.body.author, 'Admin One');
    await admin.post(path, { body: 'Second note' });
    const detail = (await admin.get(`/admin/applications/${ref.one}`)).body;
    assert.deepEqual(detail.notes.map((n) => n.body), ['Second note', 'Called the head teacher: confirms the family’s situation.']);

    const tracking = JSON.stringify((await familyA.get(`/me/applications/${ref.one}`)).body);
    assert.equal(tracking.includes('head teacher'), false);
    assert.equal(tracking.includes('Admin One'), false);
    assert.equal(tracking.includes('score'), false);
  });
});

describe('documents', () => {
  let docs;
  before(async () => {
    docs = (await admin.get(`/admin/applications/${ref.one}`)).body.documents;
  });
  const find = (slot) => docs.find((d) => d.slot === slot);

  test('images open inline, PDFs download, and every access is logged', async () => {
    const photo = find('passportPhoto');
    const image = await admin.get(`/admin/applications/${ref.one}/documents/${photo.id}`);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/jpeg');
    assert.match(image.headers.get('content-disposition'), /^inline/);
    assert.equal(image.headers.get('x-content-type-options'), 'nosniff');
    assert.match(image.headers.get('cache-control'), /no-store/);
    assert.equal(image.buffer.includes(Buffer.from('GPS:')), false);
    const onDisk = readFileSync(path.join(server.storageDir, (await server.db.query('select path from application_documents where id = $1', [photo.id])).rows[0].path));
    assert.ok(image.buffer.equals(onDisk));

    const slip = find('kjseaResultSlip');
    const file = await admin.get(`/admin/applications/${ref.one}/documents/${slip.id}`);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'application/pdf');
    assert.match(file.headers.get('content-disposition'), /^attachment/);
    assert.equal((await admin.get(`/admin/applications/${ref.one}/documents/${photo.id}?download=1`)).headers.get('content-disposition').startsWith('attachment'), true);

    await new Promise((resolve) => setTimeout(resolve, 200));
    const logged = await server.db.query("select count(*)::int as n from audit_logs where action = 'document.view' and entity_id = $1", [ref.one]);
    assert.ok(logged.rows[0].n >= 3);
  });

  test('only administrators, only for the right application', async () => {
    const photo = find('passportPhoto');
    const route = `/admin/applications/${ref.one}/documents/${photo.id}`;
    assert.equal((await client(server.api).get(route)).status, 401);
    assert.equal((await familyA.get(route)).status, 403, 'not even the family that uploaded it');
    assert.equal((await admin.get(`/admin/applications/${ref.two}/documents/${photo.id}`)).status, 404, 'a document id does not work under another application');
    assert.equal((await admin.get(`/admin/applications/${ref.one}/documents/not-a-uuid`)).status, 404);
  });

  test('a stored path that points outside the storage folder is refused', async () => {
    const photo = find('homesteadPhoto');
    const original = (await server.db.query('select path from application_documents where id = $1', [photo.id])).rows[0].path;
    try {
      await server.db.query('update application_documents set path = $2 where id = $1', [photo.id, '../../../../etc/passwd']);
      const response = await admin.get(`/admin/applications/${ref.one}/documents/${photo.id}`);
      assert.equal(response.status, 403);
      assert.equal(response.buffer.toString().includes('root:'), false);
    } finally {
      await server.db.query('update application_documents set path = $2 where id = $1', [photo.id, original]);
    }
  });
});

describe('CSV export', () => {
  test('downloads a spreadsheet-safe CSV, honouring the filters', async () => {
    const all = await admin.get('/admin/applications/export.csv');
    assert.equal(all.status, 200);
    assert.match(all.headers.get('content-type'), /^text\/csv/);
    assert.match(all.headers.get('content-disposition'), /^attachment; filename="ignite-applications-\d{4}-\d{2}-\d{2}\.csv"/);
    const text = all.buffer.toString('utf8');
    assert.equal(text.charCodeAt(0), 0xfeff, 'UTF-8 BOM so Excel reads it correctly');
    const lines = text.trimEnd().split('\r\n');
    assert.equal(lines.length, 4);
    assert.match(lines[0], /^\uFEFFStatus,Score \(0-100\),Reference,/);
    assert.ok(text.includes(`"'+254722000111"`), 'phone numbers stay text');
    const header = parseCsvLine(lines[0].replace('\uFEFF', ''));
    assert.equal(parseCsvLine(lines[1])[header.indexOf('Documents')], '12', 'document count per application');

    const shortlisted = (await admin.get('/admin/applications/export.csv?status=SHORTLISTED')).buffer.toString('utf8').trimEnd().split('\r\n');
    assert.equal(shortlisted.length, 2);
    assert.ok(shortlisted[1].includes(ref.one));
    assert.ok(shortlisted[1].startsWith('Shortlisted,74,'));

    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal((await server.db.query("select count(*)::int as n from audit_logs where action = 'applications.export'")).rows[0].n >= 2, true);
  });
});

describe('users', () => {
  test('lists accounts with their application counts', async () => {
    const { body } = await admin.get('/admin/users');
    assert.equal(body.total, 3);
    const family = body.items.find((u) => u.email === familyBEmail);
    assert.equal(family.applications, 1);
    assert.equal(family.role, 'APPLICANT');
    assert.equal(family.emailVerified, false);
    assert.equal(body.items.find((u) => u.email === ADMIN_EMAIL).role, 'ADMIN');
    assert.equal((await admin.get(`/admin/users?q=${familyBEmail.split('@')[0]}`)).body.items.length, 1);
  });

  test('disabling an account signs it out and blocks login; enabling restores it', async () => {
    const id = (await admin.get(`/admin/users?q=${familyBEmail}`)).body.items[0].id;
    assert.equal((await admin.post(`/admin/users/${id}/disable`)).status, 200);
    assert.equal((await familyB.get('/auth/me')).body.user, null, 'existing sessions end immediately');
    const blocked = await login(client(server.api), familyBEmail);
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'ACCOUNT_DISABLED');
    assert.equal((await login(client(server.api), familyBEmail, 'Wrong-Password-1')).status, 401, 'a wrong password still reveals nothing');

    assert.equal((await admin.post(`/admin/users/${id}/enable`)).status, 200);
    assert.equal((await login(client(server.api), familyBEmail)).status, 200);
  });

  test('an administrator cannot disable themselves; unknown ids are 404', async () => {
    const me = (await admin.get('/auth/me')).body.user.id;
    const self = await admin.post(`/admin/users/${me}/disable`);
    assert.equal(self.status, 409);
    assert.equal(self.body.code, 'SELF_DISABLE');
    assert.equal((await admin.post('/admin/users/not-a-uuid/disable')).status, 404);
    assert.equal((await admin.post('/admin/users/00000000-0000-4000-8000-000000000000/disable')).status, 404);
  });
});

describe('audit trail', () => {
  test('records who did what', async () => {
    const { rows } = await server.db.query("select distinct action from audit_logs where actor_id = (select id from users where email = $1) order by action", [ADMIN_EMAIL]);
    const actions = rows.map((row) => row.action);
    for (const expected of ['application.note', 'application.score', 'application.status', 'application.view', 'applications.export', 'auth.login', 'document.view', 'user.disable', 'user.enable']) {
      assert.ok(actions.includes(expected), `${expected} in ${actions}`);
    }
  });
});
