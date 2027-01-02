import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { duration } from '../theme/motion';
import type { TabParamList } from './rootStack';
import type { TabScreens } from './nativeTabs';
import { TabBar } from './TabBar';
import { TABS, type TabName } from './tabs';
import { AppErrorBoundary } from '../errors/AppErrorBoundary';

const Tab = createBottomTabNavigator<TabParamList>();

/**
 * The tabs in the web build, on the app's own bar floating over the page's foot (TabBar.tsx), since a browser has
 * no system tab bar. A phone uses the system's (TabShell.native.tsx).
 */
export function TabShell({ screens, first = 'Home' }: { screens: TabScreens; first?: TabName }): React.JSX.Element {
  const reduceMotion = useReducedMotion();
  return (
    <Tab.Navigator
      initialRouteName={first}
      screenOptions={{
        headerShown: false,
        // Tabs cross-fade for `duration.base` rather than cutting, which reads as a flicker; no animation under Reduce Motion.
        animation: reduceMotion ? 'none' : 'fade',
        transitionSpec: { animation: 'timing', config: { duration: duration.base } },
      }}
      tabBar={(props) => <TabBar {...props} />}
    >
      {/* In the order TABS gives, which the tests hold it to. */}
      {TABS.map((tab) => (
        <Tab.Screen key={tab.name} name={tab.name}>
          {({ route, navigation }) => (
            // A tab that throws shows its own recovery above the tab bar, which stays to move on.
            <AppErrorBoundary>
              {(screens[tab.name] as TabScreens['Home'])({ route: route as never, setParams: (params) => navigation.setParams(params as never) })}
            </AppErrorBoundary>
          )}
        </Tab.Screen>
      ))}
    </Tab.Navigator>
  );
}
