import { Copy } from 'lucide-react';
import { useFormContext, useWatch } from 'react-hook-form';
import { AREA_SUGGESTIONS, COUNTIES } from '../lib/constants';
import { fieldId } from '../lib/format';
import type { AddressValues } from '../lib/types';
import { rules } from '../lib/validation';
import { SelectField, TextField } from './fields';

const KEYS: (keyof AddressValues)[] = ['county', 'subCounty', 'ward', 'location', 'subLocation'];

/** County → sub-county → ward → location → sub-location, with Taita-Taveta suggestions. */
export function AddressFields({ base, copyFrom }: { base: string; copyFrom?: { path: string; label: string } }) {
  const { getValues, setValue } = useFormContext();
  const [county, subCounty] = useWatch({ name: [`${base}.county`, `${base}.subCounty`] }) as [string, string];
  const listId = fieldId(base);

  const areas = AREA_SUGGESTIONS[county];
  const subCounties = areas ? Object.keys(areas) : [];
  const matched = subCounties.find((name) => name.toLowerCase() === (subCounty ?? '').trim().toLowerCase());
  const wards = areas ? (matched ? areas[matched] : Object.values(areas).flat()) : [];

  const copy = () => {
    const source = getValues(copyFrom!.path) as AddressValues;
    for (const key of KEYS) setValue(`${base}.${key}`, source?.[key] ?? '', { shouldDirty: true, shouldValidate: Boolean(source?.[key]) });
  };

  return (
    <div className="fields">
      {copyFrom && (
        <div>
          <button type="button" className="btn btn-secondary btn-small" onClick={copy}>
            <Copy size={16} aria-hidden /> Same as {copyFrom.label}
          </button>
        </div>
      )}
      <div className="grid-2">
        <SelectField name={`${base}.county`} label="County" options={COUNTIES} rules={rules.choice('Select a county')} />
        <TextField
          name={`${base}.subCounty`}
          label="Sub-county"
          upper
          list={subCounties.length ? `${listId}-subcounties` : undefined}
          rules={rules.text('Sub-county', 60)}
        />
        <TextField name={`${base}.ward`} label="Ward" upper list={wards.length ? `${listId}-wards` : undefined} rules={rules.text('Ward', 60)} />
        <TextField name={`${base}.location`} label="Location" upper rules={rules.text('Location', 60)} />
        <TextField name={`${base}.subLocation`} label="Sub-location" upper rules={rules.text('Sub-location', 60)} />
      </div>
      {subCounties.length > 0 && (
        <datalist id={`${listId}-subcounties`}>
          {subCounties.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      )}
      {wards.length > 0 && (
        <datalist id={`${listId}-wards`}>
          {wards.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      )}
    </div>
  );
}
