import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AppConfig, isAcceptingApplications } from '../config/app-config.js';
import { DatabaseService } from '../core/database.service.js';
import { TURNSTILE_ACTION } from '../core/turnstile.service.js';

@Controller()
export class MetaController {
  constructor(
    private readonly config: AppConfig,
    private readonly database: DatabaseService,
  ) {}

  @Get('health')
  @SkipThrottle()
  health() {
    return { status: 'ok', database: this.database.ping() ? 'ok' : 'error', time: new Date().toISOString() };
  }

  /** Public runtime settings for the web app (no secrets). */
  @Get('meta')
  meta() {
    return {
      intakeYear: this.config.intakeYear,
      applicationsOpen: isAcceptingApplications(this.config),
      deadline: this.config.deadline?.toISOString() ?? null,
      priorityCounty: this.config.priorityCounty,
      turnstile: { siteKey: this.config.turnstile.siteKey || null, action: TURNSTILE_ACTION },
      foundation: this.config.foundation,
      maxSubmissionMb: Math.round(this.config.maxSubmissionBytes / 1024 / 1024),
    };
  }
}
