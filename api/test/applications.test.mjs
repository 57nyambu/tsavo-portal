import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { application, client, documents, jpg, pdf, precheck, signup, startServer, upload } from './helpers.mjs';

let server;
let parent; // signed-in family
let other; // another family
before(async () => {
  server = await startServer();
  parent = client(server.api);
  await signup(parent, { name: 'Mary Mwakio' });
  other = client(server.api);
  await signup(other, { name: 'Another Family' });
});
after(() => server?.stop());

describe('access', () => {
  test('applying needs an account', async () => {
    const anon = client(server.api);
    assert.equal((await precheck(anon, application('11111111000'))).status, 401);
    assert.equal((await upload(anon, application('11111111000'), documents(), 'x'.repeat(43))).status, 401);
    assert.equal((await anon.get('/me/applications')).status, 401);
  });

  test('the Turnstile check on submitting is for its own action', async () => {
    const response = await precheck(parent, application('11111111001'), documents(), 'ok:signup');
    assert.equal(response.status, 403);
    assert.equal(response.body.code, 'VERIFICATION_FAILED');
  });

  test('uploads without a ticket are refused before any file is read', async () => {
    const { status, body } = await upload(parent, application('11111111002'), documents());
    assert.equal(status, 403);
    assert.equal(body.code, 'TICKET_REQUIRED');
  });
});

describe('validation', () => {
  test('reports field-level issues', async () => {
    const data = application('11111111003', (d) => {
      d.need.motivation = 'Too short';
      d.contact.phone = '12345';
      d.mother.nationalId = '';
    });
    const { status, body } = await precheck(parent, data);
    assert.equal(status, 400);
    const paths = body.issues.map((issue) => issue.path);
    assert.ok(paths.includes('need.motivation'), paths.join());
    assert.ok(paths.includes('contact.phone'), paths.join());
  });

  test('cross-field rules (living arrangement, declarant ID)', async () => {
    const data = application('11111111004', (d) => {
      d.livesWith = 'FATHER';
      d.declarations.guardian.nationalId = '99999999';
    });
    const { status, body } = await precheck(parent, data);
    assert.equal(status, 400);
    const paths = body.issues.map((issue) => issue.path);
    assert.ok(paths.includes('livesWith'), paths.join());
    assert.ok(paths.includes('declarations.guardian.nationalId'), paths.join());
  });

  test('requires the documents that apply', async () => {
    const docs = documents();
    delete docs.fatherDeathCertificate;
    const { status, body } = await precheck(parent, application('11111111005'), docs);
    assert.equal(status, 400);
    assert.deepEqual(body.issues.map((issue) => issue.path), ['documents.fatherDeathCertificate']);
  });
});

describe('submission', () => {
  const kjsea = '22222222001';
  let ticket;
  let reference;

  test('precheck issues a ticket', async () => {
    const { status, body } = await precheck(parent, application(kjsea));
    assert.equal(status, 200, JSON.stringify(body));
    assert.ok(body.ticket.length > 30);
    ticket = body.ticket;
  });

  test('a ticket only works for the account it was issued to', async () => {
    const { status, body } = await upload(other, application(kjsea), documents(), ticket);
    assert.equal(status, 403);
    assert.equal(body.code, 'TICKET_INVALID');
  });

  test('stores the application in the database and the documents on disk', async () => {
    const { status, body } = await upload(parent, application(kjsea), documents(), ticket);
    assert.equal(status, 201, JSON.stringify(body));
    assert.equal(body.reference, 'IGN-2026-00001');
    assert.equal(body.contactEmail, 'mary.mwakio@example.com');
    reference = body.reference;

    // Database
    const app = (await server.db.query('select a.*, c.name as county, u.email as owner from applications a join counties c on c.id = a.county_id join users u on u.id = a.user_id where reference = $1', [reference])).rows[0];
    assert.equal(app.status, 'SUBMITTED');
    assert.equal(app.county, 'Taita-Taveta');
    assert.equal(app.kjsea_index, kjsea);
    assert.equal(app.priority_county, true);
    assert.equal(app.orphan_status, 'PARTIAL_ORPHAN');
    assert.equal(app.household_monthly_income, 8500);
    assert.equal(app.data.applicant.firstName, 'NEEMA');
    assert.equal(app.data.contact.phone, '+254722000111');
    assert.equal(app.data.mother.nationalId, '23456789');
    assert.equal(app.data.father.phone, undefined, 'a deceased parent’s phone is dropped');
    assert.equal(app.data.need.priorSupportDetails, undefined, 'answers that do not apply are dropped');
    assert.equal(app.summary.orphanStatus, 'PARTIAL_ORPHAN');
    assert.equal(new Date(app.submitted_at) <= new Date(), true);
    const docs = (await server.db.query('select slot, file_name, path, size, sha256 from application_documents where application_id = $1 order by file_name', [app.id])).rows;
    assert.equal(docs.length, 12);
    const history = (await server.db.query('select from_status, to_status from application_status_history where application_id = $1', [app.id])).rows;
    assert.deepEqual(history, [{ from_status: null, to_status: 'SUBMITTED' }]);
    const spent = (await server.db.query('select consumed_at, reference from submission_tickets')).rows;
    assert.equal(spent.filter((row) => row.reference === reference && row.consumed_at).length, 1);

    // Disk
    const dir = path.join(server.storageDir, 'applications', '2026', reference);
    const record = JSON.parse(readFileSync(path.join(dir, 'application.json'), 'utf8'));
    assert.equal(record.reference, reference);
    assert.equal(record.userId, app.user_id);
    const files = readdirSync(path.join(dir, 'documents')).sort();
    assert.ok(files.includes(`${reference}_passport-photo.jpg`), files.join());
    assert.ok(files.includes(`${reference}_mother-id-2.jpg`), files.join());
    assert.ok(files.includes(`${reference}_admission-letter-fees-2.png`), files.join());
    for (const doc of docs) {
      const stored = path.join(server.storageDir, doc.path);
      assert.ok(existsSync(stored), doc.path);
      assert.equal(statSync(stored).size, doc.size);
      assert.equal(statSync(stored).mode & 0o007, 0, `${doc.file_name} must not be world-accessible`);
    }
    const photo = readFileSync(path.join(dir, 'documents', `${reference}_passport-photo.jpg`));
    assert.equal(photo.includes(Buffer.from('GPS:')), false, 'EXIF/GPS stripped');
    assert.equal(readdirSync(path.join(server.storageDir, 'tmp')).length, 0, 'tmp is empty after a submission');
  });

  test('a used ticket cannot be replayed', async () => {
    const { status, body } = await upload(parent, application(kjsea), documents(), ticket);
    assert.equal(status, 403);
    assert.equal(body.code, 'TICKET_INVALID');
  });

  test('duplicate KJSEA index numbers are rejected, even from another account', async () => {
    for (const c of [parent, other]) {
      const { status, body } = await precheck(c, application(kjsea));
      assert.equal(status, 409);
      assert.equal(body.code, 'DUPLICATE_APPLICATION');
    }
  });

  test('reference numbers keep counting up, per intake year', async () => {
    const data = application('22222222002');
    const checked = await precheck(other, data);
    const sent = await upload(other, data, documents(), checked.body.ticket);
    assert.equal(sent.body.reference, 'IGN-2026-00002');
  });

  test('files are checked by content, not by name', async () => {
    const data = application('33333333001');
    const checked = await precheck(parent, data);
    assert.equal(checked.status, 200);
    const docs = documents();
    docs.passportPhoto = [{ buffer: Buffer.from('<html>not an image</html>'), name: 'passport.jpg', type: 'image/jpeg' }];
    docs.homesteadPhoto = [pdf('home.pdf')]; // photos must be images
    const { status, body } = await upload(parent, data, docs, checked.body.ticket);
    assert.equal(status, 400);
    assert.deepEqual(body.issues.map((issue) => issue.path).sort(), ['documents.homesteadPhoto', 'documents.passportPhoto']);
    const count = (await server.db.query("select count(*)::int as n from applications where kjsea_index = '33333333001'")).rows[0].n;
    assert.equal(count, 0, 'nothing is stored for a rejected upload');
    assert.equal(readdirSync(path.join(server.storageDir, 'tmp')).length, 0, 'rejected uploads are deleted');
  });

  test('a failed upload leaves no half-written application behind', async () => {
    const data = application('33333333002');
    const checked = await precheck(parent, data);
    const docs = documents();
    docs.kjseaResultSlip = [jpg('wrong.jpg'), jpg('extra.jpg'), jpg('extra2.jpg')]; // more files than the slot allows
    const { status } = await upload(parent, data, docs, checked.body.ticket);
    assert.notEqual(status, 201);
    assert.equal((await server.db.query("select count(*)::int as n from applications where kjsea_index = '33333333002'")).rows[0].n, 0);
    const next = application('33333333003');
    const again = await precheck(parent, next);
    const sent = await upload(parent, next, documents(), again.body.ticket);
    assert.equal(sent.body.reference, 'IGN-2026-00003', 'no reference number is burned by the failed attempt');
  });
});

describe('tracking', () => {
  test('a family sees only its own applications', async () => {
    const mine = await parent.get('/me/applications');
    assert.equal(mine.status, 200);
    const references = mine.body.items.map((item) => item.reference).sort();
    assert.deepEqual(references, ['IGN-2026-00001', 'IGN-2026-00003']);
    assert.equal(mine.body.items[0].status, 'SUBMITTED');
    assert.equal(mine.body.items[0].county, 'Taita-Taveta');

    const theirs = await other.get('/me/applications');
    assert.deepEqual(theirs.body.items.map((item) => item.reference), ['IGN-2026-00002']);
  });

  test('detail shows the timeline and documents, and never another family’s application', async () => {
    const own = await parent.get('/me/applications/ign-2026-00001');
    assert.equal(own.status, 200);
    assert.equal(own.body.reference, 'IGN-2026-00001');
    assert.equal(own.body.timeline.length, 1);
    assert.equal(own.body.timeline[0].status, 'SUBMITTED');
    assert.equal(own.body.documents.length, 12);
    assert.equal(JSON.stringify(own.body).includes('sha256'), false);
    assert.equal(JSON.stringify(own.body).includes('"path"'), false, 'storage paths are never exposed');

    assert.equal((await other.get('/me/applications/IGN-2026-00001')).status, 404);
    assert.equal((await parent.get('/me/applications/IGN-2026-99999')).status, 404);
  });
});
