import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { PAPER_W, broadLineAt, fillFrom, type LetterDecor, type Paint, type PaperStroke } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import type { TranslationKey } from '../i18n/translations';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore } from '../keyboard/deviceStore';
import { NoteMark, PaperPicture, useSheetColors, writingDirection, writingFrame, writingType } from '../letters/PaperSheet';
import { StickerLayer } from '../letters/StickerArt';
import { paperStickers } from '../letters/stickerKit';
import { useDirection } from '../reports/direction';
import { cardLift } from '../theme/floating';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Modal } from '../theme/Modal';
import { PressableScale } from '../theme/MotionParts';
import { ReachReset } from '../theme/Pressable';
import { ArabicScript, Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { TypedInk } from '../writing/TypedInk';
import { fontOf } from '../writing/faces';
import { Glyph } from '../letters/PaperTools';
import { DrawCanvas, type Settled } from './DrawCanvas';
import { PaintBox, SizeWedge, ToolStand, inkOf } from './DrawTray';
import { START_SIZES, addStroke, changed, clearDrawing, heldIn, putAway, redo, strokeOf, undo, wholeScale, widthAt, type Drawing, type HandTool, type Sizes, type Stage } from './drawKit';
import { coatsOf, drawingPicture } from './ink';
import { useHand, type InHand } from './useHand';

/**
 * A whole page to draw on, over whatever the sheet belongs to: a letter or a post (letters/PaperDesk.tsx). The sheet lies
 * in sight from edge to edge with its words, notes and stickers on it, two fingers bring it closer, and the tools stand
 * under it (DrawTray.tsx). What is drawn is the host's to keep; the page keeps only what the hand is doing.
 */

/** The sheet's words, notes and stickers are laid out this much larger than they are shown at first, to stay sharp up close. */
const SHARP = 2;
/** How long poured paint takes to spread, in milliseconds. */
const SPREADS = 340;
/** How long after it took a finger off the sheet, in milliseconds, the phone's way back still belongs to that finger. */
const SWIPES = 3000;
/** What no tool shows by itself, how long it is said, and where the phone keeps how much of it was. */
const HINTS: readonly TranslationKey[] = ['letters.paper.twoFingers', 'letters.paper.holdStill'];
const HINT_MS = 6000;
const HINTED = 'hevalo:draw:hinted';
/** A screen shorter than this shows one row of paints. */
const SHORT = 700;

export interface DrawPageProps {
  /** The sheet as it is so far, without its drawing. */
  decor: LetterDecor;
  body: string;
  /** How deep the sheet is, in page units, and what it is called. */
  length: number;
  label: string;
  drawing: Drawing;
  onDrawing: Dispatch<SetStateAction<Drawing>>;
  /** How many more points and strokes this drawing can take. */
  room: number;
  strokes: number;
  onDone: () => void;
  testID?: string;
}

/** What the hand held last, kept while the app is open, so the next page is drawn on with it; no paint is the paper's own ink. */
const NOTHING_YET: { tool: HandTool; paint: Paint | null; sizes: Sizes } = { tool: 'pen', paint: null, sizes: START_SIZES };
let heldLast = NOTHING_YET;
export const putToolsBack = (): void => void (heldLast = NOTHING_YET);

export function DrawPage({ decor, body, length, label, drawing, onDrawing, room, strokes: strokesLeft, onDone, testID }: DrawPageProps): React.JSX.Element {
  const { t, rtl } = useI18n();
  const { colors, scheme } = useTheme();
  const dir = useDirection();
  // The page covers the whole screen, also over a sheet that starts below the screen's top.
  const pageInsets = useSafeAreaInsets();
  const insets = initialWindowMetrics?.insets ?? pageInsets;
  const reduce = useReducedMotion();
  const id = (part: string): string | undefined => (testID ? `${testID}-${part}` : undefined);
  const { paper } = decor;
  const { tone } = paper;

  const [tool, setTool] = useState<HandTool>(heldLast.tool);
  const [picked, setPicked] = useState<Paint | null>(heldLast.paint);
  const [sizes, setSizes] = useState<Sizes>(heldLast.sizes);
  const paint = picked ?? paper.ink;
  useEffect(() => void (heldLast = { tool, paint: picked, sizes }), [tool, picked, sizes]);
  const [stage, setStage] = useState<Stage>({ width: 0, height: 0 });
  const [pageTall, setPageTall] = useState(0);
  const [close, setClose] = useState(false);
  const rows = pageTall > 0 && pageTall < SHORT ? 1 : 2;

  const scale = stage.width > 0 ? wholeScale(stage, length) : 0;
  const sized = tool === 'bucket' ? 'pen' : tool;
  const pen = useMemo(() => (tool === 'bucket' ? null : { tool, color: paint, width: widthAt(tool, sizes[tool]) }), [tool, paint, sizes]);
  const inHand = useMemo<InHand | null>(
    () => (scale > 0 ? { pen, coats: pen ? coatsOf(pen, tone) : [], scale, length, stage, room, strokes: strokesLeft } : null),
    [pen, tone, scale, length, stage, room, strokesLeft],
  );
  const full = room < 2 || strokesLeft < 1;

  // One hint each time the page is opened, until each has been up its whole time or the hand has done what it says.
  const [hint, setHint] = useState<number | null>(null);
  const learnt = useCallback((which: number): void => {
    setHint((shown) => {
      if (shown === which) void deviceStore.set(HINTED, String(which + 1));
      return shown === which ? null : shown;
    });
  }, []);
  useEffect(() => {
    let live = true;
    void deviceStore.get(HINTED).then((told) => {
      if (live && Number(told ?? 0) < HINTS.length) setHint(Number(told ?? 0));
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (hint === null) return;
    const read = setTimeout(() => learnt(hint), HINT_MS);
    return () => clearTimeout(read);
  }, [hint, learnt]);
  useEffect(() => {
    if (close) learnt(0);
  }, [close, learnt]);

  // ── what is drawn

  const pouring = useRef<{ x: number; y: number; far: number } | null>(null);
  const taken = useRef(-SWIPES);
  const spread = useSharedValue(1);
  const back = useCallback((): void => {
    if (drawing.before.length === 0) return;
    haptic('tap');
    onDrawing((d) => undo(d));
  }, [drawing.before.length, onDrawing]);
  const forth = useCallback((): void => {
    if (drawing.after.length === 0) return;
    haptic('tap');
    onDrawing((d) => redo(d));
  }, [drawing.after.length, onDrawing]);

  const hand = useHand(inHand, {
    onStroke: ({ points, press, scale: close, neat }, held) => {
      setHint(null);
      const stroke: PaperStroke = neat ? { ...held, points, ...(press ? { press } : {}) } : strokeOf({ points, press }, held, close);
      onDrawing((d) => addStroke(d, stroke));
    },
    onPour: (x, y) => {
      const { strokes } = drawing;
      // A tap on a line broad enough to hit paints the line itself.
      const at = broadLineAt(x, y, strokes);
      if (at >= 0) {
        if (strokes[at]!.color === paint) return;
        haptic('strike');
        onDrawing((d) => changed(d, strokes.map((stroke, i) => (i === at ? { ...stroke, color: paint } : stroke))));
        return;
      }
      if (full) return;
      const points = fillFrom(x, y, strokes, length);
      if (!points || points.length / 2 > room) return;
      haptic('strike');
      let far = 0;
      for (let i = 0; i < points.length; i += 2) far = Math.max(far, Math.hypot(points[i]! - x, points[i + 1]! - y));
      pouring.current = { x, y, far };
      onDrawing((d) => addStroke(d, { tool: 'fill', color: paint, width: 1, points }));
    },
    onUndo: back,
    onRedo: forth,
    onNeat: () => {
      haptic('select');
      learnt(1);
    },
    onTaken: () => (taken.current = Date.now()),
  });
  const { view, moving } = hand;

  const picture = useMemo(() => drawingPicture(drawing.strokes, tone), [drawing.strokes, tone]);
  const settled = useSharedValue<Settled>({ picture, version: 0, next: 0, pour: null });
  const shown = useRef({ picture, version: 0 });
  useLayoutEffect(() => {
    const was = shown.current;
    const version = was.picture === picture ? was.version : was.version + 1;
    const poured = was.picture === picture ? null : pouring.current;
    pouring.current = null;
    shown.current = { picture, version };
    const pour = poured && !reduce ? { was: was.picture, ...poured } : null;
    const next = hand.first;
    scheduleOnUI(() => {
      'worklet';
      if (pour) spread.set(0);
      settled.set({ picture, version, next, pour });
      if (pour) spread.set(withTiming(1, { duration: SPREADS, easing: Easing.out(Easing.quad) }));
    });
  }, [picture, hand.first, reduce, settled, spread]);

  // ── the sheet under the hand

  const sheet = useSheetColors(paper);
  const wide = PAPER_W * scale * SHARP;
  const lies = useAnimatedStyle(() => {
    const { zoom, x, y } = view.get();
    return { transform: [{ translateX: x }, { translateY: y }, { scale: zoom / SHARP }] };
  });
  const stickers = useMemo(() => paperStickers(decor.stickers), [decor.stickers]);
  const typewriter = fontOf(paper) === 'typewriter';

  const whole = (): void => {
    haptic('select');
    const to = heldIn({ zoom: 1, x: 0, y: 0 }, stage, scale, length);
    scheduleOnUI(() => {
      'worklet';
      view.set(to);
    });
    setClose(false);
  };
  useAnimatedReaction(
    () => view.get().zoom > 1.02 && !moving.get(),
    (now, was) => {
      if (now !== (was ?? false)) scheduleOnRN(setClose, now);
    },
  );

  /** A paint is picked to draw with, so the eraser is put down for the tool that was in hand before it. */
  const before = useRef<HandTool>(tool === 'eraser' ? 'pen' : tool);
  if (tool !== 'eraser') before.current = tool;
  const pickPaint = (next: Paint): void => {
    setPicked(next);
    if (tool === 'eraser') setTool(before.current);
  };

  const done = (): void => {
    onDrawing((d) => putAway(d, length));
    onDone();
  };
  /** The phone's own way back. A swipe that began on the sheet was a line begun at the screen's edge, so the page stays. */
  const goBack = (): void => {
    const meant = Date.now() - taken.current > SWIPES;
    taken.current = -SWIPES;
    if (meant) done();
  };

  const action = (kind: 'undo' | 'redo', on: boolean, press: () => void): React.JSX.Element => (
    <PressableScale
      onPress={press}
      disabled={!on}
      accessibilityRole="button"
      accessibilityState={{ disabled: !on }}
      accessibilityLabel={t(kind === 'undo' ? 'common.undo' : 'letters.paper.redo')}
      testID={id(kind)}
      style={[styles.action, !on && styles.off]}
    >
      <Glyph kind={rtl === (kind === 'undo') ? 'redo' : 'undo'} color={colors.textPrimary} size={24} />
    </PressableScale>
  );

  return (
    <Modal visible transparent animationType={reduce ? 'none' : 'fade'} onRequestClose={goBack} statusBarTranslucent>
      <ReachReset>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top }]} onLayout={(e) => setPageTall(e.nativeEvent.layout.height)} accessibilityViewIsModal onAccessibilityEscape={done} testID={testID}>
          <View style={[styles.head, { flexDirection: dir.row }]}>
            <View style={{ flexDirection: dir.row }}>
              {action('undo', drawing.before.length > 0, back)}
              {action('redo', drawing.after.length > 0, forth)}
              <PressableScale
                onPress={() => {
                  haptic('tap');
                  onDrawing((d) => clearDrawing(d));
                }}
                disabled={drawing.strokes.length === 0}
                accessibilityRole="button"
                accessibilityState={{ disabled: drawing.strokes.length === 0 }}
                accessibilityLabel={t('letters.paper.clear')}
                testID={id('clear')}
                style={[styles.action, drawing.strokes.length === 0 && styles.off]}
              >
                <Icon name="trash" size={23} color={colors.textPrimary} />
              </PressableScale>
            </View>
            <ClayButton label={t('common.done')} onPress={done} tone="primary" size="regular" testID={id('done')} />
          </View>

          <View style={styles.stage} testID={id('stage')} onLayout={(e) => setStage({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
            {scale > 0 ? (
              <>
                <Moving.View {...decorative()} pointerEvents="none" style={[styles.sheet, cardLift, { width: wide, height: length * scale * SHARP, backgroundColor: sheet.sheet }, lies]}>
                  <PaperPicture paper={paper} length={length} width={wide} />
                </Moving.View>
                <DrawCanvas stage={stage} scale={scale} length={length} view={view} moving={moving} settled={settled} lines={hand.lines} spread={spread} />
                <Moving.View {...decorative()} pointerEvents="none" style={[styles.sheet, { width: wide, height: length * scale * SHARP }, lies]}>
                  {body ? (
                    <ArabicScript.Provider value={false}>
                      <View style={writingFrame(paper, scale * SHARP)}>
                        <Text allowFontScaling={false} textBreakStrategy="simple" style={[writingType(scale * SHARP, paper, body), writingDirection(body, rtl), { color: sheet.ink }]}>
                          {typewriter ? <TypedInk text={body} ink={sheet.ink} /> : body}
                        </Text>
                      </View>
                    </ArabicScript.Provider>
                  ) : null}
                  {decor.notes.map((note, i) => (
                    <NoteMark key={i} note={note} tone={tone} scale={scale * SHARP} label={note.text} />
                  ))}
                  <StickerLayer stickers={stickers} frame={{ scale: scale * SHARP, left: 0, top: 0 }} />
                </Moving.View>
                <GestureDetector gesture={hand.gesture}>
                  <View accessible accessibilityRole="image" accessibilityLabel={label} style={StyleSheet.absoluteFill} testID={id('canvas')} />
                </GestureDetector>
              </>
            ) : null}
            {close ? (
              <PressableScale onPress={whole} accessibilityRole="button" accessibilityLabel={t('letters.paper.whole')} testID={id('whole')} style={[styles.whole, rtl ? styles.atLeft : styles.atRight, cardLift, { backgroundColor: colors.surfaceRaised }]}>
                <Icon name="frame-corners" size={24} color={colors.textPrimary} />
              </PressableScale>
            ) : null}
            {full || hint !== null ? (
              <View pointerEvents="none" style={styles.said} accessibilityLiveRegion="polite">
                <Text maxFontSizeMultiplier={fontScaleCap.heading} style={[styles.saidText, dir.text, { color: colors.textPrimary, backgroundColor: colors.surfaceRaised }]} testID={id('note')}>
                  {t(full || hint === null ? 'letters.paper.full' : HINTS[hint]!)}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.tray, { backgroundColor: colors.surfaceRaised }]}>
            <View style={[styles.paints, { flexDirection: dir.row }]}>
              <SizeWedge
                share={sizes[sized]}
                onShare={(share) => setSizes((all) => ({ ...all, [sized]: share }))}
                ink={tool === 'eraser' ? colors.textSecondary : inkOf(paint, tone)}
                still={tool === 'bucket'}
                tall={rows === 2}
                testID={id('size')}
              />
              <PaintBox paint={paint} onPaint={pickPaint} tone={tone} rows={rows} testID={id('paint')} />
            </View>
            <ToolStand tool={tool} onTool={setTool} ink={inkOf(paint, tone)} below={insets.bottom} testID={id('tool')} />
          </View>
        </View>
      </ReachReset>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  head: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  action: { width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, alignItems: 'center', justifyContent: 'center', borderRadius: radii.md },
  off: { opacity: 0.35 },
  stage: { flex: 1, marginHorizontal: spacing.sm, marginBottom: spacing.sm, overflow: 'hidden', borderRadius: radii.xs },
  sheet: { position: 'absolute', left: 0, top: 0, transformOrigin: 'top left', overflow: 'hidden' },
  whole: { position: 'absolute', bottom: spacing.sm, width: MIN_TOUCH_TARGET + 4, height: MIN_TOUCH_TARGET + 4, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  atLeft: { left: spacing.sm },
  atRight: { right: spacing.sm },
  said: { position: 'absolute', left: spacing.md, right: spacing.md, top: spacing.md, alignItems: 'center' },
  saidText: { fontSize: typography.sizes.text, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.md, overflow: 'hidden' },
  tray: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, paddingTop: spacing.sm },
  paints: { alignItems: 'center', paddingHorizontal: spacing.sm, gap: spacing.xs },
});
