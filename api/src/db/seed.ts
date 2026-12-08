/**
 * Seeds the database. Safe to run repeatedly.
 *
 *   npm run db:seed                       reference data + the administrator account
 *   SEED_DEMO=true npm run db:seed        …plus demo families and applications (development only)
 *
 * Environment (all optional):
 *   SEED_ADMIN_EMAIL     default: FOUNDATION_EMAIL
 *   SEED_ADMIN_NAME      default: TSAVO Foundation Admin
 *   SEED_ADMIN_PASSWORD  default: generated and printed once, only when the account is created
 *   SEED_DEMO_PASSWORD   default: Demo@12345 (demo accounts)
 */
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { insertApplication } from '../applications/applications.repository.js';
import type { ApplicationRecord, StoredDocument } from '../applications/application-record.js';
import { weightedScore } from '../admin/admin.schemas.js';
import { PasswordService } from '../auth/password.service.js';
import { loadConfig, type AppConfig } from '../config/app-config.js';
import { loadEnvFile } from '../config/load-env.js';
import { DIR_MODE, FILE_MODE, StorageService } from '../core/storage.service.js';
import { summarize } from '../applications/summary.js';
import { ensureAdmin } from './admin-user.js';
import { COUNTY_CODES } from './counties.js';
import { buildDemoApplication, DEMO_PROFILES, type DemoProfile } from './demo-data.js';
import { placeholderPdf, placeholderPng } from './demo-files.js';
import { createPool, runMigrations, type Database } from './db.service.js';
import { allocateReference } from './references.js';
import * as schema from './schema.js';
import { applicationStatusHistory, applications, applicationNotes, counties, users } from './schema.js';

const DEMO_OWNERS = {
  parent: { name: 'Mary Mwakio', email: 'demo.parent@example.com' },
  guardian: { name: 'Rehema Mutua', email: 'demo.guardian@example.com' },
} as const;

async function seedCounties(db: Database): Promise<void> {
  await db
    .insert(counties)
    .values(Object.entries(COUNTY_CODES).map(([name, id]) => ({ id, name })))
    .onConflictDoUpdate({ target: counties.id, set: { name: sql`excluded.name` } });
  console.log(`✔ ${Object.keys(COUNTY_CODES).length} counties`);
}

async function seedAdmin(db: Database, config: AppConfig): Promise<string> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim() || config.foundation.email;
  const result = await ensureAdmin(db, { email, name: process.env.SEED_ADMIN_NAME?.trim() || 'TSAVO Foundation Admin', password: process.env.SEED_ADMIN_PASSWORD || undefined });
  console.log(`✔ administrator ${result.email} (${result.created ? 'created' : result.promoted ? 'promoted' : 'already exists'})`);
  if (result.disabled) console.log('  ! this account is disabled; the seed does not re-enable accounts. Use `npm run admin:create` to do that.');
  if (result.generatedPassword) {
    console.log('\n  ┌───────────────────────────────────────────────────────────┐');
    console.log(`  │  Admin password (shown once, change it after logging in)   │`);
    console.log(`  │  ${result.generatedPassword.padEnd(57)} │`);
    console.log('  └───────────────────────────────────────────────────────────┘\n');
  }
  const [admin] = await db.select({ id: users.id }).from(users).where(eq(users.email, result.email)).limit(1);
  return admin.id;
}

async function seedDemo(db: Database, config: AppConfig, adminId: string): Promise<void> {
  if (config.isProduction && process.env.SEED_DEMO_FORCE !== 'true') {
    throw new Error('Refusing to seed demo data with NODE_ENV=production (set SEED_DEMO_FORCE=true to override).');
  }
  const passwords = new PasswordService();
  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'Demo@12345';
  const storage = new StorageService(config);

  const owners = new Map<string, string>();
  for (const [key, owner] of Object.entries(DEMO_OWNERS)) {
    await db
      .insert(users)
      .values({ email: owner.email, name: owner.name, passwordHash: await passwords.hash(demoPassword), emailVerifiedAt: new Date() })
      .onConflictDoNothing({ target: users.email });
    const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, owner.email)).limit(1);
    owners.set(key, row.id);
  }

  let created = 0;
  for (const profile of DEMO_PROFILES) {
    created += (await seedDemoApplication(db, config, storage, profile, owners.get(profile.owner) as string, adminId)) ? 1 : 0;
  }
  console.log(`✔ demo data: ${created} new application(s), ${DEMO_PROFILES.length - created} already present`);
  console.log(`  Demo logins (password ${demoPassword}): ${Object.values(DEMO_OWNERS).map((o) => o.email).join(', ')}`);
}

async function seedDemoApplication(db: Database, config: AppConfig, storage: StorageService, profile: DemoProfile, ownerId: string, adminId: string): Promise<boolean> {
  const owner = DEMO_OWNERS[profile.owner];
  const year = config.intakeYear;
  const data = buildDemoApplication(profile, owner, year);

  const [existing] = await db
    .select({ id: applications.id })
    .from(applications)
    .where(sql`${applications.intakeYear} = ${year} and ${applications.kjseaIndex} = ${data.kjsea.indexNumber}`)
    .limit(1);
  if (existing) return false;

  const day = 86_400_000;
  const submittedAt = new Date(Date.now() - profile.daysAgo * day);

  await db.transaction(async (tx) => {
    const reference = await allocateReference(tx, config.referencePrefix, year);
    const dir = storage.applicationDir(year, reference);
    const documentsDir = path.join(dir, 'documents');
    mkdirSync(documentsDir, { recursive: true, mode: DIR_MODE });

    const files: { slot: string; label: string; stem: string; ext: string; mime: string; bytes: Buffer }[] = [
      { slot: 'passportPhoto', label: 'Applicant passport photo', stem: 'passport-photo', ext: 'png', mime: 'image/png', bytes: placeholderPng(240, 300, [60 + profile.n * 18, 110, 170]) },
      { slot: 'homesteadPhoto', label: 'Homestead family photo', stem: 'homestead-photo', ext: 'png', mime: 'image/png', bytes: placeholderPng(480, 320, [90, 140 + profile.n * 8, 90]) },
      { slot: 'kjseaResultSlip', label: 'KJSEA result slip', stem: 'kjsea-result-slip', ext: 'pdf', mime: 'application/pdf', bytes: placeholderPdf('DEMO KJSEA RESULT SLIP', `${data.kjsea.indexNumber} - ${data.kjsea.performanceLevel} - generated by the database seed`) },
      { slot: 'admissionLetter', label: 'Admission letter & 2026 fee structure', stem: 'admission-letter-fees', ext: 'pdf', mime: 'application/pdf', bytes: placeholderPdf('DEMO ADMISSION LETTER', `${data.seniorSchool.name} - generated by the database seed`) },
    ];
    const documents: StoredDocument[] = files.map((file) => {
      const fileName = `${reference}_${file.stem}.${file.ext}`;
      const target = path.join(documentsDir, fileName);
      writeFileSync(target, file.bytes, { mode: FILE_MODE });
      chmodSync(target, FILE_MODE);
      return { slot: file.slot as StoredDocument['slot'], label: file.label, fileName, path: storage.toRelative(target), originalName: `${file.stem}.${file.ext}`, mimeType: file.mime, size: file.bytes.length, sha256: createHash('sha256').update(file.bytes).digest('hex') };
    });

    const record: ApplicationRecord = {
      reference, intakeYear: year, status: 'SUBMITTED', submittedAt: submittedAt.toISOString(),
      summary: summarize(data, year, config.priorityCounty), data, documents, storagePath: storage.toRelative(dir),
      audit: { payloadSha256: createHash('sha256').update(JSON.stringify(data)).digest('hex'), ipAddress: '127.0.0.1', userAgent: 'seed' },
    };
    writeFileSync(path.join(dir, 'application.json'), `${JSON.stringify({ ...record, userId: ownerId, demo: true }, null, 2)}\n`, { mode: FILE_MODE });

    const applicationId = await insertApplication(tx, record, ownerId);
    await tx.update(applications).set({ applicantEmailStatus: 'SKIPPED', adminEmailStatus: 'SKIPPED' }).where(eq(applications.id, applicationId));

    // Walk the application through its demo status path, a couple of days apart.
    let previous: (typeof profile.path)[number]['status'] = 'SUBMITTED';
    let at = submittedAt.getTime();
    for (const step of profile.path) {
      at = Math.min(Date.now() - 60_000, at + 2 * day);
      await tx.insert(applicationStatusHistory).values({ applicationId, fromStatus: previous, toStatus: step.status, message: step.message ?? null, notified: Boolean(step.message), changedBy: adminId, createdAt: new Date(at) });
      previous = step.status;
    }
    if (profile.path.length) await tx.update(applications).set({ status: previous, updatedAt: new Date(at) }).where(eq(applications.id, applicationId));

    if (profile.scores) {
      const [academic, need, endorsement] = profile.scores;
      await tx.update(applications).set({ scoreAcademic: academic, scoreNeed: need, scoreEndorsement: endorsement, scoreTotal: weightedScore({ academic, need, endorsement }), scoredBy: adminId, scoredAt: new Date(at) }).where(eq(applications.id, applicationId));
    }
    if (profile.note) await tx.insert(applicationNotes).values({ applicationId, authorId: adminId, body: profile.note, createdAt: new Date(at) });
  });
  return true;
}

loadEnvFile();
const config = loadConfig();
const pool = createPool(config);
try {
  const db = drizzle(pool, { schema });
  await runMigrations(db);
  console.log('✔ migrations');
  await seedCounties(db);
  const adminId = await seedAdmin(db, config);
  if (process.env.SEED_DEMO === 'true') await seedDemo(db, config, adminId);
  else console.log('• demo data skipped (set SEED_DEMO=true to add it)');
} finally {
  await pool.end();
}
