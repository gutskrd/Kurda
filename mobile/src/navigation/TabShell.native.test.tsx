// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', async () => {
  const native = (await import('../play/testing/native')) as unknown as { Platform: object };
  return { ...native, Platform: { ...native.Platform, OS: 'android' } };
});
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../errors/AppErrorBoundary', () => ({ AppErrorBoundary: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('./tabIcons', () => ({ TAB_ICONS: {}, TAB_ICONS_RTL: {} }));
vi.mock('./nativeTabs', async (original) => ({ ...(await original<object>()), nativeTabOptions: () => ({}) }));
vi.mock('../messages/unread', () => ({ useUnread: () => ({ messages: 0, counts: { gifts: 0 }, refresh: () => undefined }) }));
vi.mock('react-native-safe-area-context', async () => {
  const { createContext, useContext } = await import('react');
  const SafeAreaInsetsContext = createContext({ top: 24, right: 0, bottom: 24, left: 0 });
  return { SafeAreaInsetsContext, SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children, useSafeAreaInsets: () => useContext(SafeAreaInsetsContext) };
});
vi.mock('react-native-screens/experimental', () => ({ SafeAreaView: () => null }));
/** Every bar there has been, by the order of its tabs. */
const bars = vi.hoisted(() => [] as string[]);
/** The tab each opened on. */
const opened = vi.hoisted(() => [] as (string | undefined)[]);
vi.mock('@react-navigation/bottom-tabs/unstable', async () => {
  const { Children, useState } = await import('react');
  const Navigator = ({ children, initialRouteName }: { initialRouteName?: string; children: React.ReactElement<{ name: string; children: (at: unknown) => React.ReactNode }>[] }) => {
    const names = Children.toArray(children).map((tab) => (tab as (typeof children)[number]).props.name);
    useState(() => bars.push(names.join(' ')));
    useState(() => opened.push(initialRouteName));
    return children[0]!.props.children({ route: {}, navigation: { setParams: () => undefined } });
  };
  return { createNativeBottomTabNavigator: () => ({ Navigator, Screen: () => null }) };
});
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n/I18nContext';
import { Text } from '../theme/Text';
import { renderWithProviders } from '../reports/testing/harness';
import { TabShell } from './TabShell.native';
import type { TabScreens } from './nativeTabs';

afterEach(() => {
  cleanup();
  bars.length = 0;
  opened.length = 0;
});

/** What a page is told of its foot, and a press that reads the app in Soranî. */
function Page(): React.JSX.Element {
  const { setLocale } = useI18n();
  return (
    <Text testID="foot" onPress={() => setLocale('ckb')}>
      {useSafeAreaInsets().bottom}
    </Text>
  );
}
const page = (): React.JSX.Element => <Page />;
const SCREENS: TabScreens = { Home: page, Learn: page, Garden: page, Messages: page, Profile: page };

describe('the tabs on Android’s own bar', () => {
  it('tells a page how much of its foot the bar lies over', () => {
    renderWithProviders(<TabShell screens={SCREENS} />);
    // 80 of its own over the 24 the phone keeps, as it usually is, until it has been measured.
    expect(screen.getByTestId('foot').textContent).toBe('104');
  });

  it('lays out a new bar for a language read the other way, and never moves a tab about in one', () => {
    renderWithProviders(<TabShell screens={SCREENS} />);
    fireEvent.click(screen.getByTestId('foot'));
    expect(bars).toEqual(['Home Learn Garden Messages Profile', 'Profile Messages Garden Learn Home']);
  });

  it('opens on Home, or on the tab somebody came for', () => {
    renderWithProviders(<TabShell screens={SCREENS} />);
    renderWithProviders(<TabShell screens={SCREENS} first="Learn" />);
    expect(opened).toEqual(['Home', 'Learn']);
  });
});
