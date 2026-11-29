import { Check, CircleCheck } from 'lucide-react';
import { STEPS } from '../lib/constants';
import { cx } from './fields';

interface StepperProps {
  step: number;
  furthest: number;
  saved: boolean;
  onSelect: (index: number) => void;
}

export function Stepper({ step, furthest, saved, onSelect }: StepperProps) {
  // The ignite line ends under the current step.
  const width = `${((step + 0.5) / STEPS.length) * 100}%`;
  return (
    <nav className="stepper" aria-label="Application steps">
      <div className="container">
        <div className="stepper-compact">
          <div>
            <div className="stepper-compact-count">
              Step {step + 1} of {STEPS.length}
            </div>
            <div className="stepper-compact-name">{STEPS[step].title}</div>
          </div>
          {saved && (
            <span className="save-status">
              <CircleCheck size={16} aria-hidden /> Saved on this device
            </span>
          )}
        </div>
        <ol className="stepper-list">
          {STEPS.map((item, index) => {
            const done = index !== step && index < furthest;
            return (
              <li key={item.key} className={cx(index === step && 'is-current', done && 'is-done')}>
                <button
                  type="button"
                  className="stepper-button"
                  disabled={index > furthest}
                  aria-current={index === step ? 'step' : undefined}
                  onClick={() => onSelect(index)}
                >
                  <span className="step-index" aria-hidden>
                    {done ? <Check size={14} strokeWidth={3} /> : index + 1}
                  </span>
                  <span className="step-label">
                    {item.title}
                    {done && <span className="visually-hidden"> (completed)</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="ignite-track" aria-hidden>
          <div className="ignite-line" style={{ width }} />
        </div>
      </div>
    </nav>
  );
}
