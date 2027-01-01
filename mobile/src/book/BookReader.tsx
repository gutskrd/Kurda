import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { decorative } from '../a11y/a11y';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { pressedDim } from '../theme/motion';
import { PageTurner, type PageTurnerHandle } from '../theme/PageTurner';
import { Pressable } from '../theme/Pressable';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { layout, spacing, typography } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import { useWritingFaces } from '../writing/faces';
import { heightOf, pageWith, pagesOf } from './flow';
import { heightsBefore, keepHeights, measuredNow, useHeightsOnPhone, type Heights } from './measured';
import { BOOK_LEAF, BOOK_PAPER } from './paper';
import { BookVoice, Covered, Measuring, type BookPiece } from './pieces';
import { useBookVoice } from './useBookVoice';

/** The room beside the words, a little wider than the app's own, as a book's margins are. */
const MARGIN = 24;
const HEAD = 8;
const FOOT = 52;

/**
 * Pages that turn like paper (theme/PageTurner.tsx). What stands on them is measured once at the size it is read in, laid
 * out on as many pages as it needs, and measured again when the letters or the screen change size, with the reader kept
 * at the piece they were at. The heights are kept by the `content` the pieces were made of and by what else they were
 * made for, `as`. Those of another day are held against the page as it stands, and measured anew where it differs.
 */
export function BookReader({
  pieces,
  content,
  as,
  from,
  covered = 0,
  onPlace,
}: {
  pieces: readonly BookPiece[];
  content: object;
  as: string;
  from: string | null;
  covered?: number;
  onPlace?: (piece: string) => void;
}): React.JSX.Element {
  const width = usePageWidth();
  const { fontScale } = useWindowDimensions();
  const { scheme } = useTheme();
  const voice = useBookVoice();
  const sounding = voice?.sounding ?? null;
  const drawable = useWritingFaces();
  const [height, setHeight] = useState(0);
  const column = Math.min(width, layout.column) - 2 * MARGIN;
  // What the heights were measured for: pieces measured at another size are of no use.
  const size = `${as}:${column}:${fontScale}`;
  const onPhone = useHeightsOnPhone();
  const before = useMemo(() => heightsBefore(content, size, onPhone), [content, size, onPhone]);
  const [measured, setMeasured] = useState<{ size: string; content: object; heights: Heights | null } | null>(null);
  const heights = measured && measured.size === size && measured.content === content ? measured.heights : before;
  const measure = (now: Heights): void => {
    keepHeights(content, size, now);
    setMeasured({ size, content, heights: now });
  };
  const hold = (piece: string, high: number): void => {
    if (measuredNow(content, size) || Math.abs(Math.ceil(high) - (heights?.get(piece) ?? 0)) <= 1) return;
    setMeasured({ size, content, heights: null });
  };
  const room = height - HEAD;
  const pages = useMemo(() => (heights && room > 0 ? pagesOf(pieces, heights, room) : null), [pieces, heights, room]);

  const [at, setAt] = useState(from);
  const index = pages ? pageWith(pages, at) : 0;
  const turner = useRef<PageTurnerHandle>(null);
  const land = useSteady(() => turner.current?.toPage(index, false));
  useEffect(() => {
    if (pages) land();
  }, [pages, land]);
  // A conversation being heard is followed onto the next page.
  const follow = useSteady((src: string) => {
    const page = pages?.findIndex((p) => p.some((piece) => piece.audio === src)) ?? -1;
    if (page > index) turner.current?.toPage(page, true);
  });
  const together = (voice?.asked.length ?? 0) > 1;
  useEffect(() => {
    if (sounding && together) follow(sounding);
  }, [sounding, together, follow]);
  const show = (page: number): void => {
    const first = pages?.[page]?.[0]?.id;
    if (!first) return;
    setAt(first);
    onPlace?.(first);
  };

  return (
    <BookVoice value={voice}>
      <Covered value={covered}>
        <View style={styles.fill} onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)} testID="book-room">
          {pages ? (
            <PageTurner
              ref={turner}
              items={pages}
              keyOf={(page) => page[0]!.id}
              page={(page) => {
                const words = (
                  <View style={[styles.words, { width: column + 2 * MARGIN }]} testID="book-words">
                    {page.map((p, i) => (
                      <View key={p.id} style={i > 0 && { marginTop: p.gap }} onLayout={(e) => hold(p.id, e.nativeEvent.layout.height)}>
                        {p.node}
                      </View>
                    ))}
                  </View>
                );
                // Its own paper: a leaf in the air would be letters without a page.
                return (
                  <View style={{ width, height, backgroundColor: BOOK_PAPER[scheme].background }}>
                    {heights && heightOf(page, heights) > room ? <ScrollView showsVerticalScrollIndicator={false}>{words}</ScrollView> : words}
                  </View>
                );
              }}
              width={width}
              height={height}
              look={BOOK_LEAF[scheme]}
              changed={`${sounding}:${together}:${covered}`}
              index={index}
              onPage={show}
              initialNumToRender={1}
              maxToRenderPerBatch={1}
              windowSize={3}
              testID="book-pages"
            />
          ) : (
            <Loading />
          )}
          {drawable && heights === null ? <Galley key={size} pieces={pieces} width={column} onMeasured={measure} /> : null}
        </View>
        <Foot page={index} pages={pages?.length ?? 0} onTurn={(to) => turner.current?.toPage(to, true)} />
      </Covered>
    </BookVoice>
  );
}

/** Every piece at the width of a page, unseen, until all are measured. */
function Galley({ pieces, width, onMeasured }: { pieces: readonly BookPiece[]; width: number; onMeasured: (heights: Heights) => void }): React.JSX.Element {
  const heights = useRef(new Map<string, number>());
  const note = useCallback(
    (id: string, high: number) => {
      heights.current.set(id, Math.ceil(high));
      if (heights.current.size === pieces.length) onMeasured(new Map(heights.current));
    },
    [pieces, onMeasured],
  );
  return (
    <Measuring value>
      <View style={[styles.galley, { width }]} pointerEvents="none" {...decorative()} testID="book-galley">
        {pieces.map((p) => (
          <View key={p.id} onLayout={(e) => note(p.id, e.nativeEvent.layout.height)}>
            {p.node}
          </View>
        ))}
      </View>
    </Measuring>
  );
}

/** Which page this is, between the ways to the page before and the page after. */
function Foot({ page, pages, onTurn }: { page: number; pages: number; onTurn: (to: number) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const bottom = useScreenBottomInset(spacing.sm);
  const turn = (to: number, way: 'previous' | 'next'): React.JSX.Element => {
    const off = to < 0 || to >= pages;
    return (
      <Pressable
        onPress={() => onTurn(to)}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={t(`book.page.${way}`)}
        accessibilityState={{ disabled: off }}
        style={({ pressed }) => [styles.turn, { opacity: off ? 0.3 : pressed ? pressedDim : 1 }]}
        testID={`book-${way}`}
      >
        <Icon name={(way === 'next') !== dir.rtl ? 'chevron-right' : 'chevron-left'} size={24} color={colors.textPrimary} />
      </Pressable>
    );
  };
  return (
    <View style={[styles.foot, { flexDirection: dir.row, paddingBottom: bottom }]}>
      {turn(page - 1, 'previous')}
      <Text style={[styles.count, { color: colors.textSecondary }]} accessibilityLiveRegion="polite" testID="book-count">
        {pages > 0 ? t('post.pageOf', { n: formatNumber(page + 1, locale), total: formatNumber(pages, locale) }) : ''}
      </Text>
      {turn(page + 1, 'next')}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  words: { alignSelf: 'center', paddingTop: HEAD, paddingHorizontal: MARGIN },
  galley: { position: 'absolute', left: 0, top: 0, opacity: 0 },
  foot: { minHeight: FOOT, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.sm },
  turn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  count: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
});
