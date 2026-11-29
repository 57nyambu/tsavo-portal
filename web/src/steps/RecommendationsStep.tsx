import { Printer } from 'lucide-react';
import { useWatch } from 'react-hook-form';
import { FileSlot } from '../components/FileSlot';
import { Panel, RadioGroup, TextField } from '../components/fields';
import { RELIGIOUS_TITLES } from '../lib/constants';
import { slotFor, type DocumentKey, type FilesState } from '../lib/documents';
import type { FormValues, PickedFile } from '../lib/types';
import { rules } from '../lib/validation';

interface Props {
  files: FilesState;
  fileErrors: Record<string, string>;
  onFilesChange: (key: DocumentKey, files: PickedFile[]) => void;
}

export function RecommendationsStep({ files, fileErrors, onFilesChange }: Props) {
  const values = useWatch() as FormValues;
  const slot = (key: DocumentKey) => (
    <div style={{ marginTop: 20 }}>
      <FileSlot slot={slotFor(key)} values={values} files={files[key] ?? []} error={fileErrors[key]} onChange={(list) => onFilesChange(key, list)} />
    </div>
  );

  return (
    <>
      <div className="panel">
        <div className="panel-head">
          <h2>How recommendations work</h2>
          <p>
            Each of the three people below fills in their part of the recommendation form, signs it and adds their official stamp.
            Then you photograph each completed page and add it here. You can use the recommendation pages of the official PDF form,
            or print the form from this portal — it fills in the applicant’s details for you.
          </p>
        </div>
        <a className="btn btn-secondary" href="/recommendation-form" target="_blank" rel="noopener">
          <Printer size={18} aria-hidden /> Print the recommendation form
        </a>
      </div>

      <Panel id="f-recommendations-headTeacher" title="Junior school head teacher" intro="Confirms the applicant’s performance, character and need.">
        <div className="grid-2">
          <TextField name="recommendations.headTeacher.fullName" label="Full name" upper rules={rules.text('Full name')} />
          <TextField name="recommendations.headTeacher.tscNumber" label="TSC number" optional upper rules={rules.optional('TSC number', 20)} />
          <TextField
            name="recommendations.headTeacher.phone"
            label="Mobile number"
            type="tel"
            inputMode="tel"
            hint="We may call to confirm the recommendation."
            rules={rules.phone('Mobile number')}
          />
          <TextField
            name="recommendations.headTeacher.email"
            label="Email address"
            optional
            type="email"
            inputMode="email"
            rules={rules.email('Email address', { optional: true })}
          />
        </div>
        {slot('recommendationHeadTeacher')}
      </Panel>

      <Panel id="f-recommendations-chief" title="Area chief or assistant chief" intro="Confirms the family’s household and financial circumstances.">
        <div className="fields">
          <RadioGroup
            name="recommendations.chief.title"
            label="Title"
            rules={rules.choice('Select a title')}
            options={[
              { value: 'CHIEF', label: 'Chief' },
              { value: 'ASSISTANT_CHIEF', label: 'Assistant Chief' },
            ]}
          />
          <div className="grid-2">
            <TextField name="recommendations.chief.fullName" label="Full name" upper rules={rules.text('Full name')} />
            <TextField name="recommendations.chief.location" label="Administrative location" upper rules={rules.text('Administrative location')} />
            <TextField name="recommendations.chief.phone" label="Mobile number" type="tel" inputMode="tel" rules={rules.phone('Mobile number')} />
          </div>
        </div>
        {slot('recommendationChief')}
      </Panel>

      <Panel id="f-recommendations-religiousLeader" title="Religious leader" intro="A bishop, pastor, priest, imam or other leader who knows the family.">
        <div className="grid-2">
          <TextField
            name="recommendations.religiousLeader.title"
            label="Title"
            upper
            list="religious-titles"
            hint="For example: Pastor, Imam."
            rules={rules.text('Title', 40)}
          />
          <TextField name="recommendations.religiousLeader.fullName" label="Full name" upper rules={rules.text('Full name')} />
          <TextField
            name="recommendations.religiousLeader.institution"
            label="Church, mosque or faith institution"
            upper
            rules={rules.text('Faith institution', 120)}
          />
          <TextField name="recommendations.religiousLeader.phone" label="Mobile number" type="tel" inputMode="tel" rules={rules.phone('Mobile number')} />
        </div>
        <datalist id="religious-titles">
          {RELIGIOUS_TITLES.map((title) => (
            <option key={title} value={title} />
          ))}
        </datalist>
        {slot('recommendationReligious')}
      </Panel>
    </>
  );
}
