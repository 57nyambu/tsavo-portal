import { buildApplicationSchema, normalizeApplication, type ApplicationData, COUNTIES } from '../applications/application.schema.js';
import type { ApplicationStatus } from '../applications/status.js';

export type DemoKind = 'BOTH' | 'MOTHER' | 'GUARDIAN';

export interface DemoProfile {
  n: number;
  owner: 'parent' | 'guardian';
  first: string;
  middle?: string;
  surname: string;
  gender: 'MALE' | 'FEMALE';
  dob: string;
  county: (typeof COUNTIES)[number];
  subCounty: string;
  ward: string;
  location: string;
  subLocation: string;
  kind: DemoKind;
  level: 'EE1' | 'EE2';
  points: number;
  school: string;
  fees: number;
  /** Days ago the application was submitted. */
  daysAgo: number;
  /** Status changes after "Received", in order. */
  path: { status: ApplicationStatus; message?: string }[];
  scores?: [academic: number, need: number, endorsement: number];
  note?: string;
}

const REVIEW = 'The vetting committee has started reviewing this application.';

export const DEMO_PROFILES: DemoProfile[] = [
  { n: 1, owner: 'parent', first: 'Neema', middle: 'Wughanga', surname: 'Mwakio', gender: 'FEMALE', dob: '2011-04-12', county: 'Taita-Taveta', subCounty: 'Voi', ward: 'Kaloleni', location: 'Kaloleni', subLocation: 'Mwakingali', kind: 'MOTHER', level: 'EE1', points: 66, school: 'Bura Girls High School', fees: 53554, daysAgo: 30,
    path: [{ status: 'UNDER_REVIEW', message: REVIEW }, { status: 'SHORTLISTED', message: 'Congratulations! The application has been shortlisted.' }, { status: 'INTERVIEW_SCHEDULED', message: 'Interview on Friday at 10:00 a.m. Come with a parent or guardian and all original documents.' }, { status: 'AWARDED', message: 'Welcome to the Ignite family! We will contact you about fee payment and mentorship.' }],
    scores: [92, 88, 85], note: 'Strong KJSEA result, chief and head teacher confirm severe need. Homestead visit not needed.' },
  { n: 2, owner: 'parent', first: 'Baraka', surname: 'Mwamburi', gender: 'MALE', dob: '2010-11-02', county: 'Taita-Taveta', subCounty: 'Wundanyi', ward: 'Werugha', location: 'Wesu', subLocation: 'Mgange', kind: 'BOTH', level: 'EE2', points: 58, school: 'Maktau Boys High School', fees: 48000, daysAgo: 24,
    path: [{ status: 'UNDER_REVIEW', message: REVIEW }, { status: 'SHORTLISTED', message: 'The application has been shortlisted. We will contact you with the interview details.' }],
    scores: [74, 70, 80] },
  { n: 3, owner: 'parent', first: 'Zawadi', middle: 'Akinyi', surname: 'Kamau', gender: 'FEMALE', dob: '2011-08-21', county: 'Taita-Taveta', subCounty: 'Mwatate', ward: 'Bura', location: 'Bura', subLocation: 'Kighombo', kind: 'MOTHER', level: 'EE1', points: 63, school: 'Moi Girls Secondary School Mwatate', fees: 45200, daysAgo: 18,
    path: [{ status: 'UNDER_REVIEW', message: REVIEW }], note: 'Waiting for the head teacher to confirm internal results.' },
  { n: 4, owner: 'guardian', first: 'Juma', surname: 'Mghanga', gender: 'MALE', dob: '2010-02-17', county: 'Taita-Taveta', subCounty: 'Taveta', ward: 'Mahoo', location: 'Mahoo', subLocation: 'Eldoro', kind: 'GUARDIAN', level: 'EE1', points: 61, school: 'Taveta Secondary School', fees: 39800, daysAgo: 15,
    path: [{ status: 'UNDER_REVIEW', message: REVIEW }, { status: 'SHORTLISTED' }, { status: 'INTERVIEW_SCHEDULED', message: 'Interview on Monday at 2:00 p.m. at the foundation office.' }], scores: [81, 95, 90] },
  { n: 5, owner: 'guardian', first: 'Salma', surname: 'Hamisi', gender: 'FEMALE', dob: '2011-01-30', county: 'Kilifi', subCounty: 'Malindi', ward: 'Shella', location: 'Shella', subLocation: 'Ganda', kind: 'GUARDIAN', level: 'EE2', points: 55, school: 'Malindi High School', fees: 51000, daysAgo: 12,
    path: [{ status: 'UNDER_REVIEW', message: REVIEW }, { status: 'NOT_SELECTED', message: 'This intake gives priority to Taita-Taveta County. Thank you for applying, and please apply again next year if eligible.' }], scores: [60, 72, 70] },
  { n: 6, owner: 'parent', first: 'Brian', middle: 'Otieno', surname: 'Odhiambo', gender: 'MALE', dob: '2010-09-09', county: 'Nairobi', subCounty: 'Kasarani', ward: 'Mwiki', location: 'Mwiki', subLocation: 'Kasarani', kind: 'BOTH', level: 'EE1', points: 64, school: 'Starehe Boys Centre', fees: 62000, daysAgo: 6, path: [] },
  { n: 7, owner: 'parent', first: 'Amina', surname: 'Mwinyi', gender: 'FEMALE', dob: '2011-06-14', county: 'Taita-Taveta', subCounty: 'Voi', ward: 'Mbololo', location: 'Mbololo', subLocation: 'Kitovu', kind: 'MOTHER', level: 'EE2', points: 57, school: 'Mwatate Girls Secondary', fees: 41500, daysAgo: 3, path: [] },
  { n: 8, owner: 'guardian', first: 'Peter', middle: 'Kioko', surname: 'Mutua', gender: 'MALE', dob: '2010-12-25', county: 'Kwale', subCounty: 'Msambweni', ward: 'Ramisi', location: 'Ramisi', subLocation: 'Mwena', kind: 'GUARDIAN', level: 'EE1', points: 60, school: 'Kwale High School', fees: 44800, daysAgo: 1, path: [] },
];

const home = (p: DemoProfile) => ({ county: p.county, subCounty: p.subCounty, ward: p.ward, location: p.location, subLocation: p.subLocation });

const provider = (age: number, overrides: Record<string, unknown> = {}) => ({
  age, hasDisability: 'NO', employed: 'NO', ownsBusiness: 'NO', ownsLand: 'NO',
  cows: 0, sheep: 0, goats: 0, donkeys: 0, farmMonthlyIncome: 0, otherMonthlyIncome: 0, ...overrides,
});

const idNumber = (n: number, offset: number) => String(30_000_000 + n * 1_373 + offset);
const phone = (n: number, offset: number) => `07${String(10_000_000 + n * 7_919 + offset * 101).slice(0, 8)}`;

/** The form input for one demo applicant (before validation). */
function raw(p: DemoProfile, owner: { name: string; email: string }) {
  const full = [p.first, p.middle, p.surname].filter(Boolean).join(' ');
  const surname = p.surname;
  const mother = { lifeStatus: 'LIVING', firstName: 'Mary', surname, nationalId: idNumber(p.n, 1), phone: phone(p.n, 1), address: home(p), incomeSource: 'Small business and farming' };
  const father = { lifeStatus: 'LIVING', firstName: 'Joseph', surname, nationalId: idNumber(p.n, 2), phone: phone(p.n, 2), address: home(p), incomeSource: 'Casual labour' };
  const deceased = (first: string) => ({ lifeStatus: 'DECEASED', firstName: first, surname });

  const base = {
    seniorSchool: { name: p.school, admissionNumber: '', annualFees: p.fees, contactRole: 'BURSAR', contactName: 'Jane Mbinga', contactPhone: phone(p.n, 3) },
    applicant: { firstName: p.first, middleName: p.middle ?? '', surname, gender: p.gender, dateOfBirth: p.dob, postalAddress: `P.O. Box ${100 + p.n * 13}-80300`, town: p.subCounty, residence: home(p) },
    contact: { name: owner.name, relationship: p.kind === 'GUARDIAN' ? 'GUARDIAN' : p.kind === 'MOTHER' ? 'MOTHER' : 'FATHER', phone: phone(p.n, 4), email: owner.email },
    juniorSchool: { name: `${p.subCounty} Junior School`, postalAddress: `P.O. Box ${50 + p.n}-80300`, town: p.subCounty, phone: phone(p.n, 5), altPhone: '', address: home(p) },
    kjsea: { indexNumber: `41700${String(900_000 + p.n)}`, performanceLevel: p.level, points: p.points },
    siblings: [{ name: `Esther ${surname}`, age: 17, institution: `${p.subCounty} Secondary School`, level: 'Grade 11' }],
    recommendations: {
      headTeacher: { fullName: 'Peter Mghanga', tscNumber: '123456', phone: phone(p.n, 6), email: '' },
      chief: { title: 'CHIEF', fullName: 'Samuel Kizaka', location: p.location, phone: phone(p.n, 7) },
      religiousLeader: { title: 'Pastor', fullName: 'Grace Mwamburi', institution: `ACK St. Peter ${p.subCounty}`, phone: phone(p.n, 8) },
    },
    need: {
      motivation:
        `My name is ${full}. I scored ${p.level} in KJSEA and I have been called to ${p.school}. ` +
        'My family works very hard, but our income is not enough to pay senior school fees and buy the uniform and books I need. ' +
        'I want to become a teacher and come back to teach in my own community. A scholarship would let me report to school on time and focus on my studies, ' +
        'and I promise to work hard, respect my mentors and give back when I am able.',
      priorSupport: 'NO', hasDisability: 'NO', inheritance: 'NO',
    },
  };

  if (p.kind === 'BOTH') {
    return {
      ...base, father, mother, parentsLivingTogether: 'YES', livesWith: 'BOTH_PARENTS',
      need: { ...base.need, providers: {
        father: provider(46, { ownsLand: 'YES', landAcres: 1.5, crops: 'Maize, cowpeas', goats: 4, farmMonthlyIncome: 1500, otherMonthlyIncome: 4500, otherIncomeDetails: 'Casual building work' }),
        mother: provider(41, { otherMonthlyIncome: 1000 }),
      } },
      declarations: { applicant: { agreed: true, fullName: full }, guardian: { agreed: true, dataConsent: true, relationship: 'FATHER', fullName: `Joseph ${surname}`, nationalId: idNumber(p.n, 2) } },
    };
  }
  if (p.kind === 'MOTHER') {
    return {
      ...base, father: deceased('John'), mother, livesWith: 'MOTHER',
      need: { ...base.need, livingArrangementExplanation: 'My father passed away. I live with my mother and my brother and sister.', providers: {
        mother: provider(40, { ownsBusiness: 'YES', businessDescription: 'Sells vegetables at the local market', businessMonthlyIncome: 6000, ownsLand: 'YES', landAcres: 0.5, crops: 'Maize, beans', goats: 3, farmMonthlyIncome: 1000, otherMonthlyIncome: 1500 }),
      } },
      declarations: { applicant: { agreed: true, fullName: full }, guardian: { agreed: true, dataConsent: true, relationship: 'MOTHER', fullName: `Mary ${surname}`, nationalId: idNumber(p.n, 1) } },
    };
  }
  return {
    ...base, father: deceased('John'), mother: deceased('Mary'), livesWith: 'GUARDIAN',
    guardian: { firstName: 'Rehema', surname, nationalId: idNumber(p.n, 9), relationship: 'Grandmother', phone: phone(p.n, 9), address: home(p), incomeSource: 'Casual labour and farming' },
    need: { ...base.need, livingArrangementExplanation: 'Both my parents have passed away. I live with my grandmother, who takes care of me.', providers: {
      guardian: provider(67, { ownsLand: 'YES', landAcres: 1, crops: 'Maize', farmMonthlyIncome: 800, otherMonthlyIncome: 2000, otherIncomeDetails: 'Washing clothes and farm work' }),
    } },
    declarations: { applicant: { agreed: true, fullName: full }, guardian: { agreed: true, dataConsent: true, relationship: 'GUARDIAN', fullName: `Rehema ${surname}`, nationalId: idNumber(p.n, 9) } },
  };
}

/** Builds and validates one demo application with the real application schema. Throws if the schema rejects it. */
export function buildDemoApplication(p: DemoProfile, owner: { name: string; email: string }, intakeYear: number): ApplicationData {
  const parsed = buildApplicationSchema({ intakeYear }).safeParse(raw(p, owner));
  if (!parsed.success) {
    throw new Error(`Demo applicant ${p.n} is invalid: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  return normalizeApplication(parsed.data);
}
