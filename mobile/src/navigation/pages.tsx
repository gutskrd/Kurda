import type { ReactElement } from 'react';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { AppErrorBoundary } from '../errors/AppErrorBoundary';
import { PageBarHost } from './pageBar';

/**
 * What the signed-in stack (App.tsx) and child mode (family/ChildRoot.tsx) share about their pages, so a child's page
 * opens, closes and recovers from a crash as everyone else's does.
 */

/**
 * Round every page: one that throws shows its own recovery, with the way back it came; the home (route `Tabs`) has no
 * way back, only another try. A pushed page has the phone's own bar to fill (pageBar).
 */
export function pageLayout({
  children,
  route,
  options,
  navigation,
}: {
  children: ReactElement;
  route: { name: string };
  options: NativeStackNavigationOptions;
  navigation: { goBack(): void; setOptions(options: NativeStackNavigationOptions): void };
}): ReactElement {
  const page = <AppErrorBoundary onBack={route.name === 'Tabs' ? undefined : () => navigation.goBack()}>{children}</AppErrorBoundary>;
  return options.presentation === 'card' ? <PageBarHost navigation={navigation}>{page}</PageBarHost> : page;
}
