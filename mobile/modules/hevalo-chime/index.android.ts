import { requireOptionalNativeModule } from 'expo';
import type { ChimeModule } from './index';

export type { ChimeModule } from './index';

/** The module, or null in a build made before it was added. */
export const chimes = requireOptionalNativeModule<ChimeModule>('HevaloChime');
