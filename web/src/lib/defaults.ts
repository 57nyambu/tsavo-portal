import type { AddressValues, FormValues, GuardianValues, ParentValues, ProviderValues } from './types';
import { TAITA_TAVETA_COUNTY } from './constants';

export const emptyAddress = (): AddressValues => ({ county: '', subCounty: '', ward: '', location: '', subLocation: '' });
const applicantAddress = (): AddressValues => ({ ...emptyAddress(), county: TAITA_TAVETA_COUNTY });

const emptyParent = (): ParentValues => ({
  lifeStatus: '',
  firstName: '',
  middleName: '',
  surname: '',
  nationalId: '',
  phone: '',
  address: emptyAddress(),
  incomeSource: '',
});

const emptyGuardian = (): GuardianValues => ({
  firstName: '',
  middleName: '',
  surname: '',
  nationalId: '',
  relationship: '',
  phone: '',
  address: emptyAddress(),
  incomeSource: '',
});

export const emptyProvider = (): ProviderValues => ({
  age: '',
  hasDisability: '',
  disabilityDetails: '',
  employed: '',
  jobTitle: '',
  employer: '',
  monthlySalary: '',
  ownsBusiness: '',
  businessDescription: '',
  businessMonthlyIncome: '',
  ownsLand: '',
  landAcres: '',
  crops: '',
  cows: '0',
  sheep: '0',
  goats: '0',
  donkeys: '0',
  farmMonthlyIncome: '',
  otherMonthlyIncome: '',
  otherIncomeDetails: '',
});

export function emptyValues(): FormValues {
  return {
    seniorSchool: { name: '', admissionNumber: '', annualFees: '', contactRole: '', contactName: '', contactPhone: '' },
    applicant: {
      firstName: '',
      middleName: '',
      surname: '',
      gender: '',
      dateOfBirth: '',
      postalAddress: '',
      town: '',
      residence: applicantAddress(),
    },
    contact: { name: '', relationship: '', phone: '', email: '' },
    juniorSchool: { name: '', postalAddress: '', town: '', phone: '', altPhone: '', address: emptyAddress() },
    kjsea: { indexNumber: '', performanceLevel: '', points: '' },
    father: emptyParent(),
    mother: emptyParent(),
    parentsLivingTogether: '',
    livesWith: '',
    guardian: emptyGuardian(),
    siblings: [],
    need: {
      motivation: '',
      priorSupport: '',
      priorSupportDetails: '',
      hasDisability: '',
      disabilityDetails: '',
      inheritance: '',
      inheritanceDetails: '',
      livingArrangementExplanation: '',
      providers: { father: emptyProvider(), mother: emptyProvider(), guardian: emptyProvider() },
    },
    recommendations: {
      headTeacher: { fullName: '', tscNumber: '', phone: '', email: '' },
      chief: { title: '', fullName: '', location: '', phone: '' },
      religiousLeader: { title: '', fullName: '', institution: '', phone: '' },
    },
    declarations: {
      applicant: { agreed: false, fullName: '' },
      guardian: { agreed: false, dataConsent: false, relationship: '', fullName: '', nationalId: '' },
    },
  };
}

/** Deep-merges a saved draft over fresh defaults, so drafts from older versions still load. */
export function withDefaults(saved: unknown): FormValues {
  const merge = (base: unknown, value: unknown): unknown => {
    if (Array.isArray(base)) return Array.isArray(value) ? value : base;
    if (base && typeof base === 'object') {
      const source = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
      return Object.fromEntries(Object.entries(base).map(([key, child]) => [key, merge(child, source[key])]));
    }
    return typeof value === typeof base ? value : base;
  };
  return merge(emptyValues(), saved) as FormValues;
}
