import { and, asc, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import type { ApplicationData } from '../applications/application.schema.js';
import type { ApplicationSummary } from '../applications/summary.js';
import { COUNTY_CODES } from '../db/counties.js';
import type { Executor } from '../db/db.service.js';
import { applications } from '../db/schema.js';
import type { ListQuery } from './admin.schemas.js';
import type { ExportRow } from './csv.js';

export type ApplicationFilters = Pick<ListQuery, 'q' | 'status' | 'county' | 'level' | 'orphan' | 'priority'> & { intakeYear?: number };

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

export function buildFilters(filters: ApplicationFilters): SQL | undefined {
  const conditions: (SQL | undefined)[] = [];
  if (filters.intakeYear) conditions.push(eq(applications.intakeYear, filters.intakeYear));
  if (filters.status) conditions.push(eq(applications.status, filters.status));
  if (filters.county) conditions.push(eq(applications.countyId, COUNTY_CODES[filters.county]));
  if (filters.level) conditions.push(eq(applications.kjseaLevel, filters.level));
  if (filters.orphan) conditions.push(eq(applications.orphanStatus, filters.orphan));
  if (filters.priority) conditions.push(eq(applications.priorityCounty, filters.priority === 'true'));
  if (filters.q) {
    const term = `%${escapeLike(filters.q)}%`;
    conditions.push(
      or(
        ilike(applications.reference, term),
        ilike(applications.applicantName, term),
        ilike(applications.kjseaIndex, term),
        ilike(applications.contactEmail, term),
        ilike(applications.contactPhone, term),
        ilike(applications.seniorSchool, term),
      ),
    );
  }
  return conditions.some(Boolean) ? and(...conditions) : undefined;
}

export function buildOrder(sort: ListQuery['sort'], order: ListQuery['order']): SQL[] {
  const direction = order === 'asc' ? asc : desc;
  const nullsLast = (column: typeof applications.scoreTotal) => (order === 'asc' ? sql`${column} ASC NULLS LAST` : sql`${column} DESC NULLS LAST`);
  const primary =
    sort === 'name' ? direction(applications.applicantName)
    : sort === 'points' ? direction(applications.kjseaPoints)
    : sort === 'income' ? direction(applications.householdMonthlyIncome)
    : sort === 'score' ? nullsLast(applications.scoreTotal)
    : direction(applications.submittedAt);
  return [primary, desc(applications.submittedAt), asc(applications.reference)];
}

/** Every application matching the filters, newest first, in the shape the CSV builder needs. */
export async function fetchExportRows(executor: Executor, filters: ApplicationFilters): Promise<ExportRow[]> {
  const rows = await executor
    .select({
      reference: applications.reference,
      status: applications.status,
      submittedAt: applications.submittedAt,
      data: applications.data,
      summary: applications.summary,
      // Qualified by hand (see AdminService.listUsers): an unqualified `id` would bind to the subquery's own table.
      documentsCount: sql<number>`(select count(*)::int from application_documents d where d.application_id = "applications"."id")`,
      storagePath: applications.storagePath,
      applicantEmailStatus: applications.applicantEmailStatus,
      adminEmailStatus: applications.adminEmailStatus,
      scoreTotal: applications.scoreTotal,
    })
    .from(applications)
    .where(buildFilters(filters))
    .orderBy(desc(applications.submittedAt), asc(applications.reference));
  return rows.map((row) => ({ ...row, data: row.data as ApplicationData, summary: row.summary as ApplicationSummary }));
}
