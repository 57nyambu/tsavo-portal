import { useEffect, useState } from 'react';

// Four routes are all this portal needs; no router dependency.
export type Route = '/' | '/apply' | '/submitted' | '/recommendation-form';

function current(): Route {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return (['/apply', '/submitted', '/recommendation-form'] as Route[]).includes(path as Route) ? (path as Route) : '/';
}

export function navigate(route: Route): void {
  if (route !== current()) window.history.pushState(null, '', route);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0 });
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(current);
  useEffect(() => {
    const update = () => setRoute(current());
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);
  return route;
}
