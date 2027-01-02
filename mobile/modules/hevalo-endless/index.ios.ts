import type { ComponentType } from 'react';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { EndlessViewProps } from './index';

export type { EndlessViewProps } from './index';

/** The view, or null in a build made before it was added. */
export const EndlessView: ComponentType<EndlessViewProps> | null = requireOptionalNativeModule('HevaloEndless') ? requireNativeView<EndlessViewProps>('HevaloEndless') : null;
