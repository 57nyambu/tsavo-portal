import { Info } from 'lucide-react';
import { useWatch } from 'react-hook-form';
import { MoneyField, Panel, TextAreaField, TextField, YesNo } from '../components/fields';
import { needsLivingExplanation } from '../lib/payload';
import type { LifeStatus, LivesWith, ProviderKey, YesNo as YesNoValue } from '../lib/types';
import { rules } from '../lib/validation';

const PROVIDER_TITLES: Record<ProviderKey, string> = {
  father: 'Father’s income and assets',
  mother: 'Mother’s income and assets',
  guardian: 'Guardian’s income and assets',
};

function ProviderPanel({ who }: { who: ProviderKey }) {
  const base = `need.providers.${who}`;
  const [hasDisability, employed, ownsBusiness, ownsLand] = useWatch({
    name: [`${base}.hasDisability`, `${base}.employed`, `${base}.ownsBusiness`, `${base}.ownsLand`],
  }) as YesNoValue[];

  return (
    <Panel id={`f-need-providers-${who}`} title={PROVIDER_TITLES[who]} intro="Amounts are per month, in Kenya shillings.">
      <div className="fields">
        <div className="grid-3">
          <TextField name={`${base}.age`} label="Age" inputMode="numeric" rules={rules.whole('Age', { min: 15, max: 110 })} />
        </div>

        <YesNo name={`${base}.hasDisability`} label="Do they have a disability or a chronic illness?" />
        {hasDisability === 'YES' && (
          <TextAreaField
            name={`${base}.disabilityDetails`}
            label="Describe the disability or illness"
            rows={3}
            hint="You’ll upload a medical report or NCPWD card in the Documents step."
            rules={rules.text('Description', 500)}
          />
        )}

        <hr className="divider" />
        <YesNo name={`${base}.employed`} label="Are they in formal employment?" hint="A salaried job with a payslip." />
        {employed === 'YES' && (
          <div className="grid-3">
            <TextField name={`${base}.jobTitle`} label="Job title" upper rules={rules.text('Job title')} />
            <TextField name={`${base}.employer`} label="Employer" upper rules={rules.text('Employer', 120)} />
            <MoneyField name={`${base}.monthlySalary`} label="Monthly salary" rules={rules.whole('Monthly salary', { zeroHint: true })} />
          </div>
        )}

        <YesNo name={`${base}.ownsBusiness`} label="Do they own a business?" />
        {ownsBusiness === 'YES' && (
          <div className="grid-2">
            <TextField
              name={`${base}.businessDescription`}
              label="What is the business?"
              hint="For example: vegetable stall at Voi market."
              rules={rules.text('Business description', 300)}
            />
            <MoneyField name={`${base}.businessMonthlyIncome`} label="Average monthly income" rules={rules.whole('Business income', { zeroHint: true })} />
          </div>
        )}

        <YesNo name={`${base}.ownsLand`} label="Do they own land or a plot?" />
        {ownsLand === 'YES' && (
          <div className="grid-2">
            <TextField name={`${base}.landAcres`} label="Land size in acres" inputMode="decimal" hint="Use decimals for parts, e.g. 0.5" rules={rules.decimal('Land size', { positive: true })} />
            <TextField name={`${base}.crops`} label="Crops grown" hint="Write NONE if no crops are grown." rules={rules.text('Crops grown', 200)} />
          </div>
        )}

        <hr className="divider" />
        <h3 className="sub-head">Livestock owned</h3>
        <div className="grid-4">
          <TextField name={`${base}.cows`} label="Cows" inputMode="numeric" rules={rules.whole('Cows', { max: 100_000, zeroHint: true })} />
          <TextField name={`${base}.goats`} label="Goats" inputMode="numeric" rules={rules.whole('Goats', { max: 100_000, zeroHint: true })} />
          <TextField name={`${base}.sheep`} label="Sheep" inputMode="numeric" rules={rules.whole('Sheep', { max: 100_000, zeroHint: true })} />
          <TextField name={`${base}.donkeys`} label="Donkeys" inputMode="numeric" rules={rules.whole('Donkeys', { max: 100_000, zeroHint: true })} />
        </div>
        <div className="grid-2">
          <MoneyField
            name={`${base}.farmMonthlyIncome`}
            label="Income from land and livestock"
            hint="Monthly average. Enter 0 if none."
            rules={rules.whole('Income from land and livestock', { zeroHint: true })}
          />
          <MoneyField
            name={`${base}.otherMonthlyIncome`}
            label="Casual labour and other income"
            hint="Monthly average. Enter 0 if none."
            rules={rules.whole('Other income', { zeroHint: true })}
          />
        </div>
        <TextField
          name={`${base}.otherIncomeDetails`}
          label="Describe the casual labour or other income"
          optional
          rules={rules.optional('Description', 300)}
        />
      </div>
    </Panel>
  );
}

export function NeedStep() {
  const [father, mother, livesWith, together, priorSupport, hasDisability, inheritance] = useWatch({
    name: ['father.lifeStatus', 'mother.lifeStatus', 'livesWith', 'parentsLivingTogether', 'need.priorSupport', 'need.hasDisability', 'need.inheritance'],
  }) as [LifeStatus, LifeStatus, LivesWith, YesNoValue, YesNoValue, YesNoValue, YesNoValue];

  const providers: ProviderKey[] = [];
  if (father === 'LIVING') providers.push('father');
  if (mother === 'LIVING') providers.push('mother');
  if (livesWith === 'GUARDIAN') providers.push('guardian');

  return (
    <>
      <Panel id="f-need-statement" title="Why are you applying?">
        <TextAreaField
          name="need.motivation"
          label="Motivation statement"
          rows={8}
          hint="In the applicant’s own words: the family’s situation, the applicant’s goals, and how this scholarship would help."
          count={{ min: 250, max: 1500 }}
          rules={rules.longText('Motivation statement', 250, 1500)}
        />
      </Panel>

      <Panel id="f-need-circumstances" title="Support and circumstances">
        <div className="fields">
          <YesNo name="need.priorSupport" label="Has the applicant received a bursary, scholarship or other financial support before?" />
          {priorSupport === 'YES' && (
            <TextAreaField name="need.priorSupportDetails" label="Who gave the support, and how much?" rows={3} rules={rules.text('Details', 500)} />
          )}

          <YesNo name="need.hasDisability" label="Does the applicant have a physical disability or a chronic illness?" />
          {hasDisability === 'YES' && (
            <TextAreaField
              name="need.disabilityDetails"
              label="Describe the disability or illness"
              rows={3}
              hint="You’ll upload a medical report or NCPWD card in the Documents step."
              rules={rules.text('Details', 500)}
            />
          )}

          <YesNo name="need.inheritance" label="Is the applicant entitled to any inheritance, from parents, guardians or anyone else?" />
          {inheritance === 'YES' && (
            <TextAreaField name="need.inheritanceDetails" label="Describe the inheritance" rows={3} rules={rules.text('Details', 500)} />
          )}

          {needsLivingExplanation({ livesWith, parentsLivingTogether: together }) && (
            <TextAreaField
              name="need.livingArrangementExplanation"
              label="Explain the applicant’s living arrangement"
              rows={4}
              hint="Why the applicant does not live with both parents, and since when."
              rules={rules.text('Explanation', 1000)}
            />
          )}
        </div>
      </Panel>

      {providers.length === 0 ? (
        <div className="notice notice-info" style={{ marginTop: 20 }}>
          <Info size={20} aria-hidden />
          <p>Complete the Family step first. Income questions appear for each living parent and for the guardian.</p>
        </div>
      ) : (
        providers.map((who) => <ProviderPanel key={who} who={who} />)
      )}
    </>
  );
}
