import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { LensCamera, LensSide } from './index';

export type { LensCamera, LensEvents, LensShot, LensSide, LensZoom } from './index';

/** Hevalo's own camera on both phones (ios/LensRun.swift, android/…/LensRun.kt). */
export const lensCamera: LensCamera | null = requireOptionalNativeModule<LensCamera>('HevaloLens');
export const LensView: ComponentType<ViewProps & { side: LensSide }> | null = lensCamera ? requireNativeView<ViewProps & { side: LensSide }>('HevaloLens') : null;
