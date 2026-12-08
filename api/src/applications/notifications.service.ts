import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';
import { MailService } from '../core/mail.service.js';
import type { ApplicationRecord } from './application-record.js';
import { ApplicationsRepository } from './applications.repository.js';
import { adminNotificationEmail, applicantConfirmationEmail } from './notification-emails.js';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly mail: MailService,
    private readonly config: AppConfig,
    private readonly repository: ApplicationsRepository,
  ) {}

  /** Sends the family's confirmation and the foundation's notification. Never throws. */
  async applicationSubmitted(record: ApplicationRecord): Promise<void> {
    const tags = [{ name: 'category', value: 'ignite_application' }];
    const applicant = applicantConfirmationEmail(record, this.config);
    const admin = adminNotificationEmail(record, this.config);

    const [applicantResult, adminResult] = await Promise.allSettled([
      this.mail.send({ ...applicant, to: [record.data.contact.email], idempotencyKey: `${record.reference}/applicant`, tags }),
      this.mail.send({
        ...admin,
        to: this.config.mail.adminRecipients,
        replyTo: record.data.contact.email,
        idempotencyKey: `${record.reference}/admin`,
        tags,
      }),
    ]);

    for (const [recipient, result] of [
      ['applicant', applicantResult],
      ['admin', adminResult],
    ] as const) {
      const status = result.status === 'fulfilled' ? result.value : 'FAILED';
      if (result.status === 'rejected') this.logger.error(`Notification (${recipient}) for ${record.reference} failed: ${String(result.reason)}`);
      try {
        await this.repository.updateEmailStatus(record.reference, recipient, status);
      } catch (error) {
        this.logger.error(`Could not record email status for ${record.reference}: ${(error as Error).message}`);
      }
    }
  }
}
