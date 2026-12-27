import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { AppErrorBoundary } from '../errors/AppErrorBoundary';
import { fillsScreen, UnderSheet } from '../theme/UnderSheet';
import { PageBarHost } from './pageBar';

/**
 * What the signed-in stack (App.tsx) and child mode (family/ChildRoot.tsx) share about their pages, so a child's page
 * opens, closes and recovers from a crash as everyone else's does.
 */

/**
 * Round every page: one that throws shows its own recovery, with the way back it came; the home (route `Tabs`) has no
 * way back, only another try. A pushed page has the phone's own bar to fill (pageBar), and one over the whole screen
 * goes quiet for a screen reader under a sheet (UnderSheet).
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
  if (options.presentation === 'card') return <PageBarHost navigation={navigation}>{page}</PageBarHost>;
  return fillsScreen(options.presentation) ? <UnderSheet style={styles.page}>{page}</UnderSheet> : page;
}

const styles = StyleSheet.create({ page: { flex: 1 } });
