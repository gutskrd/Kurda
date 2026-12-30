import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Image, StyleSheet, View, type AccessibilityActionEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ScrollView } from '../theme/Scroll';
import { ArabicScript, Text, TextInput } from '../theme/Text';
import { PAPER_TONES, type LetterPaper } from '@kurda/shared';
import { Pressable } from '../theme/Pressable';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { Icon } from '../theme/Icon';
import { usePageWidth } from '../theme/pageWidth';
import { letGo, settle } from '../theme/settle';
import { useSteady } from '../theme/useSteady';
import { useTakesTouch } from '../theme/useTakesTouch';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import type { Mentioning } from '../social/MentionPeople';
import { MIN_TOUCH_TARGET, reachRoom } from '../a11y/a11y';
import { useScreenReader } from '../a11y/useScreenReader';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { haptic } from '../feedback/haptics';
import { Choice, Glyph, SwatchRow, ToneDot } from '../letters/PaperTools';
import { PictureStickerLayer, usePictureAspect } from '../letters/StickerArt';
import { PRINT_WHITE } from '../letters/PaperPrint';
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
export const PRINT_FOOT = 34;
/** How much of the page's width a print takes, leaving room for its tilt and the next one's edge. */
export const PRINT_SHARE = 0.86;
/**
 * A print's photo keeps the picture's own shape, so nothing of it is cut that the post will show: as wide or as high as
 * `side`, a very tall one a little higher. Only what is narrower or flatter than these is cut, as the print's buttons and
 * lines need their room.
 */
const LEAST_WIDE = 0.66;
const MOST_HIGH = 1.15;
const FLATTEST = 2;
export function printBox(aspect: number | null, side: number): { width: number; height: number } {
  const shape = aspect ?? 1;
  if (shape >= 1) return { width: side, height: side / Math.min(shape, FLATTEST) };
  const width = side * Math.max(shape, LEAST_WIDE);
  return { width, height: Math.min(width / shape, side * MOST_HIGH) };
}

/** Each page keeps room round its print, so the print's buttons reach as far as they would anywhere. */
const PAGE_ROOM = reachRoom(0);
/** A small print in the row that orders them, and its photo inside the white edge and the ring. */
const THUMB = 56;
const THUMB_PHOTO = THUMB - 2 * 2 - 3 * 2;

/** Where a picture stands, in words: uploading, failed, or held for a person. */
function statusOf(picture: ComposerPicture, t: ReturnType<typeof useI18n>['t']): string | null {
  if (picture.status === 'uploading' && picture.progress >= 1) return t('composer.picture.checking');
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
 * One picture as an instant print: remove, stickers, and how its upload is going; with a screen reader also a button to
 * describe it, which nobody else has to look at. A refused one is dimmed with no retry, since the same picture would be refused again (the reason is said under the pictures), and takes no
 * stickers; a held one says it is checked before others see it. Its stickers are cut where the picture is.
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
  const reader = useScreenReader();
  const n = { n: index + 1, total };
  const described = picture.altText.trim().length > 0;
  const refused = picture.status === 'failed' && !!picture.rejection;
  const held = picture.status === 'done' && picture.review === 'held';
  const status = statusOf(picture, t);
  const stuckOn = (picture.stickers?.length ?? 0) > 0;
  const box = printBox(usePictureAspect(picture.localUri, picture.aspect), (width ?? PRINT_GUESS) - EDGE * 2);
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
    <View style={[styles.print, { backgroundColor: PRINT_WHITE, shadowColor: colors.textPrimary, transform: [{ rotate: TILTS[index % TILTS.length] ?? '0deg' }] }]}>
      <View style={[styles.photo, box, { backgroundColor: colors.controlTrack }]} testID={`composer-print-${index}-photo`}>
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
            <PictureStickerLayer stickers={picture.stickers} uri={picture.localUri} aspect={picture.aspect} fit="cover" box={box} testID={`composer-print-${index}-stickers`} />
          </Pressable>
        ) : null}
        {picture.status === 'uploading' ? (
          <View style={[styles.shade, { backgroundColor: colors.scrim }]} pointerEvents="none">
            <View style={[styles.track, { backgroundColor: colors.glassFill }]}>
              <View style={[styles.progress, { width: `${Math.max(4, picture.progress * 100)}%`, backgroundColor: colors.accent }, dir.rtl && styles.progressEnd]} />
            </View>
            {/* All of it is there; what it still waits for is the check. */}
            {picture.progress >= 1 ? (
              <Text style={[styles.checking, { color: colors.textOnScrim }]} testID={`composer-print-${index}-checking`}>
                {t('composer.picture.checking')}
              </Text>
            ) : null}
          </View>
        ) : null}
        {refused ? (
          <View style={[styles.shade, styles.centred, { backgroundColor: colors.scrim }]} pointerEvents="none" testID="composer-tile-refused">
            <Icon name="eye-off" size={32} color={colors.textOnScrim} />
          </View>
        ) : null}
        {held ? (
          <View style={styles.heldPlace} pointerEvents="none" testID="composer-tile-held">
            <View style={[styles.pill, { flexDirection: dir.row, backgroundColor: colors.background }]}>
              <Icon name="clock" size={12} color={colors.textSecondary} grows />
              <Text style={[styles.pillText, styles.shrink, { color: colors.textPrimary }]} numberOfLines={2}>
                {t('picture.held.upload')}
              </Text>
            </View>
          </View>
        ) : null}
        {picture.status === 'failed' && !refused ? (
          <View style={[styles.shade, styles.centred, styles.failed, { backgroundColor: colors.scrim }]} testID={`composer-print-${index}-failed`}>
            {/* On a ground of its own: no ink reads on every picture. */}
            <View style={[styles.failedLine, { backgroundColor: colors.background }]}>
              <Text style={[styles.failedText, { color: colors.textPrimary }]} numberOfLines={7}>
                {status}
              </Text>
            </View>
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
      {/* These sit on the print's foot, where a print is written on. */}
      <View style={[styles.foot, { flexDirection: dir.row }]}>
        {reader ? (
          <Pressable
            onPress={onDescribe}
            accessibilityRole="button"
            accessibilityLabel={described ? t('composer.alt.edit', n) : t('composer.alt.add', n)}
            style={({ pressed }) => [styles.alt, pressed && heldDim]}
          >
            <View style={[styles.pill, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
              {described ? <Icon name="check" size={12} color={colors.success} grows /> : null}
              <Text style={[styles.pillText, styles.altText, { color: PRINT_INK }]}>{t('composer.alt.badge')}</Text>
            </View>
          </Pressable>
        ) : null}
        {picture.localUri && !refused ? (
          <Pressable
            onPress={onStickers}
            accessibilityRole="button"
            accessibilityLabel={t('composer.stickers.addTo', n)}
            style={({ pressed }) => [styles.alt, pressed && heldDim]}
            testID={`composer-print-${index}-add-stickers`}
          >
            <View style={[styles.pill, { flexDirection: dir.row, backgroundColor: stuckOn ? colors.pickedFill : colors.controlTrack }]}>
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

/** What is written on a print is dark whatever the theme, as on the camera's print. */
const PRINT_INK = '#1F1F1F';

/** How long a small print is held before it lifts, and how much larger it is then. */
const LIFT_MS = 250;
const LIFTED = 1.1;
/** From one small print to the next, along the row and down to the next line. */
const THUMB_STEP = THUMB + spacing.sm;

/** Where place `n` is in a row of `across`, `width` wide, laid from the right for a page read that way. */
function placeAt(n: number, across: number, width: number, rtl: boolean): { x: number; y: number } {
  'worklet';
  const x = (n % across) * THUMB_STEP;
  return { x: rtl ? width - THUMB - x : x, y: Math.floor(n / across) * THUMB_STEP };
}

/** The place nearest a print standing at `x`, `y`, of `count`. */
function placeNear(x: number, y: number, count: number, across: number, width: number, rtl: boolean): number {
  'worklet';
  const column = Math.max(0, Math.min(across - 1, Math.round((rtl ? width - THUMB - x : x) / THUMB_STEP)));
  const line = Math.max(0, Math.round(y / THUMB_STEP));
  return Math.min(count - 1, line * across + column);
}

/**
 * The row of small prints that orders them: held, a print lifts and stays under the finger while the others make room for
 * it, with a tick at each new place, and let go it lands in the nearest; a tap brings it to the front above. Hidden from
 * screen readers, which move each print by its actions instead.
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
  const { t } = useI18n();
  const rtl = useDirection().row === 'row-reverse';
  const page = usePageWidth();
  // The page's own width stands in until the row is measured.
  const [width, setWidth] = useState(page - 2 * layout.gutter);
  const across = Math.max(1, Math.floor((width + spacing.sm) / THUMB_STEP));
  /** The prints as they stand now, by name, which a finger changes before the post hears of it. */
  const ids = pictures.map((p) => p.id);
  const order = useSharedValue<readonly string[]>(ids);
  const held = useSharedValue<string | null>(null);
  const key = ids.join(' ');
  useLayoutEffect(() => {
    order.set(key.split(' '));
  }, [key, order]);

  const pickUp = useSteady(() => {
    haptic('hold');
    onDragging(true);
  });
  const tick = useSteady(() => haptic('select'));
  const putDown = useSteady((id: string, to: number) => {
    onDragging(false);
    const from = ids.indexOf(id);
    if (from >= 0 && to >= 0 && to !== from) onMove(from, to);
    AccessibilityInfo.announceForAccessibility?.(t('composer.movedTo', { n: to + 1, total: ids.length }));
  });
  const row = useMemo<PrintRowShape>(() => ({ order, held, across, width, rtl, pickUp, tick, putDown }), [order, held, across, width, rtl, pickUp, tick, putDown]);

  return (
    <View
      style={{ height: Math.ceil(pictures.length / across) * THUMB_STEP - spacing.sm }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {pictures.map((p, i) => (
        <SmallPrint key={p.id} picture={p} at={i} row={row} chosen={i === shown} onShow={() => onShow(i)} />
      ))}
    </View>
  );
}

/** What each small print knows of its row. */
interface PrintRowShape {
  order: SharedValue<readonly string[]>;
  /** The print under a finger. */
  held: SharedValue<string | null>;
  across: number;
  width: number;
  rtl: boolean;
  pickUp: () => void;
  tick: () => void;
  putDown: (id: string, to: number) => void;
}

function SmallPrint({ picture, at, row, chosen, onShow }: { picture: ComposerPicture; at: number; row: PrintRowShape; chosen: boolean; onShow: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { order, held, across, width, rtl, pickUp, tick, putDown } = row;
  const { id } = picture;
  const x = useSharedValue(placeAt(at, across, width, rtl).x);
  const y = useSharedValue(placeAt(at, across, width, rtl).y);
  const from = useSharedValue({ x: 0, y: 0 });
  const movedAt = useSharedValue(0);
  const size = useSharedValue(1);

  // It goes to its place whenever that changes, unless a finger has it.
  useAnimatedReaction(
    () => placeAt(Math.max(0, order.get().indexOf(id)), across, width, rtl),
    (to, before) => {
      if (held.get() === id || (before !== null && before.x === to.x && before.y === to.y)) return;
      x.set(before === null ? to.x : settle(to.x, 0, 'chrome'));
      y.set(before === null ? to.y : settle(to.y, 0, 'chrome'));
    },
  );

  const drag = useMemo(
    () =>
      Gesture.Pan()
        .activateAfterLongPress(LIFT_MS)
        .onStart(() => {
          held.set(id);
          cancelAnimation(x);
          cancelAnimation(y);
          from.set({ x: x.get(), y: y.get() });
          size.set(settle(LIFTED, 0, 'chrome'));
          scheduleOnRN(pickUp);
        })
        .onUpdate((e) => {
          x.set(from.get().x + e.translationX);
          y.set(from.get().y + e.translationY);
          movedAt.set(Date.now());
          const now = order.get();
          const over = placeNear(x.get(), y.get(), now.length, across, width, rtl);
          if (now.indexOf(id) === over) return;
          const others = now.filter((other) => other !== id);
          order.set([...others.slice(0, over), id, ...others.slice(over)]);
          scheduleOnRN(tick);
        })
        .onEnd((e) => {
          const to = order.get().indexOf(id);
          const place = placeAt(Math.max(0, to), across, width, rtl);
          held.set(null);
          x.set(settle(place.x, letGo(e.velocityX, movedAt.get())));
          y.set(settle(place.y, letGo(e.velocityY, movedAt.get())));
          size.set(settle(1));
          scheduleOnRN(putDown, id, to);
        }),
    [order, held, across, width, rtl, pickUp, tick, putDown, id, x, y, from, size, movedAt],
  );
  const taken = useTakesTouch('any');
  const stands = useAnimatedStyle(() => ({
    zIndex: held.get() === id ? 1 : 0,
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: size.get() }],
  }));

  return (
    <GestureDetector gesture={drag}>
      <Animated.View {...taken} style={[styles.smallPrint, stands]} testID={`print-small-${at + 1}`}>
        <Pressable onPress={onShow} style={[styles.thumb, { backgroundColor: PRINT_WHITE, borderColor: chosen ? colors.primary : colors.separator }]}>
          {picture.localUri ? (
            <View style={styles.thumbPhoto}>
              <Image source={{ uri: picture.localUri }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
              <PictureStickerLayer stickers={picture.stickers} uri={picture.localUri} aspect={picture.aspect} fit="cover" box={{ width: THUMB_PHOTO, height: THUMB_PHOTO }} />
            </View>
          ) : null}
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * The caption, written on a strip of the post's paper in its face, under the prints, with the four faces just under it,
 * then how the post looks (`look`), and the paper's colours while the words stand on it.
 */
export function CaptionStrip({
  body,
  onBody,
  paper,
  onPaper,
  naming,
  label,
  placeholder,
  inputRef,
  look,
  tones = true,
}: {
  body: string;
  onBody: (text: string) => void;
  paper: LetterPaper;
  onPaper: (paper: LetterPaper) => void;
  /** Somebody being mentioned in it, whose row the composer stands over its foot. */
  naming?: Mentioning['field'];
  label: string;
  placeholder: string;
  inputRef?: React.RefObject<TextInput | null>;
  look?: React.ReactNode;
  tones?: boolean;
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
            selectionColor={sheet.ink}
            {...naming}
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
      {look}
      {tones ? (
        <SwatchRow label={t('letters.paper.sheet')} testID="composer-caption-tones">
          {PAPER_TONES.map((tone) => (
            <Choice key={tone} label={t(TONE_NAME[tone])} checked={paper.tone === tone} onPress={() => onPaper({ ...paper, tone })} testID={`composer-tone-${tone}`}>
              <ToneDot tone={tone} />
            </Choice>
          ))}
        </SwatchRow>
      ) : null}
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
  page: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.md },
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
  photo: { overflow: 'hidden' },
  foot: { height: PRINT_FOOT, alignItems: 'center', gap: spacing.xs },
  // The bar across the picture's middle, clear of the corner button.
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: spacing.lg },
  track: { height: 6, borderRadius: radii.pill, overflow: 'hidden' },
  progress: { height: 6, borderRadius: radii.pill },
  progressEnd: { alignSelf: 'flex-end' },
  checking: { marginTop: spacing.sm, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  heldPlace: { position: 'absolute', top: spacing.sm, left: spacing.sm, right: MIN_TOUCH_TARGET },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.sm },
  pillText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  altText: { fontWeight: typography.weights.bold, letterSpacing: 0.4 },
  count: { fontVariant: ['tabular-nums'] },
  failed: { gap: spacing.sm, paddingHorizontal: spacing.md },
  failedLine: { paddingHorizontal: spacing.ms, paddingVertical: spacing.sm, borderRadius: radii.md },
  failedText: { fontSize: typography.sizes.text, textAlign: 'center' },
  retry: { minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.md, borderRadius: radii.pill, justifyContent: 'center' },
  retryText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  remove: { position: 'absolute', top: 0, right: 0, width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  removeDot: { width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  alt: { minWidth: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, justifyContent: 'center', alignSelf: 'flex-start' },
  dots: { justifyContent: 'center', gap: 6, paddingBottom: spacing.xs },
  dot: { width: 7, height: 7, borderRadius: radii.pill },
  smallPrint: { position: 'absolute', top: 0, left: 0 },
  thumb: { width: THUMB, height: THUMB, padding: 3, borderWidth: 2, borderRadius: radii.xs },
  thumbPhoto: { flex: 1, overflow: 'hidden' },
  caption: { gap: spacing.sm },
  // A strip of the paper, as if torn from the sheet and laid under the print.
  strip: { borderRadius: radii.xs, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, transform: [{ rotate: '-0.6deg' }] },
  captionInput: { minHeight: 72, paddingVertical: spacing.xs, includeFontPadding: false },
});
