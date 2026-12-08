import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import type { ClientRequest } from '../common/client-ip.js';

@Injectable()
export class RequireUserGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<ClientRequest>();
    if (!req.user) throw new UnauthorizedException({ code: 'AUTH_REQUIRED', message: 'Please log in to continue.' });
    return true;
  }
}

@Injectable()
export class RequireAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<ClientRequest>();
    if (!req.user) throw new UnauthorizedException({ code: 'AUTH_REQUIRED', message: 'Please log in to continue.' });
    if (req.user.role !== 'ADMIN') throw new ForbiddenException({ code: 'ADMIN_ONLY', message: 'You do not have access to this page.' });
    return true;
  }
}
