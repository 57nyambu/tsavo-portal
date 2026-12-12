import { CircleCheck, CircleExclamationPoint, CloudUpload, LoaderCircle, Mail, MessageCircle, Printer, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { FormProvider, useForm, type FieldErrors, type FieldPath } from 'react-hook-form';
import { FALLBACK_FOUNDATION, whatsappLink } from '../components/Chrome';
import { ErrorSummary, flattenErrors, sortByPage, type ErrorItem } from '../components/ErrorSummary';
import { Stepper } from '../components/Stepper';
import type { TurnstileHandle } from '../components/Turnstile';
import { ApiError, precheck, uploadApplication, type ApiIssue } from '../lib/api';
import { STEP_ROOTS, STEPS, stepForPath } from '../lib/constants';
import { emptyValues } from '../lib/defaults';
import { applicableSlots, missingDocuments, type DocumentKey, type FilesState } from '../lib/documents';
import { clearDraft, loadDraft, loadDraftFiles, saveDraft, saveDraftFiles, saveReceipt } from '../lib/draft';
import { formatBytes, formatTime } from '../lib/format';
import { buildPayload, filesToUpload, manifestOf } from '../lib/payload';
import { navigate } from '../lib/router';
import type { FormValues, Meta, PickedFile } from '../lib/types';
import { DocumentsStep } from '../steps/DocumentsStep';
import { FamilyStep } from '../steps/FamilyStep';
import { NeedStep } from '../steps/NeedStep';
import { RecommendationsStep } from '../steps/RecommendationsStep';
import { ReviewStep } from '../steps/ReviewStep';
import { StudentStep } from '../steps/StudentStep';

type Phase = 'idle' | 'checking' | 'uploading' | 'finishing';
const LAST = STEPS.length - 1;

export function ApplicationForm({ meta }: { meta: Meta | null }) {
  const initial = useMemo(() => loadDraft(), []);
  const methods = useForm<FormValues>({ defaultValues: initial?.values ?? emptyValues(), mode: 'onSubmit' });

  const [step, setStep] = useState(() => Math.min(initial?.step ?? 0, LAST));
  const [furthest, setFurthest] = useState(() => Math.min(Math.max(initial?.furthest ?? 0, initial?.step ?? 0), LAST));
  const [files, setFiles] = useState<FilesState>({});
  const [filesLoaded, setFilesLoaded] = useState(false);
  const [fileErrors, setFileErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<ErrorItem[]>([]);
  const [savedAt, setSavedAt] = useState(initial?.savedAt ?? '');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [uploadBytes, setUploadBytes] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);
  const ticketRef = useRef<{ ticket: string; expiresAt: string; fingerprint: string } | null>(null);
  const submittedRef = useRef(false);
  const focusSummaryRef = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const position = useRef({ step, furthest });
  position.current = { step, furthest };

  const foundation = meta?.foundation ?? FALLBACK_FOUNDATION;
  const intakeYear = meta?.intakeYear ?? 2026;

  // ── Draft persistence ──────────────────────────────────────────────────
  const persist = useCallback(() => {
    if (submittedRef.current) return;
    const now = new Date().toISOString();
    if (saveDraft({ values: methods.getValues(), ...position.current, savedAt: now })) setSavedAt(now);
  }, [methods]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const subscription = methods.watch(() => {
      clearTimeout(timer);
      timer = setTimeout(persist, 500);
    });
    return () => {
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, [methods, persist]);

  useEffect(persist, [step, furthest, persist]);

  useEffect(() => {
    void loadDraftFiles().then((saved) => {
      setFiles(saved);
      setFilesLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (filesLoaded && !submittedRef.current) void saveDraftFiles(files);
  }, [files, filesLoaded]);

  useEffect(() => {
    if (phase === 'idle') return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [phase]);

  // Each step starts at the top, with focus on its heading (or on the error summary).
  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (focusSummaryRef.current) {
      focusSummaryRef.current = false;
      summaryRef.current?.focus();
    } else {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [step]);

  const onFilesChange = useCallback((key: DocumentKey, list: PickedFile[]) => {
    setFiles((current) => ({ ...current, [key]: list }));
    if (list.length) setSummary((items) => items.filter((item) => item.name !== `documents.${key}`));
    setFileErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }, []);

  // Keep a submit error clear of the sticky action bar.
  useEffect(() => {
    errorRef.current?.scrollIntoView({ block: 'center' });
  }, [submitError]);

  // ── Validation & navigation ────────────────────────────────────────────
  const showSummary = (items: ErrorItem[]) => {
    setSummary(items);
    if (items.length) requestAnimationFrame(() => summaryRef.current?.focus());
  };

  async function validateStep(): Promise<boolean> {
    const fieldsValid = await methods.trigger();
    const values = methods.getValues();
    const docIssues =
      step === 3
        ? missingDocuments(applicableSlots(values, 'recommendation'), files)
        : step === 4
          ? missingDocuments(applicableSlots(values, 'non-recommendation'), files)
          : {};
    setFileErrors(docIssues);
    // getFieldState reads the live validation result (formState is the previous render's snapshot).
    const fieldItems = STEP_ROOTS[step].flatMap((root) => {
      const error = methods.getFieldState(root as FieldPath<FormValues>).error;
      return error ? flattenErrors({ [root]: error } as FieldErrors) : [];
    });
    const items = sortByPage([
      ...fieldItems,
      ...Object.entries(docIssues).map(([key, message]) => ({ name: `documents.${key}`, message })),
    ]);
    showSummary(items);
    return fieldsValid && items.length === 0;
  }

  async function goTo(target: number) {
    if (target === step || target < 0 || target > LAST || phase !== 'idle') return;
    if (target > step && !(await validateStep())) return;
    setSummary([]);
    setSubmitError(null);
    if (target > step) setFurthest((current) => Math.max(current, target));
    setStep(target);
  }

  function applyServerIssues(issues: ApiIssue[]) {
    const docIssues: Record<string, string> = {};
    let first = LAST;
    for (const issue of issues) {
      first = Math.min(first, stepForPath(issue.path));
      if (issue.path.startsWith('documents.')) docIssues[issue.path.slice('documents.'.length)] = issue.message;
      else methods.setError(issue.path as FieldPath<FormValues>, { type: 'server', message: issue.message });
    }
    setFileErrors(docIssues);
    const items = issues.filter((issue) => stepForPath(issue.path) === first).map((issue) => ({ name: issue.path, message: issue.message }));
    setSummary(items);
    if (first === step) requestAnimationFrame(() => summaryRef.current?.focus());
    else {
      focusSummaryRef.current = true;
      setStep(first);
    }
  }

  // ── Submission ─────────────────────────────────────────────────────────
  async function submit() {
    if (phase !== 'idle') return;
    setSubmitError(null);
    if (!(await validateStep())) return;

    const values = methods.getValues();
    const missing = missingDocuments(applicableSlots(values), files);
    if (Object.keys(missing).length) {
      applyServerIssues(Object.entries(missing).map(([key, message]) => ({ path: `documents.${key}`, message })));
      return;
    }

    const data = buildPayload(values);
    const upload = filesToUpload(values, files);
    const fingerprint = `${JSON.stringify(data)}|${upload.map(([key, file]) => `${key}:${file.name}:${file.size}`).join(',')}`;
    const saved = ticketRef.current;
    let ticket = saved && saved.fingerprint === fingerprint && Date.parse(saved.expiresAt) - Date.now() > 5 * 60 * 1000 ? saved.ticket : null;

    if (!ticket && meta?.turnstile.siteKey && !token) {
      setSubmitError('Complete the verification check above, then submit again.');
      return;
    }

    try {
      if (!ticket) {
        setPhase('checking');
        const result = await precheck({ turnstileToken: token ?? undefined, data, documents: manifestOf(upload) });
        ticket = result.ticket;
        ticketRef.current = { ...result, fingerprint };
      }
      setUploadBytes(upload.reduce((sum, [, file]) => sum + file.size, 0));
      setProgress(0);
      setPhase('uploading');
      const receipt = await uploadApplication({
        data,
        files: upload,
        ticket,
        onProgress: (fraction) => {
          setProgress(fraction);
          if (fraction >= 1) setPhase('finishing');
        },
      });
      submittedRef.current = true;
      saveReceipt(receipt);
      await clearDraft();
      navigate('/submitted');
    } catch (error) {
      setPhase('idle');
      if (error instanceof ApiError) {
        if (error.code.startsWith('TICKET') || error.code === 'DUPLICATE_APPLICATION') ticketRef.current = null;
        if (error.code === 'VALIDATION_FAILED' && error.issues.length) applyServerIssues(error.issues);
        else setSubmitError(error.message);
      } else {
        setSubmitError('Something went wrong. Please try again.');
      }
    } finally {
      if (!submittedRef.current) turnstileRef.current?.reset();
    }
  }

  async function startOver() {
    if (!window.confirm('Delete all answers and documents saved on this device and start a new application?')) return;
    await clearDraft();
    methods.reset(emptyValues());
    setFiles({});
    setFileErrors({});
    setSummary([]);
    setFurthest(0);
    setStep(0);
  }

  // Enter in a text box should not jump to the next step (or submit the application).
  const blockEnter = (event: KeyboardEvent<HTMLFormElement>) => {
    const target = event.target as HTMLElement;
    if (event.key === 'Enter' && target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'submit') event.preventDefault();
  };

  const current = STEPS[step];
  const busy = phase !== 'idle';

  return (
    <FormProvider {...methods}>
      <Stepper step={step} furthest={furthest} saved={Boolean(savedAt)} onSelect={(index) => void goTo(index)} />

      <div className="container form-layout">
        <div className="form-main">
          <header className="step-header">
            <h1 tabIndex={-1} ref={headingRef}>
              {current.heading}
            </h1>
            <p>{current.intro}</p>
          </header>

          <ErrorSummary items={summary} ref={summaryRef} />

          <form
            noValidate
            onKeyDown={blockEnter}
            onSubmit={(event) => {
              event.preventDefault();
              if (step === LAST) void submit();
              else void goTo(step + 1);
            }}
          >
            {step === 0 && <StudentStep intakeYear={intakeYear} />}
            {step === 1 && <FamilyStep />}
            {step === 2 && <NeedStep />}
            {step === 3 && <RecommendationsStep files={files} fileErrors={fileErrors} onFilesChange={onFilesChange} />}
            {step === 4 && <DocumentsStep files={files} fileErrors={fileErrors} onFilesChange={onFilesChange} />}
            {step === 5 && (
              <ReviewStep
                files={files}
                meta={meta}
                onEdit={(index) => void goTo(index)}
                onToken={setToken}
                turnstileRef={turnstileRef}
                turnstileFailed={turnstileFailed}
                onTurnstileError={() => setTurnstileFailed(true)}
              />
            )}

            {submitError && (
              <div ref={errorRef} className="notice notice-danger" role="alert" style={{ marginTop: 20 }}>
                <CircleExclamationPoint size={20} aria-hidden />
                <p>{submitError}</p>
              </div>
            )}

            <div className="step-actions">
              {step > 0 ? (
                <button type="button" className="btn btn-secondary" onClick={() => void goTo(step - 1)} disabled={busy}>
                  Back
                </button>
              ) : (
                <span />
              )}
              <div className="step-actions-end">
                {savedAt && (
                  <span className="save-status" aria-live="polite">
                    <CircleCheck size={16} aria-hidden /> Saved on this device at {formatTime(savedAt)}
                  </span>
                )}
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {step === LAST ? 'Submit application' : 'Save and continue'}
                </button>
              </div>
            </div>
          </form>
        </div>

        <aside className="form-aside" aria-label="Help">
          <div className="form-aside-inner">
            <div className="aside-card">
              <h2>Need help?</h2>
              <p>Call or WhatsApp the foundation, or email us. Quote the applicant’s name.</p>
              <div className="aside-links">
                <a href={whatsappLink(foundation.phone)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={16} aria-hidden /> {foundation.phone}
                </a>
                <a href={`mailto:${foundation.email}`}>
                  <Mail size={16} aria-hidden /> {foundation.email}
                </a>
              </div>
            </div>
            <div className="aside-card">
              <h2>Your progress is saved</h2>
              <p>Answers and documents stay on this device until you submit, so you can close the page and come back later.</p>
              <div className="aside-links">
                <a href="/recommendation-form" target="_blank" rel="noopener">
                  <Printer size={16} aria-hidden /> Print recommendation form
                </a>
                <button type="button" className="link-button" style={{ justifySelf: 'start', display: 'inline-flex', gap: 8, alignItems: 'center' }} onClick={() => void startOver()}>
                  <RotateCcw size={16} aria-hidden /> Start over
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {busy && (
        <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="overlay-title" aria-describedby="overlay-text">
          <div className="overlay-card">
            <span className="overlay-icon" aria-hidden>
              {phase === 'uploading' ? <CloudUpload size={26} /> : <LoaderCircle size={26} className="spin" />}
            </span>
            <h2 id="overlay-title">
              {phase === 'checking' ? 'Checking your application' : phase === 'uploading' ? 'Uploading documents' : 'Saving your application'}
            </h2>
            <p id="overlay-text">
              {phase === 'uploading'
                ? `${formatBytes(uploadBytes)} in total. Keep this page open until it finishes.`
                : 'This takes a moment. Keep this page open.'}
            </p>
            {phase !== 'checking' && (
              <>
                <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                  <div className="progress-bar" style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
                <p className="progress-label">{Math.round(progress * 100)}%</p>
              </>
            )}
          </div>
        </div>
      )}
    </FormProvider>
  );
}