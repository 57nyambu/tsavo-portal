import { Info, Plus, Trash } from 'lucide-react';
import { useFieldArray, useWatch } from 'react-hook-form';
import { AddressFields } from '../components/AddressFields';
import { Panel, RadioGroup, SelectField, TextField, YesNo, type Option } from '../components/fields';
import { GUARDIAN_RELATIONSHIPS } from '../lib/constants';
import type { LifeStatus } from '../lib/types';
import { rules } from '../lib/validation';

const HOME = { path: 'applicant.residence', label: 'the applicant’s home address' };

function ParentPanel({ who }: { who: 'father' | 'mother' }) {
  const status = useWatch({ name: `${who}.lifeStatus` }) as LifeStatus;
  const title = who === 'father' ? 'Father' : 'Mother';
  const unknown = status === 'UNKNOWN';

  return (
    <Panel id={`f-${who}`} title={title}>
      <div className="fields">
        <RadioGroup
          name={`${who}.lifeStatus`}
          label={`Is the applicant’s ${who} living?`}
          rules={rules.choice('Select an answer')}
          options={[
            { value: 'LIVING', label: 'Living' },
            { value: 'DECEASED', label: 'Deceased' },
            { value: 'UNKNOWN', label: 'Unknown or not in contact' },
          ]}
        />

        {status && (
          <div className="grid-3">
            <TextField name={`${who}.firstName`} label="First name" upper optional={unknown} rules={unknown ? rules.optional('First name', 40) : rules.text('First name', 40)} />
            <TextField name={`${who}.middleName`} label="Middle name" upper optional rules={rules.optional('Middle name', 40)} />
            <TextField name={`${who}.surname`} label="Surname" upper optional={unknown} rules={unknown ? rules.optional('Surname', 40) : rules.text('Surname', 40)} />
          </div>
        )}

        {status === 'LIVING' && (
          <>
            <div className="grid-2">
              <TextField name={`${who}.nationalId`} label="National ID or passport number" autoComplete="off" rules={rules.nationalId()} />
              <TextField
                name={`${who}.phone`}
                label="Phone number"
                optional
                type="tel"
                inputMode="tel"
                hint="Leave blank if they don’t have a phone."
                rules={rules.phone('Phone number', { optional: true })}
              />
            </div>
            <TextField
              name={`${who}.incomeSource`}
              label="Main source of income"
              upper
              hint="For example: casual labour, farming, small business, teacher."
              rules={rules.text('Source of income', 120)}
            />
            <h3 className="sub-head">Where they live</h3>
            <AddressFields base={`${who}.address`} copyFrom={HOME} />
          </>
        )}

        {status === 'DECEASED' && (
          <>
            <TextField
              name={`${who}.nationalId`}
              label="National ID number"
              optional
              autoComplete="off"
              rules={rules.nationalId('ID number', { optional: true })}
            />
            <div className="notice notice-info">
              <Info size={20} aria-hidden />
              <p>You’ll upload the death certificate or burial permit in the Documents step.</p>
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}

function LivingArrangementPanel() {
  const [father, mother, together] = useWatch({ name: ['father.lifeStatus', 'mother.lifeStatus', 'parentsLivingTogether'] }) as [LifeStatus, LifeStatus, string];
  const bothLiving = father === 'LIVING' && mother === 'LIVING';

  const options: Option[] = [];
  if (bothLiving && together === 'YES') options.push({ value: 'BOTH_PARENTS', label: 'Both parents' });
  if (father === 'LIVING') options.push({ value: 'FATHER', label: 'Father only' });
  if (mother === 'LIVING') options.push({ value: 'MOTHER', label: 'Mother only' });
  options.push({ value: 'GUARDIAN', label: 'A guardian', hint: 'A relative or another adult who takes care of the applicant' });

  return (
    <Panel id="f-living-arrangement" title="Living arrangement">
      <div className="fields">
        {bothLiving && <YesNo name="parentsLivingTogether" label="Do the applicant’s parents live together?" />}
        {father && mother ? (
          <RadioGroup
            name="livesWith"
            label="Who does the applicant live with?"
            stack
            options={options}
            rules={rules.oneOf(
              options.map((option) => option.value),
              'Select who the applicant lives with',
            )}
          />
        ) : (
          <p className="field-hint">Answer the questions about the father and mother first.</p>
        )}
      </div>
    </Panel>
  );
}

function GuardianPanel() {
  return (
    <Panel id="f-guardian" title="Guardian" intro="The adult the applicant lives with and who takes care of them.">
      <div className="fields">
        <div className="grid-3">
          <TextField name="guardian.firstName" label="First name" upper rules={rules.text('First name', 40)} />
          <TextField name="guardian.middleName" label="Middle name" upper optional rules={rules.optional('Middle name', 40)} />
          <TextField name="guardian.surname" label="Surname" upper rules={rules.text('Surname', 40)} />
        </div>
        <div className="grid-2">
          <TextField name="guardian.nationalId" label="National ID or passport number" autoComplete="off" rules={rules.nationalId()} />
          <TextField
            name="guardian.relationship"
            label="Relationship to the applicant"
            upper
            list="guardian-relationships"
            hint="For example: grandmother, aunt, elder brother."
            rules={rules.text('Relationship', 40)}
          />
          <TextField name="guardian.phone" label="Phone number" type="tel" inputMode="tel" rules={rules.phone('Phone number')} />
          <TextField
            name="guardian.incomeSource"
            label="Main source of income"
            upper
            hint="For example: casual labour, farming, small business."
            rules={rules.text('Source of income', 120)}
          />
        </div>
        <datalist id="guardian-relationships">
          {GUARDIAN_RELATIONSHIPS.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <h3 className="sub-head">Where they live</h3>
        <AddressFields base="guardian.address" copyFrom={HOME} />
      </div>
    </Panel>
  );
}

function SiblingsPanel() {
  const { fields, append, remove } = useFieldArray({ name: 'siblings' });
  return (
    <Panel id="f-siblings" title="Brothers and sisters" intro="List all of them, starting from the oldest. Leave this empty if the applicant has none.">
      {fields.length === 0 ? (
        <p className="empty-state">No brothers or sisters added.</p>
      ) : (
        <ol className="repeat-list">
          {fields.map((field, index) => (
            <li key={field.id} className="repeat-item">
              <div className="repeat-item-head">
                <span>Brother or sister {index + 1}</span>
                <button type="button" className="btn btn-quiet btn-small" onClick={() => remove(index)}>
                  <Trash size={16} aria-hidden /> Remove
                </button>
              </div>
              <div className="grid-2">
                <TextField name={`siblings.${index}.name`} label="Full name" upper rules={rules.text('Full name')} />
                <TextField name={`siblings.${index}.age`} label="Age" inputMode="numeric" rules={rules.whole('Age', { max: 80 })} />
                <TextField
                  name={`siblings.${index}.institution`}
                  label="School, university or workplace"
                  upper
                  hint="Write NONE if not in school or working."
                  rules={rules.text('School or workplace', 120)}
                />
                <TextField name={`siblings.${index}.level`} label="Class, year or occupation" upper rules={rules.text('Class or occupation', 60)} />
              </div>
            </li>
          ))}
        </ol>
      )}
      {fields.length < 20 && (
        <button type="button" className="btn btn-secondary" onClick={() => append({ name: '', age: '', institution: '', level: '' })}>
          <Plus size={18} aria-hidden /> Add a brother or sister
        </button>
      )}
    </Panel>
  );
}

function ContactPanel() {
  return (
    <Panel id="f-contact" title="Contact for this application" intro="We send the confirmation and any interview invitation here, so use details you check often.">
      <div className="grid-2">
        <TextField name="contact.name" label="Full name" upper autoComplete="name" rules={rules.text('Full name')} />
        <SelectField
          name="contact.relationship"
          label="Relationship to the applicant"
          rules={rules.choice('Select the relationship')}
          options={[
            { value: 'MOTHER', label: 'Mother' },
            { value: 'FATHER', label: 'Father' },
            { value: 'GUARDIAN', label: 'Guardian' },
            { value: 'OTHER', label: 'Other (relative, teacher…)' },
          ]}
        />
        <TextField
          name="contact.phone"
          label="Mobile number"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          hint="A WhatsApp number if possible."
          rules={rules.phone('Mobile number', { mobile: true })}
        />
        <TextField name="contact.email" label="Email address" type="email" inputMode="email" autoComplete="email" rules={rules.email()} />
      </div>
    </Panel>
  );
}

export function FamilyStep() {
  const livesWith = useWatch({ name: 'livesWith' }) as string;
  return (
    <>
      <ParentPanel who="father" />
      <ParentPanel who="mother" />
      <LivingArrangementPanel />
      {livesWith === 'GUARDIAN' && <GuardianPanel />}
      <SiblingsPanel />
      <ContactPanel />
    </>
  );
}
