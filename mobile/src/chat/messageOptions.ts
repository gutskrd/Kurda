import * as Clipboard from 'expo-clipboard';
import { type AccessibilityActionEvent } from 'react-native';
import { MESSAGE_MARKS, ROJ_NOW, type MessageMark } from '@kurda/shared';
import { haptic, stayStill } from '../feedback/haptics';
import type { TranslationKey } from '../i18n/translations';
import type { ReaderAction } from '../social/mentions';
import { Alert } from '../theme/Alert';
import type { IconName } from '../theme/Icon';

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** What a held message offers; each part is left out where it does not apply. */
export interface MessageOptions {
  /** Answer it, with it quoted over the answer; absent where the reader cannot write. */
  onReply?: () => void;
  /** Go to the message it answers. */
  onQuote?: () => void;
  /** The people its words call, each to open. */
  people?: readonly ReaderAction[];
  /** Its words, to copy; none for a card or a message that is gone. */
  words?: string | null;
  /** For a sticker: whether it is one of the reader's favourites, and the way to keep it or let it go. */
  keep?: { on: boolean; toggle: () => void };
  /** The reader's own reaction on it, with the face behind it, and what a tap on one does; absent where they cannot react. */
  react?: { mine: MessageMark | null; mineFace: string | null; onPick: (mark: MessageMark) => void; onFaceGone: (mark: MessageMark) => void };
  /** Unsend one of the reader's own, once they confirm. */
  onUnsend?: () => void;
  /** Report someone else's. */
  onReport?: () => void;
}

/** One action under a held message, as its menu lists it (chat/MessageMenu.tsx). */
export interface MessageAction {
  key: 'reply' | 'copy' | 'keep' | 'unsend' | 'report';
  label: string;
  icon: IconName;
  points?: boolean;
  /** In red: it cannot be taken back in a tap. */
  destructive?: boolean;
  onPress: () => void;
}

/**
 * What can be done with a message besides reacting: Reply, Copy its words or keep its sticker, Unsend your own (asked
 * first) and Report someone else's, in that order, the ones that cannot be taken back last.
 */
export function messageActions(t: Translate, { onReply, words, keep, onUnsend, onReport }: MessageOptions): MessageAction[] {
  const actions: MessageAction[] = [];
  if (onReply) actions.push({ key: 'reply', label: t('chat.reply'), icon: 'reply', points: true, onPress: onReply });
  if (words?.trim()) actions.push({ key: 'copy', label: t('chat.copy'), icon: 'copy', onPress: () => void Clipboard.setStringAsync(words) });
  if (keep) actions.push({ key: 'keep', label: t(keep.on ? 'letters.sticker.unfavourite' : 'letters.sticker.favourite'), icon: keep.on ? 'heart-fill' : 'heart', onPress: keep.toggle });
  if (onUnsend) actions.push({ key: 'unsend', label: t('chat.unsend'), icon: 'trash', destructive: true, onPress: () => confirmUnsend(t, onUnsend) });
  if (onReport) actions.push({ key: 'report', label: t('moderation.report'), icon: 'flag', destructive: true, onPress: onReport });
  return actions;
}

/** The system's own question before a message is unsent, since it goes for everyone in the chat. */
export function confirmUnsend(t: Translate, onUnsend: () => void): void {
  Alert.alert(t('chat.unsendTitle'), t('chat.unsendBody'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('chat.unsend'), style: 'destructive', onPress: onUnsend },
  ]);
}

/** What choosing `emoji` does, said as such: puts it on, or takes the reader's own off. */
export function reactionLabel(t: Translate, emoji: MessageMark, mine: MessageMark | null): string {
  if (emoji === ROJ_NOW) return t(mine === emoji ? 'roj.face.takeOff' : 'roj.face.now');
  return mine === emoji ? t('chat.reactions.remove', { emoji }) : t('chat.reactions.with', { emoji });
}

/** Does holding this message offer anything? With nothing (a removed message, your own card), the hold does nothing. */
export function hasOptions(t: Translate, options: MessageOptions): boolean {
  return options.react !== undefined || messageActions(t, options).length > 0;
}

/** A held message: a soft thud as `open` draws its options, or nothing at all when it has none. */
export function openMessageOptions(t: Translate, options: MessageOptions, open: () => void): void {
  if (!hasOptions(t, options)) return stayStill();
  haptic('hold');
  open();
}

/**
 * The same options as the message's screen-reader actions, since a hold is not a VoiceOver gesture: the way to what it
 * answers, the menu's actions, then a reaction each, named for what it does.
 */
export function messageA11y(
  t: Translate,
  options: MessageOptions,
): { accessibilityActions?: { name: string; label: string }[]; onAccessibilityAction?: (e: AccessibilityActionEvent) => void } {
  const run = new Map<string, () => void>();
  const list: { name: string; label: string }[] = [];
  if (options.onQuote) {
    list.push({ name: 'original', label: t('chat.quote.show') });
    run.set('original', options.onQuote);
  }
  for (const { name, label, onPress } of options.people ?? []) {
    list.push({ name, label });
    run.set(name, onPress);
  }
  for (const action of messageActions(t, options)) {
    list.push({ name: action.key, label: action.label });
    run.set(action.key, action.onPress);
  }
  const react = options.react;
  if (react) {
    for (const emoji of MESSAGE_MARKS) {
      const name = `react ${emoji}`;
      list.push({ name, label: reactionLabel(t, emoji, react.mine) });
      run.set(name, () => react.onPick(emoji));
    }
  }
  if (list.length === 0) return {};
  return { accessibilityActions: list, onAccessibilityAction: (e) => run.get(e.nativeEvent.actionName)?.() };
}
