import { withSkia } from '../theme/skiaWeb';

export const DrawPage = withSkia(() => import('./DrawPage').then((m) => m.DrawPage));
