import type { NavigationProp } from '@react-navigation/native';
import { keep, kept } from '../api/kept';
import type { RootStackParamList } from '../navigation/rootStack';

/** Somebody as a row or a post shows them, which is what their profile can already show while it is read. */
export interface Shown {
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
}

const keyOf = (userId: string): string => `person:${userId}`;

/** Opens somebody's profile from where they are shown, taking their face and name along. */
export function openPerson(navigation: Pick<NavigationProp<RootStackParamList>, 'navigate'>, userId: string, shown: Shown): void {
  meet(userId, shown);
  navigation.navigate('UserProfile', { userId });
}

/** The face and name of somebody whose profile a page is about to open. */
export function meet(userId: string, { username, displayName, avatarUrl }: Shown): void {
  if (displayName || username) keep(keyOf(userId), { username, displayName, avatarUrl } satisfies Shown);
}

export const met = (userId: string): Shown | null => kept<Shown>(keyOf(userId)) ?? null;
