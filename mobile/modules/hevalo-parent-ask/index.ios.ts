import { requireOptionalNativeModule } from 'expo';
import type { ParentAskModule } from './index';

export type { ParentAnswer, ParentAskModule } from './index';

/** The module, or null in a build made before it was added. */
export const parentAsk = requireOptionalNativeModule<ParentAskModule>('HevaloParentAsk');
