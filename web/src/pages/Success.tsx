import { CircleCheck, Mail, Printer, TriangleExclamationPoint } from 'lucide-react';
import { useEffect } from 'react';
import { FALLBACK_FOUNDATION } from '../components/Chrome';
import { loadReceipt } from '../lib/draft';
import { formatDateTime } from '../lib/format';
import { navigate } from '../lib/router';
import type { Meta } from '../lib/types';

export function Success({ meta }: { meta: Meta | null }) {
  const receipt = loadReceipt();
  const foundation = meta?.foundation ?? FALLBACK_FOUNDATION;
  const year = meta?.intakeYear ?? 2026;

  // Submitting happens at the bottom of a long page.
  useEffect(() => window.scrollTo(0, 0), []);

  if (!receipt) {
    return (
      <div className="container success">
        <div className="success-card">
          <div className="success-body">
            <h1 style={{ fontSize: '1.75rem' }}>No application on this page</h1>
            <p>Receipts are shown once, straight after submitting. Check the confirmation email for your reference number.</p>
            <div className="success-actions">
              <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
                Go to the start page
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container success">
      <article className="success-card" aria-labelledby="success-title">
        <div className="success-top">
          <span className="success-badge">
            <CircleCheck size={16} aria-hidden /> Received
          </span>
          <h1 id="success-title">Application submitted</h1>
          <p>
            The {year} Ignite Scholarship application for <strong style={{ color: '#fff' }}>{receipt.applicantName}</strong>.
          </p>
          <div className="reference">
            <div className="reference-label">Reference number</div>
            <div className="reference-number">{receipt.reference}</div>
            <p>Submitted {formatDateTime(receipt.submittedAt)}</p>
          </div>
        </div>
        <div className="success-body">
          <div className="notice notice-success">
            <Mail size={20} aria-hidden />
            <p>
              A confirmation has been sent to <strong>{receipt.contactEmail}</strong>. If it is not in the inbox within an hour,
              check the spam folder.
            </p>
          </div>
          <div>
            <h2>What happens next</h2>
            <ol className="next-steps">
              <li>The vetting committee reviews the application and verifies the information and documents.</li>
              <li>Shortlisted applicants are contacted by phone or email and invited to an interview.</li>
              <li>Come to the interview with a parent or guardian and the original of every document.</li>
            </ol>
          </div>
          <div className="notice">
            <TriangleExclamationPoint size={20} aria-hidden />
            <p>
              <strong>Keep the reference number.</strong> Quote it when you contact the foundation at {foundation.email} or on
              WhatsApp {foundation.phone}. The foundation never asks for money to process an application.
            </p>
          </div>
          <div className="success-actions no-print">
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>
              <Printer size={18} aria-hidden /> Print or save receipt
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/')}>
              Start another application
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}