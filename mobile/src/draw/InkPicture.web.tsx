import { withSkia } from '../theme/skiaWeb';

export const InkPicture = withSkia(() => import('./InkCanvas').then((m) => m.InkPicture));
