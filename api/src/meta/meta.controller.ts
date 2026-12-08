import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AppConfig, isAcceptingApplications } from '../config/app-config.js';
import { DbService } from '../db/db.service.js';
import { TURNSTILE_ACTIONS } from '../core/turnstile.service.js';

@Controller()
export class MetaController {
  constructor(
    private readonly config: AppConfig,
    private readonly database: DbService,
  ) {}

  @Get('health')
  @SkipThrottle()
  async health() {
    return { status: 'ok', database: (await this.database.ping()) ? 'ok' : 'error', time: new Date().toISOString() };
  }

  /** Public runtime settings for the web app (no secrets). */
  @Get('meta')
  meta() {
    return {
      intakeYear: this.config.intakeYear,
      applicationsOpen: isAcceptingApplications(this.config),
      deadline: this.config.deadline?.toISOString() ?? null,
      priorityCounty: this.config.priorityCounty,
      turnstile: { siteKey: this.config.turnstile.siteKey || null, actions: TURNSTILE_ACTIONS },
      foundation: this.config.foundation,
      maxSubmissionMb: Math.round(this.config.maxSubmissionBytes / 1024 / 1024),
    };
  }
}
