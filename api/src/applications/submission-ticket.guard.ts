import { CanActivate, ExecutionContext, ForbiddenException, Injectable, PayloadTooLargeException } from '@nestjs/common';
import type { ClientRequest } from '../common/client-ip.js';
import { AppConfig } from '../config/app-config.js';
import { SubmissionTicketsService } from './submission-tickets.service.js';

/** Runs before the upload interceptor (and after the sign-in check), so unverified requests are rejected before any file is written. */
@Injectable()
export class SubmissionTicketGuard implements CanActivate {
  constructor(
    private readonly tickets: SubmissionTicketsService,
    private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<ClientRequest>();

    const length = Number(req.headers['content-length'] ?? 0);
    if (length > this.config.maxSubmissionBytes) {
      throw new PayloadTooLargeException({
        code: 'SUBMISSION_TOO_LARGE',
        message: `The documents are too large in total (limit ${Math.round(this.config.maxSubmissionBytes / 1024 / 1024)} MB).`,
      });
    }

    const header = req.headers['x-submission-ticket'];
    if (typeof header !== 'string' || !header) {
      throw new ForbiddenException({ code: 'TICKET_REQUIRED', message: 'Please verify the application before uploading documents.' });
    }

    const ticket = await this.tickets.findValid(header, req.user!.id);
    if (!ticket) {
      throw new ForbiddenException({ code: 'TICKET_INVALID', message: 'Your verification has expired. Please submit the application again.' });
    }

    req.submissionTicket = ticket;
    return true;
  }
}
