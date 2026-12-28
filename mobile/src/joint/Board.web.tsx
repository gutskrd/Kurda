import { withSkia } from '../theme/skiaWeb';

export const JointBoardPage = withSkia(() => import('./JointPage').then((page) => page.JointBoardPage));
