import { memo, useMemo, useRef } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useI18n } from '../../i18n/I18nContext';
import { formatCompact } from '../../i18n/format';
import { Avatar } from '../../profile/Avatar';
import { useDirection } from '../../reports/direction';
import { Icon } from '../../theme/Icon';
import { PressableScale } from '../../theme/MotionParts';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { fontScaleCap, radii, typography } from '../../theme/tokens';
import { wheelUp } from '../../theme/Wheel';
import { useWheelHold } from '../../theme/wheelFinger';
import type { Spot } from '../../theme/wheelShape';
import { Bloom, type Bloomed } from '../Bloom';
import { PostArt, SmallMark, severalSaid, smallPost, useSmallGround } from '../PostArt';
import { CARD_LABEL_KEY, voiceAlone, type FeedItem } from '../types';
import { BYLINE, BYLINE_ABOVE, TITLE, TITLE_ABOVE, TITLE_LINE, wordsUnder } from './layout';
import { SealedName } from '../../social/SealedName';

/** From this many on, how many people reacted is worth showing; one or two would say that nobody did. */
const REACTED_FROM = 3;
const FACE = 20;
/** How long a finger rests on a card before the round menu opens under it. */
const HOLD_MS = 450;

export interface CardBox {
  width: number;
  /** The picture's height, and how many lines of words stand under it. */
  picture: number;
  lines: number;
}

/** A card as it is drawn. */
function CardFace({ item, width, picture, lines }: { item: FeedItem } & CardBox): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const small = useMemo(() => smallPost(item), [item]);
  const ground = useSmallGround(small);
  const { author, engagement } = item;
  const who = author.unavailable ? t('account.unavailableByline') : author.displayName || author.username;
  const reacted = engagement.reacted.count + (engagement.reaction ? 1 : 0);
  const counted = reacted >= REACTED_FROM;
  return (
    <>
      <View style={[styles.picture, { height: picture, backgroundColor: ground }]}>
        <PostArt item={item} small={small} size={{ width, height: picture }} whole />
        <SmallMark small={small} width={width} />
      </View>
      {lines > 0 ? (
        <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={lines} style={[styles.title, dir.free, { color: colors.textPrimary }]}>
          {wordsUnder(item)}
        </Text>
      ) : null}
      <View style={[styles.byline, { flexDirection: dir.row }]}>
        <Avatar name="" size={FACE} photoUrl={author.unavailable ? null : author.avatarUrl} />
        <View style={styles.whose}>
          <SealedName member={author.member} size={14}>
            <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.name, dir.text, { color: colors.textSecondary }]}>
              {who}
            </Text>
          </SealedName>
        </View>
        {counted ? (
          <View style={[styles.reacted, { flexDirection: dir.row }]}>
            <Icon name="smiley" size={16} color={colors.textSecondary} />
            <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.count, { color: colors.textSecondary }]}>
              {formatCompact(reacted, locale)}
            </Text>
          </View>
        ) : null}
      </View>
    </>
  );
}

/** One post in the grid. A tap opens it; a finger held on it opens its round menu, and a reaction given there blooms on it. */
export const CommunityCard = memo(function CommunityCard({
  item,
  x,
  y,
  width,
  picture,
  lines,
  bloomed = null,
  onOpen,
  onHold,
}: {
  item: FeedItem;
  x: number;
  y: number;
  bloomed?: Bloomed | null;
  onOpen: (item: FeedItem) => void;
  /** Told where in the window the finger is. */
  onHold: (item: FeedItem, at: Spot) => void;
} & CardBox): React.JSX.Element {
  const { t } = useI18n();
  const card = useRef<View>(null);
  const kind = voiceAlone(item) ? 'voice.name' : CARD_LABEL_KEY[item.kind];
  const who = item.author.unavailable ? t('account.unavailableByline') : item.author.displayName || item.author.username;
  const said = [`${kind ? t(kind) : item.kind} — ${who}${item.author.member ? `, ${t('profile.premiumMember')}` : ''}`, item.title, item.excerpt, severalSaid(item, t)].filter(Boolean).join('. ');
  const hold = useWheelHold(HOLD_MS, (at) => onHold(item, at));
  /** From a screen reader there is no finger, so the menu opens over the card's middle. */
  const holdMiddle = (): void => card.current?.measureInWindow((left, top, wide, tall) => onHold(item, { x: left + wide / 2, y: top + tall / 2 }));
  return (
    <GestureDetector gesture={hold} touchAction="pan-y">
      <View ref={card} collapsable={false} style={[styles.card, { left: x, top: y, width }]}>
        <PressableScale
          onPress={() => (wheelUp() ? undefined : onOpen(item))}
          accessibilityRole="button"
          accessibilityLabel={said}
          accessibilityActions={[{ name: 'activate' }, { name: 'postMenu', label: t('post.menu') }]}
          onAccessibilityAction={(e: AccessibilityActionEvent) => (e.nativeEvent.actionName === 'postMenu' ? holdMiddle() : onOpen(item))}
          reach="none"
          testID={`community-card-${item.id}`}
        >
          <Bloom of={bloomed}>
            <CardFace item={item} width={width} picture={picture} lines={lines} />
          </Bloom>
        </PressableScale>
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  card: { position: 'absolute' },
  picture: { borderRadius: radii.md, overflow: 'hidden' },
  title: { marginTop: TITLE_ABOVE, fontSize: TITLE, lineHeight: TITLE_LINE, fontWeight: typography.weights.semibold },
  byline: { marginTop: BYLINE_ABOVE, minHeight: BYLINE, alignItems: 'center', gap: 6 },
  whose: { flex: 1 },
  name: { flexShrink: 1, fontSize: TITLE, lineHeight: TITLE_LINE },
  reacted: { alignItems: 'center', gap: 3 },
  count: { fontSize: TITLE, lineHeight: TITLE_LINE, fontVariant: ['tabular-nums'] },
});
