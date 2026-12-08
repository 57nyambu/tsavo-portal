import { createHash, randomBytes } from 'node:crypto';

/** 256-bit URL-safe random token. Only its hash is ever stored. */
export const newToken = () => randomBytes(32).toString('base64url');

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
