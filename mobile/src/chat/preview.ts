import { postLinkOf, type ChatMessageKind } from '@kurda/shared';
import type { Translate } from '../api/errors';
import type { IconName } from '../theme/Icon';

/**
 * The line a conversation list shows for its last message. A sticker, a voice, a gift, a game card or a one-tap thanks has no words of
 * its own; the API sends a stand-in in `lastMessage` for older builds and the kind in `lastKind`, so the phone writes its
 * own line in the reader's language. A post or a day passed on reads as the words sent with it and what it is, never its bare
 * address; other text is shown as is.
 */
export function messagePreview(convo: { lastMessage: string; lastKind?: ChatMessageKind }, t: Translate): string {
  switch (convo.lastKind) {
    case 'sticker':
      return t('chat.preview.sticker');
    case 'voice':
      return t('chat.preview.voice');
    case 'gift':
      return t('chat.preview.gift');
    case 'game':
      return t('play.chat.preview');
    // a one-tap thanks says what it was, never its stored stand-in text
    case 'thanks':
      return t('chat.preview.thanks');
    default: {
      const post = postLinkOf(convo.lastMessage);
      if (!post) return convo.lastMessage;
      const what = t(post.link.type === 'day' ? 'chat.preview.day' : 'chat.preview.post');
      const rest = post.rest.replace(/\s+/g, ' ');
      return rest ? `${rest} · ${what}` : what;
    }
  }
}

/** The glyph drawn before that line when the last message has no words. */
export function previewIcon(kind: ChatMessageKind | undefined): IconName | null {
  if (kind === 'sticker') return 'sticker';
  if (kind === 'voice') return 'microphone';
  if (kind === 'gift') return 'gift';
  if (kind === 'game') return 'game';
  if (kind === 'thanks') return 'heart-fill';
  return null;
}
