import { useEffect } from 'react';
import { useNavigation, type NavigationProp, type ParamListBase } from '@react-navigation/native';
import type { GiftChatRef } from '@kurda/shared';

/**
 * The chat on screen now. What arrives in it is seen and read there, so it neither counts as unread nor is announced:
 * a gift's present appearing in the thread is the announcement.
 */
let openChat: string | null = null;

function chatKey(ref: GiftChatRef): string {
  return ref.kind === 'dm' ? `dm:${ref.userId}` : `group:${ref.groupId}`;
}

/**
 * Mark a chat as on screen while the caller's screen is in front. Focus, not mount: a chat with a profile pushed over
 * it is still mounted but not on screen, and a gift there still gets its banner. Outside a navigator (a test) it counts
 * as in front while mounted.
 */
export function useOpenChat(ref: GiftChatRef): void {
  const key = chatKey(ref);
  const navigation = useNavigation() as Partial<Pick<NavigationProp<ParamListBase>, 'addListener' | 'isFocused'>> | undefined;
  useEffect(() => {
    const show = (): void => {
      openChat = key;
    };
    const hide = (): void => {
      if (openChat === key) openChat = null;
    };
    if (navigation?.isFocused?.() ?? true) show();
    const offFocus = navigation?.addListener?.('focus', show);
    const offBlur = navigation?.addListener?.('blur', hide);
    return () => {
      offFocus?.();
      offBlur?.();
      hide();
    };
  }, [key, navigation]);
}

export function isChatOpen(ref: GiftChatRef): boolean {
  return openChat === chatKey(ref);
}
