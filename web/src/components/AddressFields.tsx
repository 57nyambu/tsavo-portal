import { Copy } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { COUNTIES, TAITA_TAVETA_AREAS, TAITA_TAVETA_COUNTY } from '../lib/constants';
import { fieldId } from '../lib/format';
import type { AddressValues } from '../lib/types';
import { rules } from '../lib/validation';
import { SelectField, TextField } from './fields';

const KEYS: (keyof AddressValues)[] = ['county', 'subCounty', 'ward', 'location', 'subLocation'];

const normalizeArea = (value: string) => value.trim().toLowerCase().replace(/['’`]/g, '').replace(/[\s/-]/g, '');

/** County → constituency/sub-county → ward → location → village/sub-location. */
export function AddressFields({
  base,
  copyFrom,
  fixedCounty,
}: {
  base: string;
  copyFrom?: { path: string; label: string };
  fixedCounty?: string;
}) {
  const { getValues, register, setValue } = useFormContext();
  const [countyValue, subCountyValue, wardValue, subLocationValue] = useWatch({
    name: [`${base}.county`, `${base}.subCounty`, `${base}.ward`, `${base}.subLocation`],
  }) as [string | undefined, string | undefined, string | undefined, string | undefined];
  const county = countyValue ?? '';
  const subCounty = subCountyValue ?? '';
  const ward = wardValue ?? '';
  const subLocation = subLocationValue ?? '';
  const countyId = fieldId(`${base}.county`);

  const isTaitaTaveta = county === TAITA_TAVETA_COUNTY;
  const subCounties = Object.keys(TAITA_TAVETA_AREAS);
  const matchedSubCounty = subCounties.find((name) => normalizeArea(name) === normalizeArea(subCounty));
  const wardOptions = matchedSubCounty ? Object.keys(TAITA_TAVETA_AREAS[matchedSubCounty]) : [];
  const matchedWard = wardOptions.find((name) => normalizeArea(name) === normalizeArea(ward));
  const villageOptions = matchedSubCounty && matchedWard ? TAITA_TAVETA_AREAS[matchedSubCounty][matchedWard] : [];
  const savedVillage = subLocation && !villageOptions.some((name) => normalizeArea(name) === normalizeArea(subLocation)) ? subLocation : '';
  const previousSubCounty = useRef(subCounty);
  const previousWard = useRef(ward);

  useEffect(() => {
    if (fixedCounty && county !== fixedCounty) {
      setValue(`${base}.county`, fixedCounty);
      return;
    }

    if (isTaitaTaveta && matchedSubCounty && subCounty !== matchedSubCounty) {
      setValue(`${base}.subCounty`, matchedSubCounty);
    }
    if (isTaitaTaveta && matchedWard && ward !== matchedWard) {
      setValue(`${base}.ward`, matchedWard);
    }

    const subCountyChanged =
      Boolean(previousSubCounty.current) && normalizeArea(previousSubCounty.current) !== normalizeArea(subCounty);
    previousSubCounty.current = subCounty;
    if (subCountyChanged) {
      setValue(`${base}.ward`, '');
      setValue(`${base}.location`, '');
      setValue(`${base}.subLocation`, '');
      previousWard.current = '';
      return;
    }

    const wardChanged = Boolean(previousWard.current) && normalizeArea(previousWard.current) !== normalizeArea(ward);
    previousWard.current = ward;
    if (wardChanged) {
      setValue(`${base}.location`, '');
      setValue(`${base}.subLocation`, '');
    }

    if (isTaitaTaveta && subCounty && !matchedSubCounty) {
      setValue(`${base}.subCounty`, '');
      setValue(`${base}.ward`, '');
      setValue(`${base}.location`, '');
      setValue(`${base}.subLocation`, '');
      previousWard.current = '';
    } else if (isTaitaTaveta && ward && !matchedWard) {
      setValue(`${base}.ward`, '');
      setValue(`${base}.location`, '');
      setValue(`${base}.subLocation`, '');
    }
  }, [base, county, fixedCounty, isTaitaTaveta, matchedSubCounty, matchedWard, setValue, subCounty, ward]);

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
        {fixedCounty ? (
          <div className="field">
            <span className="field-label" id={countyId}>
              County
            </span>
            <output className="input" aria-labelledby={countyId}>
              {fixedCounty}
            </output>
            <input type="hidden" {...register(`${base}.county`, rules.choice('Select a county'))} />
          </div>
        ) : (
          <SelectField name={`${base}.county`} label="County" options={COUNTIES} rules={rules.choice('Select a county')} />
        )}
        {isTaitaTaveta ? (
          <>
            <SelectField
              name={`${base}.subCounty`}
              label="Constituency / sub-county"
              options={subCounties}
              placeholder="Select a constituency"
              rules={rules.choice('Select a constituency / sub-county')}
            />
            <SelectField
              name={`${base}.ward`}
              label="Ward"
              options={wardOptions}
              placeholder={matchedSubCounty ? 'Select a ward' : 'Select a constituency first'}
              disabled={!matchedSubCounty}
              rules={rules.choice('Select a ward')}
            />
          </>
        ) : (
          <>
            <TextField name={`${base}.subCounty`} label="Sub-county" upper rules={rules.text('Sub-county', 60)} />
            <TextField name={`${base}.ward`} label="Ward" upper rules={rules.text('Ward', 60)} />
          </>
        )}
        <TextField name={`${base}.location`} label="Location" upper rules={rules.text('Location', 60)} />
        {isTaitaTaveta ? (
          <SelectField
            name={`${base}.subLocation`}
            label="Village / sub-location"
            options={[...(savedVillage ? [{ value: savedVillage, label: `${savedVillage} (saved value)` }] : []), ...villageOptions]}
            placeholder={matchedWard ? 'Select a village / sub-location' : 'Select a ward first'}
            disabled={!matchedWard}
            rules={rules.choice('Select a village / sub-location')}
          />
        ) : (
          <TextField name={`${base}.subLocation`} label="Sub-location" upper rules={rules.text('Sub-location', 60)} />
        )}
      </div>
    </div>
  );
}
