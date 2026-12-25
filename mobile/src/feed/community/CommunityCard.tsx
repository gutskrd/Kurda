import { memo, useMemo, useRef } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { paperColors } from '@kurda/shared';
import { useI18n } from '../../i18n/I18nContext';
import { formatCompact } from '../../i18n/format';
import { Avatar } from '../../profile/Avatar';
import { useDirection } from '../../reports/direction';
import { Icon } from '../../theme/Icon';
import { PressableScale, heldDim } from '../../theme/MotionParts';
import { Pressable } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { PostArt, SmallMark, smallPost, useSmallGround } from '../PostArt';
import { usePageLetters } from '../page/letters';
import { CARD_LABEL_KEY, feedImages, type FeedItem } from '../types';
import { BYLINE, BYLINE_ABOVE, TITLE, TITLE_ABOVE, TITLE_LINE, wordsUnder } from './layout';

/** From this many on, how many people reacted is worth showing; one or two would say that nobody did. */
const REACTED_FROM = 3;
const FACE = 20;
/** A poll's answers as they stand under its question: so many, and how tall each is with the room over it. */
const ANSWERS = 3;
const ANSWER = 30;
const ANSWER_ABOVE = 6;
/** A finger held this long lifts the card out. */
const HOLD_MS = 450;

export interface CardBox {
  width: number;
  /** The picture's height, and how many lines of words stand under it. */
  picture: number;
  lines: number;
}

/** A card as it is drawn, in its place in the grid, and `lit` where it is lifted out over a screen gone dark. */
export function CardFace({ item, width, picture, lines, lit = false }: { item: FeedItem; lit?: boolean } & CardBox): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale, digits } = useI18n();
  const dir = useDirection();
  const small = useMemo(() => smallPost(item), [item]);
  const ground = useSmallGround(small);
  const { author, engagement } = item;
  const who = author.unavailable ? t('account.unavailableByline') : author.displayName || author.username;
  const reacted = engagement.reacted.count + (engagement.reaction ? 1 : 0);
  const counted = reacted >= REACTED_FROM;
  const letters = usePageLetters();
  const answers = small.picture || small.drawn ? [] : (item.poll?.choices.map((c) => c.text) ?? []);
  const answerInk = paperColors(small.paper).ink;
  const listed = Math.min(ANSWERS, answers.length);
  const answer = Math.round(ANSWER * letters);
  const strong = lit ? colors.textOnScrim : colors.textPrimary;
  const soft = lit ? colors.textOnScrim : colors.textSecondary;
  return (
    <>
      <View style={[styles.picture, { height: picture, backgroundColor: ground }]}>
        <PostArt item={item} small={small} size={{ width, height: picture }} bed={listed > 0 ? listed * (answer + ANSWER_ABOVE) + spacing.sm : 0} whole />
        <SmallMark small={small} width={width} />
        {listed > 0 ? (
          <View style={styles.answers} pointerEvents="none">
            {answers.slice(0, listed).map((text, i) => (
              <View key={i} style={[styles.answer, { height: answer, borderColor: answerInk }]}>
                <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.answerText, { color: answerInk }]}>
                  {i === ANSWERS - 1 && answers.length > ANSWERS ? `+${digits(answers.length - i)}` : text}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      {lines > 0 ? (
        <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={lines} style={[styles.title, dir.free, { color: strong }]}>
          {wordsUnder(item)}
        </Text>
      ) : null}
      <View style={[styles.byline, { flexDirection: dir.row }]}>
        <Avatar name="" size={FACE} photoUrl={author.unavailable ? null : author.avatarUrl} />
        <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.name, dir.text, { color: soft }]}>
          {who}
        </Text>
        {counted ? (
          <View style={[styles.reacted, { flexDirection: dir.row }]}>
            <Icon name="smiley" size={16} color={soft} />
            <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.count, { color: soft }]}>
              {formatCompact(reacted, locale)}
            </Text>
          </View>
        ) : null}
      </View>
    </>
  );
}

/** One post in the grid. A tap opens it; a finger held on it lifts it out with what can be done about it. */
export const CommunityCard = memo(function CommunityCard({
  item,
  x,
  y,
  width,
  picture,
  lines,
  lifted = false,
  onOpen,
  onHold,
}: {
  item: FeedItem;
  x: number;
  y: number;
  /** Out under a finger, so its place stands empty. */
  lifted?: boolean;
  onOpen: (item: FeedItem) => void;
  /** Left out for one's own, and for somebody without an account. */
  onHold?: (item: FeedItem, box: CardBox, card: View) => void;
} & CardBox): React.JSX.Element {
  const { t } = useI18n();
  const card = useRef<View>(null);
  const kind = CARD_LABEL_KEY[item.kind];
  const who = item.author.unavailable ? t('account.unavailableByline') : item.author.displayName || item.author.username;
  const pictures = feedImages(item).length;
  const said = [`${kind ? t(kind) : item.kind} — ${who}`, item.title, item.excerpt, pictures > 1 ? t('pictures.count', { count: pictures }) : null].filter(Boolean).join('. ');
  const hold = (): void => {
    if (card.current) onHold?.(item, { width, picture, lines }, card.current);
  };
  return (
    <PressableScale
      ref={card}
      onPress={() => onOpen(item)}
      onLongPress={onHold ? hold : undefined}
      delayLongPress={HOLD_MS}
      accessibilityRole="button"
      accessibilityLabel={said}
      {...(onHold
        ? {
            accessibilityActions: [{ name: 'activate' }, { name: 'postMenu', label: t('post.menu') }],
            onAccessibilityAction: (e: AccessibilityActionEvent) => (e.nativeEvent.actionName === 'postMenu' ? hold() : onOpen(item)),
          }
        : {})}
      reach="none"
      testID={`community-card-${item.id}`}
      style={[styles.card, { left: x, top: y, width }]}
    >
      <View style={lifted && styles.lifted}>
        <CardFace item={item} width={width} picture={picture} lines={lines} />
      </View>
    </PressableScale>
  );
});

/** Where a card was turned down: the same room, so nothing else moves, with what was done and the way back. */
export function QuietCard({ said, x, y, width, height, onUndo }: { said: string; x: number; y: number; width: number; height: number; onUndo: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.card, styles.quiet, { left: x, top: y, width, height, backgroundColor: colors.controlTrack }]} accessibilityLiveRegion="polite" testID="community-quiet">
      <Icon name="eye-off" size={24} color={colors.textSecondary} />
      <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={4} style={[styles.said, { color: colors.textSecondary }]}>
        {said}
      </Text>
      <Pressable onPress={onUndo} accessibilityRole="button" testID="community-undo" style={({ pressed }) => [styles.undo, pressed && heldDim]}>
        <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.undoText, { color: colors.textPrimary }]}>
          {t('common.undo')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute' },
  lifted: { opacity: 0 },
  picture: { borderRadius: radii.md, overflow: 'hidden' },
  answers: { position: 'absolute', left: spacing.sm, right: spacing.sm, bottom: spacing.sm, gap: ANSWER_ABOVE },
  answer: { justifyContent: 'center', paddingHorizontal: spacing.sm, borderWidth: 1.5, borderRadius: radii.sm },
  answerText: { fontSize: TITLE, textAlign: 'center' },
  title: { marginTop: TITLE_ABOVE, fontSize: TITLE, lineHeight: TITLE_LINE, fontWeight: typography.weights.semibold },
  byline: { marginTop: BYLINE_ABOVE, minHeight: BYLINE, alignItems: 'center', gap: 6 },
  name: { flex: 1, fontSize: TITLE, lineHeight: TITLE_LINE },
  reacted: { alignItems: 'center', gap: 3 },
  count: { fontSize: TITLE, lineHeight: TITLE_LINE, fontVariant: ['tabular-nums'] },
  quiet: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radii.md },
  said: { fontSize: typography.sizes.text, textAlign: 'center' },
  undo: { minHeight: 44, paddingHorizontal: spacing.md, justifyContent: 'center' },
  undoText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
