import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module.js';
import { ApplicationsModule } from './applications/applications.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ClientIpThrottlerGuard } from './common/client-ip.js';
import { AppConfig } from './config/app-config.js';
import { CoreModule } from './core/core.module.js';
import { MetaController } from './meta/meta.controller.js';

@Module({
  imports: [
    CoreModule,
    ThrottlerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({ throttlers: [{ name: 'default', ttl: 60_000, limit: 240 }], skipIf: () => config.rateLimitDisabled }),
    }),
    AuthModule,
    ApplicationsModule,
    AdminModule,
  ],
  controllers: [MetaController],
  providers: [{ provide: APP_GUARD, useClass: ClientIpThrottlerGuard }],
})
export class AppModule {}
