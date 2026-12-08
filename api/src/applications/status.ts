import type { APPLICATION_STATUSES } from '../db/schema.js';

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  SUBMITTED: 'Received',
  UNDER_REVIEW: 'Under review',
  SHORTLISTED: 'Shortlisted',
  INTERVIEW_SCHEDULED: 'Interview scheduled',
  AWARDED: 'Scholarship awarded',
  NOT_SELECTED: 'Not selected',
};

/** Plain-language explanation shown to the family (and used in the status e-mail). */
export const STATUS_EXPLANATIONS: Record<ApplicationStatus, string> = {
  SUBMITTED: 'We have received the application. The vetting committee will start reviewing it soon.',
  UNDER_REVIEW: 'The vetting committee is reviewing the application and verifying the information and documents.',
  SHORTLISTED: 'The application has been shortlisted. We will contact you with the interview details.',
  INTERVIEW_SCHEDULED: 'An interview has been scheduled. Attend with a parent or guardian and the original of every document you uploaded.',
  AWARDED: 'Congratulations! The applicant has been awarded the Ignite Scholarship.',
  NOT_SELECTED: 'After careful review, the applicant was not selected for this intake. Thank you for applying.',
};
