import { CircleExclamationPoint } from 'lucide-react';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { get, useFormContext, useFormState, useWatch, type RegisterOptions } from 'react-hook-form';
import { fieldId } from '../lib/format';
import { rules as r } from '../lib/validation';

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/**
 * `register` plus live re-validation: once a field shows an error, it is re-checked on every
 * change so the message clears while the user types the fix. Errors are first shown only when
 * the user presses "Save and continue" (mode: onSubmit), so nothing appears or disappears on
 * blur — a layout shift at blur time would swallow the click on the button below the field.
 */
function useRevalidatingRegister(name: string, rules?: RegisterOptions) {
  const { register, trigger, getFieldState } = useFormContext();
  const registration = register(name, rules);
  return {
    ...registration,
    onChange: async (event: { target: unknown; type?: unknown }) => {
      const result = await registration.onChange(event);
      if (getFieldState(name).error) void trigger(name);
      return result;
    },
  };
}

export function useFieldError(name: string): string | undefined {
  const { errors } = useFormState({ name });
  const error = get(errors, name) as { message?: unknown } | undefined;
  return typeof error?.message === 'string' && error.message ? error.message : undefined;
}

const describedBy = (id: string, hint?: ReactNode, error?: string) =>
  [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p className="field-error" id={`${id}-error`}>
      <CircleExclamationPoint size={16} aria-hidden />
      <span>{message}</span>
    </p>
  );
}

interface ShellProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  optional?: boolean;
  error?: string;
  upper?: boolean;
  className?: string;
  children: ReactNode;
}

function Shell({ id, label, hint, optional, error, upper, className, children }: ShellProps) {
  return (
    <div className={cx('field', upper && 'is-upper', error && 'has-error', className)}>
      <label className="field-label" htmlFor={id}>
        {label}
        {optional && <span className="field-optional"> (optional)</span>}
      </label>
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {children}
      <FieldError id={id} message={error} />
    </div>
  );
}

interface BaseProps {
  name: string;
  label: ReactNode;
  hint?: ReactNode;
  optional?: boolean;
  rules?: RegisterOptions;
  className?: string;
}

type TextFieldProps = BaseProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'name' | 'prefix'> & {
    /** Shown in CAPITAL LETTERS, as on the paper form (stored uppercase by the API). */
    upper?: boolean;
    prefix?: string;
  };

export function TextField({ name, label, hint, optional, rules, upper, prefix, className, ...input }: TextFieldProps) {
  const registration = useRevalidatingRegister(name, rules ?? (optional ? undefined : r.text(typeof label === 'string' ? label : 'This field')));
  const error = useFieldError(name);
  const id = fieldId(name);
  const control = (
    <input
      id={id}
      className="input"
      type="text"
      autoCapitalize={upper ? 'characters' : undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, hint, error)}
      {...input}
      {...registration}
    />
  );
  return (
    <Shell id={id} label={label} hint={hint} optional={optional} error={error} upper={upper} className={className}>
      {prefix ? (
        <div className="input-affix">
          <span className="input-prefix" aria-hidden>
            {prefix}
          </span>
          {control}
        </div>
      ) : (
        control
      )}
    </Shell>
  );
}

/** Amounts in Kenya shillings, typed as plain digits. */
export function MoneyField(props: Omit<TextFieldProps, 'prefix' | 'inputMode'>) {
  return <TextField {...props} prefix="KES" inputMode="numeric" autoComplete="off" />;
}

type SelectFieldProps = BaseProps &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'name'> & {
    options: readonly (string | { value: string; label: string })[];
    placeholder?: string;
  };

export function SelectField({ name, label, hint, optional, rules, options, placeholder = 'Select…', className, ...select }: SelectFieldProps) {
  const registration = useRevalidatingRegister(name, rules);
  const error = useFieldError(name);
  const id = fieldId(name);
  return (
    <Shell id={id} label={label} hint={hint} optional={optional} error={error} className={className}>
      <select
        id={id}
        className="select"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...select}
        {...registration}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => {
          const { value, label: text } = typeof option === 'string' ? { value: option, label: option } : option;
          return (
            <option key={value} value={value}>
              {text}
            </option>
          );
        })}
      </select>
    </Shell>
  );
}

type TextAreaFieldProps = BaseProps &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'name'> & {
    /** Shows a live character count against these limits. */
    count?: { min?: number; max: number };
  };

export function TextAreaField({ name, label, hint, optional, rules, count, className, rows = 4, ...textarea }: TextAreaFieldProps) {
  const registration = useRevalidatingRegister(name, rules ?? (optional ? undefined : r.text(typeof label === 'string' ? label : 'This field', 1000)));
  const error = useFieldError(name);
  const id = fieldId(name);
  return (
    <Shell id={id} label={label} hint={hint} optional={optional} error={error} className={className}>
      <textarea
        id={id}
        className="textarea"
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={cx(describedBy(id, hint, error), count && `${id}-count`) || undefined}
        {...textarea}
        {...registration}
      />
      {count && <Counter name={name} id={`${id}-count`} {...count} />}
    </Shell>
  );
}

function Counter({ name, id, min = 0, max }: { name: string; id: string; min?: number; max: number }) {
  const value = (useWatch({ name }) as string | undefined) ?? '';
  const length = value.trim().length;
  const state = length > max ? 'is-over' : length >= min && length > 0 ? 'is-ok' : '';
  return (
    <p className={cx('counter', state)} id={id} aria-live="polite">
      {length.toLocaleString('en-KE')} / {max.toLocaleString('en-KE')} characters
      {min > 0 && length < min ? ` · at least ${min}` : ''}
    </p>
  );
}

export interface Option {
  value: string;
  label: string;
  hint?: string;
}

type RadioGroupProps = BaseProps & { options: Option[]; stack?: boolean };

export function RadioGroup({ name, label, hint, rules, options, stack, className }: RadioGroupProps) {
  const registration = useRevalidatingRegister(name, rules ?? r.choice('Select an answer'));
  const error = useFieldError(name);
  const id = fieldId(name);
  return (
    <fieldset className={cx('field', error && 'has-error', className)} aria-describedby={describedBy(id, hint, error)}>
      <legend className="field-label" style={{ marginBottom: 6 }}>
        {label}
      </legend>
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <div className={cx('choices', stack && 'choices-stack')}>
        {options.map((option, index) => (
          <label className="choice" key={option.value}>
            <input type="radio" id={index === 0 ? id : `${id}-${option.value}`} value={option.value} {...registration} />
            <span className="choice-box">
              <span>
                {option.label}
                {option.hint && <span className="choice-hint">{option.hint}</span>}
              </span>
            </span>
          </label>
        ))}
      </div>
      <FieldError id={id} message={error} />
    </fieldset>
  );
}

export function YesNo({ name, label, hint, className }: { name: string; label: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <RadioGroup
      name={name}
      label={label}
      hint={hint}
      className={className}
      rules={r.choice('Select Yes or No')}
      options={[
        { value: 'YES', label: 'Yes' },
        { value: 'NO', label: 'No' },
      ]}
    />
  );
}

export function CheckboxField({ name, rules, children }: { name: string; rules?: RegisterOptions; children: ReactNode }) {
  const registration = useRevalidatingRegister(name, rules);
  const error = useFieldError(name);
  const id = fieldId(name);
  return (
    <div className={cx('field', error && 'has-error')}>
      <label className="check" htmlFor={id}>
        <input type="checkbox" id={id} aria-describedby={error ? `${id}-error` : undefined} {...registration} />
        <span className="check-text">{children}</span>
      </label>
      <FieldError id={id} message={error} />
    </div>
  );
}

export function Panel({ id, title, intro, action, children }: { id?: string; title: string; intro?: ReactNode; action?: ReactNode; children: ReactNode }) {
  const headingId = id ? `${id}--heading` : undefined;
  return (
    <section className="panel" id={id} aria-labelledby={headingId}>
      <div className={cx('panel-head', action ? 'panel-head-row' : '')}>
        <div>
          <h2 id={headingId}>{title}</h2>
          {intro && <p>{intro}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
