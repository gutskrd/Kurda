import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Image,
  PanResponder,
  ScrollView,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { ArabicScript, Text, TextInput } from '../theme/Text';
import { PAPER_TONES, type LetterPaper } from '@kurda/shared';
import { Pressable } from '../theme/Pressable';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { MIN_TOUCH_TARGET, reachRoom } from '../a11y/a11y';
import { radii, spacing, typography } from '../theme/tokens';
import { haptic } from '../feedback/haptics';
import { Choice, Glyph, MiniSheet, SwatchRow } from '../letters/PaperTools';
import { PictureStickerLayer } from '../letters/StickerArt';
import { TONE_NAME, useSheetColors, writingDirection } from '../letters/PaperSheet';
import { FontChips } from '../writing/FontChips';
import { faceStyle, fontOf, hasArabic, useWritingFaces, withFont } from '../writing/faces';
import { useCourseDialect } from '../learn/courseDialect';
import type { ComposerPicture } from './model';

/**
 * A post's pictures in the composer, as instant prints: each one big on its white card with a deeper foot and a slight
 * tilt, swiped between, carrying its upload, its check, its description and its stickers (a tap on the print opens it
 * large to stick them on, PictureStickers.tsx). Under them the caption is written on a strip of the chosen paper in the
 * chosen face, with the faces and paper colours beside it. With several pictures, a row of small prints below is held
 * and dragged to change their order; a screen reader moves each print by its actions.
 */

/** Each print leans a little its own way, as prints dropped on a table do. */
const TILTS = ['-2deg', '1.4deg', '-0.8deg', '2deg', '-1.4deg'] as const;
/** The print's white edge and its deeper foot, in points, as the camera's print has. */
const EDGE = 10;
const FOOT = 34;
/** How much of the page's width a print takes, leaving room for its tilt and the next one's edge. */
const PRINT_SHARE = 0.86;
/** Each page keeps room round its print, so the print's buttons reach as far as they would anywhere. */
const PAGE_ROOM = reachRoom(0);
/** A small print in the row that orders them, and its photo inside the white edge and the ring. */
const THUMB = 56;
const THUMB_PHOTO = THUMB - 2 * 2 - 3 * 2;

/** Where a picture stands, in words: uploading, failed, or held for a person. */
function statusOf(picture: ComposerPicture, t: ReturnType<typeof useI18n>['t']): string | null {
  if (picture.status === 'uploading') return t('composer.picture.uploading', { percent: Math.round(picture.progress * 100) });
  if (picture.status === 'failed') return picture.error ?? t('picture.uploadFailed');
  return picture.status === 'done' && picture.review === 'held' ? t('picture.held.upload') : null;
}

export function PrintPager({
  pictures,
  shown,
  onShown,
  onRemove,
  onDescribe,
  onRetry,
  onMove,
  onStickers,
}: {
  pictures: readonly ComposerPicture[];
  /** The print in front, by place. */
  shown: number;
  onShown: (index: number) => void;
  onRemove: (id: string) => void;
  onDescribe: (id: string) => void;
  onRetry: (picture: ComposerPicture) => void;
  onMove: (from: number, to: number) => void;
  /** Opens a picture large to stick stickers on it. */
  onStickers: (id: string) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const rtl = dir.row === 'row-reverse';
  const pager = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const count = pictures.length;
  // Right to left, the first print is the rightmost page, so a swipe goes on in reading order.
  const ordered = useMemo(() => (rtl ? [...pictures].reverse() : [...pictures]), [pictures, rtl]);
  const pageOf = useCallback((index: number): number => (rtl ? count - 1 - index : index), [rtl, count]);

  // The print asked for (a new one, or one tapped in the row) slides into place, and stays in place when the reading way turns.
  const at = Math.min(shown, count - 1);
  useEffect(() => {
    if (page > 0) pager.current?.scrollTo({ x: pageOf(at) * page, animated: true });
  }, [at, page, pageOf]);

  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    if (page <= 0) return;
    const index = pageOf(Math.round(e.nativeEvent.contentOffset.x / page));
    if (index !== at && index >= 0 && index < count) onShown(index);
  };

  return (
    <View>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onLayout={(e) => setPage(e.nativeEvent.layout.width)}
        onMomentumScrollEnd={settle}
        scrollEnabled={count > 1}
        style={PAGE_ROOM.scroller}
        contentContainerStyle={PAGE_ROOM.content}
        testID="composer-prints"
      >
        {ordered.map((p) => {
          const index = pictures.indexOf(p);
          return (
            <View key={p.id} style={[styles.page, page > 0 ? { width: page } : styles.pageGuess]}>
              <Print
                picture={p}
                index={index}
                total={count}
                width={page > 0 ? page * PRINT_SHARE : undefined}
                onRemove={() => onRemove(p.id)}
                onDescribe={() => onDescribe(p.id)}
                onRetry={() => onRetry(p)}
                onMove={(to) => onMove(index, to)}
                onStickers={() => onStickers(p.id)}
              />
            </View>
          );
        })}
      </ScrollView>
      {count > 1 ? (
        <View style={[styles.dots, { flexDirection: dir.row }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {pictures.map((p, i) => (
            <View key={p.id} style={[styles.dot, { backgroundColor: i === at ? colors.primary : colors.controlTrack }]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * One picture as an instant print: remove, describe, stickers, and how its upload is going. A refused one is dimmed with
 * no retry, since the same picture would be refused again (the reason is said under the pictures), and takes no
 * stickers; a held one says it is checked before others see it. Its stickers are cut by the square as the picture is.
 */
function Print({
  picture,
  index,
  total,
  width,
  onRemove,
  onDescribe,
  onRetry,
  onMove,
  onStickers,
}: {
  picture: ComposerPicture;
  index: number;
  total: number;
  /** Its width once the page is measured. */
  width?: number;
  onRemove: () => void;
  onDescribe: () => void;
  onRetry: () => void;
  onMove: (to: number) => void;
  onStickers: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const n = { n: index + 1, total };
  const described = picture.altText.trim().length > 0;
  const refused = picture.status === 'failed' && !!picture.rejection;
  const held = picture.status === 'done' && picture.review === 'held';
  const status = statusOf(picture, t);
  const stuckOn = (picture.stickers?.length ?? 0) > 0;
  const side = (width ?? PRINT_GUESS) - EDGE * 2;
  // A screen reader moves a print with its actions, as a finger does in the row of small prints.
  const actions =
    total > 1
      ? [
          ...(index > 0 ? [{ name: 'moveEarlier', label: t('composer.moveEarlier', { n: index + 1 }) }] : []),
          ...(index < total - 1 ? [{ name: 'moveLater', label: t('composer.moveLater', { n: index + 1 }) }] : []),
        ]
      : undefined;
  const onAction = (e: AccessibilityActionEvent): void => {
    if (e.nativeEvent.actionName === 'moveEarlier') onMove(index - 1);
    if (e.nativeEvent.actionName === 'moveLater') onMove(index + 1);
  };
  return (
    <View style={[styles.print, width ? { width } : styles.printGuess, { backgroundColor: PRINT_WHITE, shadowColor: colors.textPrimary, transform: [{ rotate: TILTS[index % TILTS.length] ?? '0deg' }] }]}>
      <View style={[styles.photo, { backgroundColor: colors.controlTrack }]}>
        {picture.localUri ? (
          // A tap on the picture opens it large for stickers; a screen reader has the button on the foot for that.
          <Pressable
            onPress={refused ? undefined : onStickers}
            accessibilityRole="image"
            accessibilityLabel={`${t('composer.picture.label', n)}${status ? `: ${status}` : ''}`}
            accessibilityActions={actions}
            onAccessibilityAction={onAction}
            style={({ pressed }) => [styles.fill, pressed && !refused && heldDim]}
            testID={`composer-print-${index}`}
          >
            <Image source={{ uri: picture.localUri }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
            <PictureStickerLayer stickers={picture.stickers} uri={picture.localUri} aspect={picture.aspect} fit="cover" box={{ width: side, height: side }} testID={`composer-print-${index}-stickers`} />
          </Pressable>
        ) : null}
        {picture.status === 'uploading' ? (
          <View style={[styles.shade, { backgroundColor: colors.scrim }]} pointerEvents="none">
            <View style={[styles.track, { backgroundColor: colors.glassFill }]}>
              <View style={[styles.progress, { width: `${Math.max(4, picture.progress * 100)}%`, backgroundColor: colors.primary }]} />
            </View>
          </View>
        ) : null}
        {refused ? (
          <View style={[styles.shade, styles.centred, { backgroundColor: colors.scrim }]} pointerEvents="none" testID="composer-tile-refused">
            <Icon name="eye-off" size={32} color={colors.textOnScrim} />
          </View>
        ) : null}
        {held ? (
          <View style={styles.heldPlace} pointerEvents="none" testID="composer-tile-held">
            <View style={[styles.pill, { backgroundColor: colors.background }]}>
              <Icon name="clock" size={12} color={colors.textSecondary} />
              <Text style={[styles.pillText, styles.shrink, { color: colors.textPrimary }]} numberOfLines={2}>
                {t('picture.held.upload')}
              </Text>
            </View>
          </View>
        ) : null}
        {picture.status === 'failed' && !refused ? (
          <View style={[styles.shade, styles.centred, styles.failed, { backgroundColor: colors.dangerFill }]}>
            <Text style={[styles.failedText, { color: colors.textPrimary }]} numberOfLines={3}>
              {status}
            </Text>
            <PressableScale onPress={onRetry} accessibilityRole="button" style={[styles.retry, { backgroundColor: colors.background }]}>
              <Text style={[styles.retryText, { color: colors.primary }]}>{t('common.retry')}</Text>
            </PressableScale>
          </View>
        ) : null}
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={t('composer.picture.remove', n)}
          style={({ pressed }) => [styles.remove, pressed && heldDim]}
        >
          <View style={[styles.removeDot, { backgroundColor: colors.background }]}>
            <Icon name="close" size={16} color={colors.textPrimary} />
          </View>
        </Pressable>
      </View>
      {/* The description and the stickers sit on the print's foot, where a print is written on. */}
      <View style={[styles.foot, { flexDirection: dir.row }]}>
        <Pressable
          onPress={onDescribe}
          accessibilityRole="button"
          accessibilityLabel={described ? t('composer.alt.edit', n) : t('composer.alt.add', n)}
          style={({ pressed }) => [styles.alt, pressed && heldDim]}
        >
          <View style={[styles.pill, { backgroundColor: colors.controlTrack }]}>
            {described ? <Icon name="check" size={12} color={colors.success} /> : null}
            <Text style={[styles.pillText, styles.altText, { color: PRINT_INK }]}>{t('composer.alt.badge')}</Text>
          </View>
        </Pressable>
        {picture.localUri && !refused ? (
          <Pressable
            onPress={onStickers}
            accessibilityRole="button"
            accessibilityLabel={t('composer.stickers.addTo', n)}
            style={({ pressed }) => [styles.alt, pressed && heldDim]}
            testID={`composer-print-${index}-add-stickers`}
          >
            <View style={[styles.pill, { backgroundColor: stuckOn ? colors.pickedFill : colors.controlTrack }]}>
              <Glyph kind="sticker" color={stuckOn ? colors.pickedInk : PRINT_INK} size={14} />
              {stuckOn ? <Text style={[styles.pillText, styles.count, { color: colors.pickedInk }]}>{picture.stickers!.length}</Text> : null}
            </View>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** A print's width before its page is measured. */
const PRINT_GUESS = 290;

/** A print's card is white whatever the theme, and what is written on it dark, as on the camera's print. */
const PRINT_WHITE = '#FFFFFF';
const PRINT_INK = '#1F1F1F';

/**
 * The row of small prints that orders them: held, a print lifts and follows the finger, landing in each place it
 * passes with a tick; a tap brings it to the front above. Hidden from screen readers, which move each print by its
 * actions instead.
 */
export function PrintRow({
  pictures,
  shown,
  onShow,
  onMove,
  onDragging,
}: {
  pictures: readonly ComposerPicture[];
  shown: number;
  onShow: (index: number) => void;
  onMove: (from: number, to: number) => void;
  /** Told when a print is picked up and put down, so the page holds still meanwhile. */
  onDragging: (dragging: boolean) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [dragging, setDragging] = useState<string | null>(null);
  const drag = useRef<{ id: string | null; granted: boolean; origin: { x: number; y: number } }>({ id: null, granted: false, origin: { x: 0, y: 0 } });
  const row = useRef<View>(null);
  const frames = useRef(new Map<string, { x: number; y: number; width: number; height: number }>());
  const latest = useRef(pictures);
  latest.current = pictures;
  const now = useRef({ onMove, onDragging, t });
  now.current = { onMove, onDragging, t };

  const endDrag = (): void => {
    const id = drag.current.id;
    drag.current = { ...drag.current, id: null, granted: false };
    setDragging(null);
    now.current.onDragging(false);
    const at = latest.current.findIndex((p) => p.id === id);
    if (id && at >= 0) AccessibilityInfo.announceForAccessibility?.(now.current.t('composer.movedTo', { n: at + 1, total: latest.current.length }));
  };
  const ending = useRef(endDrag);
  ending.current = endDrag;

  const pickUp = (id: string): void => {
    drag.current = { ...drag.current, id, granted: false };
    setDragging(id);
    onDragging(true);
    haptic('select');
    row.current?.measureInWindow?.((x, y) => {
      drag.current.origin = { x, y };
    });
  };
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: () => drag.current.id !== null,
        onPanResponderGrant: () => {
          drag.current.granted = true;
        },
        onPanResponderMove: (e) => {
          const id = drag.current.id;
          if (!id) return;
          const x = e.nativeEvent.pageX - drag.current.origin.x;
          const y = e.nativeEvent.pageY - drag.current.origin.y;
          const list = latest.current;
          const over = list.findIndex((p) => {
            const f = frames.current.get(p.id);
            return f && x >= f.x && x <= f.x + f.width && y >= f.y && y <= f.y + f.height;
          });
          const at = list.findIndex((p) => p.id === id);
          if (over >= 0 && at >= 0 && over !== at) {
            now.current.onMove(at, over);
            haptic('select');
          }
        },
        onPanResponderRelease: () => ending.current(),
        onPanResponderTerminate: () => ending.current(),
        // A print being dragged keeps the finger rather than giving it to the page.
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );

  return (
    <View
      ref={row}
      style={[styles.row, { flexDirection: dir.row }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      {...responder.panHandlers}
    >
      {pictures.map((p, i) => (
        <View key={p.id} onLayout={(e) => frames.current.set(p.id, e.nativeEvent.layout)}>
          <Pressable
            onPress={() => onShow(i)}
            onLongPress={() => pickUp(p.id)}
            delayLongPress={250}
            onPressOut={() => {
              // Held and let go without dragging: put down where it was.
              if (drag.current.id && !drag.current.granted) endDrag();
            }}
            style={[
              styles.thumb,
              { backgroundColor: PRINT_WHITE, borderColor: i === shown ? colors.primary : colors.separator },
              dragging === p.id && styles.lifted,
            ]}
          >
            {p.localUri ? (
              <View style={styles.thumbPhoto}>
                <Image source={{ uri: p.localUri }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
                <PictureStickerLayer stickers={p.stickers} uri={p.localUri} aspect={p.aspect} fit="cover" box={{ width: THUMB_PHOTO, height: THUMB_PHOTO }} />
              </View>
            ) : null}
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/**
 * The caption, written on a strip of the post's paper in its face, under the prints; the four faces and the paper's
 * colours sit just under it.
 */
export function CaptionStrip({
  body,
  onBody,
  paper,
  onPaper,
  label,
  placeholder,
  inputRef,
}: {
  body: string;
  onBody: (text: string) => void;
  paper: LetterPaper;
  onPaper: (paper: LetterPaper) => void;
  label: string;
  placeholder: string;
  inputRef?: React.RefObject<TextInput | null>;
}): React.JSX.Element {
  const { t, rtl } = useI18n();
  const dialect = useCourseDialect();
  useWritingFaces();
  const sheet = useSheetColors(paper);
  const font = fontOf(paper);
  // Each face shown in the script the caption is in, or will be: the course's, until the first word says.
  const arabic = body.trim() ? hasArabic(body) : dialect === 'ckb';
  return (
    <View style={styles.caption}>
      <View style={[styles.strip, { backgroundColor: sheet.sheet, borderColor: sheet.edge }]} testID="composer-caption">
        <ArabicScript.Provider value={false}>
          <TextInput
            ref={inputRef}
            value={body}
            onChangeText={onBody}
            placeholder={placeholder}
            placeholderTextColor={sheet.muted}
            accessibilityLabel={label}
            multiline
            textAlignVertical="top"
            style={[styles.captionInput, faceStyle(font, body || placeholder, typography.sizes.text, CAPTION_LINE), writingDirection(body, rtl), { color: sheet.ink }]}
            testID="composer-caption-input"
          />
        </ArabicScript.Provider>
      </View>
      <FontChips value={font} onChange={(next) => onPaper(withFont(paper, next))} arabic={arabic} colors={sheet} testID="composer-caption-fonts" />
      <SwatchRow label={t('letters.paper.sheet')} testID="composer-caption-tones">
        {PAPER_TONES.map((tone) => (
          <Choice key={tone} label={t(TONE_NAME[tone])} checked={paper.tone === tone} onPress={() => onPaper({ ...paper, tone })} testID={`composer-tone-${tone}`}>
            <MiniSheet paper={{ ...paper, tone }} />
          </Choice>
        ))}
      </SwatchRow>
    </View>
  );
}

/** The caption's lines, a little apart, as written on a strip. */
const CAPTION_LINE = 27;

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  shrink: { flexShrink: 1 },
  centred: { alignItems: 'center', justifyContent: 'center' },
  // Room round each print for its tilt and its shadow.
  page: { alignItems: 'center', paddingVertical: spacing.md },
  pageGuess: { width: 340 },
  print: {
    paddingTop: EDGE,
    paddingHorizontal: EDGE,
    paddingBottom: 0,
    borderRadius: radii.xs,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
  },
  printGuess: { width: PRINT_GUESS },
  photo: { width: '100%', aspectRatio: 1, overflow: 'hidden' },
  foot: { height: FOOT, alignItems: 'center', gap: spacing.xs },
  // The bar across the picture's middle, clear of the corner button.
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: spacing.lg },
  track: { height: 6, borderRadius: radii.pill, overflow: 'hidden' },
  progress: { height: 6, borderRadius: radii.pill },
  heldPlace: { position: 'absolute', top: spacing.sm, left: spacing.sm, right: MIN_TOUCH_TARGET },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.sm },
  pillText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  altText: { fontWeight: typography.weights.bold, letterSpacing: 0.4 },
  count: { fontVariant: ['tabular-nums'] },
  failed: { gap: spacing.sm, padding: spacing.md },
  failedText: { fontSize: typography.sizes.text, textAlign: 'center' },
  retry: { minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.md, borderRadius: radii.pill, justifyContent: 'center' },
  retryText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  remove: { position: 'absolute', top: 0, right: 0, width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  removeDot: { width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  alt: { minWidth: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, justifyContent: 'center', alignSelf: 'flex-start' },
  dots: { justifyContent: 'center', gap: 6, paddingBottom: spacing.xs },
  dot: { width: 7, height: 7, borderRadius: radii.pill },
  row: { flexWrap: 'wrap', gap: spacing.sm },
  thumb: { width: THUMB, height: THUMB, padding: 3, borderWidth: 2, borderRadius: radii.xs },
  thumbPhoto: { flex: 1, overflow: 'hidden' },
  // Picked up to be moved: a little larger, a little lifted.
  lifted: { transform: [{ scale: 1.1 }], opacity: 0.92 },
  caption: { gap: spacing.sm },
  // A strip of the paper, as if torn from the sheet and laid under the print.
  strip: { borderRadius: radii.xs, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, transform: [{ rotate: '-0.6deg' }] },
  captionInput: { minHeight: 72, paddingVertical: spacing.xs, includeFontPadding: false },
});
