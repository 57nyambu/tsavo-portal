import { Printer } from 'lucide-react';
import type { ReactNode } from 'react';
import { FALLBACK_FOUNDATION } from '../components/Chrome';
import { emptyValues } from '../lib/defaults';
import { loadDraft } from '../lib/draft';
import { joinName } from '../lib/format';
import type { FormValues, Meta } from '../lib/types';
import { compact } from '../lib/validation';

function Line({ label, value }: { label: string; value?: string }) {
  return (
    <div className="line-field">
      <span className="label">{label}</span>
      <span className="value">{value ?? ''}</span>
    </div>
  );
}

const Lines = ({ count }: { count: number }) => (
  <div className="write-lines">
    {Array.from({ length: count }, (_, index) => (
      <span key={index} />
    ))}
  </div>
);

interface PageProps {
  page: number;
  title: string;
  values: FormValues;
  year: number;
  footer: string;
  children: ReactNode;
}

function Page({ page, title, values, year, footer, children }: PageProps) {
  const a = values.applicant;
  const r = a.residence;
  return (
    <section className="paper" aria-label={title}>
      <header className="paper-head">
        <div>
          <div className="paper-brand">TSAVO FOUNDATION</div>
          <div className="paper-sub">Ignite Scholarship Programme, {year} senior school scholarship</div>
        </div>
        <div className="paper-sub">Recommendation form, page {page} of 3</div>
      </header>
      <h1 className="paper-title">{title}</h1>

      <h2 className="paper-section-title">Applicant</h2>
      <div className="paper-grid">
        <Line label="Full name" value={joinName(a.firstName, a.middleName, a.surname)} />
        <Line label="KJSEA index no." value={compact(values.kjsea.indexNumber)} />
        <Line label="Junior school" value={values.juniorSchool.name} />
        <Line label="County" value={r.county} />
        <Line label="Constituency / sub-county" value={r.subCounty} />
        <Line label="Ward" value={r.ward} />
        <Line label="Location" value={r.location} />
        <Line label="Village / sub-location" value={r.subLocation} />
      </div>

      {children}

      <p className="paper-foot">{footer}</p>
    </section>
  );
}

function Signature({ stamp, extra }: { stamp: string; extra: ReactNode }) {
  return (
    <div className="sign-row">
      <div style={{ display: 'grid', gap: 7 }}>
        <Line label="Name" />
        {extra}
        <Line label="Signature" />
        <Line label="Date" />
        <Line label="Mobile number" />
        <Line label="Postal address" />
        <Line label="Town or city" />
      </div>
      <div className="stamp-box">{stamp}</div>
    </div>
  );
}

export function RecommendationPrint({ meta }: { meta: Meta | null }) {
  const values = loadDraft()?.values ?? emptyValues();
  const year = meta?.intakeYear ?? 2026;
  const foundation = meta?.foundation ?? FALLBACK_FOUNDATION;
  const footer = `Issued free of charge by TSAVO Foundation. After signing, return this page to the applicant, who will photograph it and upload it with the online application. False information disqualifies the application. Questions: ${foundation.email}, WhatsApp ${foundation.phone}.`;

  return (
    <>
      <div className="print-toolbar no-print">
        <div className="container print-toolbar-inner">
          <p>Print these three pages. Give page 1 to the head teacher, page 2 to the chief or assistant chief, and page 3 to a religious leader.</p>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={18} aria-hidden /> Print
          </button>
        </div>
      </div>

      <div className="paper-stack">
        <Page page={1} title="Recommendation by the junior school head teacher" values={values} year={year} footer={footer}>
          <h2 className="paper-section-title">Assessment</h2>
          <div style={{ display: 'grid', gap: 9 }}>
            <Line label="How long have you known the candidate and their family?" />
            <Line label="Internal results before KJSEA (mean grade or points)" />
            <div>
              <div className="line-field">
                <span className="label">Special interests or talents (for example leadership, sports, art, music)</span>
                <span className="value" />
              </div>
              <Lines count={1} />
            </div>
            <div>
              <span className="label" style={{ fontSize: '9.5pt', color: '#334155' }}>
                How able is the family to pay school fees?
              </span>
              <div className="tick-row">
                <span className="tick">Very needy</span>
                <span className="tick">Needy</span>
                <span className="tick">Moderate</span>
                <span className="tick">Able</span>
              </div>
            </div>
          </div>
          <h2 className="paper-section-title">Report on performance and character, and why the candidate merits the Ignite Scholarship</h2>
          <Lines count={7} />
          <p className="paper-affirm">
            I confirm that the information above is true and that, to my knowledge, the candidate and their family need financial
            support for senior school.
          </p>
          <Signature stamp="Official school stamp" extra={<Line label="TSC number" />} />
        </Page>

        <Page page={2} title="Recommendation by the area chief or assistant chief" values={values} year={year} footer={footer}>
          <h2 className="paper-section-title">Household circumstances</h2>
          <div style={{ display: 'grid', gap: 9 }}>
            <Line label="How long have you known the candidate’s family?" />
          </div>
          <h2 className="paper-section-title">
            Describe the household: who the candidate lives with, the family’s income and assets, and any hardship
          </h2>
          <Lines count={9} />
          <p className="paper-affirm">I confirm that the information above is a true account of the family’s circumstances.</p>
          <Signature
            stamp="Official stamp"
            extra={
              <>
                <div className="tick-row" style={{ marginTop: 2 }}>
                  <span className="tick">Chief</span>
                  <span className="tick">Assistant Chief</span>
                </div>
                <Line label="Administrative location" />
              </>
            }
          />
        </Page>

        <Page page={3} title="Recommendation by a religious leader" values={values} year={year} footer={footer}>
          <h2 className="paper-section-title">Family circumstances</h2>
          <div style={{ display: 'grid', gap: 9 }}>
            <Line label="How long have you known the candidate and their family?" />
          </div>
          <h2 className="paper-section-title">Describe the family’s circumstances and why the candidate needs support</h2>
          <Lines count={9} />
          <p className="paper-affirm">I confirm that the information above is a true account of the family’s circumstances.</p>
          <Signature
            stamp="Stamp, if available"
            extra={
              <>
                <Line label="Title (Bishop, Pastor, Priest, Imam…)" />
                <Line label="Faith institution" />
              </>
            }
          />
        </Page>
      </div>
    </>
  );
}
