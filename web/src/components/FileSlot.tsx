import { CircleCheck, CircleExclamationPoint, FileText, LoaderCircle, Upload, X } from 'lucide-react';
import { useEffect, useState, type ChangeEvent } from 'react';
import type { DocumentSlot } from '../lib/documents';
import { fieldId, formatBytes } from '../lib/format';
import { isImageFile, isPdfFile, prepareFile } from '../lib/image';
import type { FormValues, PickedFile } from '../lib/types';
import { cx } from './fields';

const MB = 1024 * 1024;
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url ? (
    <img className="file-thumb" src={url} alt="" />
  ) : (
    <span className="file-thumb" aria-hidden>
      <FileText size={22} />
    </span>
  );
}

interface FileSlotProps {
  slot: DocumentSlot;
  values: FormValues;
  files: PickedFile[];
  error?: string;
  onChange: (files: PickedFile[]) => void;
}

export function FileSlot({ slot, values, files, error, onChange }: FileSlotProps) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const id = fieldId(`documents.${slot.key}`);
  const allowsPdf = slot.kinds.includes('pdf');
  const remaining = slot.maxFiles - files.length;
  const message = problem ?? (files.length ? undefined : error);

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!chosen.length) return;

    setBusy(true);
    setProblem(null);
    const problems: string[] = [];
    const next = [...files];

    for (const raw of chosen.slice(0, remaining)) {
      const pdf = isPdfFile(raw);
      if (pdf && !allowsPdf) {
        problems.push(`“${raw.name}” is a PDF. This one must be a photo (JPG or PNG).`);
        continue;
      }
      if (!pdf && !isImageFile(raw)) {
        problems.push(`“${raw.name}” can’t be used. Choose a JPG or PNG photo${allowsPdf ? ', or a PDF' : ''}.`);
        continue;
      }
      const prepared = await prepareFile(raw, slot.key === 'passportPhoto' ? 1200 : 2200);
      if (!isPdfFile(prepared) && !/^image\/(jpeg|png|webp)$/.test(prepared.type)) {
        problems.push(`“${raw.name}” is in a photo format this browser can’t read. Take a screenshot of it, or save it as JPG, and try again.`);
        continue;
      }
      if (prepared.size > slot.maxMb * MB) {
        problems.push(`“${raw.name}” is ${formatBytes(prepared.size)}. Each file must be under ${slot.maxMb} MB.`);
        continue;
      }
      next.push({ id: newId(), file: prepared });
    }
    if (chosen.length > remaining) problems.push(`You can add up to ${slot.maxFiles} file${slot.maxFiles > 1 ? 's' : ''} here.`);

    onChange(next);
    setBusy(false);
    if (problems.length) setProblem(problems.join(' '));
  }

  const complete = files.length > 0;
  return (
    <div className={cx('file-slot', complete && 'is-complete', message && 'has-error')}>
      <div className="file-slot-head">
        <div>
          <div className="file-slot-title" id={`${id}-label`}>
            {slot.label}
          </div>
          <p className="file-slot-hint" id={`${id}-hint`}>
            {slot.hint(values)}
          </p>
        </div>
        {complete ? (
          <span className="file-slot-status">
            <CircleCheck size={16} aria-hidden /> Added
          </span>
        ) : (
          <span className="file-slot-status is-pending">Required</span>
        )}
      </div>

      {files.length > 0 && (
        <ul className="file-list" aria-label={`${slot.label}: files added`}>
          {files.map((picked) => (
            <li className="file-item" key={picked.id}>
              <Thumb file={picked.file} />
              <div style={{ minWidth: 0 }}>
                <div className="file-name">{picked.file.name}</div>
                <div className="file-meta">{formatBytes(picked.file.size)}</div>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove ${picked.file.name}`}
                onClick={() => onChange(files.filter((item) => item.id !== picked.id))}
              >
                <X size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {remaining > 0 && (
        <div className="file-actions">
          <label className={cx('btn btn-secondary btn-small file-picker')} aria-disabled={busy || undefined}>
            {busy ? <LoaderCircle size={16} className="spin" aria-hidden /> : <Upload size={16} aria-hidden />}
            {busy ? 'Preparing…' : files.length ? 'Add another file' : 'Take photo or choose file'}
            <input
              id={id}
              type="file"
              accept={allowsPdf ? 'image/jpeg,image/png,image/webp,application/pdf' : 'image/jpeg,image/png,image/webp'}
              multiple={remaining > 1}
              disabled={busy}
              aria-labelledby={`${id}-label`}
              aria-describedby={cx(`${id}-hint`, message && `${id}-error`)}
              onChange={add}
            />
          </label>
          <span className="file-rules">
            {allowsPdf ? 'JPG, PNG or PDF' : 'JPG or PNG'} · up to {slot.maxFiles} file{slot.maxFiles > 1 ? 's' : ''}, {slot.maxMb} MB each
          </span>
        </div>
      )}

      {message && (
        <p className="field-error" id={`${id}-error`}>
          <CircleExclamationPoint size={16} aria-hidden />
          <span>{message}</span>
        </p>
      )}
    </div>
  );
}
