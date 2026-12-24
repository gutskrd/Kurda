import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { I18nManager, Platform, Settings, StyleSheet, View, useWindowDimensions } from 'react-native';
import { createNativeBottomTabNavigator } from '@react-navigation/bottom-tabs/unstable';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useUnread } from '../messages/unread';
import { useTheme } from '../theme/ThemeProvider';
import type { TabParamList } from './rootStack';
import { nativeTabOptions, tabOrder, type TabScreens } from './nativeTabs';
import { useKeyboardShown } from './tabBarLayout';
import { resetTabBar } from './tabBarScroll';
import { noteTabBarRoom } from './tabRoom';
import { whenTabsUp } from './tabsUp';
import { AppErrorBoundary } from '../errors/AppErrorBoundary';

/** Which way the bar is set up, for the trial on the practice phone (look/bar.sh). */
const trial = Platform.OS === 'ios' ? Number(Settings.get('lookBar') ?? 0) : 0;

const Tab = createNativeBottomTabNavigator<TabParamList>();

/**
 * The tabs on the system's own tab bar: glass on iOS, which shrinks as a page scrolls down, and the platform's navigation
 * bar on Android, which steps aside while the keyboard is up. Each tab loads when first opened, and a second tap on the
 * tab you are on takes its page back to the top. The web build keeps the app's own bar (TabShell.tsx).
 */
export function TabShell({ screens }: { screens: TabScreens }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const { messages, counts, refresh } = useUnread();
  const typing = useKeyboardShown();
  const android = Platform.OS === 'android';
  const [up, setUp] = useState(false);
  useEffect(() => whenTabsUp(() => setUp(true)), []);
  const tabs = tabOrder(rtl, I18nManager.isRTL);
  const tabScreen = (tab: (typeof tabs)[number]) => (
    <Tab.Screen key={tab.name} name={tab.name} options={nativeTabOptions(tab, t(tab.labelKey), { messages, gifts: counts.gifts }, rtl)}>
      {({ route, navigation }) => (
        <TabPage>
          {/* A tab that throws shows its own recovery under the tab bar, which stays to move on. */}
          <AppErrorBoundary>
            {(screens[tab.name] as TabScreens['Home'])({ route: route as never, setParams: (params) => navigation.setParams(params as never) })}
          </AppErrorBoundary>
        </TabPage>
      )}
    </Tab.Screen>
  );
  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        lazy: true,
        tabBarActiveTintColor: colors.tabChosen,
        tabBarBadgeStyle: { backgroundColor: colors.notice },
        tabBarBlurEffect: trial === 1 ? 'systemDefault' : undefined,
        tabBarMinimizeBehavior: trial === 4 || (trial === 2 && !up) ? 'none' : 'onScrollDown',
        // Every page already pads its foot past the bar (useTabBarInset), so a list is not moved up a second time.
        overrideScrollViewContentInsetAdjustmentBehavior: false,
        tabBarStyle: android ? { backgroundColor: colors.surface, display: typing ? 'none' : 'flex' } : trial === 3 && !up ? { display: 'none' } : undefined,
        tabBarActiveIndicatorColor: android ? colors.surfaceRaised : undefined,
        // Glyphs alone on Android, as on the website; each tab's name stays for TalkBack and a long press. The iPhone's
        // system bar has no way to drop the words without VoiceOver losing them too, so it keeps them.
        tabBarLabelVisibilityMode: 'unlabeled',
      }}
      // Moving between tabs is a good moment to refresh the badges; a newly chosen tab ticks, the one already open thuds softly.
      screenListeners={({ navigation }) => ({
        tabPress: () => haptic(navigation.isFocused() ? 'press' : 'select'),
        focus: () => {
          refresh({ soon: true });
          resetTabBar();
        },
      })}
    >
      {tabs.map(tabScreen)}
    </Tab.Navigator>
  );
}

/**
 * A tab's page with a safe area of its own, which reaches over the system bar where the page runs under it (iOS), so
 * `useTabBarInset` clears it. It also measures how far up the bar reaches, for what floats over every tab at once.
 */
function TabPage({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <BarMeasure />
      {children}
    </SafeAreaProvider>
  );
}

/** The page's own foot against the window's: under a bar it runs beneath (iOS) the bar is in the safe area instead. */
function BarMeasure(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const ref = useRef<View>(null);
  const measure = useCallback(() => {
    ref.current?.measureInWindow((_x, y, _w, h) => {
      if (h > 0) noteTabBarRoom(Math.max(0, height - (y + h)) + insets.bottom);
    });
  }, [height, insets.bottom]);
  // The safe area arrives after the first layout, and changes with the bar and the keyboard.
  useEffect(measure, [measure]);
  return <View ref={ref} style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={measure} />;
}
