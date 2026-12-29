import { StackActions, TabActions } from '@react-navigation/core';
import { letterNoticeOf } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { RootNavigation } from '../navigation/rootStack';
import { followDeepLink } from '../notifications/followLink';
import { isGroupNotice, resolveDeepLink, type DeepLink } from '../notifications/inbox';

/**
 * Where a tapped push opens. The push carries the same `data` the in-app list stores (a `kind` with its ids) plus
 * its send category (api push/service.ts), so it goes through the list's resolver and lands where tapping the
 * same list row would:
 *
 * - a badge → Badges; a league promotion or Pêla week → the league; an invite → its game; a gift → its chat; a
 *   letter
 *   → the letters window, with its bird named; a report outcome or account decision → where those live
 *   (notifications/inbox.ts);
 * - a streak reminder names no screen → the lessons, waiting under a lesson, practice or post already under way;
 * - anything else (a test send, an unknown kind, a caring message read in full in the list) → the notifications,
 *   Activity on Messages, also waiting under anything already under way.
 */
export type PushTarget = { kind: 'link'; link: DeepLink } | { kind: 'learn' } | { kind: 'inbox' };

export function pushTarget(data: Record<string, unknown> | null | undefined): PushTarget {
  const fields = data ?? {};
  const link = resolveDeepLink(fields);
  if (link && link.screen !== 'CaringMessage') return { kind: 'link', link };
  if (!link && fields.category === 'streak') return { kind: 'learn' };
  return { kind: 'inbox' };
}

/** The lessons, not whichever view of Learn was open last. */
const LESSONS = { view: 'lessons' } as const;
/** The notifications, beside the conversations on Messages. */
const ACTIVITY = { view: 'activity' } as const;

/** Screens with something under way that a push must not close: a lesson, practice, a test, a post, a day being made, a game. */
const UNDER_WAY: ReadonlySet<string> = new Set(['Lesson', 'Practice', 'JumpTest', 'RoadBuilder', 'Compose', 'RojMake', 'StoryGame', 'ProverbRound']);

export function openPushTarget(target: PushTarget, navigation: RootNavigation, client: ApiClient): void {
  switch (target.kind) {
    case 'link':
      void followDeepLink(target.link, navigation, client);
      return;
    case 'learn':
      toTab(navigation, 'Learn', LESSONS);
      return;
    case 'inbox':
      toTab(navigation, 'Messages', ACTIVITY);
      return;
  }
}

/**
 * Back down to the tabs from whatever is open, on `tab`, rather than a second set of tabs over it. Nothing under way is
 * closed: the tab turns beneath it instead, for when it is done.
 */
function toTab(navigation: RootNavigation, tab: 'Learn' | 'Messages', params: typeof LESSONS | typeof ACTIVITY): void {
  const routes = navigation.getState()?.routes ?? [];
  if (!routes.some((route) => UNDER_WAY.has(route.name))) {
    navigation.dispatch(StackActions.popTo('Tabs', { screen: tab, params }));
    return;
  }
  const tabs = routes.find((route) => route.name === 'Tabs')?.state?.key;
  if (tabs) navigation.dispatch({ ...TabActions.jumpTo(tab, params), target: tabs });
}

/** The screen on top, as the navigation container reports it. */
export interface RouteLike {
  name: string;
  params?: object;
}

/**
 * Whether a push is about the conversation on screen: a message or gift in the open chat, whose content is
 * arriving there anyway. News about one's own place in a group (removed, banned) is not in the chat, so it is
 * shown. A letter is not shown over the letters window, which lands its bird itself, nor over its own
 * correspondence, which reloads; over any other correspondence it is shown.
 */
export function isConversationOnScreen(data: Record<string, unknown> | null | undefined, route: RouteLike | undefined): boolean {
  if (!route || isGroupNotice(data ?? {})) return false;
  const params = (route.params ?? {}) as Record<string, unknown>;
  const letter = letterNoticeOf(data);
  if (letter) return route.name === 'Letters' || (route.name === 'LetterThread' && letter.threadId !== null && params.threadId === letter.threadId);
  const link = resolveDeepLink(data ?? {});
  if (link?.screen === 'Chat') return route.name === 'Chat' && params.userId === link.params.userId;
  if (link?.screen === 'GroupThread') return route.name === 'GroupThread' && params.groupId === link.params.groupId;
  // A post being made together shows who has come and who has gone by itself.
  if (link?.screen === 'Joint') return route.name === 'Joint' && params.boardId === link.params.boardId;
  return false;
}

/**
 * A message push the open app already shows its own way: a gift lands with its banner (gifts/GiftArrivals.tsx), and
 * an invite to play in a direct chat with the invite's, so neither is shown a second time.
 */
export function isShownInAppAnyway(data: Record<string, unknown> | null | undefined): boolean {
  if (data?.kind !== 'dm' && data?.kind !== 'group_message') return false;
  return data.what === 'gift' || (data.kind === 'dm' && data.what === 'game');
}
