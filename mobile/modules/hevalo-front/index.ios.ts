import { requireOptionalNativeModule } from 'expo';
import type { FrontModule } from './index';

export type { FrontModule } from './index';

/** The module, or null in a build made before it was added. */
export const front = requireOptionalNativeModule<FrontModule>('HevaloFront');
