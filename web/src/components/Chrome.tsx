import { MessageCircle } from 'lucide-react';
import type { Meta } from '../lib/types';

export const FALLBACK_FOUNDATION = { email: 'tsavofoundation@tsavo.ke', phone: '+254 768 187 128' };

export const whatsappLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`;

export function Header({ meta }: { meta: Meta | null }) {
  const foundation = meta?.foundation ?? FALLBACK_FOUNDATION;
  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <a className="wordmark" href="/">
          <span className="wordmark-name">TSAVO FOUNDATION</span>
          <span className="wordmark-programme">Ignite Scholarship Programme</span>
        </a>
        <a className="topbar-help" href={whatsappLink(foundation.phone)} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={18} aria-hidden />
          <span>
            <span className="label-long">Need help? WhatsApp </span>
            {foundation.phone}
          </span>
        </a>
      </div>
    </header>
  );
}

export function Footer({ meta }: { meta: Meta | null }) {
  const foundation = meta?.foundation ?? FALLBACK_FOUNDATION;
  const year = meta?.intakeYear ?? 2026;
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <div className="footer-name">TSAVO FOUNDATION</div>
          <p style={{ marginTop: 10, maxWidth: '30em' }}>
            The education and mentorship arm of TSAVO City Limited, sponsoring needy, high-achieving students through the
            Ignite Scholarship Programme since 2019.
          </p>
        </div>
        <div>
          <h2>Contact</h2>
          <p>
            <a href={`mailto:${foundation.email}`}>{foundation.email}</a>
          </p>
          <p>
            WhatsApp:{' '}
            <a href={whatsappLink(foundation.phone)} target="_blank" rel="noopener noreferrer">
              {foundation.phone}
            </a>
          </p>
        </div>
        <div>
          <h2>Office</h2>
          <p>Coral Bells, Thindigua, off Kiambu Road, Nairobi</p>
          <p>
            <a href="https://tsavo.ke/foundation/" target="_blank" rel="noopener noreferrer">
              tsavo.ke/foundation
            </a>
          </p>
        </div>
      </div>
      <div className="footer-bottom">
        <div className="container">
          © {year} TSAVO Foundation. This application form is free of charge — Fomu hii ni bure.
        </div>
      </div>
    </footer>
  );
}
