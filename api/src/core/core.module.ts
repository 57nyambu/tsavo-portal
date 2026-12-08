import { Global, Module } from '@nestjs/common';
import { AppConfig, loadConfig } from '../config/app-config.js';
import { AuditService } from '../db/audit.service.js';
import { DbService } from '../db/db.service.js';
import { MailService } from './mail.service.js';
import { StorageService } from './storage.service.js';
import { TurnstileService } from './turnstile.service.js';

@Global()
@Module({
  providers: [{ provide: AppConfig, useFactory: () => loadConfig() }, StorageService, DbService, AuditService, TurnstileService, MailService],
  exports: [AppConfig, StorageService, DbService, AuditService, TurnstileService, MailService],
})
export class CoreModule {}
