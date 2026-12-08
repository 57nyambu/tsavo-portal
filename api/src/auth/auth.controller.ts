import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { ClientRequest } from '../common/client-ip.js';
import { RequireUserGuard } from './auth.guards.js';
import { AuthService, type RequestContext } from './auth.service.js';
import { SessionService } from './session.service.js';

const HOUR = 60 * 60 * 1000;
const TEN_MINUTES = 10 * 60 * 1000;

const context = (req: ClientRequest): RequestContext => ({ ip: req.clientIp ?? '', userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300) });

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Post('signup')
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  signup(@Body() body: unknown, @Req() req: ClientRequest, @Res({ passthrough: true }) res: Response) {
    return this.auth.signup(body, context(req), res);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: TEN_MINUTES } })
  login(@Body() body: unknown, @Req() req: ClientRequest, @Res({ passthrough: true }) res: Response) {
    return this.auth.login(body, context(req), res);
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: ClientRequest, @Res({ passthrough: true }) res: Response) {
    await this.sessions.destroy(req, res);
    return { ok: true };
  }

  /** 200 with `user: null` when signed out, so the web app can ask without triggering a 401. */
  @Get('me')
  me(@Req() req: ClientRequest) {
    return { user: req.user ?? null };
  }

  @Post('forgot-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: HOUR } })
  forgotPassword(@Body() body: unknown, @Req() req: ClientRequest) {
    return this.auth.forgotPassword(body, context(req));
  }

  @Post('reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  resetPassword(@Body() body: unknown, @Req() req: ClientRequest) {
    return this.auth.resetPassword(body, context(req));
  }

  @Post('verify-email')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: HOUR } })
  verifyEmail(@Body() body: unknown) {
    return this.auth.verifyEmail(body);
  }

  @Post('resend-verification')
  @HttpCode(200)
  @UseGuards(RequireUserGuard)
  @Throttle({ default: { limit: 3, ttl: HOUR } })
  resendVerification(@Req() req: ClientRequest) {
    return this.auth.resendVerification(req.user!.id);
  }
}
