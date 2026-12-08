import { z } from 'zod';
import { COUNTIES } from '../applications/application.schema.js';
import { APPLICATION_STATUSES, ORPHAN_STATUSES } from '../db/schema.js';

const empty = (value: unknown) => (value === '' ? undefined : value);

export const ListQuerySchema = z.object({
  q: z.preprocess(empty, z.string().trim().max(100).optional()),
  status: z.preprocess(empty, z.enum(APPLICATION_STATUSES).optional()),
  county: z.preprocess(empty, z.enum(COUNTIES).optional()),
  level: z.preprocess(empty, z.enum(['EE1', 'EE2']).optional()),
  orphan: z.preprocess(empty, z.enum(ORPHAN_STATUSES).optional()),
  priority: z.preprocess(empty, z.enum(['true', 'false']).optional()),
  sort: z.preprocess(empty, z.enum(['submittedAt', 'name', 'score', 'points', 'income']).default('submittedAt')),
  order: z.preprocess(empty, z.enum(['asc', 'desc']).default('desc')),
  page: z.preprocess(empty, z.coerce.number().int().min(1).max(10_000).default(1)),
  pageSize: z.preprocess(empty, z.coerce.number().int().min(5).max(100).default(25)),
});
export type ListQuery = z.output<typeof ListQuerySchema>;

export const UsersQuerySchema = z.object({
  q: z.preprocess(empty, z.string().trim().max(100).optional()),
  page: z.preprocess(empty, z.coerce.number().int().min(1).max(10_000).default(1)),
  pageSize: z.preprocess(empty, z.coerce.number().int().min(5).max(100).default(25)),
});

export const StatusBodySchema = z.object({
  status: z.enum(APPLICATION_STATUSES, { error: 'Choose a status' }),
  message: z.preprocess(empty, z.string().trim().max(1000, 'Keep the message under 1,000 characters').optional()),
  notify: z.boolean().default(false),
});

export const NoteBodySchema = z.object({
  body: z.string({ error: 'Write a note' }).trim().min(1, 'Write a note').max(2000, 'Keep the note under 2,000 characters'),
});

const score = (label: string) => z.number({ error: `${label} score is required` }).int(`${label} score must be a whole number`).min(0, `${label} score must be 0–100`).max(100, `${label} score must be 0–100`);

export const ScoreBodySchema = z.object({
  academic: score('Academic merit'),
  need: score('Financial need'),
  endorsement: score('Endorsements'),
});

/** The vetting rubric from the programme specification. */
export const SCORE_WEIGHTS = { academic: 0.4, need: 0.45, endorsement: 0.15 } as const;
export const weightedScore = (s: { academic: number; need: number; endorsement: number }) =>
  Math.round((s.academic * SCORE_WEIGHTS.academic + s.need * SCORE_WEIGHTS.need + s.endorsement * SCORE_WEIGHTS.endorsement) * 100) / 100;
