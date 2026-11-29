import { useEffect, useState } from 'react';
import { Footer, Header } from './components/Chrome';
import { getMeta } from './lib/api';
import { useRoute, type Route } from './lib/router';
import type { Meta } from './lib/types';
import { ApplicationForm } from './pages/ApplicationForm';
import { Landing } from './pages/Landing';
import { RecommendationPrint } from './pages/RecommendationPrint';
import { Success } from './pages/Success';

const TITLES: Record<Route, string> = {
  '/': 'Apply for the Ignite Scholarship | TSAVO Foundation',
  '/apply': 'Application form | Ignite Scholarship | TSAVO Foundation',
  '/submitted': 'Application submitted | Ignite Scholarship | TSAVO Foundation',
  '/recommendation-form': 'Recommendation form | Ignite Scholarship | TSAVO Foundation',
};

export function App() {
  const route = useRoute();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState(false);

  useEffect(() => {
    getMeta()
      .then(setMeta)
      .catch(() => setMetaError(true));
  }, []);

  useEffect(() => {
    document.title = TITLES[route];
  }, [route]);

  if (route === '/recommendation-form') return <RecommendationPrint meta={meta} />;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <Header meta={meta} />
      <main id="main" tabIndex={-1} style={{ outline: 'none' }}>
        {route === '/apply' ? (
          <ApplicationForm meta={meta} />
        ) : route === '/submitted' ? (
          <Success meta={meta} />
        ) : (
          <Landing meta={meta} metaError={metaError} />
        )}
      </main>
      <Footer meta={meta} />
    </div>
  );
}
