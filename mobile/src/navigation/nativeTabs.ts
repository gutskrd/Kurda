import type { NativeBottomTabNavigationOptions } from '@react-navigation/bottom-tabs/unstable';
import type { RouteProp } from '@react-navigation/native';
import type { ReactNode } from 'react';
import type { TabParamList } from './rootStack';
import { TABS, type TabDef, type TabName } from './tabs';
import { POST_ICON, TAB_ICONS, TAB_ICONS_RTL } from './tabIcons';

/**
 * What each tab shows, whichever bar draws it (TabShell.tsx on the web, TabShell.native.tsx on a phone): the screen, given
 * its route and a way to clear a param it has acted on.
 */
export type TabScreens = {
  [K in TabName]: (props: { route: RouteProp<TabParamList, K>; setParams: (params: Partial<NonNullable<TabParamList[K]>>) => void }) => ReactNode;
};

/** What is waiting behind the tabs: unread messages, requests and notifications, and unopened gifts. */
export interface TabsWaiting {
  messages: number;
  gifts: number;
}

/**
 * The tabs in the order a system bar lays them out: mirrored in a right-to-left language, as the app's own bar is,
 * unless the platform already mirrors the app, which mirrors its bar too (reports/direction.ts).
 */
export function tabOrder(rtl: boolean, platformRtl = false): readonly TabDef[] {
  return rtl && !platformRtl ? [...TABS].reverse() : TABS;
}

/** The most a badge counts before it says "99+", as the system's own apps do. */
const BADGE_MAX = 99;

/**
 * A tab's name, glyph and badge on the system bar. Messages counts what is unread; a gift to unwrap is a dot on
 * Profile, since the count belongs to the shop.
 */
export function nativeTabOptions(tab: TabDef, label: string, waiting: TabsWaiting, rtl: boolean): NativeBottomTabNavigationOptions {
  const icons = (rtl ? TAB_ICONS_RTL[tab.name] : undefined) ?? TAB_ICONS[tab.name];
  const badge =
    tab.name === 'Messages' && waiting.messages > 0
      ? waiting.messages > BADGE_MAX
        ? `${BADGE_MAX}+`
        : waiting.messages
      : tab.name === 'Profile' && waiting.gifts > 0
        ? ''
        : undefined;
  return {
    title: label,
    tabBarIcon: ({ focused }) => ({ type: 'image', source: focused ? icons.chosen : icons.rest }),
    tabBarBadge: badge,
  };
}

/** The "+" between the tabs: its glyph and word, and never chosen, so the page you were on stays under the composer. */
export function postTabOptions(label: string): NativeBottomTabNavigationOptions {
  return {
    title: label,
    tabBarIcon: () => ({ type: 'image', source: POST_ICON }),
    tabBarSelectionEnabled: false,
  };
}
