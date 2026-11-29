import type { RegisterOptions } from 'react-hook-form';
import { APPLICANT_AGE } from './constants';

// Client-side checks mirror the API's schema so most problems are caught on the phone.

type Rules = RegisterOptions;

const required = (label: string) => `${label} is required`;
const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
export const compact = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : '');
const digits = (value: unknown) => (typeof value === 'string' ? value.replace(/[,\s]/g, '') : '');

export function normalizeKenyanPhone(raw: string, mobileOnly = false): string | null {
  const match = /^(?:\+?254|0)(\d{9})$/.exec(raw.replace(/[\s().-]/g, ''));
  if (!match) return null;
  if (mobileOnly && !/^[17]/.test(match[1])) return null;
  return `+254${match[1]}`;
}

const ID_PATTERN = /^[A-Z0-9]{5,12}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function ageOn(dob: string, onDate: string): number {
  const [by, bm, bd] = dob.split('-').map(Number);
  const [y, m, d] = onDate.split('-').map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

export function nameIncludes(typed: string, name: string): boolean {
  const words = new Set(typed.toUpperCase().split(/[^A-Z']+/).filter(Boolean));
  return name
    .toUpperCase()
    .split(/[^A-Z']+/)
    .filter(Boolean)
    .every((word) => words.has(word));
}

export const rules = {
  text: (label: string, max = 80): Rules => ({
    validate: (value) => clean(value).length > 0 || required(label),
    maxLength: { value: max, message: `${label} must be at most ${max} characters` },
  }),

  optional: (label: string, max = 80): Rules => ({
    maxLength: { value: max, message: `${label} must be at most ${max} characters` },
  }),

  longText: (label: string, min: number, max: number): Rules => ({
    validate: (value) => {
      const length = clean(value).length;
      if (length === 0) return required(label);
      if (length < min) return `Write at least ${min} characters (${length} so far)`;
      if (length > max) return `Keep it within ${max.toLocaleString('en-KE')} characters`;
      return true;
    },
  }),

  choice: (message: string): Rules => ({ validate: (value) => Boolean(value) || message }),

  oneOf: (allowed: string[], message: string): Rules => ({
    validate: (value) => allowed.includes(String(value ?? '')) || message,
  }),

  phone: (label: string, { optional = false, mobile = false } = {}): Rules => ({
    validate: (value) => {
      const text = clean(value);
      if (!text) return optional || required(label);
      return normalizeKenyanPhone(text, mobile) !== null || `Enter a valid Kenyan ${mobile ? 'mobile' : 'phone'} number, e.g. 0712 345 678`;
    },
  }),

  nationalId: (label = 'ID number', { optional = false } = {}): Rules => ({
    validate: (value) => {
      const text = compact(value);
      if (!text) return optional || required(label);
      return ID_PATTERN.test(text) || 'Enter a valid national ID or passport number (5–12 letters or digits)';
    },
  }),

  email: (label = 'Email address', { optional = false } = {}): Rules => ({
    validate: (value) => {
      const text = clean(value);
      if (!text) return optional || required(label);
      return EMAIL_PATTERN.test(text) || 'Enter a valid email address, e.g. name@example.com';
    },
  }),

  whole: (label: string, { min = 0, max = 100_000_000, optional = false, zeroHint = false } = {}): Rules => ({
    validate: (value) => {
      const text = digits(value);
      if (!text) return optional || (zeroHint ? `${label} is required (enter 0 if none)` : required(label));
      if (!/^\d+$/.test(text)) return `${label} must be a whole number`;
      const number = Number(text);
      if (number < min) return `${label} must be at least ${min.toLocaleString('en-KE')}`;
      if (number > max) return `${label} looks too large`;
      return true;
    },
  }),

  decimal: (label: string, { min = 0, max = 100_000, positive = false } = {}): Rules => ({
    validate: (value) => {
      const text = digits(value);
      if (!text) return required(label);
      if (!/^\d+(\.\d+)?$/.test(text)) return `${label} must be a number`;
      const number = Number(text);
      if (positive && number <= 0) return `${label} must be more than 0`;
      if (number < min || number > max) return `${label} looks wrong`;
      return true;
    },
  }),

  kjseaIndex: (): Rules => ({
    validate: (value) => {
      const text = compact(value);
      if (!text) return required('KJSEA index number');
      return /^[A-Z0-9/-]{5,20}$/.test(text) || 'Enter the index number exactly as it appears on the result slip';
    },
  }),

  dateOfBirth: (intakeYear: number): Rules => ({
    validate: (value) => {
      const text = clean(value);
      if (!text) return required('Date of birth');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return 'Enter a valid date of birth';
      const age = ageOn(text, `${intakeYear}-01-01`);
      return (age >= APPLICANT_AGE.min && age <= APPLICANT_AGE.max) || `Applicants must be ${APPLICANT_AGE.min}–${APPLICANT_AGE.max} years old on 1 January ${intakeYear}`;
    },
  }),

  mustAccept: (message: string): Rules => ({ validate: (value) => value === true || message }),
};

export const toNumber = (value: string) => Number(digits(value));
