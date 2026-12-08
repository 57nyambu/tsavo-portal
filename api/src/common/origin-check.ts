import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * CSRF defence in depth (the session cookie is already SameSite=Lax): browsers attach an Origin header
 * to cross-site POSTs, so a state-changing request whose Origin is not this site is refused.
 * Requests without an Origin header (curl, server-to-server) are not browser-driven and pass.
 */
export function originCheck(allowedOrigins: string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const origin = req.headers.origin;
    if (!origin) return next();

    const forwarded = req.headers['x-forwarded-host'];
    const host = String(Array.isArray(forwarded) ? forwarded[0] : (forwarded ?? req.headers.host ?? '')).split(',')[0].trim();
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      /* malformed Origin → refused below */
    }
    if (allowed.has(origin) || (originHost && originHost === host)) return next();
    res.status(403).json({ code: 'BAD_ORIGIN', message: 'This request did not come from the portal.' });
  };
}
