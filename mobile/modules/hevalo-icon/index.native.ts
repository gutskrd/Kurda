import { requireOptionalNativeModule } from 'expo';
import type { IconModule } from './index';

export type { IconModule } from './index';

/** The module, or null in a build made before it was added. */
export const appIcon = requireOptionalNativeModule<IconModule>('HevaloIcon');
