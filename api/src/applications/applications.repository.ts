import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../core/database.service.js';
import type { MailStatus } from '../core/mail.service.js';
import type { ApplicationRecord } from './application-record.js';

@Injectable()
export class ApplicationsRepository {
  constructor(private readonly database: DatabaseService) {}

  findReferenceByKjsea(intakeYear: number, kjseaIndex: string): string | null {
    const row = this.database.db
      .prepare('SELECT reference FROM applications WHERE intake_year = ? AND kjsea_index = ?')
      .get(intakeYear, kjseaIndex) as { reference: string } | undefined;
    return row?.reference ?? null;
  }

  insert(record: ApplicationRecord): void {
    const { data, summary } = record;
    this.database.db
      .prepare(
        `INSERT INTO applications (
           reference, intake_year, status, applicant_name, gender, date_of_birth, county, sub_county,
           kjsea_index, kjsea_level, kjsea_points, senior_school, annual_fees,
           contact_name, contact_phone, contact_email, orphan_status, household_monthly_income, priority_county,
           data_json, summary_json, documents_json, storage_path, payload_sha256, ip_address, user_agent,
           submitted_at, updated_at
         ) VALUES (
           @reference, @intakeYear, @status, @applicantName, @gender, @dateOfBirth, @county, @subCounty,
           @kjseaIndex, @kjseaLevel, @kjseaPoints, @seniorSchool, @annualFees,
           @contactName, @contactPhone, @contactEmail, @orphanStatus, @householdMonthlyIncome, @priorityCounty,
           @dataJson, @summaryJson, @documentsJson, @storagePath, @payloadSha256, @ipAddress, @userAgent,
           @submittedAt, @submittedAt
         )`,
      )
      .run({
        reference: record.reference,
        intakeYear: record.intakeYear,
        status: record.status,
        applicantName: summary.applicantName,
        gender: data.applicant.gender,
        dateOfBirth: data.applicant.dateOfBirth,
        county: data.applicant.residence.county,
        subCounty: data.applicant.residence.subCounty,
        kjseaIndex: data.kjsea.indexNumber,
        kjseaLevel: data.kjsea.performanceLevel,
        kjseaPoints: data.kjsea.points,
        seniorSchool: data.seniorSchool.name,
        annualFees: data.seniorSchool.annualFees,
        contactName: data.contact.name,
        contactPhone: data.contact.phone,
        contactEmail: data.contact.email,
        orphanStatus: summary.orphanStatus,
        householdMonthlyIncome: summary.householdMonthlyIncome,
        priorityCounty: summary.priorityCounty ? 1 : 0,
        dataJson: JSON.stringify(data),
        summaryJson: JSON.stringify(summary),
        documentsJson: JSON.stringify(record.documents),
        storagePath: record.storagePath,
        payloadSha256: record.audit.payloadSha256,
        ipAddress: record.audit.ipAddress,
        userAgent: record.audit.userAgent,
        submittedAt: record.submittedAt,
      });
  }

  updateEmailStatus(reference: string, recipient: 'applicant' | 'admin', status: MailStatus): void {
    const column = recipient === 'applicant' ? 'applicant_email_status' : 'admin_email_status';
    this.database.db
      .prepare(`UPDATE applications SET ${column} = ?, updated_at = ? WHERE reference = ?`)
      .run(status, new Date().toISOString(), reference);
  }
}
