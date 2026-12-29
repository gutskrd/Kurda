import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ChatQuote } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { Translate } from '../api/errors';
import { useI18n } from '../i18n/I18nContext';
import { clock } from '../library/types';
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
export function quoteWords(quote: ChatQuote, t: Translate, digits: (figure: string) => string): string {
  if (!quote.open) return t('chat.quote.gone');
  const sticker = stickerOf(quote);
  if (sticker) return stickerName(t, sticker);
  if (quote.voiceMs) return t('voice.label', { time: digits(clock(quote.voiceMs / 1000)) });
  return messagePreview({ lastMessage: quote.body ?? '', lastKind: quote.kind ?? undefined }, t).replace(/\s+/g, ' ');
}

/** What is quoted, small: a line at its start, whose it is, its first words and, at its end, a picture of it. */
export function QuotedLines({
  name,
  words,
  ink,
  line = ink,
  lines,
  children,
}: {
  name: string;
  words: string;
  ink: string;
  line?: string;
  lines: number;
  children?: ReactNode;
}): React.JSX.Element {
  const dir = useDirection();
  return (
    <View style={[styles.body, { flexDirection: dir.row }]}>
      <View style={[styles.line, { backgroundColor: line }]} />
      <View style={styles.words}>
        {name ? (
          <Text style={[styles.name, dir.free, { color: ink }]} numberOfLines={1}>
            {name}
          </Text>
        ) : null}
        <Text style={[styles.said, dir.own, { color: ink }]} numberOfLines={lines}>
          {words}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** The quoted message itself: who wrote it, and its first words or its sticker. */
export function QuoteBody({ quote, ink, line, lines }: { quote: ChatQuote; ink: string; line?: string; lines: number }): React.JSX.Element {
  const { t, digits } = useI18n();
  const { user } = useAuth();
  const sticker = quote.open ? stickerOf(quote) : null;
  return (
    <QuotedLines name={quote.open ? quoteName(quote, user?.id, t) : ''} words={quoteWords(quote, t, digits)} ink={ink} line={line} lines={lines}>
      {sticker ? <StickerArt kind={sticker} size={STICKER} mark /> : null}
    </QuotedLines>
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
