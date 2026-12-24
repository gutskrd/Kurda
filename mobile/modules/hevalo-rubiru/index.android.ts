import type { ComponentType } from 'react';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { RubiruProps } from './index';

export type { RubiruHandle, RubiruPair, RubiruProps, RubiruShot, RubiruSmall } from './index';

/**
 * Both cameras at once on Android (android/…/RubiruView.kt): a phone whose maker allows it.
 * Another phone, or a build without the module, takes its two photos one after the other.
 */
const rubiru = requireOptionalNativeModule<{ together?: boolean }>('HevaloRubiru');

export const TOGETHER: boolean = rubiru?.together === true;
export const RubiruCamera: ComponentType<RubiruProps> | null = TOGETHER ? requireNativeView<RubiruProps>('HevaloRubiru') : null;
