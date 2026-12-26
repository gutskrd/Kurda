import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { PAPER_TEXT, drawnOn, evenText, pageDecor, slideDots, writtenPages, type LetterDecor } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { usePageWidth } from '../theme/pageWidth';
import { FlatList } from '../theme/Scroll';
import { useTheme } from '../theme/ThemeProvider';
import { inked } from '../theme/inked';
import { layout, radii, spacing } from '../theme/tokens';
import { PostOnPaper, sheetFor } from './PostPaper';

/**
 * A text on its own page, on its sheet; one written over several pages has them side by side, swiped like pictures, with
 * a dot for each over them. They are all as long as the longest, so what stands under them stays where it is.
 */

export interface PostSheet {
  words: string;
  decor: LetterDecor;
}

/** The sheets a post's pages are read on, their words in one size where nothing is drawn beside them. */
export function sheetsFor({ id, title, body, decor }: { id: string; title?: string | null; body: string; decor?: LetterDecor | null }): PostSheet[] {
  const sheets = writtenPages(body, decor).map(({ words }, i) => ({ words, decor: sheetFor({ id, decor: decor && pageDecor(decor, i) }, i === 0 ? title : null, words) }));
  const size = (sheet: PostSheet): number => sheet.decor.paper.text ?? PAPER_TEXT;
  const most = evenText(sheets.map((sheet) => ({ text: drawnOn(sheet.decor) ? null : sheet.words, fit: { textSize: size(sheet) } })));
  return sheets.map((sheet, i) => (size(sheet) > most[i]! ? { ...sheet, decor: { ...sheet.decor, paper: { ...sheet.decor.paper, text: most[i]! } } } : sheet));
}

export function PostSheets({ sheets, title, snug, testID }: { sheets: readonly PostSheet[]; title: string | null; snug: boolean; testID: string }): React.JSX.Element {
  const [first] = sheets;
  return sheets.length === 1 ? <PostOnPaper title={title} body={first!.words} decor={first!.decor} snug={snug} testID={testID} /> : <Sheets sheets={sheets} title={title} testID={testID} />;
}

function Sheets({ sheets, title, testID }: { sheets: readonly PostSheet[]; title: string | null; testID: string }): React.JSX.Element {
  const { t, digits } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const mirror = dir.row === 'row-reverse';
  const reduced = useReducedMotion();
  const screen = usePageWidth();
  const [measured, setMeasured] = useState(0);
  const width = measured || screen;
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<PostSheet>>(null);
  const at = useRef(0);
  const last = sheets.length - 1;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const now = Math.min(last, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (now === at.current) return;
    at.current = now;
    haptic('select');
    setIndex(now);
  };
  const [lengths, setLengths] = useState<Readonly<Record<number, number>>>({});
  const onLength = useCallback((i: number, length: number) => setLengths((was) => (was[i] === length ? was : { ...was, [i]: length })), []);
  const longest = useMemo(() => Math.max(0, ...Object.values(lengths)), [lengths]);
  const said = t('post.pageOf', { n: digits(String(index + 1)), total: digits(String(sheets.length)) });
  const turn = (by: number): void => list.current?.scrollToOffset({ offset: Math.min(last, Math.max(0, index + by)) * width, animated: !reduced });
  return (
    <View style={styles.block}>
      {/* Read out as the page shown, and turned from here by a screen reader. */}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={said}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => turn(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        style={[styles.dots, { flexDirection: dir.row }]}
        testID={`${testID}-dots`}
      >
        {slideDots(sheets.length, index).map((d) => (
          <View
            key={d.index}
            style={[styles.dot, { backgroundColor: d.on ? colors.textPrimary : inked(colors.textPrimary, REST) }, d.size === 'near' ? styles.closer : d.size === 'far' ? styles.further : null]}
          />
        ))}
      </View>
      <View style={styles.wide} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}>
        <FlatList
          ref={list}
          data={sheets}
          extraData={longest + index}
          horizontal
          pagingEnabled
          inverted={mirror}
          nestedScrollEnabled
          directionalLockEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(_, i) => String(i)}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          renderItem={({ item, index: i }) => (
            <View style={[styles.sheet, { width }]} accessibilityElementsHidden={i !== index} importantForAccessibility={i === index ? 'auto' : 'no-hide-descendants'}>
              <Sheet sheet={item} title={i === 0 ? title : null} index={i} least={longest} bare={Math.abs(i - index) > 1} onLength={onLength} testID={`${testID}-${i}`} />
            </View>
          )}
          // Every page tells its length, and only those beside the one looked at are painted.
          initialNumToRender={sheets.length}
          windowSize={sheets.length * 2 + 1}
          onScroll={onScroll}
          scrollEventThrottle={32}
          testID={`${testID}-pages`}
        />
      </View>
    </View>
  );
}

function Sheet({ sheet, title, index, least, bare, onLength, testID }: { sheet: PostSheet; title: string | null; index: number; least: number; bare: boolean; onLength: (index: number, length: number) => void; testID: string }): React.JSX.Element {
  const tell = useCallback((length: number) => onLength(index, length), [onLength, index]);
  return <PostOnPaper title={title} body={sheet.words} decor={sheet.decor} least={least} bare={bare} onLength={tell} testID={testID} />;
}

/** The strength of a dot whose page is not shown. */
const REST = 0.3;

const styles = StyleSheet.create({
  block: { gap: spacing.ms },
  // The pages move across the whole width, past the page's own margins.
  wide: { marginHorizontal: -layout.gutter },
  sheet: { paddingHorizontal: layout.gutter },
  dots: { alignSelf: 'center', alignItems: 'center', gap: spacing.xs + 2, minHeight: spacing.ms },
  dot: { width: 7, height: 7, borderRadius: radii.pill },
  closer: { transform: [{ scale: 0.75 }] },
  further: { transform: [{ scale: 0.5 }] },
});
