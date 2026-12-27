import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import BOARDS from '../../targets/letter-widget/Window.xcassets/window-boards.imageset/window-boards.jpg';
import OPEN from '../../targets/letter-widget/Window.xcassets/window-apple.imageset/window-apple.jpg';
import DONE from '../../targets/letter-widget/Window.xcassets/window-pleased.imageset/window-pleased.jpg';
import { isRTL } from '../i18n/format';
import type { Locale } from '../i18n/translations';
import { Icon } from '../theme/Icon';
import { LIGHT } from '../theme/palette';
import { Text } from '../theme/Text';
import { fitted, radii, typography } from '../theme/tokens';
import { windowCount, windowLabel, type WindowView } from './window';
import { windowFire } from './windowFires';

/**
 * "Hevalo's window" as it will stand on the home screen, small and wide side by side, with the streak, the picture and
 * the words this phone has: what somebody changes on the settings page is seen at once. It is drawn at a widget's own
 * size and made smaller as a whole, so the words break where they will on the home screen. The faces follow
 * targets/letter-widget/WindowWidget.swift, by day.
 */

/** A small widget's side and a wide one's width on a common phone, and the room between two on a home screen. */
const SIDE = 158;
const WIDE = 338;
const APART = 14;
const TOTAL = SIDE + APART + WIDE;
const STRIP = Math.max(46, SIDE * 0.29);
/** The words' sizes on the small and the wide widget, as shares of the app's text size, and the wide one's number. */
const SMALL_FIT = 0.77;
const WIDE_FIT = 0.88;
/** A widget's words have the words of the app's colours, not its scheme: the boards are the same by day and night. */
const CREAM = '#fff1dc';
const EDGE = '#3f2516';

interface Props {
  view: WindowView;
  /** Where today's own picture is, or null for Hevalo's window. */
  picture: string | null;
  locale: Locale;
  /** The room there is for the two. */
  width: number;
}

export function WindowPreview({ view, picture, locale, width }: Props): React.JSX.Element {
  const scale = Math.min(1, width / TOTAL);
  const rtl = isRTL(locale);
  const scene: ImageSourcePropType = picture ? { uri: picture } : view.done ? DONE : OPEN;
  const words = [styles.words, { textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' }] as const;
  const row = rtl ? 'row-reverse' : 'row';
  const boards = !picture || view.ownWords;
  const count = view.count === null ? null : windowCount(view.count, locale);
  const done = <Icon name="check-circle-fill" size={24} color={LIGHT.accentLip} />;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={windowLabel(view, locale)}
      testID="window-preview"
      style={{ width: TOTAL * scale, height: SIDE * scale }}
    >
      <View style={[styles.pair, { flexDirection: row, transform: [{ scale }], transformOrigin: 'left top' }]}>
        <View style={[styles.widget, { width: SIDE }]}>
          <View style={[styles.window, { height: boards ? SIDE - STRIP : SIDE }]}>
            <Image source={scene} style={[styles.scene, picture ? styles.fromTop : styles.fromSill]} />
          </View>
          {boards ? (
            <View style={styles.strip}>
              <Image source={BOARDS} style={styles.boards} />
              <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={[words, { fontSize: fitted(typography.sizes.text, SMALL_FIT) }]}>
                {view.line}
              </Text>
            </View>
          ) : null}
          {count ? (
            <View style={[styles.sign, { flexDirection: row, backgroundColor: view.done ? LIGHT.accentLip : EDGE }, rtl ? styles.right : styles.left]}>
              <Image source={windowFire(view.count ?? 0)} style={styles.signFire} />
              <Text style={[styles.number, { fontSize: typography.sizes.text }]}>{count.number}</Text>
            </View>
          ) : view.done ? (
            <View style={[styles.mark, rtl ? styles.right : styles.left]}>{done}</View>
          ) : null}
        </View>
        <View style={[styles.widget, { width: WIDE, flexDirection: row }]}>
          <Image source={scene} style={styles.scene} />
          <View style={styles.beside}>
            <Image source={BOARDS} style={styles.boards} />
            <View style={[styles.head, { flexDirection: row }]}>
              {count ? (
                <>
                  <Image source={windowFire(view.count ?? 0)} style={styles.fire} />
                  <View style={{ alignItems: rtl ? 'flex-end' : 'flex-start' }}>
                    <Text style={[styles.number, { fontSize: typography.sizes.title }]}>{count.number}</Text>
                    {view.done ? (
                      <View style={styles.done}>{done}</View>
                    ) : (
                      <Text style={[styles.words, { fontSize: fitted(typography.sizes.text, WIDE_FIT) }]}>{count.word}</Text>
                    )}
                  </View>
                </>
              ) : view.done ? (
                <View style={styles.done}>{done}</View>
              ) : null}
            </View>
            <Text numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.8} style={[words, { fontSize: fitted(typography.sizes.text, WIDE_FIT) }]}>
              {view.line}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { width: TOTAL, height: SIDE, justifyContent: 'space-between' },
  widget: { height: SIDE, borderRadius: radii.xl, overflow: 'hidden', backgroundColor: EDGE },
  window: { overflow: 'hidden' },
  scene: { width: SIDE, height: SIDE },
  fromTop: { position: 'absolute', top: 0 },
  // The sill's own front goes behind the boards.
  fromSill: { position: 'absolute', bottom: -SIDE * 0.065 },
  strip: { height: STRIP, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 12, borderTopWidth: 1, borderColor: EDGE },
  boards: { position: 'absolute', top: 0, left: 0, width: WIDE - SIDE, height: WIDE - SIDE },
  sign: { position: 'absolute', top: 8, height: 32, alignItems: 'center', gap: 3, paddingStart: 4, paddingEnd: 8, borderRadius: radii.md },
  signFire: { width: 27, height: 27 },
  fire: { width: 62, height: 62 },
  mark: { position: 'absolute', top: 8, width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: CREAM },
  left: { left: 8 },
  right: { right: 8 },
  beside: { flex: 1, overflow: 'hidden', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 14 },
  head: { alignItems: 'center', gap: 6 },
  done: { borderRadius: radii.pill, backgroundColor: CREAM },
  number: { color: CREAM, fontWeight: typography.weights.bold },
  words: { color: CREAM, fontWeight: typography.weights.semibold },
});
