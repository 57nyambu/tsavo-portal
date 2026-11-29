import { Camera } from 'lucide-react';
import { useWatch } from 'react-hook-form';
import { FileSlot } from '../components/FileSlot';
import { applicableSlots, GROUP_TITLES, type DocumentGroup, type DocumentKey, type FilesState } from '../lib/documents';
import type { FormValues, PickedFile } from '../lib/types';

interface Props {
  files: FilesState;
  fileErrors: Record<string, string>;
  onFilesChange: (key: DocumentKey, files: PickedFile[]) => void;
}

export function DocumentsStep({ files, fileErrors, onFilesChange }: Props) {
  const values = useWatch() as FormValues;
  const slots = applicableSlots(values, 'non-recommendation');
  const groups = [...new Set(slots.map((slot) => slot.group))] as DocumentGroup[];
  const added = slots.filter((slot) => files[slot.key]?.length).length;

  return (
    <>
      <div className="notice notice-info">
        <Camera size={20} aria-hidden />
        <div>
          <p>
            <strong>Take each photo in good light, flat and straight on, so every word can be read.</strong>
          </p>
          <p>Photos are made smaller on your phone before they are sent, so they upload quickly on mobile data.</p>
        </div>
      </div>

      {groups.map((group) => (
        <section className="panel" key={group} aria-labelledby={`docs-${group}`}>
          <div className="panel-head">
            <h2 id={`docs-${group}`}>{GROUP_TITLES[group]}</h2>
          </div>
          {slots
            .filter((slot) => slot.group === group)
            .map((slot) => (
              <FileSlot
                key={slot.key}
                slot={slot}
                values={values}
                files={files[slot.key] ?? []}
                error={fileErrors[slot.key]}
                onChange={(list) => onFilesChange(slot.key, list)}
              />
            ))}
        </section>
      ))}

      <p className="field-hint" style={{ marginTop: 16 }} aria-live="polite">
        {added} of {slots.length} documents added.
      </p>
    </>
  );
}
