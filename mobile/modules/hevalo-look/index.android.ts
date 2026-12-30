import { requireOptionalNativeModule } from 'expo';
import type { LookModule } from './index';

export type { LookModule } from './index';

/** The module, or null in a build made before it was added. */
export const phoneLook = requireOptionalNativeModule<LookModule>('HevaloLook');
