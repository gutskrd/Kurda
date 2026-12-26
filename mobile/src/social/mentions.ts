import { useCallback, useMemo } from 'react';
import type { AccessibilityActionEvent, PressableProps } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { mentionParts, type Mention, type MentionPlace } from '@kurda/shared';
import { createHiddenSet, useSayNotSaved } from '../api/optimistic';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { showSnack } from '../theme/snack';

/**
 * Mentions (shared mentions.ts): the people a text calls with an "@name", whom a tap opens, and taking one's own name out
 * of somebody else's text, which leaves the word there as plain text. That is shown at once, with Undo; a refusal puts
 * the mention back and says why.
 */

type Mentions = readonly Mention[] | null | undefined;

const takenOut = createHiddenSet();
const keyOf = (place: MentionPlace, id: string): string => `${place}:${id}`;

/** Where a post's own words stand among the places a mention can be. */
export const postPlace = (post: { targetType: 'library' | 'image' }): MentionPlace => (post.targetType === 'library' ? 'post' : 'image');

/** A text's mentions as they stand for the reader: without their own where they have just taken it out. */
export function useMentionsOf(place: MentionPlace, id: string, mentions: Mentions): readonly Mention[] | undefined {
  const out = takenOut.useHidden().has(keyOf(place, id));
  const me = useAuth().user?.id;
  return useMemo(() => (out ? mentions?.filter((m) => m.userId !== me) : (mentions ?? undefined)), [out, mentions, me]);
}

/** Takes the reader's name out of a text that `mentions` them; undefined where it does not, or no longer does. */
export function useTakeOut(place: MentionPlace, id: string, mentions: Mentions): (() => void) | undefined {
  const { client, user } = useAuth();
  const { t } = useI18n();
  const say = useSayNotSaved();
  const left = useMentionsOf(place, id, mentions);
  const set = useCallback(
    async (shown: boolean): Promise<boolean> => {
      const key = keyOf(place, id);
      (shown ? takenOut.unhide : takenOut.hide)(key);
      const res = await client.put(`/mentions/${place}/${id}`, { shown });
      if (res.ok) return true;
      (shown ? takenOut.hide : takenOut.unhide)(key);
      haptic('error');
      say(res.error);
      return false;
    },
    [client, place, id, say],
  );
  if (!user || !left?.some((m) => m.userId === user.id)) return undefined;
  return () =>
    void set(false).then((ok) => {
      if (ok) showSnack({ text: t('mention.takenOut'), action: { label: t('common.undo'), onPress: () => void set(true) } });
    });
}

/** Opens somebody's profile; your own name opens your own tab, not the page others see you on. */
export function useOpenPerson(): (userId: string) => void {
  const navigation = useNavigation<RootNavigation>();
  const me = useAuth().user?.id;
  return useCallback((userId) => (userId === me ? navigation.popTo('Tabs', { screen: 'Profile' }) : navigation.navigate('UserProfile', { userId })), [navigation, me]);
}

/** One more thing a screen reader can do with an element. */
export interface ReaderAction {
  name: string;
  label: string;
  onPress: () => void;
}

/** The people a text calls, as a screen reader's actions on what is read as one element around it. */
export function usePeopleActions(): (text: string | null | undefined, mentions: Mentions) => ReaderAction[] {
  const { t } = useI18n();
  const open = useOpenPerson();
  return useCallback(
    (text, mentions) => {
      if (!text || !mentions?.length) return [];
      const people = new Map(mentionParts(text, mentions).flatMap((part) => (part.userId ? [[part.userId, part.text] as const] : [])));
      return [...people].map(([userId, username]) => ({ name: `person ${userId}`, label: t('friends.openProfile', { username }), onPress: () => open(userId) }));
    },
    [t, open],
  );
}

type Actions = Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;

/** An element's own actions with these after them. */
export function withActions(own: Actions, more: readonly ReaderAction[]): Actions {
  if (more.length === 0) return own;
  return {
    accessibilityActions: [...(own.accessibilityActions ?? []), ...more.map(({ name, label }) => ({ name, label }))],
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      const chosen = more.find((action) => action.name === e.nativeEvent.actionName);
      if (chosen) chosen.onPress();
      else own.onAccessibilityAction?.(e);
    },
  };
}
