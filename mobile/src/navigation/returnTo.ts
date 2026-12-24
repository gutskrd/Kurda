import type { NavigationAction, ParamListBase, Router, StackNavigationState } from '@react-navigation/native';
import type { AuthStackParamList } from './authStack';
import type { RootStackParamList } from './rootStack';
import { afterSheets } from './afterSheets';

/**
 * A place is open once: opening it again from a screen above goes back to it instead of stacking a second copy. Places
 * are the tabs and the pages about no one thing; a page about a person, post, lesson or game is pushed again for
 * another. Done in the router, so a press, a notification and a link behave the same.
 */
export const ROOT_PLACES: ReadonlySet<keyof RootStackParamList> = new Set<keyof RootStackParamList>([
  'Tabs',
  'Search',
  'PracticeHub',
  'Shop',
  'Rankings',
  'LeagueTable',
  'Badges',
  'Garden',
  'Together',
  'FriendRequests',
  'Letters',
  'LetterWidget',
  'EventQuests',
  'Notifications',
  'Settings',
  'BlockedUsers',
  'MyReports',
  'AccountStanding',
  'Stories',
  'Tags',
  'ChangeUsername',
  'ChangePassword',
  'Devices',
  'Friends',
  'FriendCode',
  'ScanCode',
  'Dictionary',
  'Alphabet',
  'Words',
  'Quests',
  'Saved',
  'EditProfile',
]);

/** Before signing in every form is wanted once, so "Create account" and "Sign in" go back to each other. */
export const AUTH_PLACES: ReadonlySet<keyof AuthStackParamList> = new Set<keyof AuthStackParamList>(['Welcome', 'Login', 'Register', 'ForgotPassword']);

/** Before signing in, signing up is a step of the first-run flow, so a way to it goes back there. */
export const FIRST_RUN_STEPS: Readonly<Record<string, { name: keyof AuthStackParamList; params?: object }>> = {
  Register: { name: 'Welcome', params: { at: 'username' } },
};

type Navigate = NavigationAction & { type: 'NAVIGATE'; payload: { name: string; pop?: boolean } };

const isNavigate = (action: NavigationAction): action is Navigate =>
  action.type === 'NAVIGATE' && typeof (action.payload as { name?: unknown } | undefined)?.name === 'string';

/** A way to a place goes back to it when it is open, with the new params; an action that sets `pop` itself is left as it is. */
export function returningTo<Action extends NavigationAction>(action: Action, places: ReadonlySet<string>): Action {
  if (!isNavigate(action) || !places.has(action.payload.name) || action.payload.pop !== undefined) return action;
  return { ...action, payload: { ...action.payload, pop: true } };
}

/**
 * Screens that became Rankings, and what each opens on: the league's name opens XP this week, where the league is. Older
 * notifications and links still name them.
 */
export const RENAMED: Readonly<Record<string, { name: keyof RootStackParamList; params?: object }>> = {
  League: { name: 'Rankings', params: { board: 'xp', span: 'week' } },
  Ranks: { name: 'Rankings' },
  Season: { name: 'Rankings' },
};

/** A way to a screen under an older name goes to the screen it became. */
export function renamed<Action extends NavigationAction>(action: Action, names: Readonly<Record<string, { name: string; params?: object }>>): Action {
  if (!isNavigate(action) || !Object.hasOwn(names, action.payload.name)) return action;
  const to = names[action.payload.name]!;
  return { ...action, payload: { ...action.payload, name: to.name, params: to.params } };
}

/** The stack's own router with `renamed` and `returningTo` in front of it and `afterSheets` behind, for a navigator's `UNSTABLE_router`. */
function placesRouter<ParamList extends ParamListBase>(places: ReadonlySet<string>, names: Readonly<Record<string, { name: string; params?: object }>> = {}) {
  return <Action extends NavigationAction>(
    original: Router<StackNavigationState<ParamList>, Action>,
  ): Partial<Router<StackNavigationState<ParamList>, Action>> => ({
    getStateForAction: (state, action, options) =>
      afterSheets(state, action, original.getStateForAction(state, returningTo(renamed(action, names), places), options)),
  });
}

/** For the signed-in root stack. */
export const rootRouter = placesRouter<RootStackParamList>(ROOT_PLACES, RENAMED);

/** For the screens before signing in. */
export const firstRunRouter = placesRouter<AuthStackParamList>(AUTH_PLACES, FIRST_RUN_STEPS);

/** For the sign-in form a guest opens over the app, where signing up is claiming the guest's account. */
export const authRouter = placesRouter<AuthStackParamList>(AUTH_PLACES);
