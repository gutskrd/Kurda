import { useRef, useState, type RefObject } from 'react';
import { useNavigation } from '@react-navigation/native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ROJ_H, ROJ_W, postWaySvg, type RojCard } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { useAccountHeld } from '../reports/HeldNotice';
import { POST_FRAME, RojCardArt, cardWords, rojLabel } from '../roj/RojCard';
import type { MadeCard } from '../roj/sending';
import { useRojOpen } from '../roj/store';
import { BottomSheet } from '../theme/BottomSheet';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { canPicture, pictureOf } from './cardPicture';
import { shareOut } from './shareOut';
import { SharePill } from './ShareWin';

/**
 * Showing friends something finished or grown: its painted card, and a picture for each way to share it. Your day comes
 * first, a post next, and other apps last. Nothing is shared by itself: the first two open their own screen, where it is
 * still one tap away. The two of Hevalo's own are there for whoever may post.
 */

/** Whether the reader may put a card on their day or into a post. */
export function useCardsOpen(): boolean {
  const { isChild } = useAuth();
  const held = useAccountHeld();
  return useRojOpen() && !held && !isChild;
}

/** How wide a post's picture is laid out before it is taken; the phone draws it at two or three times that. */
const POST_W = 360;
const POST_H = (POST_W * POST_FRAME.h) / ROJ_W;

/** The name a garden goes by to friends. */
function useOwnName(): string {
  const { user } = useAuth();
  return user?.displayName || user?.username || '';
}

/** The card `width` wide, as friends will see it. Behind it, covered, stands what a post would show, for `post` to be taken of. */
export function CardPreview({ card, width, post }: { card: RojCard; width: number; post: RefObject<View | null> }): React.JSX.Element {
  const { t } = useI18n();
  const name = useOwnName();
  return (
    <View
      style={[styles.preview, { width, height: (width * ROJ_H) / ROJ_W }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={rojLabel(t, { kind: 'card', card }, '', name)}
      testID="share-preview"
    >
      {canPicture ? (
        <View style={[styles.behind, { width: POST_W, height: POST_H, transform: [{ scale: width / POST_W }] }]} {...decorative()}>
          <View ref={post} collapsable={false}>
            <RojCardArt card={card} width={POST_W} owner={name} forPost />
          </View>
        </View>
      ) : null}
      <RojCardArt card={card} width={width} owner={name} />
    </View>
  );
}

const DISC = 72;
const ART = 48;

/** The ways to share `card`, side by side. `onGo` runs as one is taken. */
export function ShareWays({
  card,
  text,
  post,
  onGo,
}: {
  card: MadeCard;
  /** What other apps are given; without it that way is left out. */
  text?: string;
  /** What a post's picture is taken of (CardPreview). */
  post: RefObject<View | null>;
  onGo?: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors, scheme } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const name = useOwnName();
  const [taking, setTaking] = useState(false);
  const dark = scheme === 'dark';

  const toPost = async (): Promise<void> => {
    if (taking) return;
    setTaking(true);
    const { title, line } = cardWords(t, card.card, name);
    const picture = await pictureOf(post, [title, line].filter(Boolean).join(', '));
    setTaking(false);
    onGo?.();
    navigation.navigate('Compose', picture ? { pictures: [picture] } : { start: 'write' });
  };
  const ways = [
    {
      key: 'day',
      label: t('roj.mine'),
      art: <SvgXml xml={postWaySvg({ way: 'day', dark, size: ART })} width={ART} height={ART} />,
      onPress: () => {
        onGo?.();
        navigation.navigate('RojMake', { card });
      },
    },
    ...(canPicture
      ? [
          {
            key: 'post',
            label: t('composer.newTitle'),
            art: taking ? <ActivityIndicator color={colors.textPrimary} /> : <SvgXml xml={postWaySvg({ way: 'photos', dark, size: ART })} width={ART} height={ART} />,
            onPress: () => void toPost(),
          },
        ]
      : []),
    ...(text
      ? [
          {
            key: 'out',
            label: t('share.elsewhere'),
            art: <Icon name="share" size={30} color={colors.textPrimary} />,
            onPress: () => shareOut(text),
          },
        ]
      : []),
  ];
  return (
    <View style={[styles.ways, { flexDirection: dir.row }]}>
      {ways.map(({ key, label, art, onPress }) => (
        <PressableScale key={key} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={`share-way-${key}`} style={styles.way}>
          <View style={[styles.disc, { backgroundColor: colors.controlTrack }]}>{art}</View>
          <Text style={[styles.label, { color: colors.textPrimary }]} numberOfLines={2}>
            {label}
          </Text>
        </PressableScale>
      ))}
    </View>
  );
}

const PREVIEW_W = 168;

/** The card and its ways, in a sheet over the page it was finished on. */
export function ShareCardSheet({ visible, card, text, onClose }: { visible: boolean; card: MadeCard; text?: string; onClose: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const post = useRef<View>(null);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('share.title')} icon="share" contentStyle={styles.sheet} testID="share-card-sheet">
      <CardPreview card={card.card} width={PREVIEW_W} post={post} />
      <ShareWays card={card} text={text} post={post} onGo={onClose} />
    </BottomSheet>
  );
}

/** "Share" on a win with a card of its own: whoever may post chooses first between their day, a post and other apps. */
export function ShareCardWin({ text, card, corner, testID }: { text: string; card: MadeCard; corner?: boolean; testID?: string }): React.JSX.Element {
  const open = useCardsOpen();
  const [up, setUp] = useState(false);
  return (
    <>
      <SharePill onPress={() => (open ? setUp(true) : shareOut(text))} corner={corner} testID={testID} />
      {open ? <ShareCardSheet visible={up} card={card} text={text} onClose={() => setUp(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { alignItems: 'center', gap: spacing.lg },
  preview: { borderRadius: radii.xl, overflow: 'hidden' },
  behind: { position: 'absolute', left: 0, top: 0, transformOrigin: 'left top' },
  ways: { alignSelf: 'stretch', justifyContent: 'center', gap: spacing.md },
  way: { width: 96, alignItems: 'center', gap: spacing.sm },
  disc: { width: DISC, height: DISC, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: typography.sizes.text, textAlign: 'center' },
});
