export type YesNo = '' | 'YES' | 'NO';
export type LifeStatus = '' | 'LIVING' | 'DECEASED' | 'UNKNOWN';
export type LivesWith = '' | 'BOTH_PARENTS' | 'FATHER' | 'MOTHER' | 'GUARDIAN';
export type ProviderKey = 'father' | 'mother' | 'guardian';

export interface AddressValues {
  county: string;
  subCounty: string;
  ward: string;
  location: string;
  subLocation: string;
}

export interface NameValues {
  firstName: string;
  middleName: string;
  surname: string;
}

export interface ParentValues extends NameValues {
  lifeStatus: LifeStatus;
  nationalId: string;
  phone: string;
  address: AddressValues;
  incomeSource: string;
}

export interface GuardianValues extends NameValues {
  nationalId: string;
  relationship: string;
  phone: string;
  address: AddressValues;
  incomeSource: string;
}

export interface SiblingValues {
  name: string;
  age: string;
  institution: string;
  level: string;
}

/** Socio-economic disclosure for one parent / guardian (Part C). Numbers are kept as typed text. */
export interface ProviderValues {
  age: string;
  hasDisability: YesNo;
  disabilityDetails: string;
  employed: YesNo;
  jobTitle: string;
  employer: string;
  monthlySalary: string;
  ownsBusiness: YesNo;
  businessDescription: string;
  businessMonthlyIncome: string;
  ownsLand: YesNo;
  landAcres: string;
  crops: string;
  cows: string;
  sheep: string;
  goats: string;
  donkeys: string;
  farmMonthlyIncome: string;
  otherMonthlyIncome: string;
  otherIncomeDetails: string;
}

export interface FormValues {
  seniorSchool: {
    name: string;
    admissionNumber: string;
    annualFees: string;
    contactRole: string;
    contactName: string;
    contactPhone: string;
  };
  applicant: NameValues & {
    gender: string;
    dateOfBirth: string;
    postalAddress: string;
    town: string;
    residence: AddressValues;
  };
  contact: { name: string; relationship: string; phone: string; email: string };
  juniorSchool: {
    name: string;
    postalAddress: string;
    town: string;
    phone: string;
    altPhone: string;
    address: AddressValues;
  };
  kjsea: { indexNumber: string; performanceLevel: string; points: string };
  father: ParentValues;
  mother: ParentValues;
  parentsLivingTogether: YesNo;
  livesWith: LivesWith;
  guardian: GuardianValues;
  siblings: SiblingValues[];
  need: {
    motivation: string;
    priorSupport: YesNo;
    priorSupportDetails: string;
    hasDisability: YesNo;
    disabilityDetails: string;
    inheritance: YesNo;
    inheritanceDetails: string;
    livingArrangementExplanation: string;
    providers: Record<ProviderKey, ProviderValues>;
  };
  recommendations: {
    headTeacher: { fullName: string; tscNumber: string; phone: string; email: string };
    chief: { title: string; fullName: string; location: string; phone: string };
    religiousLeader: { title: string; fullName: string; institution: string; phone: string };
  };
  declarations: {
    applicant: { agreed: boolean; fullName: string };
    guardian: { agreed: boolean; dataConsent: boolean; relationship: string; fullName: string; nationalId: string };
  };
}

export interface PickedFile {
  id: string;
  file: File;
}

export interface Meta {
  intakeYear: number;
  applicationsOpen: boolean;
  deadline: string | null;
  priorityCounty: string;
  turnstile: { siteKey: string | null; action: string };
  foundation: { email: string; phone: string };
  maxSubmissionMb: number;
}

export interface Receipt {
  reference: string;
  submittedAt: string;
  applicantName: string;
  contactEmail: string;
}
