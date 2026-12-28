import { Image, StyleSheet, View } from 'react-native';
import BACK from '../../assets/book/back.webp';
import FRONT from '../../assets/book/front.webp';
import MAKER from '../../assets/book/maker.webp';
import NAME from '../../assets/book/name.webp';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { Text } from '../theme/Text';
import { fitted, radii, typography } from '../theme/tokens';
import { faceStyle, useWritingFaces } from '../writing/faces';

/**
 * The book, closed (scripts/generate-book-cover.mjs). Its front: the village of its story, its name and its maker's mark
 * in the sky, and Hevalo looking in from the corner. Its back: what the story is about, over the apple tree he has been
 * to. Past its edge show the leaves and the other board. In a language read from the right the book opens from the
 * right, its scene turned round with it.
 */
const BOARD = '#154A7C';
const LEAVES = '#FBF8F0';
/** Paper white, as the name is printed. */
const PRINT = '#FFF6E2';
const HIGH = 897 / 660;
const SPINE = 0.055;
const SMALLEST = 0.7;

export function BookCover({ width, side = 'front', small = false }: { width: number; side?: 'front' | 'back'; small?: boolean }): React.JSX.Element {
  const { t, rtl } = useI18n();
  useWritingFaces();
  const front = side === 'front';
  const height = Math.round(width * HIGH);
  // How far the leaves and the board behind them show, on the side away from the spine.
  const edge = Math.max(2, Math.round(width * 0.018));
  const spineRight = rtl === front;
  const out = (by: number): { top: number; left: number } => ({ top: by, left: spineRight ? 2 * edge - by : by });
  const sheet = { width, height };
  // What is printed stands in the middle of what the spine leaves.
  const face = { position: 'absolute', top: 0, bottom: 0, left: spineRight ? 0 : width * SPINE, right: spineRight ? width * SPINE : 0 } as const;
  const print = { color: PRINT, writingDirection: rtl ? 'rtl' : 'ltr' } as const;
  return (
    <View style={{ width: width + 2 * edge, height: height + 2 * edge }} {...decorative()} testID={`book-${side}`}>
      <View style={[styles.sheet, sheet, out(2 * edge), { backgroundColor: BOARD }]} />
      <View style={[styles.sheet, sheet, out(edge), { backgroundColor: LEAVES }]} />
      <View style={[styles.sheet, sheet, out(0), { backgroundColor: BOARD }]}>
        <Image source={front ? FRONT : BACK} style={[styles.fill, rtl && styles.turned]} />
        <View style={[styles.spine, { width: width * SPINE }, spineRight ? { right: 0 } : { left: 0 }]} />
        <View style={face}>
          {front ? <Image source={NAME} style={[styles.mark, { top: '11.5%', width: '88%', aspectRatio: 600 / 156 }]} /> : null}
          {small ? null : <Image source={MAKER} style={[styles.mark, front ? { top: '3%', width: '32%' } : { bottom: '3.2%', width: '40%' }, { aspectRatio: 480 / 87 }]} />}
          {small ? null : front ? (
            <Text style={[styles.subtitle, faceStyle('book', t('book.subtitle'), typography.sizes.text, 24), print]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={fitted(typography.sizes.text, SMALLEST)} maxFontSizeMultiplier={1}>
              {t('book.subtitle')}
            </Text>
          ) : (
            <Text style={[styles.blurb, faceStyle('book', t('book.blurb'), typography.sizes.text, 25), print]} numberOfLines={7} adjustsFontSizeToFit minimumFontScale={fitted(typography.sizes.text, SMALLEST)} maxFontSizeMultiplier={1}>
              {t('book.blurb')}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  turned: { transform: [{ scaleX: -1 }] },
  sheet: { position: 'absolute', borderRadius: radii.xs, overflow: 'hidden' },
  spine: { position: 'absolute', top: 0, bottom: 0, backgroundColor: 'rgba(8,30,54,0.28)' },
  mark: { position: 'absolute', alignSelf: 'center', height: 'auto' },
  subtitle: { position: 'absolute', top: '29.5%', left: 6, right: 6, textAlign: 'center' },
  blurb: { position: 'absolute', top: '6%', left: '10%', right: '10%', textAlign: 'center' },
});
