import { useCallback } from 'react';
import { StackActions, useNavigation } from '@react-navigation/native';
import { useAccountGate } from '../auth/AccountGate';
import type { DayWords, RootNavigation } from '../navigation/rootStack';
import { useParentalOff } from '../parental/supervision';
import { useAccountHeld } from '../reports/HeldNotice';

/**
 * What a "+" does: it opens the page where everything new begins (roj/RojMakeScreen.tsx). Only an account may post, so a
 * guest is offered one instead; a held account, or one a parent has kept from posting, goes straight to the post's own
 * page, which says why.
 */
export function useNewPost(): () => void {
  const navigation = useNavigation<RootNavigation>();
  const { require } = useAccountGate();
  const held = useAccountHeld();
  const postsOff = useParentalOff('posts');
  return useCallback(() => {
    if (!require('post')) return;
    if (held || postsOff) navigation.navigate('Compose');
    else navigation.navigate('RojMake', { post: true });
  }, [require, held, postsOff, navigation]);
}

/** The ways on from a post opened over that page: both close once it is up or kept, or its words go back there for the day. */
export function overNew(navigation: Pick<RootNavigation, 'dispatch' | 'isFocused' | 'popTo'>): { onDone: () => void; onDay: (words: DayWords) => void } {
  return {
    onDone: () => (navigation.isFocused() ? navigation.dispatch(StackActions.pop(2)) : undefined),
    onDay: (words) => navigation.popTo('RojMake', { post: true, words }),
  };
}
