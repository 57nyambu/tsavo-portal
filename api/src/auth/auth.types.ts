import type { USER_ROLES } from '../db/schema.js';

export type UserRole = (typeof USER_ROLES)[number];

/** The signed-in user as attached to the request (never includes the password hash). */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: UserRole;
  emailVerified: boolean;
  createdAt: string;
}
