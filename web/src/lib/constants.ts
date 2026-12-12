// Kept in step with api/src/applications/application.schema.ts

export const COUNTIES = [
  'Baringo', 'Bomet', 'Bungoma', 'Busia', 'Elgeyo-Marakwet', 'Embu', 'Garissa', 'Homa Bay', 'Isiolo',
  'Kajiado', 'Kakamega', 'Kericho', 'Kiambu', 'Kilifi', 'Kirinyaga', 'Kisii', 'Kisumu', 'Kitui', 'Kwale',
  'Laikipia', 'Lamu', 'Machakos', 'Makueni', 'Mandera', 'Marsabit', 'Meru', 'Migori', 'Mombasa',
  "Murang'a", 'Nairobi', 'Nakuru', 'Nandi', 'Narok', 'Nyamira', 'Nyandarua', 'Nyeri', 'Samburu', 'Siaya',
  'Taita-Taveta', 'Tana River', 'Tharaka-Nithi', 'Trans Nzoia', 'Turkana', 'Uasin Gishu', 'Vihiga',
  'Wajir', 'West Pokot',
] as const;

export const TAITA_TAVETA_COUNTY = 'Taita-Taveta';

/** Constituency/sub-county → ward → sub-location, from the County CIDP III (2023–2027), Table 2. */
export const TAITA_TAVETA_AREAS: Record<string, Record<string, string[]>> = {
  Taveta: {
    Chala: ['Lumi', 'Mahandakini', 'Njukini', 'Chumvini', 'Challa'],
    Mahoo: ['Mahoo', 'Malukiloriti', 'Nakuruto', 'Msengoni', 'Kidong', 'Lessesia'],
    Bomeni: ['Mjini', 'Njoro'],
    Mboghoni: ['Mboghoni', 'Mrabani', 'Kitobo', 'Eldoro', 'Kimorigho'],
    Mata: ['Kachero', 'Mata', 'Kimala', 'Rekeke', 'Ndilidau'],
  },
  Wundanyi: {
    'Wundanyi/Mbale': ['Wundanyi', 'Shigharo', 'Mteni', 'Mlechi', 'Choke', 'Mbale Central', 'Mogho', 'Sungululu'],
    Werugha: ['Werugha', 'Saghasa', 'Marumange', 'Mlondo'],
    'Wumingu/Kishushe': ['Nyache', 'Paranga', 'Mghambonyi', 'Wumingu', 'Mwarungu', 'Kishushe'],
    'Mwanda/Mghange': ['Njawuli', 'Kishamba', 'Mghange Nyika', 'Mghange Dawida', 'Lushangonyi', 'Mwaroko'],
  },
  Mwatate: {
    Ronge: ['Ronge Nyika', 'Kighombo/Marumbenyi', 'Msau Rahai', 'Kishau/Kiweto', 'Ndembonyi/Baghau', 'Kironge/Mwakaleri', 'Mengo'],
    Mwatate: ['Mwatate', 'Mwadambogho', 'Sembe'],
    Bura: ['Mwakitau', 'Godoma', 'Nyolo', 'Ilole', 'Mnamu', 'Mrughua', 'Saghaighu', 'Mlughi/Mwashuma'],
    Chawia: ['Chawia', 'Mwachabo', 'Wumari/Sechu', 'Mruru/Manganga'],
    'Wusi/Kishamba': ['Kishamba', 'Kaya Ilole', 'Mwachawaza', 'Wusi', 'Kidaya Ngerenyi'],
  },
  Voi: {
    Mbololo: ['Mwangea', 'Mraru', 'Tausa'],
    Ngolia: ['Ghazi', 'Ndome', 'Wongonyi'],
    Sagalla: ['Teri', 'Ndara', 'Talio', 'Kishamba'],
    Kaloleni: ['Kaloleni'],
    Marungu: ['Maungu', 'Miasenyi'],
    Kasigau: ['Rukanga', 'Makwasinyi', 'Bughuta'],
  },
};

export const GUARDIAN_RELATIONSHIPS = [
  'Grandmother', 'Grandfather', 'Aunt', 'Uncle', 'Elder sister', 'Elder brother', 'Step-parent', 'Other relative', 'Family friend',
];

export const RELIGIOUS_TITLES = ['Bishop', 'Reverend', 'Pastor', 'Priest', 'Father', 'Imam', 'Sheikh', 'Evangelist', 'Elder'];

export const APPLICANT_AGE = { min: 12, max: 19 } as const;

export const LABELS = {
  gender: { MALE: 'Male', FEMALE: 'Female' } as Record<string, string>,
  lifeStatus: { LIVING: 'Living', DECEASED: 'Deceased', UNKNOWN: 'Unknown / not in contact' } as Record<string, string>,
  livesWith: { BOTH_PARENTS: 'Both parents', FATHER: 'Father only', MOTHER: 'Mother only', GUARDIAN: 'A guardian' } as Record<string, string>,
  contactRole: { BURSAR: 'Bursar', CLASS_TEACHER: 'Class teacher', PRINCIPAL: 'Principal' } as Record<string, string>,
  relationship: { FATHER: 'Father', MOTHER: 'Mother', GUARDIAN: 'Guardian', OTHER: 'Other' } as Record<string, string>,
  chiefTitle: { CHIEF: 'Chief', ASSISTANT_CHIEF: 'Assistant Chief' } as Record<string, string>,
  yesNo: { YES: 'Yes', NO: 'No' } as Record<string, string>,
};

export const STEPS = [
  { key: 'student', title: 'Student', heading: 'Student and school', intro: 'The applicant’s personal details, junior school, KJSEA results and senior school placement.' },
  { key: 'family', title: 'Family', heading: 'Family', intro: 'Parents, guardian, brothers and sisters, and who we should contact about this application.' },
  { key: 'need', title: 'Financial need', heading: 'Financial need', intro: 'Why the applicant needs support, and the family’s income and assets. Answer honestly — every answer is verified.' },
  { key: 'recommendations', title: 'Recommendations', heading: 'Recommendations', intro: 'Three community authorities confirm the applicant’s performance and the family’s circumstances.' },
  { key: 'documents', title: 'Documents', heading: 'Documents', intro: 'Clear photos or scans of the supporting documents. Only the documents that apply to you are listed.' },
  { key: 'review', title: 'Review & submit', heading: 'Review and submit', intro: 'Check every answer, then the applicant and parent or guardian sign the declarations.' },
] as const;

/** Which top-level form sections live on which step (used to place errors returned by the server). */
export const STEP_ROOTS: string[][] = [
  ['seniorSchool', 'applicant', 'juniorSchool', 'kjsea'],
  ['father', 'mother', 'parentsLivingTogether', 'livesWith', 'guardian', 'siblings', 'contact'],
  ['need'],
  ['recommendations'],
  [],
  ['declarations'],
];

export function stepForPath(path: string): number {
  if (path.startsWith('documents.recommendation')) return 3;
  if (path.startsWith('documents')) return 4;
  const root = path.split('.')[0];
  const index = STEP_ROOTS.findIndex((roots) => roots.includes(root));
  return index === -1 ? 0 : index;
}
