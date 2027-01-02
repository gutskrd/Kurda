import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DynamicColorIOS, I18nManager, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { createNativeBottomTabNavigator } from '@react-navigation/bottom-tabs/unstable';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SafeAreaView } from 'react-native-screens/experimental';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useUnread } from '../messages/unread';
import { PALETTES } from '../theme/palette';
import { useTheme } from '../theme/ThemeProvider';
import type { TabParamList } from './rootStack';
import { nativeTabOptions, tabOrder, type TabScreens } from './nativeTabs';
import type { TabName } from './tabs';
import { SYSTEM_BAR_GUESS, useKeyboardShown } from './tabBarLayout';
import { resetTabBar } from './tabBarScroll';
import { noteTabBarRoom } from './tabRoom';
import { noteTabInFront } from './barLook';
import { AppErrorBoundary } from '../errors/AppErrorBoundary';

const Tab = createNativeBottomTabNavigator<TabParamList>();
const ANDROID = Platform.OS === 'android';

/**
 * The open tab's green on an iPhone. The glass is dark over a dark post and light over a light one (barLook.ts), whatever the
 * app's own look, and only a colour that holds both turns with it.
 */
const CHOSEN_ON_GLASS = Platform.OS === 'ios' ? DynamicColorIOS({ light: PALETTES.light.tabChosen, dark: PALETTES.dark.tabChosen }) : null;

/**
 * The tabs on the system's own tab bar: glass on iOS, which shrinks as a page scrolls down, and the platform's navigation
 * bar on Android, which steps aside while the keyboard is up. Each tab loads when first opened, and a second tap on the
 * tab you are on takes its page back to the top. The web build keeps the app's own bar (TabShell.tsx).
 */
export function TabShell({ screens, first = 'Home' }: { screens: TabScreens; first?: TabName }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, rtl } = useI18n();
  const { messages, counts, refresh } = useUnread();
  const typing = useKeyboardShown();
  const tabs = tabOrder(rtl, I18nManager.isRTL);
  useEffect(() => noteTabInFront(first), [first]);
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
      // Android's bar never lets go of a tab it once had, so tabs moved about in it end the app. Another order is another bar.
      key={ANDROID ? tabs[0]?.name : undefined}
      initialRouteName={first}
      screenOptions={{
        lazy: true,
        tabBarActiveTintColor: CHOSEN_ON_GLASS ?? colors.tabChosen,
        tabBarBadgeStyle: { backgroundColor: colors.notice },
        tabBarMinimizeBehavior: 'onScrollDown',
        // Each page goes back up by itself (useBackToTop); the phone would look for a list of its own choosing.
        tabBarRepeatedPressBehavior: { scrollToTop: false },
        // Every page already pads its foot past the bar (useTabBarInset), so a list is not moved up a second time.
        overrideScrollViewContentInsetAdjustmentBehavior: false,
        tabBarStyle: ANDROID ? { backgroundColor: colors.surface, display: typing ? 'none' : 'flex' } : undefined,
        tabBarActiveIndicatorColor: ANDROID ? colors.surfaceRaised : undefined,
        // Glyphs alone on Android, as on the website; each tab's name stays for TalkBack and a long press. The iPhone's
        // system bar has no way to drop the words without VoiceOver losing them too, so it keeps them.
        tabBarLabelVisibilityMode: 'unlabeled',
      }}
      // Moving between tabs is a good moment to refresh the badges; a newly chosen tab ticks, the one already open thuds softly.
      screenListeners={({ navigation, route }) => ({
        tabPress: () => haptic(navigation.isFocused() ? 'press' : 'select'),
        focus: () => {
          noteTabInFront(route.name);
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
 * A tab's page with a safe area of its own, which reaches over the system bar the page runs under, so `useTabBarInset`
 * clears it. It also measures how far up the bar reaches, for what floats over every tab at once.
 */
function TabPage({ children }: { children: ReactNode }): React.JSX.Element {
  const page = (
    <>
      <BarMeasure />
      {children}
    </>
  );
  return <SafeAreaProvider>{ANDROID ? <OverBar>{page}</OverBar> : page}</SafeAreaProvider>;
}

const FOOT = { bottom: true } as const;

/**
 * An iPhone's bar is in the safe area by itself. Android's lies over the page and only the screens library knows how
 * tall it is: a view that keeps clear of it is laid beside the page, and what it leaves free becomes the page's own foot.
 */
function OverBar({ children }: { children: ReactNode }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const typing = useKeyboardShown();
  const [full, setFull] = useState(0);
  const [clear, setClear] = useState(0);
  // Away while the keyboard is up; as tall as it usually is until it has been measured.
  const measured = clear > 0 && full > clear ? full - clear : null;
  const bar = typing ? 0 : (measured ?? insets.bottom + SYSTEM_BAR_GUESS);
  const bottom = Math.max(insets.bottom, bar);
  const over = useMemo(() => ({ ...insets, bottom }), [insets, bottom]);
  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => setFull(e.nativeEvent.layout.height)}>
        <SafeAreaView edges={FOOT} insetType="interface" onLayout={(e) => setClear(e.nativeEvent.layout.height)} />
      </View>
      <SafeAreaInsetsContext.Provider value={over}>{children}</SafeAreaInsetsContext.Provider>
    </>
  );
}

/** The page's own foot against the window's, and what of it the bar takes. */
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
