import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { StorageService } from '../core/storage.service.js';
import { ApplicationsController, MyApplicationsController } from './applications.controller.js';
import { ApplicationsRepository } from './applications.repository.js';
import { ApplicationsService } from './applications.service.js';
import { MAX_FILE_BYTES, MAX_FILE_COUNT } from './documents.js';
import { NotificationsService } from './notifications.service.js';
import { SubmissionTicketGuard } from './submission-ticket.guard.js';
import { SubmissionTicketsService } from './submission-tickets.service.js';

@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [StorageService],
      useFactory: (storage: StorageService) => ({
        // Streams uploads to STORAGE_DIR/tmp under random names; they are inspected,
        // renamed and moved into the application folder only after validation.
        dest: storage.tmpDir,
        limits: {
          fileSize: MAX_FILE_BYTES,
          files: MAX_FILE_COUNT,
          fields: 5,
          fieldSize: 512 * 1024,
          parts: MAX_FILE_COUNT + 5,
        },
      }),
    }),
  ],
  controllers: [ApplicationsController, MyApplicationsController],
  providers: [ApplicationsService, ApplicationsRepository, NotificationsService, SubmissionTicketsService, SubmissionTicketGuard],
})
export class ApplicationsModule {}
