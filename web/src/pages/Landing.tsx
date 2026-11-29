import { Check, CircleDashed, Printer, TriangleExclamationPoint } from 'lucide-react';
import { useState } from 'react';
import { FALLBACK_FOUNDATION } from '../components/Chrome';
import { PrivacyNoticeText } from '../components/PrivacyNotice';
import { clearDraft, hasDraft } from '../lib/draft';
import { formatDateTime } from '../lib/format';
import { navigate } from '../lib/router';
import type { Meta } from '../lib/types';

const CRITERIA = [
  'The applicant sat the KJSEA (Grade 9) assessment in 2025 and joins senior school in 2026.',
  'The applicant scored Exceeding Expectations: EE1 or EE2.',
  'The family cannot afford senior school fees without help.',
];

const EVERYONE = [
  ['Passport photo', 'A recent, clear photo of the applicant.'],
  ['Homestead photo', 'The applicant with a parent or guardian at the family home.'],
  ['KJSEA 2025 result slip', 'Showing EE1 or EE2.'],
  ['Admission letter and fee structure', 'From the senior school, for 2026.'],
  ['National ID', 'Of each living parent, or of the guardian. Front and back.'],
  ['Three recommendations', 'Signed and stamped by the head teacher, the chief or assistant chief, and a religious leader.'],
];

const IF_IT_APPLIES = [
  ['Death certificate or burial permit', 'For a parent who has died.'],
  ['Payslip', 'For a parent or guardian in formal employment.'],
  ['Bank or M-Pesa statement', 'For a parent or guardian who runs a business.'],
  ['Medical report or NCPWD card', 'For a disability or chronic illness, of the applicant or a parent or guardian.'],
];

export function Landing({ meta, metaError }: { meta: Meta | null; metaError: boolean }) {
  const [checks, setChecks] = useState(() => CRITERIA.map(() => false));
  const [draft, setDraft] = useState(hasDraft);
  const year = meta?.intakeYear ?? 2026;
  const county = meta?.priorityCounty ?? 'Taita-Taveta';
  const foundation = meta?.foundation ?? FALLBACK_FOUNDATION;
  const open = meta ? meta.applicationsOpen : true;
  const eligible = checks.every(Boolean);

  async function startNew() {
    if (!window.confirm('Delete the application saved on this device and start a new one?')) return;
    await clearDraft();
    setDraft(false);
    navigate('/apply');
  }

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero-inner">
          <div>
            <h1 id="hero-title">Apply for the {year} Ignite Scholarship</h1>
            <p className="hero-intro">
              Sponsorship and mentorship for students joining senior school (Grade 10) in {year}. This intake gives priority to
              needy students from {county} County.
            </p>
            <dl className="hero-facts">
              <div>
                <dt>Who can apply</dt>
                <dd>KJSEA 2025 candidates</dd>
              </div>
              <div>
                <dt>{meta?.deadline ? 'Closing date' : 'Applications'}</dt>
                <dd>{meta?.deadline ? formatDateTime(meta.deadline) : open ? 'Open now' : 'Closed'}</dd>
              </div>
              <div>
                <dt>Cost to apply</dt>
                <dd>Free</dd>
              </div>
            </dl>
            <p className="hero-purpose">
              “We exist to enable the young human dynamo to find and maximize their unique ability through sponsorship and
              mentorship.”
            </p>
          </div>

          <div className="eligibility" aria-labelledby="eligibility-title">
            {open ? (
              <>
                <h2 id="eligibility-title">{draft ? 'You have a saved application' : 'Check that you can apply'}</h2>
                <p className="eligibility-lead">
                  {draft
                    ? 'Answers and documents you entered earlier are saved on this device.'
                    : 'Tick each statement that is true for the applicant.'}
                </p>
                {!draft && (
                  <ul className="eligibility-list">
                    {CRITERIA.map((text, index) => (
                      <li key={text}>
                        <label className="check">
                          <input
                            type="checkbox"
                            checked={checks[index]}
                            onChange={(event) => setChecks((current) => current.map((value, i) => (i === index ? event.target.checked : value)))}
                          />
                          <span className="check-text">{text}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="eligibility-actions" style={draft ? { marginTop: 20 } : undefined}>
                  {draft ? (
                    <>
                      <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/apply')}>
                        Continue my application
                      </button>
                      <button type="button" className="btn btn-secondary btn-block" onClick={() => void startNew()}>
                        Start a new application
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-primary btn-block" disabled={!eligible} onClick={() => navigate('/apply')}>
                      Start application
                    </button>
                  )}
                </div>
                <p className="eligibility-note">
                  {draft || eligible
                    ? 'Takes about 30–45 minutes. Answers are saved on this device as you go.'
                    : 'All three must be true for this intake.'}
                </p>
              </>
            ) : (
              <>
                <h2 id="eligibility-title">Applications are closed</h2>
                <p className="eligibility-lead" style={{ marginTop: 10 }}>
                  The {year} intake is not accepting applications. Follow TSAVO Foundation for the next intake, or contact{' '}
                  {foundation.email}.
                </p>
              </>
            )}
            {metaError && (
              <div className="notice notice-danger" style={{ marginTop: 16 }}>
                <TriangleExclamationPoint size={20} aria-hidden />
                <p>We can’t reach the application server right now. You can still fill in the form; check your connection before you submit.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="howto-title">
        <div className="container">
          <h2 className="section-title" id="howto-title">
            How to apply
          </h2>
          <p className="section-lead">Everything is done online, from a phone or a computer. The only thing to print is the recommendation form.</p>
          <ol className="howto">
            <li>
              <h3>Fill in the form</h3>
              <p>The applicant’s details, school placement, family and financial situation. A parent or guardian should help.</p>
            </li>
            <li>
              <h3>Get three recommendations</h3>
              <p>
                The junior school head teacher, the area chief or assistant chief, and a religious leader each fill in, sign and
                stamp a page. <a href="/recommendation-form" target="_blank" rel="noopener">Print the recommendation form</a>.
              </p>
            </li>
            <li>
              <h3>Photograph the documents</h3>
              <p>Take clear photos with your phone, or upload scans. Photos are made smaller automatically before they are sent.</p>
            </li>
            <li>
              <h3>Submit and keep your reference</h3>
              <p>You receive a reference number by email. Shortlisted applicants are invited to an interview.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="section section-alt" aria-labelledby="docs-title">
        <div className="container">
          <h2 className="section-title" id="docs-title">
            Documents to prepare
          </h2>
          <p className="section-lead">Gather these before you start. The form only asks for the documents that apply to your family.</p>
          <div className="doc-columns">
            <div className="doc-group">
              <h3>Every applicant</h3>
              <ul className="doc-list">
                {EVERYONE.map(([title, text]) => (
                  <li key={title}>
                    <Check size={18} aria-hidden />
                    <div>
                      <strong>{title}</strong>
                      <span>{text}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="doc-group">
              <h3>Only if it applies</h3>
              <ul className="doc-list">
                {IF_IT_APPLIES.map(([title, text]) => (
                  <li key={title} className="is-conditional">
                    <CircleDashed size={18} aria-hidden />
                    <div>
                      <strong>{title}</strong>
                      <span>{text}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <a className="btn btn-secondary btn-small" style={{ marginTop: 22 }} href="/recommendation-form" target="_blank" rel="noopener">
                <Printer size={16} aria-hidden /> Print the recommendation form
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="rules-title">
        <div className="container">
          <h2 className="section-title" id="rules-title">
            Before you start
          </h2>
          <div className="rules">
            <div className="rule">
              <h3>The application is free</h3>
              <p>
                TSAVO Foundation never asks for money to process or approve an application. <span lang="sw">Fomu hii ni bure.</span>
              </p>
            </div>
            <div className="rule">
              <h3>Answer every question that applies</h3>
              <p>Incomplete applications are not considered. Questions you may skip are marked “optional”.</p>
            </div>
            <div className="rule">
              <h3>Tell the truth</h3>
              <p>
                False statements, missing information or forged documents lead to automatic disqualification. If this is found
                after an award, the scholarship ends and all fees paid must be refunded.
              </p>
            </div>
            <div className="rule">
              <h3>Shortlisted applicants are interviewed</h3>
              <p>Come with a parent or guardian and the original of every document you uploaded.</p>
            </div>
          </div>
          <div className="privacy" id="privacy">
            <PrivacyNoticeText email={foundation.email} />
          </div>
        </div>
      </section>
    </>
  );
}
