import { z } from 'zod';
import { normalizeKenyanPhone } from '../applications/application.schema.js';

const email = z
  .string({ error: 'Email address is required' })
  .trim()
  .toLowerCase()
  .min(1, 'Email address is required')
  .max(254, 'Email address is too long')
  .pipe(z.email('Enter a valid email address'));

const password = z
  .string({ error: 'Password is required' })
  .min(8, 'Use at least 8 characters')
  .max(128, 'Use at most 128 characters')
  .refine((value) => value.trim().length > 0, 'Password cannot be only spaces');

const turnstileToken = z.string().max(4096).optional();

export const SignupSchema = z.object({
  name: z.string({ error: 'Your name is required' }).trim().min(2, 'Enter your full name').max(80, 'Name is too long'),
  email,
  phone: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || normalizeKenyanPhone(value) !== null, 'Enter a valid Kenyan phone number, e.g. 0712 345 678')
    .transform((value) => (value ? (normalizeKenyanPhone(value) as string) : undefined)),
  password,
  acceptTerms: z.literal(true, { error: 'Please accept the privacy notice to create an account' }),
  turnstileToken,
});

export const LoginSchema = z.object({
  email,
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(128),
  turnstileToken,
});

export const ForgotPasswordSchema = z.object({ email, turnstileToken });

export const ResetPasswordSchema = z.object({
  token: z.string({ error: 'The reset link is incomplete' }).min(20).max(100),
  password,
});

export const VerifyEmailSchema = z.object({ token: z.string().min(20).max(100) });
