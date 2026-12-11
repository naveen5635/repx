import { useCallback, useEffect, useState } from 'react';
import type { Route } from '../types';

const PATHS: Record<Route, string> = {
  home: '/',
  workout: '/workout',
  history: '/history',
  progress: '/progress',
  body: '/body',
  library: '/exercises',
  achievements: '/achievements',
  supplements: '/supplements',
  settings: '/settings',
};

function routeFromPath(pathname: string): Route {
  const match = (Object.keys(PATHS) as Route[]).find((r) => PATHS[r] === pathname.replace(/\/+$/, '') || (r === 'home' && pathname === '/'));
  return match ?? 'home';
}

/** Tiny client-side router: switching screens never reloads the page. */
export function useRouter() {
  const [route, setRoute] = useState<Route>(() => routeFromPath(location.pathname));

  useEffect(() => {
    const onPop = () => setRoute(routeFromPath(location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: Route) => {
    setRoute((current) => {
      if (current !== to) history.pushState(null, '', PATHS[to]);
      return to;
    });
    window.scrollTo({ top: 0 });
  }, []);

  return { route, navigate };
}
