import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { paperLay, type LetterDecor } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import type { TranslationKey } from '../i18n/translations';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore } from '../keyboard/deviceStore';
import { NoteMark, useSheetColors, writingDirection, writingFrame, writingType } from '../letters/PaperSheet';
import { StickerLayer } from '../letters/StickerArt';
import { paperStickers } from '../letters/stickerKit';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Modal } from '../theme/Modal';
import { PressableScale } from '../theme/MotionParts';
import { ReachReset } from '../theme/Pressable';
import { ArabicScript, Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { TypedInk } from '../writing/TypedInk';
import { fontOf, pastLines } from '../writing/faces';
import { Glyph } from '../letters/PaperTools';
import { DrawSheet } from './DrawSheet';
import { DrawTray } from './DrawTray';
import { useTools } from './useTools';
import { addStroke, changed, clearDrawing, putAway, redo, undo, type Drawing } from './drawKit';

/**
 * A whole page to draw on, over whatever the sheet belongs to: a letter or a post (letters/PaperDesk.tsx). The sheet lies
 * in sight from edge to edge with its words, notes and stickers on it, two fingers bring it closer, and the tools stand
 * under it (DrawTray.tsx). What is drawn is the host's to keep; the page keeps only what the hand is doing.
 */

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
  /** Where Done makes something of the drawing, the way out without it. */
  onLeave?: () => void;
  /** It is being made, or why it was not. */
  busy?: boolean;
  said?: string | null;
  testID?: string;
}

export function DrawPage({ decor, body, length, label, drawing, onDrawing, room, strokes: strokesLeft, onDone, onLeave, busy = false, said = null, testID }: DrawPageProps): React.JSX.Element {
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

  const tools = useTools(paper.ink);
  const [pageTall, setPageTall] = useState(0);
  const rows = pageTall > 0 && pageTall < SHORT ? 1 : 2;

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

  // ── what is drawn

  const taken = useRef(-SWIPES);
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

  const stickers = useMemo(() => paperStickers(decor.stickers), [decor.stickers]);
  const typewriter = fontOf(paper) === 'typewriter';
  const sheet = useSheetColors(paper);

  const done = (): void => {
    onDrawing((d) => putAway(d, length));
    onDone();
  };
  /** The phone's own way back. A swipe that began on the sheet was a line begun at the screen's edge, so the page stays. */
  const goBack = (): void => {
    const meant = Date.now() - taken.current > SWIPES;
    taken.current = -SWIPES;
    if (!meant) return;
    if (onLeave) onLeave();
    else done();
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
              {onLeave ? (
                <PressableScale onPress={onLeave} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.action} testID={id('close')}>
                  <Icon name="close" size={24} color={colors.textPrimary} />
                </PressableScale>
              ) : null}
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
            <ClayButton label={t('common.done')} onPress={done} tone="primary" size="compact" busy={busy} testID={id('done')} />
          </View>

          <DrawSheet
            paper={paper}
            length={length}
            label={label}
            strokes={drawing.strokes}
            does={tools.pen ?? 'pour'}
            paint={tools.paint}
            room={room}
            linesLeft={strokesLeft}
            onStroke={(stroke, n) => {
              if (n !== null) setHint(null);
              onDrawing((d) => addStroke(d, stroke));
            }}
            onRepaint={(at) => onDrawing((d) => changed(d, d.strokes.map((stroke, i) => (i === at ? { ...stroke, color: tools.paint } : stroke))))}
            onUndo={back}
            onRedo={forth}
            onNeat={() => learnt(1)}
            onTaken={() => (taken.current = Date.now())}
            onClose={(close) => close && learnt(0)}
            words={(scale) => (
              <>
                {body ? (
                  <ArabicScript.Provider value={false}>
                    <View style={writingFrame(paper, scale)}>
                      <Text allowFontScaling={false} textBreakStrategy="simple" style={[writingType(scale, paper, body), pastLines(paperLay(paper).text * scale), writingDirection(body, rtl), { color: sheet.ink }]}>
                        {typewriter ? <TypedInk text={body} ink={sheet.ink} /> : body}
                      </Text>
                    </View>
                  </ArabicScript.Provider>
                ) : null}
                {decor.notes.map((note, i) => (
                  <NoteMark key={i} note={note} tone={tone} scale={scale} label={note.text} />
                ))}
                <StickerLayer stickers={stickers} frame={{ scale, left: 0, top: 0 }} />
              </>
            )}
            testID={testID}
          >
            {full || said || hint !== null ? (
              <View pointerEvents="none" style={styles.said} accessibilityLiveRegion="polite">
                <Text maxFontSizeMultiplier={fontScaleCap.heading} style={[styles.saidText, dir.text, { color: colors.textPrimary, backgroundColor: colors.surfaceRaised }]} testID={id('note')}>
                  {said ?? t(full || hint === null ? 'letters.paper.full' : HINTS[hint]!)}
                </Text>
              </View>
            ) : null}
          </DrawSheet>

          <DrawTray tools={tools} tone={tone} rows={rows} below={insets.bottom} testID={testID} />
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
  said: { position: 'absolute', left: spacing.md, right: spacing.md, top: spacing.md, alignItems: 'center' },
  saidText: { fontSize: typography.sizes.text, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.md, overflow: 'hidden' },
});
