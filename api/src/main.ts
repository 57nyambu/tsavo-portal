import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { resolveClientIp, type ClientRequest } from './common/client-ip.js';
import { SessionService } from './auth/session.service.js';
import { originCheck } from './common/origin-check.js';
import { AppConfig } from './config/app-config.js';
import { loadEnvFile } from './config/load-env.js';

async function bootstrap(): Promise<void> {
  // Files and folders created by the API are not readable by other users on the server.
  process.umask(0o027);
  const envFile = loadEnvFile();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(AppConfig);
  const logger = new Logger('Bootstrap');

  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use((req: ClientRequest, _res: Response, next: NextFunction) => {
    req.clientIp = resolveClientIp(req, config.trustCfConnectingIp);
    next();
  });
  app.useBodyParser('json', { limit: '300kb' });
  if (config.corsOrigins.length) {
    app.enableCors({
      origin: config.corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT'],
      allowedHeaders: ['Content-Type', 'X-Submission-Ticket'],
      maxAge: 600,
    });
  }
  app.use(originCheck([...(config.portalUrl ? [config.portalUrl] : []), ...config.corsOrigins]));

  // Attach the signed-in user (if the session cookie is valid) to every request.
  const sessions = app.get(SessionService);
  app.use(async (req: ClientRequest, _res: Response, next: NextFunction) => {
    try {
      const session = await sessions.resolve(req);
      if (session) {
        req.user = session.user;
        req.sessionId = session.sessionId;
      }
      next();
    } catch (error) {
      next(error);
    }
  });
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();

  await app.listen(config.port, config.host);
  if (envFile) logger.log(`Environment loaded from ${envFile}`);
  logger.log(`Storage directory: ${config.storageDir}`);
  logger.log(`Ignite portal API (${config.env}) listening on http://${config.host}:${config.port}/api`);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
