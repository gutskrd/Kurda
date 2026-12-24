import { memo, useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { paperColors, type LetterPaper, type PostFront, type PostSides } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { PaperArt, SetWords } from '../feed/PaperPage';
import { layOutSides, setBeside } from '../feed/postSides';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useCourseDialect } from '../learn/courseDialect';
import { ReadyPapers } from '../letters/PaperTools';
import { PictureStickerLayer } from '../letters/StickerArt';
import { useDirection } from '../reports/direction';
import { StillSides } from '../sides/TwoSides';
import { PressableScale } from '../theme/MotionParts';
import { ReachGroup } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { fitted, radii, spacing, typography } from '../theme/tokens';
import { fontOf, hasArabic } from '../writing/faces';
import type { ComposerPicture } from './model';

/**
 * How a post's pictures and words share its page, chosen by looking: three small pages of the post itself, with the
 * words under the picture, on a small side of their own, or on the large one. Whoever sees the post can trade the two.
 */

type Look = 'under' | PostFront;
const LOOKS: readonly Look[] = ['under', 'picture', 'words'];
const LOOK_NAME: Readonly<Record<Look, TranslationKey>> = { under: 'composer.look.under', picture: 'composer.look.picture', words: 'composer.look.words' };

const TILE = { width: 84, height: 118 };
const RING = 3;
const INNER = { width: TILE.width - 2 * RING, height: TILE.height - 2 * RING };
const FOOT = 18;
const ROOM = { top: spacing.sm, bottom: FOOT };
const WORDS_MOST = 15;
const WORDS_LEAST = fitted(typography.sizes.text, 0.48);

export function PostLook({
  sides,
  onSides,
  picture,
  words,
  paper,
  onPaper,
}: {
  sides: PostSides | null;
  onSides: (sides: PostSides | null) => void;
  /** The picture in front. */
  picture: ComposerPicture;
  words: string;
  /** What the words are written on. */
  paper: LetterPaper;
  onPaper: (paper: LetterPaper) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const dialect = useCourseDialect();
  const look: Look = sides?.front ?? 'under';
  return (
    <View style={styles.block}>
      <ReachGroup gap={spacing.sm}>
        <View style={[styles.tiles, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('composer.look')} testID="composer-look">
          {LOOKS.map((each) => {
            const chosen = each === look;
            return (
              <PressableScale
                key={each}
                onPress={() => {
                  if (chosen) return;
                  haptic('select');
                  onSides(each === 'under' ? null : { front: each });
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: chosen }}
                accessibilityLabel={t(LOOK_NAME[each])}
                testID={`composer-look-${each}`}
                style={[styles.tile, { borderColor: chosen ? colors.accent : colors.separator }]}
              >
                <View style={styles.inner} {...decorative()}>
                  <SmallPage look={each} paper={paper} picture={picture} words={words} rtl={dir.rtl} />
                </View>
              </PressableScale>
            );
          })}
        </View>
      </ReachGroup>
      {sides ? <ReadyPapers paper={paper} onPaper={onPaper} arabic={words.trim() ? hasArabic(words) : dialect === 'ckb'} testID="composer-papers" /> : null}
    </View>
  );
}

/** The post as it will be, small. */
const SmallPage = memo(function SmallPage({ look, paper, picture, words, rtl }: { look: Look; paper: LetterPaper; picture: ComposerPicture; words: string; rtl: boolean }): React.JSX.Element {
  const { frame, first } = useMemo(() => layOutSides({ ...INNER, room: ROOM, inset: spacing.sm, rtl, share: SMALL_SHARE }), [rtl]);
  const set = useMemo(
    () => (look === 'words' && words.trim() ? setBeside({ frame, room: ROOM, paper, bed: FOOT, text: words, width: INNER.width - 2 * spacing.sm, most: WORDS_MOST, least: WORDS_LEAST }) : null),
    [look, frame, paper, words],
  );
  const photo = (box: { width: number; height: number }): React.JSX.Element => (
    <>
      {picture.localUri ? <Image source={{ uri: picture.localUri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      <PictureStickerLayer stickers={picture.stickers} uri={picture.localUri} aspect={picture.aspect} fit="cover" box={box} />
    </>
  );
  if (look === 'under') {
    return (
      <>
        {photo(INNER)}
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.62)']} style={styles.shade} />
        <Lines ink="#FFFFFF" widths={[0.72, 0.5]} rtl={rtl} style={styles.caption} />
      </>
    );
  }
  const small = { width: frame.small.width - 2 * frame.small.edge, height: frame.small.height - 2 * frame.small.edge };
  const { ink, sheet } = paperColors(paper);
  if (look === 'picture') {
    const page = (
      <>
        <PaperArt paper={paper} {...small} />
        <Lines ink={ink} widths={[1, 0.8, 0.9]} rtl={rtl} style={styles.written} />
      </>
    );
    return <StillSides frame={frame} large={photo(INNER)} small={page} corner={first} colour={sheet} />;
  }
  const page = (
    <View style={StyleSheet.absoluteFill}>
      <PaperArt paper={paper} {...INNER} bed={FOOT} />
      {set ? (
        <View style={[styles.words, { top: set.under - set.height / 2, height: set.height }]}>
          <SetWords text={words} fit={set.fit} ink={ink} font={fontOf(paper)} room={set.height} />
        </View>
      ) : (
        <Lines ink={ink} widths={[1, 0.86, 0.6]} rtl={rtl} style={styles.empty} />
      )}
    </View>
  );
  return <StillSides frame={frame} large={page} small={photo(small)} corner={first} />;
});
/** Larger than on a real page, so both sides are told apart at this size. */
const SMALL_SHARE = 0.36;

/** Words too small to read, as lines. */
function Lines({ ink, widths, rtl, style }: { ink: string; widths: readonly number[]; rtl: boolean; style: object }): React.JSX.Element {
  return (
    <View style={[styles.lines, { alignItems: rtl ? 'flex-end' : 'flex-start' }, style]}>
      {widths.map((share, i) => (
        <View key={i} style={[styles.line, { backgroundColor: ink, width: `${Math.round(share * 100)}%` }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.ms },
  tiles: { gap: spacing.sm },
  tile: { ...TILE, borderRadius: radii.lg, borderWidth: RING, overflow: 'hidden' },
  inner: { flex: 1, overflow: 'hidden', borderRadius: radii.md },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: INNER.height * 0.5 },
  lines: { position: 'absolute', gap: 4 },
  line: { height: 3, borderRadius: radii.pill, opacity: 0.92 },
  caption: { left: spacing.sm, right: spacing.sm, bottom: spacing.sm },
  written: { left: 4, right: 4, top: 6, gap: 3 },
  words: { position: 'absolute', left: spacing.sm, right: spacing.sm, justifyContent: 'center' },
  empty: { left: spacing.sm, right: spacing.sm, top: INNER.height * 0.52 },
});
