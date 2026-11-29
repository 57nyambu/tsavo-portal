import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ApplicationsModule } from './applications/applications.module.js';
import { ClientIpThrottlerGuard } from './common/client-ip.js';
import { CoreModule } from './core/core.module.js';
import { MetaController } from './meta/meta.controller.js';

@Module({
  imports: [
    CoreModule,
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 240 }] }),
    ApplicationsModule,
  ],
  controllers: [MetaController],
  providers: [{ provide: APP_GUARD, useClass: ClientIpThrottlerGuard }],
})
export class AppModule {}
