import { randomUUID } from 'node:crypto';
import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';

/** Each protected form has its own Turnstile action; a token issued for one cannot be used for another. */
export const TURNSTILE_ACTIONS = ['signup', 'login', 'forgot_password', 'ignite_application'] as const;
export type TurnstileAction = (typeof TURNSTILE_ACTIONS)[number];

interface SiteverifyResponse {
  success: boolean;
  'error-codes'?: string[];
  hostname?: string;
  action?: string;
  challenge_ts?: string;
}

export interface TurnstileResult {
  success: boolean;
  errorCodes: string[];
  bypassed?: boolean;
}

/** Server-side verification of Cloudflare Turnstile tokens. */
@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);

  constructor(private readonly config: AppConfig) {
    if (!this.enabled) {
      this.logger.warn('TURNSTILE_SECRET_KEY is not set: human verification is DISABLED (allowed outside production only).');
    }
  }

  get enabled(): boolean {
    return Boolean(this.config.turnstile.secretKey);
  }

  /** Throws 403 unless the token is a valid, unused Turnstile token for `action`. */
  async assertHuman(token: unknown, remoteIp: string, action: TurnstileAction): Promise<void> {
    const result = await this.verify(token, remoteIp, action);
    if (result.success) return;
    this.logger.warn(`Turnstile rejected a ${action} request from ${remoteIp}: ${result.errorCodes.join(', ')}`);
    throw new ForbiddenException({
      code: 'VERIFICATION_FAILED',
      message:
        result.errorCodes[0] === 'verification-unavailable'
          ? 'Human verification is temporarily unavailable. Please try again in a minute.'
          : 'We could not verify that you are human. Please complete the verification and try again.',
    });
  }

  async verify(token: unknown, remoteIp: string, action: TurnstileAction): Promise<TurnstileResult> {
    if (!this.enabled) return { success: true, errorCodes: [], bypassed: true };
    if (typeof token !== 'string' || token.length === 0 || token.length > 2048) {
      return { success: false, errorCodes: ['missing-input-response'] };
    }

    const body = new URLSearchParams({
      secret: this.config.turnstile.secretKey,
      response: token,
      idempotency_key: randomUUID(),
    });
    if (remoteIp && !isLoopback(remoteIp)) body.set('remoteip', remoteIp);

    try {
      const response = await fetch(this.config.turnstile.verifyUrl, { method: 'POST', body, signal: AbortSignal.timeout(10_000) });
      const result = (await response.json()) as SiteverifyResponse;

      if (!result.success) return { success: false, errorCodes: result['error-codes'] ?? ['unknown'] };

      const allowed = this.config.turnstile.allowedHostnames;
      if (allowed.length && result.hostname && !allowed.includes(result.hostname)) {
        this.logger.warn(`Turnstile token issued for unexpected hostname "${result.hostname}"`);
        return { success: false, errorCodes: ['hostname-mismatch'] };
      }
      if (result.action && result.action !== action) {
        return { success: false, errorCodes: ['action-mismatch'] };
      }
      return { success: true, errorCodes: [] };
    } catch (error) {
      this.logger.error(`Turnstile siteverify request failed: ${(error as Error).message}`);
      return { success: false, errorCodes: ['verification-unavailable'] };
    }
  }
}

function isLoopback(ip: string): boolean {
  return ip === '::1' || ip.startsWith('127.') || ip.startsWith('::ffff:127.');
}
