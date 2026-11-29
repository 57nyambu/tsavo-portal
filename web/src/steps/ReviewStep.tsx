import { CircleCheck, CircleExclamationPoint, Pencil, ShieldCheck } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { PrivacyNoticeText } from '../components/PrivacyNotice';
import { Turnstile, type TurnstileHandle } from '../components/Turnstile';
import { CheckboxField, Panel, RadioGroup, TextField, type Option } from '../components/fields';
import { LABELS } from '../lib/constants';
import { applicableSlots, type FilesState } from '../lib/documents';
import { formatDate, formatKes, joinName } from '../lib/format';
import { needsLivingExplanation } from '../lib/payload';
import type { AddressValues, FormValues, Meta, ParentValues, ProviderValues } from '../lib/types';
import { compact, nameIncludes, rules, toNumber } from '../lib/validation';

const address = (a: AddressValues) => [a.county, a.subCounty, a.ward, a.location, a.subLocation].filter(Boolean).join(', ');
const lines = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join('\n');

function Row({ label, children, upper }: { label: string; children: ReactNode; upper?: boolean }) {
  return (
    <div className="summary-row">
      <dt>{label}</dt>
      <dd className={upper ? 'summary-upper' : undefined}>{children || '—'}</dd>
    </div>
  );
}

function Section({ title, step, onEdit, children }: { title: string; step: number; onEdit: (step: number) => void; children: ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-head panel-head-row">
        <h2>{title}</h2>
        <button type="button" className="btn btn-quiet btn-small" onClick={() => onEdit(step)}>
          <Pencil size={16} aria-hidden /> Change<span className="visually-hidden"> {title.toLowerCase()}</span>
        </button>
      </div>
      <dl className="summary-list">{children}</dl>
    </section>
  );
}

function parentSummary(p: ParentValues): string {
  const name = joinName(p.firstName, p.middleName, p.surname);
  if (p.lifeStatus === 'LIVING') return lines(name, `ID ${p.nationalId}`, p.phone, p.incomeSource, address(p.address));
  return lines(LABELS.lifeStatus[p.lifeStatus] ?? '', name);
}

function providerSummary(p: ProviderValues): string {
  const total = [p.employed === 'YES' && p.monthlySalary, p.ownsBusiness === 'YES' && p.businessMonthlyIncome, p.farmMonthlyIncome, p.otherMonthlyIncome]
    .filter((value): value is string => Boolean(value))
    .reduce((sum, value) => sum + toNumber(value), 0);
  const livestock = (
    [
      ['cows', p.cows],
      ['goats', p.goats],
      ['sheep', p.sheep],
      ['donkeys', p.donkeys],
    ] as const
  )
    .filter(([, count]) => toNumber(count) > 0)
    .map(([kind, count]) => `${toNumber(count)} ${kind}`)
    .join(', ');
  return lines(
    `${formatKes(total)} per month in total`,
    p.employed === 'YES' && `Salary ${formatKes(p.monthlySalary)}: ${p.jobTitle}, ${p.employer}`,
    p.ownsBusiness === 'YES' && `Business ${formatKes(p.businessMonthlyIncome)}: ${p.businessDescription}`,
    p.ownsLand === 'YES' && `Land: ${p.landAcres} acres (${p.crops})`,
    livestock && `Livestock: ${livestock}`,
    `Age ${p.age}${p.hasDisability === 'YES' ? `, disability: ${p.disabilityDetails}` : ''}`,
  );
}

interface ReviewStepProps {
  files: FilesState;
  meta: Meta | null;
  onEdit: (step: number) => void;
  onToken: (token: string | null) => void;
  turnstileRef: Ref<TurnstileHandle>;
  turnstileFailed: boolean;
  onTurnstileError: () => void;
}

export function ReviewStep({ files, meta, onEdit, onToken, turnstileRef, turnstileFailed, onTurnstileError }: ReviewStepProps) {
  const v = useWatch() as FormValues;
  const { getValues } = useFormContext();
  const fatherLiving = v.father.lifeStatus === 'LIVING';
  const motherLiving = v.mother.lifeStatus === 'LIVING';
  const withGuardian = v.livesWith === 'GUARDIAN';
  const email = meta?.foundation.email ?? 'tsavofoundation@tsavo.ke';

  const declarants: Option[] = [];
  if (fatherLiving) declarants.push({ value: 'FATHER', label: 'Father' });
  if (motherLiving) declarants.push({ value: 'MOTHER', label: 'Mother' });
  if (withGuardian) declarants.push({ value: 'GUARDIAN', label: 'Guardian' });

  const slots = applicableSlots(v);

  return (
    <>
      <Section title="Student and school" step={0} onEdit={onEdit}>
        <Row label="Applicant" upper>
          {joinName(v.applicant.firstName, v.applicant.middleName, v.applicant.surname)}
        </Row>
        <Row label="Gender and date of birth">{lines(LABELS.gender[v.applicant.gender], formatDate(v.applicant.dateOfBirth))}</Row>
        <Row label="Home address" upper>
          {lines(`${v.applicant.postalAddress}, ${v.applicant.town}`, address(v.applicant.residence))}
        </Row>
        <Row label="Junior school" upper>
          {lines(v.juniorSchool.name, v.juniorSchool.town, v.juniorSchool.phone)}
        </Row>
        <Row label="KJSEA 2025">{lines(`Index number ${compact(v.kjsea.indexNumber)}`, `${v.kjsea.performanceLevel}, ${v.kjsea.points} points`)}</Row>
        <Row label="Senior school" upper>
          {lines(v.seniorSchool.name, v.seniorSchool.admissionNumber && `Admission no. ${v.seniorSchool.admissionNumber}`)}
        </Row>
        <Row label="2026 fees">{formatKes(v.seniorSchool.annualFees)}</Row>
        <Row label="School contact">{lines(`${LABELS.contactRole[v.seniorSchool.contactRole] ?? ''}: ${v.seniorSchool.contactName}`, v.seniorSchool.contactPhone)}</Row>
      </Section>

      <Section title="Family" step={1} onEdit={onEdit}>
        <Row label="Father" upper>
          {parentSummary(v.father)}
        </Row>
        <Row label="Mother" upper>
          {parentSummary(v.mother)}
        </Row>
        {fatherLiving && motherLiving && <Row label="Parents live together">{LABELS.yesNo[v.parentsLivingTogether]}</Row>}
        <Row label="Lives with">{LABELS.livesWith[v.livesWith]}</Row>
        {withGuardian && (
          <Row label="Guardian" upper>
            {lines(`${joinName(v.guardian.firstName, v.guardian.middleName, v.guardian.surname)} (${v.guardian.relationship})`, `ID ${v.guardian.nationalId}`, v.guardian.phone, v.guardian.incomeSource)}
          </Row>
        )}
        <Row label="Brothers and sisters" upper>
          {v.siblings.length ? v.siblings.map((s) => `${s.name}, ${s.age}: ${s.institution}, ${s.level}`).join('\n') : 'None'}
        </Row>
        <Row label="Contact">{lines(`${v.contact.name} (${LABELS.relationship[v.contact.relationship] ?? ''})`, v.contact.phone, v.contact.email)}</Row>
      </Section>

      <Section title="Financial need" step={2} onEdit={onEdit}>
        <Row label="Motivation statement">{v.need.motivation}</Row>
        <Row label="Previous support">{v.need.priorSupport === 'YES' ? `Yes: ${v.need.priorSupportDetails}` : LABELS.yesNo[v.need.priorSupport]}</Row>
        <Row label="Disability or chronic illness">{v.need.hasDisability === 'YES' ? `Yes: ${v.need.disabilityDetails}` : LABELS.yesNo[v.need.hasDisability]}</Row>
        <Row label="Inheritance">{v.need.inheritance === 'YES' ? `Yes: ${v.need.inheritanceDetails}` : LABELS.yesNo[v.need.inheritance]}</Row>
        {needsLivingExplanation(v) && <Row label="Living arrangement">{v.need.livingArrangementExplanation}</Row>}
        {fatherLiving && <Row label="Father’s income and assets">{providerSummary(v.need.providers.father)}</Row>}
        {motherLiving && <Row label="Mother’s income and assets">{providerSummary(v.need.providers.mother)}</Row>}
        {withGuardian && <Row label="Guardian’s income and assets">{providerSummary(v.need.providers.guardian)}</Row>}
      </Section>

      <Section title="Recommendations" step={3} onEdit={onEdit}>
        <Row label="Head teacher" upper>
          {lines(v.recommendations.headTeacher.fullName, v.recommendations.headTeacher.tscNumber && `TSC ${v.recommendations.headTeacher.tscNumber}`, v.recommendations.headTeacher.phone)}
        </Row>
        <Row label={LABELS.chiefTitle[v.recommendations.chief.title] ?? 'Chief'} upper>
          {lines(v.recommendations.chief.fullName, v.recommendations.chief.location, v.recommendations.chief.phone)}
        </Row>
        <Row label="Religious leader" upper>
          {lines(`${v.recommendations.religiousLeader.title} ${v.recommendations.religiousLeader.fullName}`, v.recommendations.religiousLeader.institution, v.recommendations.religiousLeader.phone)}
        </Row>
      </Section>

      <section className="panel">
        <div className="panel-head panel-head-row">
          <h2>Documents</h2>
          <button type="button" className="btn btn-quiet btn-small" onClick={() => onEdit(4)}>
            <Pencil size={16} aria-hidden /> Change<span className="visually-hidden"> documents</span>
          </button>
        </div>
        <ul className="doc-check">
          {slots.map((slot) => {
            const count = files[slot.key]?.length ?? 0;
            return (
              <li key={slot.key}>
                {count ? <CircleCheck size={18} className="ok" aria-hidden /> : <CircleExclamationPoint size={18} className="missing" aria-hidden />}
                <span>{slot.label}</span>
                <span className="count">{count ? `${count} file${count > 1 ? 's' : ''}` : 'Missing'}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <Panel id="f-declarations-applicant" title="Applicant’s declaration">
        <p className="declaration-text">
          I declare that the information in this application is true and complete to the best of my knowledge. I authorise TSAVO
          Foundation to verify my school and family records. If I am awarded the scholarship, I will work hard, attend school
          regularly and take part in the mentorship programme.
        </p>
        <div className="fields">
          <CheckboxField name="declarations.applicant.agreed" rules={rules.mustAccept('The applicant must accept the declaration')}>
            I am the applicant and I agree to this declaration.
          </CheckboxField>
          <TextField
            name="declarations.applicant.fullName"
            label="Applicant’s full name"
            hint="Typing your name here is your signature."
            upper
            autoComplete="off"
            rules={{
              validate: (value: string) => {
                if (!value?.trim()) return 'Type the applicant’s full name';
                const first = getValues('applicant.firstName') as string;
                const surname = getValues('applicant.surname') as string;
                return (nameIncludes(value, first) && nameIncludes(value, surname)) || 'Type the applicant’s full name as entered in the Student step';
              },
            }}
          />
        </div>
      </Panel>

      <Panel id="f-declarations-guardian" title="Parent or guardian’s declaration">
        <p className="declaration-text">
          I declare that the information given about our family and finances is true and complete, and that every document
          uploaded is genuine. I authorise TSAVO Foundation to verify it, including through the schools, the area chief and other
          sources. I understand that false information, omissions or forged documents lead to automatic disqualification, and
          that if this is discovered after the award, the scholarship will be withdrawn and all fees paid must be refunded.
        </p>
        <div className="fields">
          <CheckboxField name="declarations.guardian.agreed" rules={rules.mustAccept('The parent or guardian must accept the declaration')}>
            I am the applicant’s parent or guardian and I agree to this declaration.
          </CheckboxField>
          <CheckboxField name="declarations.guardian.dataConsent" rules={rules.mustAccept('Consent is needed to process the application')}>
            I consent to TSAVO Foundation processing my child’s and my family’s personal information, including health information
            and photographs, to assess this application, as described in the privacy notice below.
          </CheckboxField>
          <details className="disclosure">
            <summary>Read the privacy notice (English and Kiswahili)</summary>
            <div className="disclosure-body">
              <PrivacyNoticeText email={email} />
            </div>
          </details>
          {declarants.length > 0 && (
            <RadioGroup
              name="declarations.guardian.relationship"
              label="Who is signing?"
              options={declarants}
              rules={rules.oneOf(
                declarants.map((option) => option.value),
                'Select who is signing',
              )}
            />
          )}
          <div className="grid-2">
            <TextField
              name="declarations.guardian.fullName"
              label="Their full name"
              upper
              autoComplete="off"
              hint="Typing the name here is their signature."
              rules={rules.text('Full name', 120)}
            />
            <TextField
              name="declarations.guardian.nationalId"
              label="Their ID number"
              autoComplete="off"
              hint="The same ID number entered in the Family step."
              rules={{
                validate: (value: string) => {
                  const typed = compact(value);
                  if (!typed) return 'ID number is required';
                  const who = getValues('declarations.guardian.relationship') as string;
                  const path = who === 'FATHER' ? 'father.nationalId' : who === 'MOTHER' ? 'mother.nationalId' : who === 'GUARDIAN' ? 'guardian.nationalId' : '';
                  const expected = path ? compact(getValues(path)) : '';
                  return !expected || typed === expected || `This doesn’t match the ${who.toLowerCase()}’s ID number in the Family step`;
                },
              }}
            />
          </div>
        </div>
      </Panel>

      <section className="panel" aria-labelledby="verify-title">
        <div className="panel-head">
          <h2 id="verify-title">Verify and submit</h2>
          <p>This quick check protects the portal from automated misuse.</p>
        </div>
        {meta?.turnstile.siteKey ? (
          <div className="verify-box">
            <Turnstile ref={turnstileRef} siteKey={meta.turnstile.siteKey} action={meta.turnstile.action} onToken={onToken} onLoadError={onTurnstileError} />
            {turnstileFailed && (
              <div className="notice notice-danger">
                <CircleExclamationPoint size={20} aria-hidden />
                <p>The verification check couldn’t load. Check your internet connection, then reload this page — your answers are saved.</p>
              </div>
            )}
          </div>
        ) : (
          <div className="notice notice-info">
            <ShieldCheck size={20} aria-hidden />
            <p>{meta ? 'Human verification is switched off on this server (development mode).' : 'Connecting to the application server…'}</p>
          </div>
        )}
      </section>
    </>
  );
}
