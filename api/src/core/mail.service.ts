import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { AppConfig } from '../config/app-config.js';

export interface OutgoingEmail {
  to: string[];
  subject: string;
  html: string;
  text: string;
  /** Resend de-duplicates sends with the same key for 24h (safe retries). */
  idempotencyKey: string;
  replyTo?: string;
  tags?: { name: string; value: string }[];
}

export type MailStatus = 'SENT' | 'SKIPPED' | 'FAILED';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Thin wrapper around the Resend SDK with retries for transient failures. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly client: Resend | null;

  constructor(private readonly config: AppConfig) {
    this.client = config.mail.apiKey ? new Resend(config.mail.apiKey) : null;
    if (!this.client) this.logger.warn('RESEND_API_KEY is not set: emails will be logged instead of sent.');
  }

  async send(email: OutgoingEmail): Promise<MailStatus> {
    if (!this.client) {
      this.logger.log(`[mail disabled] to=${email.to.join(', ')} subject="${email.subject}"`);
      // Verification and reset links are only useful if a developer can read them.
      if (!this.config.isProduction) this.logger.log(`[mail body]\n${email.text}\n[/mail body]`);
      return 'SKIPPED';
    }

    let lastError = 'unknown error';
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const { data, error } = await this.client.emails.send(
          {
            from: this.config.mail.from,
            to: email.to,
            replyTo: email.replyTo ?? this.config.mail.replyTo,
            subject: email.subject,
            html: email.html,
            text: email.text,
            tags: email.tags,
          },
          { idempotencyKey: email.idempotencyKey },
        );
        if (!error) {
          this.logger.log(`Email sent (id ${data.id}): "${email.subject}"`);
          return 'SENT';
        }
        lastError = `${error.name}: ${error.message}`;
        const retryable = error.statusCode === null || error.statusCode === 429 || error.statusCode >= 500;
        if (!retryable) break;
      } catch (error) {
        lastError = (error as Error).message;
      }
      if (attempt < 3) await sleep(attempt * 2000);
    }

    this.logger.error(`Email failed: "${email.subject}" (${lastError})`);
    return 'FAILED';
  }
}
