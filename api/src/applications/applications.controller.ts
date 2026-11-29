import { Body, Controller, HttpCode, Post, Req, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { ClientRequest } from '../common/client-ip.js';
import type { UploadedPart } from './application-record.js';
import { ApplicationsService } from './applications.service.js';
import { DOCUMENT_SLOTS } from './documents.js';
import { SubmissionTicketGuard } from './submission-ticket.guard.js';

const TEN_MINUTES = 10 * 60 * 1000;

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  /** JSON: { turnstileToken, data, documents } → { ticket, expiresAt } */
  @Post('precheck')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: TEN_MINUTES } })
  precheck(@Body() body: unknown, @Req() req: ClientRequest) {
    return this.applications.precheck(body, req.clientIp ?? '');
  }

  /** multipart/form-data: `data` (JSON string) + one field per document slot. Header: X-Submission-Ticket. */
  @Post()
  @Throttle({ default: { limit: 20, ttl: TEN_MINUTES } })
  @UseGuards(SubmissionTicketGuard)
  @UseInterceptors(FileFieldsInterceptor(DOCUMENT_SLOTS.map((slot) => ({ name: slot.key, maxCount: slot.maxFiles }))))
  submit(
    @UploadedFiles() files: Record<string, UploadedPart[]> | undefined,
    @Body() body: Record<string, unknown> | undefined,
    @Req() req: ClientRequest,
  ) {
    return this.applications.submit({
      rawData: body?.data,
      files,
      ticket: req.submissionTicket!,
      ip: req.clientIp ?? '',
      userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300),
    });
  }
}
