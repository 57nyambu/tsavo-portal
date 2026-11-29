// End-to-end tests: boots the compiled API (dist/) against a throwaway STORAGE_DIR.
// Run with `npm test` (builds first). Turnstile and Resend are disabled in this mode.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const storageDir = mkdtempSync(path.join(tmpdir(), 'ignite-test-'));
const port = 4400 + Math.floor(Math.random() * 500);
const api = `http://127.0.0.1:${port}/api`;
const env = {
  ...process.env,
  NODE_ENV: 'test',
  PORT: String(port),
  STORAGE_DIR: storageDir,
  ENV_FILE: path.join(storageDir, 'no-such.env'),
  TURNSTILE_SECRET_KEY: '',
  RESEND_API_KEY: '',
  INTAKE_YEAR: '2026',
};
let server;
let serverLog = '';

before(async () => {
  server = spawn(process.execPath, ['dist/main.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (chunk) => (serverLog += chunk));
  server.stderr.on('data', (chunk) => (serverLog += chunk));
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      if ((await fetch(`${api}/health`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`API did not start:\n${serverLog}`);
});

after(() => {
  server?.kill();
  rmSync(storageDir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------------------------

const home = { county: 'Taita-Taveta', subCounty: 'Voi', ward: 'Kaloleni', location: 'Kaloleni', subLocation: 'Mwakingali' };

function application(kjseaIndex) {
  return {
    seniorSchool: { name: 'Bura Girls High School', admissionNumber: '', annualFees: 53554, contactRole: 'BURSAR', contactName: 'Jane Mbinga', contactPhone: '0712 345 678' },
    applicant: { firstName: 'Neema', middleName: 'Wughanga', surname: 'Mwakio', gender: 'FEMALE', dateOfBirth: '2011-04-12', postalAddress: 'P.O. Box 120-80300', town: 'Voi', residence: home },
    contact: { name: 'Mary Mwakio', relationship: 'MOTHER', phone: '0722 000 111', email: 'Mary.Mwakio@Example.com' },
    juniorSchool: { name: 'Voi Junior School', postalAddress: 'P.O. Box 50-80300', town: 'Voi', phone: '0733 000 222', altPhone: '', address: home },
    kjsea: { indexNumber: kjseaIndex, performanceLevel: 'EE1', points: 66 },
    father: { lifeStatus: 'DECEASED', firstName: 'John', surname: 'Mwakio', phone: '0711000000' },
    mother: { lifeStatus: 'LIVING', firstName: 'Mary', surname: 'Mwakio', nationalId: '2345 6789', phone: '0722000111', address: home, incomeSource: 'Small business' },
    livesWith: 'MOTHER',
    siblings: [{ name: 'Baraka Mwakio', age: 17, institution: 'Voi Secondary School', level: 'Grade 11' }],
    need: {
      motivation:
        'My father passed away in 2020 and my mother supports my brother and me by selling vegetables at Voi market. ' +
        'I worked hard and scored EE1 in KJSEA. I want to become a doctor and serve my community in Taita-Taveta. ' +
        'Without support I may not be able to report to Bura Girls because the fees are more than my mother earns in a year.',
      priorSupport: 'NO',
      priorSupportDetails: 'should be dropped',
      hasDisability: 'NO',
      inheritance: 'NO',
      livingArrangementExplanation: 'Father deceased in 2020. I live with my mother and brother in Kaloleni.',
      providers: {
        mother: {
          age: 41, hasDisability: 'NO', employed: 'NO', ownsBusiness: 'YES', businessDescription: 'Sells vegetables at Voi market', businessMonthlyIncome: 6000,
          ownsLand: 'YES', landAcres: 0.5, crops: 'Maize, beans', cows: 0, sheep: 0, goats: 3, donkeys: 0, farmMonthlyIncome: 1000, otherMonthlyIncome: 1500,
        },
      },
    },
    recommendations: {
      headTeacher: { fullName: 'Peter Mghanga', tscNumber: '123456', phone: '0711 111 111', email: '' },
      chief: { title: 'CHIEF', fullName: 'Samuel Kizaka', location: 'Kaloleni', phone: '0700 222 333' },
      religiousLeader: { title: 'Pastor', fullName: 'Grace Mwamburi', institution: 'ACK St. Peter Voi', phone: '0799 444 555' },
    },
    declarations: {
      applicant: { agreed: true, fullName: 'Neema Wughanga Mwakio' },
      guardian: { agreed: true, dataConsent: true, relationship: 'MOTHER', fullName: 'Mary Mwakio', nationalId: '23456789' },
    },
  };
}

const segment = (marker, payload) => {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(payload.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), length, payload]);
};
const JPEG_WITH_GPS = Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
  segment(0xe1, Buffer.from('Exif\0\0GPS:-3.3961,38.5561', 'latin1')),
  segment(0xdb, Buffer.alloc(65, 1)),
  Buffer.from([0xff, 0xda, 0x00, 0x08, 1, 2, 3, 4, 5, 6, 0xab, 0xcd, 0xff, 0xd9]),
]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

const jpg = (name) => ({ buffer: JPEG_WITH_GPS, name, type: 'image/jpeg' });
const pdf = (name) => ({ buffer: PDF, name, type: 'application/pdf' });

function documentsFor() {
  return {
    passportPhoto: [jpg('passport.jpg')],
    homesteadPhoto: [jpg('home.jpg')],
    kjseaResultSlip: [pdf('kjsea.pdf')],
    admissionLetter: [pdf('admission.pdf'), { buffer: PNG, name: 'fees.png', type: 'image/png' }],
    motherId: [jpg('id-front.jpg'), jpg('id-back.jpg')],
    fatherDeathCertificate: [pdf('death.pdf')],
    motherIncomeProof: [pdf('mpesa.pdf')],
    recommendationHeadTeacher: [jpg('head.jpg')],
    recommendationChief: [jpg('chief.jpg')],
    recommendationReligious: [pdf('pastor.pdf')],
  };
}

const manifestOf = (documents) =>
  Object.fromEntries(Object.entries(documents).map(([key, files]) => [key, files.map((f) => ({ size: f.buffer.length, type: f.type }))]));

async function precheck(data, documents = documentsFor()) {
  const response = await fetch(`${api}/applications/precheck`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ turnstileToken: 'test-token', data, documents: manifestOf(documents) }),
  });
  return { status: response.status, body: await response.json() };
}

async function upload(data, documents, ticket) {
  const form = new FormData();
  form.set('data', JSON.stringify(data));
  for (const [slot, files] of Object.entries(documents)) {
    for (const file of files) form.append(slot, new Blob([file.buffer], { type: file.type }), file.name);
  }
  const response = await fetch(`${api}/applications`, {
    method: 'POST',
    headers: ticket ? { 'x-submission-ticket': ticket } : {},
    body: form,
  });
  return { status: response.status, body: await response.json() };
}

// ---------------------------------------------------------------------------------------------

describe('meta', () => {
  test('health and public settings', async () => {
    assert.equal((await (await fetch(`${api}/health`)).json()).status, 'ok');
    const meta = await (await fetch(`${api}/meta`)).json();
    assert.equal(meta.intakeYear, 2026);
    assert.equal(meta.applicationsOpen, true);
    assert.equal(meta.turnstile.siteKey, null);
  });
});

describe('validation', () => {
  test('reports field-level issues', async () => {
    const data = application('11111111001');
    data.need.motivation = 'Too short';
    data.contact.phone = '12345';
    data.mother.nationalId = '';
    const { status, body } = await precheck(data);
    assert.equal(status, 400);
    const paths = body.issues.map((issue) => issue.path);
    assert.ok(paths.includes('need.motivation'), paths.join());
    assert.ok(paths.includes('contact.phone'), paths.join());
  });

  test('cross-field rules (living arrangement, declarant ID)', async () => {
    const data = application('11111111002');
    data.livesWith = 'FATHER';
    data.declarations.guardian.nationalId = '99999999';
    const { status, body } = await precheck(data);
    assert.equal(status, 400);
    const paths = body.issues.map((issue) => issue.path);
    assert.ok(paths.includes('livesWith'), paths.join());
    assert.ok(paths.includes('declarations.guardian.nationalId'), paths.join());
  });

  test('requires the documents that apply', async () => {
    const documents = documentsFor();
    delete documents.fatherDeathCertificate;
    const { status, body } = await precheck(application('11111111003'), documents);
    assert.equal(status, 400);
    assert.deepEqual(body.issues.map((issue) => issue.path), ['documents.fatherDeathCertificate']);
  });

  test('rejects uploads without a submission ticket', async () => {
    const { status, body } = await upload(application('11111111004'), documentsFor());
    assert.equal(status, 403);
    assert.equal(body.code, 'TICKET_REQUIRED');
  });
});

describe('submission', () => {
  const kjsea = '22222222001';
  let ticket;
  let reference;

  test('precheck issues a ticket', async () => {
    const { status, body } = await precheck(application(kjsea));
    assert.equal(status, 200, JSON.stringify(body));
    assert.ok(body.ticket.length > 30);
    ticket = body.ticket;
  });

  test('stores the application, documents and database row', async () => {
    const { status, body } = await upload(application(kjsea), documentsFor(), ticket);
    assert.equal(status, 201, JSON.stringify(body));
    assert.equal(body.reference, 'IGN-2026-00001');
    assert.equal(body.contactEmail, 'mary.mwakio@example.com');
    reference = body.reference;

    const dir = path.join(storageDir, 'applications', '2026', reference);
    const record = JSON.parse(readFileSync(path.join(dir, 'application.json'), 'utf8'));
    assert.equal(record.reference, reference);
    assert.equal(record.data.applicant.firstName, 'NEEMA');
    assert.equal(record.data.contact.phone, '+254722000111');
    assert.equal(record.data.mother.nationalId, '23456789');
    assert.equal(record.data.father.phone, undefined, 'deceased parent phone dropped');
    assert.equal(record.data.need.priorSupportDetails, undefined, 'irrelevant details dropped');
    assert.equal(record.summary.orphanStatus, 'PARTIAL_ORPHAN');
    assert.equal(record.summary.householdMonthlyIncome, 8500);
    assert.equal(record.summary.priorityCounty, true);
    assert.equal(record.documents.length, 12);

    const files = readdirSync(path.join(dir, 'documents')).sort();
    assert.ok(files.includes(`${reference}_passport-photo.jpg`), files.join());
    assert.ok(files.includes(`${reference}_mother-id-2.jpg`), files.join());
    assert.ok(files.includes(`${reference}_admission-letter-fees-2.png`), files.join());
    for (const doc of record.documents) {
      const stored = path.join(storageDir, doc.path);
      assert.ok(existsSync(stored), doc.path);
      assert.equal(statSync(stored).mode & 0o007, 0, `${doc.fileName} must not be world-accessible`);
    }

    const photo = readFileSync(path.join(dir, 'documents', `${reference}_passport-photo.jpg`));
    assert.equal(photo.includes(Buffer.from('GPS:')), false, 'EXIF/GPS stripped');
    assert.equal(photo[0], 0xff);

    const db = new Database(path.join(storageDir, 'database', 'ignite.sqlite'), { readonly: true });
    const row = db.prepare('SELECT * FROM applications WHERE reference = ?').get(reference);
    db.close();
    assert.equal(row.kjsea_index, kjsea);
    assert.equal(row.county, 'Taita-Taveta');
    assert.equal(row.priority_county, 1);

    assert.equal(readdirSync(path.join(storageDir, 'tmp')).length, 0, 'tmp is empty after a submission');
  });

  test('a used ticket cannot be replayed', async () => {
    const { status, body } = await upload(application(kjsea), documentsFor(), ticket);
    assert.equal(status, 403);
    assert.equal(body.code, 'TICKET_INVALID');
  });

  test('duplicate KJSEA index numbers are rejected', async () => {
    const { status, body } = await precheck(application(kjsea));
    assert.equal(status, 409);
    assert.equal(body.code, 'DUPLICATE_APPLICATION');
  });

  test('files are checked by content, not by name', async () => {
    const data = application('33333333001');
    const pre = await precheck(data);
    assert.equal(pre.status, 200);
    const documents = documentsFor();
    documents.passportPhoto = [{ buffer: Buffer.from('<html>not an image</html>'), name: 'passport.jpg', type: 'image/jpeg' }];
    documents.homesteadPhoto = [pdf('home.pdf')]; // photos must be images
    const { status, body } = await upload(data, documents, pre.body.ticket);
    assert.equal(status, 400);
    const paths = body.issues.map((issue) => issue.path).sort();
    assert.deepEqual(paths, ['documents.homesteadPhoto', 'documents.passportPhoto']);
    assert.equal(existsSync(path.join(storageDir, 'applications', '2026', 'IGN-2026-00002')), false);
    assert.equal(readdirSync(path.join(storageDir, 'tmp')).length, 0, 'rejected uploads are deleted');
  });

  test('CSV export', () => {
    const out = path.join(storageDir, 'exports', 'test.csv');
    execFileSync(process.execPath, ['dist/scripts/export-csv.js', '--out', out], { cwd: root, env });
    const csv = readFileSync(out, 'utf8');
    const lines = csv.trimEnd().split(/\r\n/);
    assert.equal(lines.length, 2);
    assert.ok(lines[0].startsWith('﻿Reference,'));
    assert.ok(lines[1].startsWith(`${reference},`));
    assert.ok(lines[1].includes(`"'+254722000111"`), 'phone numbers kept as text');
  });
});
