import { lazyPage } from '../lib/lazyPage';

/**
 * The front page: its own download, fetched alongside the site's code when the tab opens on it and waited for before the
 * first render (main.tsx), so it never flashes a placeholder.
 */
export const Landing = lazyPage(() => import('./Landing').then((m) => m.Landing));
