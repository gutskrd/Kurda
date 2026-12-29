import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

/** The Android glass view's props: its corner in points, whether the app is drawn dark, and how much its tint hides past the rim, 0.88 unless given. */
export type AndroidGlassProps = ViewProps & { radius: number; dark: boolean; veil?: number };

/** Only Android draws this glass (index.android.ts); elsewhere there is no view and nothing bends. */
export const ANDROID_LENS = false;
export const AndroidGlass: ComponentType<AndroidGlassProps> | null = null;
