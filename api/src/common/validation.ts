import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export interface ValidationIssue {
  path: string;
  message: string;
}

export function validationError(issues: ValidationIssue[], message = 'Some answers need your attention.'): BadRequestException {
  return new BadRequestException({ code: 'VALIDATION_FAILED', message, issues });
}

export function toValidationIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({ path: issue.path.map(String).join('.'), message: issue.message }));
}

/** Validates a request body against a zod schema; throws a 400 with field-level issues. */
export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body ?? {});
  if (!result.success) throw validationError(toValidationIssues(result.error));
  return result.data;
}
