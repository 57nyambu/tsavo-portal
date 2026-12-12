import { AddressFields } from '../components/AddressFields';
import { MoneyField, Panel, RadioGroup, TextField } from '../components/fields';
import { TAITA_TAVETA_COUNTY } from '../lib/constants';
import { rules } from '../lib/validation';

export function StudentStep({ intakeYear }: { intakeYear: number }) {
  return (
    <>
      <Panel id="f-applicant" title="About the applicant" intro="Write names exactly as they appear on the KJSEA result slip.">
        <div className="fields">
          <div className="grid-3">
            <TextField name="applicant.firstName" label="First name" upper autoComplete="given-name" rules={rules.text('First name', 40)} />
            <TextField name="applicant.middleName" label="Middle name" optional upper autoComplete="additional-name" rules={rules.optional('Middle name', 40)} />
            <TextField name="applicant.surname" label="Surname" upper autoComplete="family-name" rules={rules.text('Surname', 40)} />
          </div>
          <div className="grid-2">
            <RadioGroup
              name="applicant.gender"
              label="Gender"
              rules={rules.choice('Select the applicant’s gender')}
              options={[
                { value: 'FEMALE', label: 'Female' },
                { value: 'MALE', label: 'Male' },
              ]}
            />
            <TextField
              name="applicant.dateOfBirth"
              label="Date of birth"
              type="date"
              min={`${intakeYear - 20}-01-01`}
              max={`${intakeYear - 11}-12-31`}
              rules={rules.dateOfBirth(intakeYear)}
            />
          </div>
        </div>
      </Panel>

      <Panel id="f-applicant-residence" title="Home address" intro="Where the applicant lives with their family.">
        <div className="fields">
          <div className="grid-2">
            <TextField name="applicant.postalAddress" label="Postal address" upper placeholder="P.O. Box 123-80300" rules={rules.text('Postal address')} />
            <TextField name="applicant.town" label="Town or city" upper rules={rules.text('Town or city', 60)} />
          </div>
          <AddressFields base="applicant.residence" fixedCounty={TAITA_TAVETA_COUNTY} />
        </div>
      </Panel>

      <Panel id="f-juniorSchool" title="Junior school (Grade 9)" intro="The school where the applicant sat the KJSEA in 2025.">
        <div className="fields">
          <TextField name="juniorSchool.name" label="Name of junior school" upper rules={rules.text('Junior school name', 120)} />
          <div className="grid-2">
            <TextField name="juniorSchool.postalAddress" label="School postal address" upper rules={rules.text('School postal address')} />
            <TextField name="juniorSchool.town" label="Town or city" upper rules={rules.text('Town or city', 60)} />
            <TextField name="juniorSchool.phone" label="School telephone" type="tel" inputMode="tel" rules={rules.phone('School telephone')} />
            <TextField
              name="juniorSchool.altPhone"
              label="Alternative telephone"
              optional
              type="tel"
              inputMode="tel"
              rules={rules.phone('Alternative telephone', { optional: true })}
            />
          </div>
          <h3 className="sub-head">Where the school is</h3>
          <AddressFields base="juniorSchool.address" copyFrom={{ path: 'applicant.residence', label: 'the applicant’s home area' }} />
        </div>
      </Panel>

      <Panel id="f-kjsea" title="KJSEA 2025 results" intro="Only candidates who scored Exceeding Expectations (EE1 or EE2) are eligible.">
        <div className="fields">
          <div className="grid-2">
            <TextField
              name="kjsea.indexNumber"
              label="KJSEA index number"
              inputMode="text"
              autoComplete="off"
              hint="As printed on the result slip."
              rules={rules.kjseaIndex()}
            />
            <TextField
              name="kjsea.points"
              label="Total points or score"
              inputMode="decimal"
              autoComplete="off"
              hint="As printed on the result slip."
              rules={rules.decimal('Total points or score', { max: 1000 })}
            />
          </div>
          <RadioGroup
            name="kjsea.performanceLevel"
            label="Overall performance level"
            rules={rules.choice('Select the performance level on the result slip')}
            options={[
              { value: 'EE1', label: 'Exceeding Expectations 1 (EE1)' },
              { value: 'EE2', label: 'Exceeding Expectations 2 (EE2)' },
            ]}
          />
        </div>
      </Panel>

      <Panel id="f-seniorSchool" title="Senior school placement" intro="The senior school the applicant has been called to for Grade 10.">
        <div className="fields">
          <TextField name="seniorSchool.name" label="Senior school called to" upper rules={rules.text('Senior school name', 120)} />
          <div className="grid-2">
            <TextField
              name="seniorSchool.admissionNumber"
              label="Admission number"
              optional
              upper
              hint="Leave blank if the school has not given one yet."
              rules={rules.optional('Admission number', 30)}
            />
            <MoneyField
              name="seniorSchool.annualFees"
              label="2026 fees for the year"
              hint="The total on the school’s 2026 fee structure."
              rules={rules.whole('Annual fees', { min: 1, max: 1_000_000 })}
            />
          </div>
          <RadioGroup
            name="seniorSchool.contactRole"
            label="Who at the senior school can we contact?"
            rules={rules.choice('Select the contact person’s role')}
            options={[
              { value: 'BURSAR', label: 'Bursar' },
              { value: 'CLASS_TEACHER', label: 'Class teacher' },
              { value: 'PRINCIPAL', label: 'Principal' },
            ]}
          />
          <div className="grid-2">
            <TextField name="seniorSchool.contactName" label="Their full name" upper rules={rules.text('Contact person’s name')} />
            <TextField
              name="seniorSchool.contactPhone"
              label="Their phone number"
              type="tel"
              inputMode="tel"
              rules={rules.phone('Contact person’s phone')}
            />
          </div>
        </div>
      </Panel>
    </>
  );
}
