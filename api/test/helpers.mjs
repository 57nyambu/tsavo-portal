// Shared test helpers. Every test file gets its own PostgreSQL database, storage folder, API process
// and mock Cloudflare Turnstile server, so files can run in parallel.
//
// Needs a PostgreSQL server that the user in TEST_DATABASE_URL can CREATE DATABASE on
// (default: postgresql://ignite:ignite@127.0.0.1:5432/postgres).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://ignite:ignite@127.0.0.1:5432/postgres';

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });

export async function createDatabase() {
  const name = `ignite_test_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const admin = new pg.Client({ connectionString: SERVER_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
  const url = new URL(SERVER_URL);
  url.pathname = `/${name}`;
  return {
    name,
    url: url.toString(),
    async drop() {
      const client = new pg.Client({ connectionString: SERVER_URL });
      await client.connect();
      await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await client.end();
    },
  };
}

/**
 * Stand-in for Cloudflare's siteverify endpoint.
 *   token "ok:<action>"  → success for that action     anything else → failure
 */
function startTurnstileMock() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const form = new URLSearchParams(body);
        const token = form.get('response') ?? '';
        res.setHeader('content-type', 'application/json');
        if (form.get('secret') !== 'test-secret') res.end(JSON.stringify({ success: false, 'error-codes': ['invalid-input-secret'] }));
        else if (token.startsWith('ok:')) res.end(JSON.stringify({ success: true, action: token.slice(3), hostname: 'localhost' }));
        else res.end(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }));
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/siteverify` }));
  });
}

const stripAnsi = (text) => text.replace(/\x1b\[[0-9;]*m/g, '');
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function startServer({ env = {} } = {}) {
  const database = await createDatabase();
  const turnstile = await startTurnstileMock();
  const storageDir = mkdtempSync(path.join(tmpdir(), 'ignite-test-'));
  const port = await freePort();
  const api = `http://127.0.0.1:${port}/api`;
  const processEnv = {
    ...process.env,
    NODE_ENV: 'test',
    PORT: String(port),
    STORAGE_DIR: storageDir,
    ENV_FILE: path.join(storageDir, 'no-such.env'),
    DATABASE_URL: database.url,
    TURNSTILE_SITE_KEY: 'test-site',
    TURNSTILE_SECRET_KEY: 'test-secret',
    TURNSTILE_VERIFY_URL: turnstile.url,
    RESEND_API_KEY: '',
    PORTAL_URL: 'http://localhost:5173',
    INTAKE_YEAR: '2026',
    RATE_LIMIT_DISABLED: 'true',
    ...env,
  };

  let log = '';
  const child = spawn(process.execPath, ['dist/main.js'], { cwd: root, env: processEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (chunk) => (log += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));

  let ready = false;
  for (let attempt = 0; attempt < 100 && !ready; attempt += 1) {
    try {
      ready = (await fetch(`${api}/health`)).ok;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  if (!ready) {
    child.kill();
    throw new Error(`API did not start:\n${stripAnsi(log)}`);
  }

  const db = new pg.Client({ connectionString: database.url });
  await db.connect();

  return {
    api,
    storageDir,
    env: processEnv,
    db,
    log: () => stripAnsi(log),
    /** Waits for a (logged, not sent) e-mail to `to` whose subject starts with `subject`; returns its text body. */
    async mail(to, subject) {
      const pattern = new RegExp(`to=${escapeRegExp(to)} subject="${escapeRegExp(subject)}[^"]*"[\\s\\S]*?\\[mail body\\]\\n([\\s\\S]*?)\\n\\[/mail body\\]`, 'g');
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const matches = [...stripAnsi(log).matchAll(pattern)];
        if (matches.length) return matches[matches.length - 1][1];
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return null;
    },
    async stop() {
      child.kill();
      await db.end().catch(() => undefined);
      turnstile.server.close();
      rmSync(storageDir, { recursive: true, force: true });
      await database.drop();
    },
  };
}

/** HTTP client with a cookie jar, like a browser tab. */
export function client(api) {
  const jar = new Map();
  const cookieHeader = () => [...jar].map(([name, value]) => `${name}=${value}`).join('; ');

  async function call(method, route, { json, body, headers = {} } = {}) {
    const response = await fetch(api + route, {
      method,
      headers: { ...(json !== undefined ? { 'content-type': 'application/json' } : {}), ...(jar.size ? { cookie: cookieHeader() } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : body,
      redirect: 'manual',
    });
    const setCookie = response.headers.getSetCookie();
    for (const header of setCookie) {
      const [pair] = header.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const type = response.headers.get('content-type') ?? '';
    let parsed;
    if (type.includes('application/json')) parsed = JSON.parse(buffer.toString('utf8'));
    else if (type.startsWith('text/')) parsed = buffer.toString('utf8');
    return { status: response.status, body: parsed, buffer, headers: response.headers, setCookie };
  }

  return {
    get: (route, options) => call('GET', route, options),
    post: (route, json, options) => call('POST', route, { ...options, json }),
    put: (route, json, options) => call('PUT', route, { ...options, json }),
    raw: call,
    jar,
    get cookie() {
      return cookieHeader();
    },
    set cookie(value) {
      jar.clear();
      for (const part of value.split('; ').filter(Boolean)) jar.set(part.slice(0, part.indexOf('=')), part.slice(part.indexOf('=') + 1));
    },
  };
}

export const PASSWORD = 'Correct-Horse-9';
let counter = 0;
export const uniqueEmail = (label = 'user') => `${label}.${Date.now().toString(36)}${counter++}@example.com`;

export async function signup(c, { email = uniqueEmail(), name = 'Mary Mwakio', password = PASSWORD, phone, turnstileToken = 'ok:signup' } = {}) {
  // turnstileToken === false → send no token at all
  const response = await c.post('/auth/signup', { name, email, password, phone, acceptTerms: true, turnstileToken: turnstileToken === false ? undefined : turnstileToken });
  return { ...response, email, password };
}

export const login = (c, email, password = PASSWORD, turnstileToken = 'ok:login') =>
  c.post('/auth/login', { email, password, turnstileToken: turnstileToken === false ? undefined : turnstileToken });

// ── Application fixtures ─────────────────────────────────────────────────────────────────────

const home = { county: 'Taita-Taveta', subCounty: 'Voi', ward: 'Kaloleni', location: 'Kaloleni', subLocation: 'Mwakingali' };

/** A valid application. `mutate(d)` can change anything before it is sent. */
export function application(kjseaIndex, mutate) {
  const d = {
    seniorSchool: { name: 'Bura Girls High School', admissionNumber: '', annualFees: 53554, contactRole: 'BURSAR', contactName: 'Jane Mbinga', contactPhone: '0712 345 678' },
    applicant: { firstName: 'Neema', middleName: 'Wughanga', surname: 'Mwakio', gender: 'FEMALE', dateOfBirth: '2011-04-12', postalAddress: 'P.O. Box 120-80300', town: 'Voi', residence: { ...home } },
    contact: { name: 'Mary Mwakio', relationship: 'MOTHER', phone: '0722 000 111', email: 'Mary.Mwakio@Example.com' },
    juniorSchool: { name: 'Voi Junior School', postalAddress: 'P.O. Box 50-80300', town: 'Voi', phone: '0733 000 222', altPhone: '', address: { ...home } },
    kjsea: { indexNumber: kjseaIndex, performanceLevel: 'EE1', points: 66 },
    father: { lifeStatus: 'DECEASED', firstName: 'John', surname: 'Mwakio', phone: '0711000000' },
    mother: { lifeStatus: 'LIVING', firstName: 'Mary', surname: 'Mwakio', nationalId: '2345 6789', phone: '0722000111', address: { ...home }, incomeSource: 'Small business' },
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
  mutate?.(d);
  return d;
}

const segment = (marker, payload) => {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(payload.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), length, payload]);
};
export const JPEG_WITH_GPS = Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
  segment(0xe1, Buffer.from('Exif\0\0GPS:-3.3961,38.5561', 'latin1')),
  segment(0xdb, Buffer.alloc(65, 1)),
  Buffer.from([0xff, 0xda, 0x00, 0x08, 1, 2, 3, 4, 5, 6, 0xab, 0xcd, 0xff, 0xd9]),
]);
export const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

export const jpg = (name) => ({ buffer: JPEG_WITH_GPS, name, type: 'image/jpeg' });
export const pdf = (name) => ({ buffer: PDF, name, type: 'application/pdf' });

/** The documents required by `application()` (mother living and trading, father deceased). */
export function documents() {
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

const manifestOf = (docs) => Object.fromEntries(Object.entries(docs).map(([key, files]) => [key, files.map((f) => ({ size: f.buffer.length, type: f.type }))]));

export const precheck = (c, data, docs = documents(), turnstileToken = 'ok:ignite_application') =>
  c.post('/applications/precheck', { turnstileToken, data, documents: manifestOf(docs) });

export function upload(c, data, docs, ticket) {
  const form = new FormData();
  form.set('data', JSON.stringify(data));
  for (const [slot, files] of Object.entries(docs)) for (const file of files) form.append(slot, new Blob([file.buffer], { type: file.type }), file.name);
  return c.raw('POST', '/applications', { body: form, headers: ticket ? { 'x-submission-ticket': ticket } : {} });
}

/** Precheck + upload in one go. Returns the receipt (reference …). */
export async function submitApplication(c, kjseaIndex, mutate) {
  const data = application(kjseaIndex, mutate);
  const checked = await precheck(c, data);
  if (checked.status !== 200) throw new Error(`precheck failed: ${JSON.stringify(checked.body)}`);
  const sent = await upload(c, data, documents(), checked.body.ticket);
  if (sent.status !== 201) throw new Error(`upload failed: ${JSON.stringify(sent.body)}`);
  return sent.body;
}
