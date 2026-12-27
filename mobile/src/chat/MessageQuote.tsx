import { StyleSheet, View } from 'react-native';
import type { ChatQuote } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { Translate } from '../api/errors';
import { useI18n } from '../i18n/I18nContext';
import { StickerArt, stickerName } from '../letters/StickerArt';
import { useDirection } from '../reports/direction';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { messagePreview } from './preview';
import { stickerOf } from './SentSticker';
import { usePlate } from './ground/ChatGround';

/** Whose message is quoted, as this reader calls them. */
export function quoteName(quote: ChatQuote, me: string | undefined, t: Translate): string {
  if (quote.senderId === me) return t('together.you');
  return quote.displayName?.trim() || quote.username || '';
}

/** What it said on one line: its words, or what it was. */
export function quoteWords(quote: ChatQuote, t: Translate): string {
  if (!quote.open) return t('chat.quote.gone');
  const sticker = stickerOf(quote);
  if (sticker) return stickerName(t, sticker);
  return messagePreview({ lastMessage: quote.body ?? '', lastKind: quote.kind ?? undefined }, t).replace(/\s+/g, ' ');
}

/** The quoted message itself: a line at its start, who wrote it, and its first words or its sticker. */
export function QuoteBody({ quote, ink, line = ink, lines }: { quote: ChatQuote; ink: string; line?: string; lines: number }): React.JSX.Element {
  const { t } = useI18n();
  const { user } = useAuth();
  const dir = useDirection();
  const sticker = quote.open ? stickerOf(quote) : null;
  return (
    <View style={[styles.body, { flexDirection: dir.row }]}>
      <View style={[styles.line, { backgroundColor: line }]} />
      <View style={styles.words}>
        {quote.open ? (
          <Text style={[styles.name, dir.free, { color: ink }]} numberOfLines={1}>
            {quoteName(quote, user?.id, t)}
          </Text>
        ) : null}
        <Text style={[styles.said, dir.free, { color: ink }]} numberOfLines={lines}>
          {quoteWords(quote, t)}
        </Text>
      </View>
      {sticker ? <StickerArt kind={sticker} size={STICKER} /> : null}
    </View>
  );
}

/**
 * The message another one answers, small, over the answer: in the bubble's own ink on a shade of it. A tap goes to it, and
 * holding it is holding the message it is in. One that was taken back since says so and leads nowhere.
 */
export function MessageQuote({ quote, ink, line, apart = false, onPress, onHold }: { quote: ChatQuote; ink: string; line?: string; apart?: boolean; onPress?: () => void; onHold: () => void }): React.JSX.Element {
  const plate = usePlate();
  return (
    <Pressable
      onPress={quote.open ? onPress : undefined}
      onLongPress={onHold}
      delayLongPress={350}
      reach="none"
      accessible={false}
      testID="message-quote"
      style={({ pressed }) => [styles.quote, apart ? styles.apart : styles.inBubble, apart && plate ? { backgroundColor: plate.backgroundColor } : null, pressed && quote.open && heldDim]}
    >
      <View style={[StyleSheet.absoluteFill, styles.shade, { backgroundColor: ink }]} />
      <QuoteBody quote={quote} ink={ink} line={line} lines={2} />
    </Pressable>
  );
}

const STICKER = 44;

const styles = StyleSheet.create({
  quote: { borderRadius: radii.sm, overflow: 'hidden', paddingVertical: 6, paddingHorizontal: spacing.sm },
  // Nearer the bubble's edges than its words are, so its corners follow the bubble's.
  inBubble: { marginTop: -1, marginHorizontal: -6, marginBottom: 6 },
  // Over a sticker or a card, which has no bubble to stand in.
  apart: { marginBottom: spacing.xs },
  shade: { opacity: 0.1 },
  body: { alignItems: 'center', gap: spacing.sm },
  line: { alignSelf: 'stretch', width: 3, borderRadius: radii.pill },
  words: { flexShrink: 1 },
  name: { fontSize: typography.sizes.text, lineHeight: 22, fontWeight: typography.weights.semibold },
  said: { fontSize: typography.sizes.text, lineHeight: 22, opacity: 0.82 },
});
