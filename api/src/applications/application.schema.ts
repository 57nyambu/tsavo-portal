import { z } from 'zod';

/*
 * Server-side (authoritative) validation for the Ignite Scholarship application.
 * Mirrors every section of the official "2026 Senior School Scholarship Application Form".
 * The web client runs equivalent checks per step; this schema is the final word.
 */

export const COUNTIES = [
  'Baringo', 'Bomet', 'Bungoma', 'Busia', 'Elgeyo-Marakwet', 'Embu', 'Garissa', 'Homa Bay', 'Isiolo',
  'Kajiado', 'Kakamega', 'Kericho', 'Kiambu', 'Kilifi', 'Kirinyaga', 'Kisii', 'Kisumu', 'Kitui', 'Kwale',
  'Laikipia', 'Lamu', 'Machakos', 'Makueni', 'Mandera', 'Marsabit', 'Meru', 'Migori', 'Mombasa',
  "Murang'a", 'Nairobi', 'Nakuru', 'Nandi', 'Narok', 'Nyamira', 'Nyandarua', 'Nyeri', 'Samburu', 'Siaya',
  'Taita-Taveta', 'Tana River', 'Tharaka-Nithi', 'Trans Nzoia', 'Turkana', 'Uasin Gishu', 'Vihiga',
  'Wajir', 'West Pokot',
] as const;

export const YES_NO = ['YES', 'NO'] as const;
export const GENDERS = ['MALE', 'FEMALE'] as const;
export const LIFE_STATUS = ['LIVING', 'DECEASED', 'UNKNOWN'] as const;
export const LIVES_WITH = ['BOTH_PARENTS', 'FATHER', 'MOTHER', 'GUARDIAN'] as const;
export const SCHOOL_CONTACT_ROLES = ['BURSAR', 'CLASS_TEACHER', 'PRINCIPAL'] as const;
export const CONTACT_RELATIONSHIPS = ['FATHER', 'MOTHER', 'GUARDIAN', 'OTHER'] as const;
export const DECLARANT_RELATIONSHIPS = ['FATHER', 'MOTHER', 'GUARDIAN'] as const;
export const CHIEF_TITLES = ['CHIEF', 'ASSISTANT_CHIEF'] as const;
export const KJSEA_LEVELS = ['EE1', 'EE2'] as const;

export const LABELS = {
  gender: { MALE: 'Male', FEMALE: 'Female' },
  lifeStatus: { LIVING: 'Living', DECEASED: 'Deceased', UNKNOWN: 'Unknown / not in contact' },
  livesWith: { BOTH_PARENTS: 'Both parents', FATHER: 'Father', MOTHER: 'Mother', GUARDIAN: 'Guardian' },
  contactRole: { BURSAR: 'Bursar', CLASS_TEACHER: 'Class teacher', PRINCIPAL: 'Principal' },
  relationship: { FATHER: 'Father', MOTHER: 'Mother', GUARDIAN: 'Guardian', OTHER: 'Other' },
  chiefTitle: { CHIEF: 'Chief', ASSISTANT_CHIEF: 'Assistant Chief' },
} as const;

export const APPLICANT_AGE_RANGE = { min: 12, max: 19 } as const;

// ---------------------------------------------------------------------------------------------
// Field helpers
// ---------------------------------------------------------------------------------------------

const required = (label: string) => `${label} is required`;

function text(label: string, max = 80) {
  return z
    .string({ error: required(label) })
    .trim()
    .min(1, required(label))
    .max(max, `${label} must be at most ${max} characters`);
}

/** Names, addresses and other short fields are stored in CAPITAL LETTERS, as on the paper form. */
function upper(label: string, max = 80) {
  return text(label, max).toUpperCase();
}

function optionalText(label: string, max = 500) {
  return z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters`)
    .optional()
    .transform((value) => value || undefined);
}

function optionalUpper(label: string, max = 80) {
  return z
    .string()
    .trim()
    .toUpperCase()
    .max(max, `${label} must be at most ${max} characters`)
    .optional()
    .transform((value) => value || undefined);
}

const yesNo = z.enum(YES_NO, { error: 'Select Yes or No' });

function wholeNumber(label: string, { min = 0, max = 100_000_000 }: { min?: number; max?: number } = {}) {
  return z
    .number({ error: required(label) })
    .int(`${label} must be a whole number`)
    .min(min, min > 0 ? `${label} must be at least ${min}` : `${label} cannot be negative`)
    .max(max, `${label} is too large`);
}

/** Accepts 07XX…, 01XX…, 2547XX… or +2547XX… (spaces/dashes allowed) and returns +254XXXXXXXXX. */
export function normalizeKenyanPhone(raw: string, mobileOnly = false): string | null {
  const compact = raw.replace(/[\s().-]/g, '');
  const match = /^(?:\+?254|0)(\d{9})$/.exec(compact);
  if (!match) return null;
  const national = match[1];
  if (mobileOnly && !/^[17]/.test(national)) return null;
  return `+254${national}`;
}

function phone(label: string, mobileOnly = false) {
  const message = `Enter a valid Kenyan ${mobileOnly ? 'mobile' : 'phone'} number, e.g. 0712 345 678`;
  return z
    .string({ error: required(label) })
    .trim()
    .min(1, required(label))
    .refine((value) => value.length === 0 || normalizeKenyanPhone(value, mobileOnly) !== null, message)
    .transform((value) => normalizeKenyanPhone(value, mobileOnly) as string);
}

function optionalPhone() {
  return z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || normalizeKenyanPhone(value) !== null, 'Enter a valid Kenyan phone number, e.g. 0712 345 678')
    .transform((value) => (value ? (normalizeKenyanPhone(value) as string) : undefined));
}

const compactUpper = (value: string) => value.replace(/\s+/g, '').toUpperCase();
const ID_PATTERN = /^[A-Z0-9]{5,12}$/;
const ID_MESSAGE = 'Enter a valid national ID or passport number (5–12 letters or digits)';

function nationalId(label = 'ID number') {
  return z
    .string({ error: required(label) })
    .transform(compactUpper)
    .pipe(
      z
        .string()
        .min(1, required(label))
        .refine((value) => value.length === 0 || ID_PATTERN.test(value), ID_MESSAGE),
    );
}

function optionalNationalId() {
  return z
    .string()
    .optional()
    .transform((value) => (value ? compactUpper(value) || undefined : undefined))
    .refine((value) => value === undefined || ID_PATTERN.test(value), ID_MESSAGE);
}

function email(label = 'Email address') {
  return z
    .string({ error: required(label) })
    .trim()
    .toLowerCase()
    .min(1, required(label))
    .max(254, 'Email address is too long')
    .pipe(z.email('Enter a valid email address'));
}

function optionalEmail() {
  return z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((value) => value || undefined)
    .pipe(z.email('Enter a valid email address').optional());
}

export function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Completed years between `dob` and `onDate` (both YYYY-MM-DD). */
export function ageOn(dob: string, onDate: string): number {
  const [by, bm, bd] = dob.split('-').map(Number);
  const [y, m, d] = onDate.split('-').map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

function dateOfBirth(intakeYear: number) {
  const { min, max } = APPLICANT_AGE_RANGE;
  return z
    .string({ error: required('Date of birth') })
    .refine(isRealIsoDate, 'Enter a valid date of birth')
    .refine((value) => {
      if (!isRealIsoDate(value)) return true;
      const age = ageOn(value, `${intakeYear}-01-01`);
      return age >= min && age <= max;
    }, `Applicants must be ${min}–${max} years old on 1 January ${intakeYear}`);
}

// ---------------------------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------------------------

const address = z.object({
  county: z.enum(COUNTIES, { error: 'Select a county' }),
  subCounty: upper('Sub-county', 60),
  ward: upper('Ward', 60),
  location: upper('Location', 60),
  subLocation: upper('Sub-location', 60),
});

const personNames = {
  firstName: upper('First name', 40),
  middleName: optionalUpper('Middle name', 40),
  surname: upper('Surname', 40),
};

const parent = z.object({
  lifeStatus: z.enum(LIFE_STATUS, { error: 'Select a status' }),
  firstName: optionalUpper('First name', 40),
  middleName: optionalUpper('Middle name', 40),
  surname: optionalUpper('Surname', 40),
  nationalId: optionalNationalId(),
  phone: optionalPhone(),
  address: address.optional(),
  incomeSource: optionalUpper('Source of income', 120),
});

const guardian = z.object({
  ...personNames,
  nationalId: nationalId(),
  relationship: upper('Relationship', 40),
  phone: phone('Phone number'),
  address,
  incomeSource: upper('Source of income', 120),
});

const sibling = z.object({
  name: upper('Name', 80),
  age: wholeNumber('Age', { max: 80 }),
  institution: upper('School / workplace', 120),
  level: upper('Class / occupation', 60),
});

const provider = z
  .object({
    age: wholeNumber('Age', { min: 15, max: 110 }),
    hasDisability: yesNo,
    disabilityDetails: optionalText('Disability details', 500),
    employed: yesNo,
    jobTitle: optionalUpper('Job title', 80),
    employer: optionalUpper('Employer', 120),
    monthlySalary: wholeNumber('Monthly salary').optional(),
    ownsBusiness: yesNo,
    businessDescription: optionalText('Business description', 300),
    businessMonthlyIncome: wholeNumber('Business income').optional(),
    ownsLand: yesNo,
    landAcres: z.number().min(0).max(100_000, 'Land size is too large').optional(),
    crops: optionalText('Crops grown', 200),
    cows: wholeNumber('Cows', { max: 100_000 }),
    sheep: wholeNumber('Sheep', { max: 100_000 }),
    goats: wholeNumber('Goats', { max: 100_000 }),
    donkeys: wholeNumber('Donkeys', { max: 100_000 }),
    farmMonthlyIncome: wholeNumber('Income from land / livestock'),
    otherMonthlyIncome: wholeNumber('Other income'),
    otherIncomeDetails: optionalText('Other income details', 300),
  })
  .superRefine((p, ctx) => {
    const flag = (condition: boolean, path: string, message: string) => {
      if (condition) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    flag(p.hasDisability === 'YES' && !p.disabilityDetails, 'disabilityDetails', 'Describe the disability or illness');
    if (p.employed === 'YES') {
      flag(!p.jobTitle, 'jobTitle', required('Job title'));
      flag(!p.employer, 'employer', required('Employer'));
      flag(p.monthlySalary === undefined, 'monthlySalary', required('Monthly salary'));
    }
    if (p.ownsBusiness === 'YES') {
      flag(!p.businessDescription, 'businessDescription', 'Describe the business');
      flag(p.businessMonthlyIncome === undefined, 'businessMonthlyIncome', required('Average monthly income'));
    }
    if (p.ownsLand === 'YES') {
      flag(p.landAcres === undefined || p.landAcres <= 0, 'landAcres', 'Enter the land size in acres');
      flag(!p.crops, 'crops', 'List the crops grown (write NONE if none)');
    }
  });

export type ProviderData = z.output<typeof provider>;

// ---------------------------------------------------------------------------------------------
// Full application
// ---------------------------------------------------------------------------------------------

export function buildApplicationSchema({ intakeYear }: { intakeYear: number }) {
  return z
    .object({
      seniorSchool: z.object({
        name: upper('Senior school name', 120),
        admissionNumber: optionalUpper('Admission number', 30),
        annualFees: wholeNumber('Annual fees', { min: 1, max: 1_000_000 }),
        contactRole: z.enum(SCHOOL_CONTACT_ROLES, { error: 'Select the contact person’s role' }),
        contactName: upper('Contact person’s name', 80),
        contactPhone: phone('Contact person’s phone'),
      }),
      applicant: z.object({
        ...personNames,
        gender: z.enum(GENDERS, { error: 'Select gender' }),
        dateOfBirth: dateOfBirth(intakeYear),
        postalAddress: upper('Postal address', 80),
        town: upper('Town / city', 60),
        residence: address,
      }),
      contact: z.object({
        name: upper('Contact name', 80),
        relationship: z.enum(CONTACT_RELATIONSHIPS, { error: 'Select relationship' }),
        phone: phone('Phone number', true),
        email: email(),
      }),
      juniorSchool: z.object({
        name: upper('Junior school name', 120),
        postalAddress: upper('Postal address', 80),
        town: upper('Town / city', 60),
        phone: phone('School telephone'),
        altPhone: optionalPhone(),
        address,
      }),
      kjsea: z.object({
        indexNumber: z
          .string({ error: required('KJSEA index number') })
          .transform(compactUpper)
          .pipe(
            z
              .string()
              .min(1, required('KJSEA index number'))
              .refine((v) => !v || /^[A-Z0-9/-]{5,20}$/.test(v), 'Enter the index number exactly as on the result slip'),
          ),
        performanceLevel: z.enum(KJSEA_LEVELS, { error: 'Select your KJSEA performance level' }),
        points: z.number({ error: required('Total points / score') }).min(0, 'Enter a valid score').max(1000, 'Enter a valid score'),
      }),
      father: parent,
      mother: parent,
      parentsLivingTogether: yesNo.optional(),
      livesWith: z.enum(LIVES_WITH, { error: 'Select who the applicant lives with' }),
      guardian: guardian.optional(),
      siblings: z.array(sibling).max(20, 'List at most 20 siblings').default([]),
      need: z.object({
        motivation: z
          .string({ error: required('Motivation statement') })
          .trim()
          .min(250, 'Write at least 250 characters')
          .max(1500, 'Keep it within 1,500 characters'),
        priorSupport: yesNo,
        priorSupportDetails: optionalText('Details', 500),
        hasDisability: yesNo,
        disabilityDetails: optionalText('Details', 500),
        inheritance: yesNo,
        inheritanceDetails: optionalText('Details', 500),
        livingArrangementExplanation: optionalText('Explanation', 1000),
        providers: z
          .object({ father: provider.optional(), mother: provider.optional(), guardian: provider.optional() })
          .default({}),
      }),
      recommendations: z.object({
        headTeacher: z.object({
          fullName: upper('Full name', 80),
          tscNumber: optionalUpper('TSC number', 20),
          phone: phone('Phone number'),
          email: optionalEmail(),
        }),
        chief: z.object({
          title: z.enum(CHIEF_TITLES, { error: 'Select a title' }),
          fullName: upper('Full name', 80),
          location: upper('Administrative location', 80),
          phone: phone('Phone number'),
        }),
        religiousLeader: z.object({
          title: upper('Title', 40),
          fullName: upper('Full name', 80),
          institution: upper('Faith institution', 120),
          phone: phone('Phone number'),
        }),
      }),
      declarations: z.object({
        applicant: z.object({
          agreed: z.literal(true, { error: 'The applicant must accept this declaration' }),
          fullName: upper('Full name', 120),
        }),
        guardian: z.object({
          agreed: z.literal(true, { error: 'The parent/guardian must accept this declaration' }),
          dataConsent: z.literal(true, { error: 'Consent is required to process this application' }),
          relationship: z.enum(DECLARANT_RELATIONSHIPS, { error: 'Select relationship' }),
          fullName: upper('Full name', 120),
          nationalId: nationalId(),
        }),
      }),
    })
    .superRefine((d, ctx) => {
      const flag = (condition: boolean, path: (string | number)[], message: string) => {
        if (condition) ctx.addIssue({ code: 'custom', path, message });
      };

      for (const key of ['father', 'mother'] as const) {
        const p = d[key];
        if (p.lifeStatus !== 'UNKNOWN') {
          flag(!p.firstName, [key, 'firstName'], required('First name'));
          flag(!p.surname, [key, 'surname'], required('Surname'));
        }
        if (p.lifeStatus === 'LIVING') {
          flag(!p.nationalId, [key, 'nationalId'], required('ID number'));
          flag(!p.address, [key, 'address'], required('Physical address'));
          flag(!p.incomeSource, [key, 'incomeSource'], required('Source of income'));
        }
      }

      const fatherLiving = d.father.lifeStatus === 'LIVING';
      const motherLiving = d.mother.lifeStatus === 'LIVING';
      flag(fatherLiving && motherLiving && !d.parentsLivingTogether, ['parentsLivingTogether'], 'Select Yes or No');

      const together = fatherLiving && motherLiving && d.parentsLivingTogether === 'YES';
      flag(d.livesWith === 'BOTH_PARENTS' && !together, ['livesWith'], 'Both parents must be living and living together');
      flag(d.livesWith === 'FATHER' && !fatherLiving, ['livesWith'], 'The father is not marked as living');
      flag(d.livesWith === 'MOTHER' && !motherLiving, ['livesWith'], 'The mother is not marked as living');
      flag(d.livesWith === 'GUARDIAN' && !d.guardian, ['guardian'], 'Guardian details are required');

      const providers = d.need.providers;
      flag(fatherLiving && !providers.father, ['need', 'providers', 'father'], 'Father’s income & assets are required');
      flag(motherLiving && !providers.mother, ['need', 'providers', 'mother'], 'Mother’s income & assets are required');
      flag(d.livesWith === 'GUARDIAN' && !providers.guardian, ['need', 'providers', 'guardian'], 'Guardian’s income & assets are required');

      flag(d.need.priorSupport === 'YES' && !d.need.priorSupportDetails, ['need', 'priorSupportDetails'], 'Give the sponsor and amount');
      flag(d.need.hasDisability === 'YES' && !d.need.disabilityDetails, ['need', 'disabilityDetails'], 'Describe the disability or illness');
      flag(d.need.inheritance === 'YES' && !d.need.inheritanceDetails, ['need', 'inheritanceDetails'], 'Describe the inheritance');
      flag(
        needsLivingArrangementExplanation(d) && !d.need.livingArrangementExplanation,
        ['need', 'livingArrangementExplanation'],
        'Explain the applicant’s living arrangement',
      );

      // The applicant "signs" by typing their own name.
      const typed = d.declarations.applicant.fullName;
      flag(
        !nameIncludes(typed, d.applicant.firstName) || !nameIncludes(typed, d.applicant.surname),
        ['declarations', 'applicant', 'fullName'],
        'Type the applicant’s full name as entered in Part A',
      );

      // The parent/guardian "signs" with the ID number recorded for them in Part B.
      const decl = d.declarations.guardian;
      if (decl.relationship === 'GUARDIAN') {
        flag(d.livesWith !== 'GUARDIAN' || !d.guardian, ['declarations', 'guardian', 'relationship'], 'No guardian details were provided in Part B');
        flag(
          !!d.guardian && d.guardian.nationalId !== decl.nationalId,
          ['declarations', 'guardian', 'nationalId'],
          'Must match the guardian’s ID number in Part B',
        );
      } else {
        const person = decl.relationship === 'FATHER' ? d.father : d.mother;
        flag(person.lifeStatus !== 'LIVING', ['declarations', 'guardian', 'relationship'], 'This parent is not marked as living in Part B');
        flag(
          person.lifeStatus === 'LIVING' && person.nationalId !== decl.nationalId,
          ['declarations', 'guardian', 'nationalId'],
          `Must match the ${decl.relationship === 'FATHER' ? 'father' : 'mother'}’s ID number in Part B`,
        );
      }
    });
}

export type ApplicationSchema = ReturnType<typeof buildApplicationSchema>;
export type ApplicationData = z.output<ApplicationSchema>;

function nameIncludes(haystack: string, needle: string): boolean {
  const words = new Set(haystack.toUpperCase().split(/[^A-Z']+/).filter(Boolean));
  return needle
    .toUpperCase()
    .split(/[^A-Z']+/)
    .filter(Boolean)
    .every((word) => words.has(word));
}

export function needsLivingArrangementExplanation(d: Pick<ApplicationData, 'livesWith' | 'parentsLivingTogether'>): boolean {
  return d.livesWith !== 'BOTH_PARENTS' || d.parentsLivingTogether === 'NO';
}

/**
 * Drops answers that do not apply (e.g. a deceased parent's phone number, or employment
 * details when "employed" is No) so the stored record only contains what is relevant.
 */
export function normalizeApplication(input: ApplicationData): ApplicationData {
  const d = structuredClone(input);

  for (const key of ['father', 'mother'] as const) {
    const p = d[key];
    if (p.lifeStatus !== 'LIVING') {
      delete p.phone;
      delete p.address;
      delete p.incomeSource;
    }
  }

  const fatherLiving = d.father.lifeStatus === 'LIVING';
  const motherLiving = d.mother.lifeStatus === 'LIVING';
  if (!(fatherLiving && motherLiving)) delete d.parentsLivingTogether;
  if (d.livesWith !== 'GUARDIAN') delete d.guardian;

  const providers = d.need.providers;
  if (!fatherLiving) delete providers.father;
  if (!motherLiving) delete providers.mother;
  if (d.livesWith !== 'GUARDIAN') delete providers.guardian;
  for (const p of [providers.father, providers.mother, providers.guardian]) {
    if (!p) continue;
    if (p.hasDisability === 'NO') delete p.disabilityDetails;
    if (p.employed === 'NO') {
      delete p.jobTitle;
      delete p.employer;
      delete p.monthlySalary;
    }
    if (p.ownsBusiness === 'NO') {
      delete p.businessDescription;
      delete p.businessMonthlyIncome;
    }
    if (p.ownsLand === 'NO') {
      delete p.landAcres;
      delete p.crops;
    }
  }

  if (d.need.priorSupport === 'NO') delete d.need.priorSupportDetails;
  if (d.need.hasDisability === 'NO') delete d.need.disabilityDetails;
  if (d.need.inheritance === 'NO') delete d.need.inheritanceDetails;
  if (!needsLivingArrangementExplanation(d)) delete d.need.livingArrangementExplanation;

  return d;
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export function toValidationIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({ path: issue.path.map(String).join('.'), message: issue.message }));
}
