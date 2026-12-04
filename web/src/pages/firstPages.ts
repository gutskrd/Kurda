import { lazyPage, type LazyPage } from '../lib/lazyPage';

/**
 * The pages most visits open on: the front page and the wall behind /app. Each is its own download, fetched alongside
 * the app's code when the tab opens on it and waited for before the first render (main.tsx), so it never flashes a
 * placeholder, and fetched ahead as a link to it is reached for (lib/routeWarmup.ts).
 */
export const Landing = lazyPage(() => import('./Landing').then((m) => m.Landing));
export const Civak = lazyPage(() => import('./Civak').then((m) => m.Civak));

/** The page among them at `pathname`, if any. */
export function firstPageAt(pathname: string): LazyPage<object> | null {
  if (pathname === '/') return Landing;
  if (/^\/app\/?$/.test(pathname)) return Civak;
  return null;
}
