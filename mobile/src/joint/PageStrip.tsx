import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { JointPerson, LetterPaper } from '@kurda/shared';
import { MIN_TOUCH_TARGET, reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useSheetColors } from '../letters/PaperSheet';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { usePages, type Together } from './together';

/** The pages side by side as small sheets of the post's paper, each with the faces of the friends who are on it now. */

const FACE = 22;
const RIM = 2;
/** How far each next face on a page goes under the one before it. */
const FACE_STEP = FACE - 8;
const ROOM = reachRoom(0);

export function PageStrip({
  pages,
  page,
  paper,
  others,
  here,
  onPage,
  onAdd,
  onTake,
}: {
  pages: readonly { id: string }[];
  page: string;
  paper: LetterPaper;
  others: readonly JointPerson[];
  here: Together;
  onPage: (page: string) => void;
  /** Lays a new page after the last; null while nothing may be changed. */
  onAdd: (() => void) | null;
  /** Takes the page in view away; null while that is not this person's to do. */
  onTake: (() => void) | null;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const sheet = useSheetColors(paper);
  const where = usePages(here);
  const scroller = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const [across, setAcross] = useState(0);
  const at = Math.max(0, pages.findIndex((one) => one.id === page));

  useEffect(() => {
    if (width <= 0 || across <= width) return;
    const from = dir.rtl ? across - (at + 1) * MIN_TOUCH_TARGET : at * MIN_TOUCH_TARGET;
    scroller.current?.scrollTo({ x: Math.max(0, Math.min(across - width, from + MIN_TOUCH_TARGET / 2 - width / 2)), animated: !reduce });
  }, [at, across, width, dir.rtl, reduce]);

  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onContentSizeChange={setAcross}
      style={[styles.strip, ROOM.scroller]}
      contentContainerStyle={[ROOM.content, styles.row, { flexDirection: dir.row }]}
      accessibilityLabel={t('composer.pages.label')}
      testID="joint-pages"
    >
      {pages.map(({ id }, i) => {
        const on = others.filter((person) => where.get(person.id) === id);
        const place = t('post.pageOf', { n: formatNumber(i + 1, locale), total: formatNumber(pages.length, locale) });
        return (
          <PressableScale
            key={id}
            onPress={() => {
              if (id === page) return;
              haptic('select');
              onPage(id);
            }}
            accessibilityRole="button"
            accessibilityLabel={[place, ...on.map(shownName)].join(', ')}
            accessibilityState={{ selected: id === page }}
            style={[styles.page, { flexDirection: dir.row }]}
            testID={`joint-page-${i}`}
          >
            <View style={[styles.ring, { borderColor: id === page ? colors.accentText : 'transparent' }]}>
              <View style={[styles.sheet, { backgroundColor: sheet.sheet, borderColor: sheet.edge }]}>
                <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.number, { color: sheet.ink }]}>
                  {formatNumber(i + 1, locale)}
                </Text>
              </View>
            </View>
            {on.length > 0 ? (
              <View style={[styles.faces, dir.rtl ? { marginRight: -FACE / 2 } : { marginLeft: -FACE / 2 }, { width: FACE + 2 * RIM + (on.length - 1) * FACE_STEP }]}>
                {on.map((person, n) => (
                  <View key={person.id} style={[styles.face, dir.rtl ? { right: n * FACE_STEP } : { left: n * FACE_STEP }, { backgroundColor: colors.background }]} testID={`joint-page-${i}-${person.username}`}>
                    <Avatar name={shownName(person)} size={FACE} photoUrl={person.avatarUrl} />
                  </View>
                ))}
              </View>
            ) : null}
          </PressableScale>
        );
      })}
      {onAdd ? (
        <PressableScale onPress={onAdd} accessibilityRole="button" accessibilityLabel={t('composer.pages.add')} style={styles.add} testID="joint-page-add">
          <Icon name="page-plus" size={26} color={colors.textPrimary} />
        </PressableScale>
      ) : null}
      {onTake ? (
        <PressableScale onPress={onTake} accessibilityRole="button" accessibilityLabel={t('composer.pages.delete')} style={styles.add} testID="joint-page-take">
          <Icon name="trash" size={24} color={colors.textPrimary} />
        </PressableScale>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { flex: 1 },
  row: { flexGrow: 1, alignItems: 'center' },
  page: { minWidth: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET + 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  ring: { padding: 2, borderWidth: 2, borderRadius: radii.sm },
  sheet: { width: 28, height: 36, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.xs, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  faces: { height: FACE + 2 * RIM, alignSelf: 'flex-end', marginBottom: 1 },
  face: { position: 'absolute', top: 0, padding: RIM, borderRadius: radii.pill },
  add: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET + 4, alignItems: 'center', justifyContent: 'center' },
});
