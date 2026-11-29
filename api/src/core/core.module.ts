import { Global, Module } from '@nestjs/common';
import { AppConfig, loadConfig } from '../config/app-config.js';
import { DatabaseService } from './database.service.js';
import { MailService } from './mail.service.js';
import { StorageService } from './storage.service.js';
import { TurnstileService } from './turnstile.service.js';

@Global()
@Module({
  providers: [
    { provide: AppConfig, useFactory: () => loadConfig() },
    StorageService,
    DatabaseService,
    TurnstileService,
    MailService,
  ],
  exports: [AppConfig, StorageService, DatabaseService, TurnstileService, MailService],
})
export class CoreModule {}
