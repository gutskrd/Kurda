import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Moving, { Easing, cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { PAPER_H, PAPER_W, drawnAgain, drawnBy, drawnPages, pageDecor, type DrawnAgain, type LetterDecor, type PaperTone } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useFontScale } from '../a11y/useFontScale';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { StrokeLines } from '../letters/PaperSheet';
import { useDirection } from '../reports/direction';
import { SHEET_MAX_WIDTH } from '../reports/sheet';
import { BottomSheet } from '../theme/BottomSheet';
import { IconSwap } from '../theme/IconSwap';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { SheetSlot } from '../theme/SheetSlot';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { useSteady } from '../theme/useSteady';
import { radii, spacing, typography } from '../theme/tokens';
import { PostOnPaper } from './PostPaper';

/**
 * A drawing on a post, drawn again from its first line to its last (shared drawn-again.ts), for whoever wonders whether it
 * was made by hand. It begins by itself and can be stopped, or moved to any moment along the bar under it. Time runs from
 * left to right in every language, as on any player.
 */

/** A sheet somebody drew on, with the words on it. */
export interface DrawnPage {
  title: string | null;
  words: string;
  decor: LetterDecor;
}

/** The sheets of a post that were drawn by hand; none where any of it is a photo. */
export function drawnSheets({ decor, title, words, photos }: { decor?: LetterDecor | null; title: string | null; words: readonly (string | null)[]; photos: number }): DrawnPage[] {
  return drawnPages(decor, photos).map((page) => ({ title: page === 0 ? title : null, words: words[page] ?? '', decor: pageDecor(decor!, page)! }));
}

/** Lets a post's drawing be watched as it was made: what opens that, or nothing where none of it was drawn, and the sheet it is watched on. */
export function useDrawnAgain(sheets: readonly DrawnPage[]): { watch: (() => void) | undefined; watching: ReactNode } {
  const [open, setOpen] = useState(false);
  const watch = useCallback(() => {
    haptic('tap');
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  const any = sheets.length > 0;
  return { watch: any ? watch : undefined, watching: any ? <SheetSlot>{open ? <DrawnSheet sheets={sheets} onClose={close} /> : null}</SheetSlot> : null };
}

/** The most of the screen's height the drawing may take, and all that stands on the page with it, besides the page's heading. */
const TALL = 0.56;
const ALL = 0.86;
const HEADING = 90;
/** How often a moment of the drawing is shown, in milliseconds. */
const STEP = 32;
/** How long the finished drawing stands before it begins, while the page under it comes in. */
const RISES = 420;

/** The drawing as far as it is by now. */
function Redrawn({ again, sheet, at, tone, length, width }: { again: DrawnAgain; sheet: number; at: SharedValue<number>; tone: PaperTone; length: number; width: number }): React.JSX.Element {
  const [now, setNow] = useState(() => at.get());
  useAnimatedReaction(
    () => (at.get() >= again.whole ? again.whole : Math.floor(at.get() / STEP) * STEP),
    (next, was) => {
      if (next !== was) scheduleOnRN(setNow, next);
    },
  );
  const by = drawnBy(again, now);
  const all = again.sheets[sheet]!.strokes;
  return <StrokeLines strokes={by.sheet === sheet ? by.strokes : all} grows={all} tone={tone} length={length} width={width} />;
}

function DrawnSheet({ sheets, onClose }: { sheets: readonly DrawnPage[]; onClose: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const screen = useWindowDimensions();
  const letters = useFontScale();
  const again = useMemo(() => drawnAgain(sheets.map((sheet) => sheet.decor.strokes)), [sheets]);
  const { whole } = again;
  const at = useSharedValue(whole);
  const [playing, setPlaying] = useState(false);
  const [sheet, setSheet] = useState(0);
  const [length, setLength] = useState(PAPER_H);
  const [wide, setWide] = useState(0);
  const [under, setUnder] = useState(0);
  const ended = useSteady(() => setPlaying(false));

  const play = useSteady(() => {
    const from = at.get() >= whole ? 0 : at.get();
    setPlaying(true);
    at.set(from);
    at.set(
      withTiming(whole, { duration: whole - from, easing: Easing.linear }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(ended);
      }),
    );
  });
  const stop = (): void => {
    cancelAnimation(at);
    setPlaying(false);
  };
  useEffect(() => {
    if (reduce) return undefined;
    const timer = setTimeout(play, RISES);
    return () => clearTimeout(timer);
  }, [reduce, play]);

  const turns = again.sheets.map(({ ends }) => ends.at(-1) ?? 0);
  useAnimatedReaction(
    () => Math.max(0, turns.findIndex((end) => end >= at.get())),
    (next, was) => {
      if (next !== was) scheduleOnRN(setSheet, next);
    },
  );

  const held = useSteady(() => {
    haptic('select');
    setPlaying(false);
  });
  const slide = useMemo(() => {
    const to = (x: number): void => {
      'worklet';
      if (wide > 0) at.set((whole * Math.max(0, Math.min(wide, x))) / wide);
    };
    return Gesture.Pan()
      .minDistance(0)
      .onBegin((e) => {
        cancelAnimation(at);
        scheduleOnRN(held);
        to(e.x);
      })
      .onUpdate((e) => to(e.x));
  }, [at, whole, wide, held]);
  const gone = useAnimatedStyle(() => ({ width: whole > 0 ? (wide * at.get()) / whole : 0 }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: whole > 0 ? (wide * at.get()) / whole : 0 }] }));

  const shown = sheets[sheet]!;
  // Large letters under it take their room from the drawing, never from the screen's foot.
  const tall = Math.min(screen.height * TALL, screen.height * ALL - HEADING * letters - under);
  const width = Math.min(Math.min(screen.width, SHEET_MAX_WIDTH) - spacing.md * 2, (tall * PAPER_W) / length);
  return (
    <BottomSheet visible onClose={onClose} title={t('post.drawn.mark')} icon="pencil" testID="drawn-sheet">
      <View style={styles.all}>
        <View style={[styles.page, { width }]}>
          <PostOnPaper
            title={shown.title}
            body={shown.words}
            decor={shown.decor}
            onLength={setLength}
            drawing={(deep, across) => <Redrawn again={again} sheet={sheet} at={at} tone={shown.decor.paper.tone} length={deep} width={across} />}
            testID="drawn-page"
          />
        </View>
        <View style={styles.under} onLayout={(e) => setUnder(e.nativeEvent.layout.height)}>
          <View style={styles.player}>
            <Pressable
              onPress={() => {
                haptic('tap');
                if (playing) stop();
                else play();
              }}
              accessibilityRole="button"
              accessibilityLabel={t(playing ? 'voice.pause' : 'post.drawn.play')}
              testID="drawn-play"
              style={({ pressed }) => [styles.button, { backgroundColor: colors.primary }, pressed && heldDim]}
            >
              <IconSwap swapped={playing} from="audio-play" to="audio-pause" size={24} color={colors.textOnPrimary} />
            </Pressable>
            <GestureDetector gesture={slide}>
              <View style={styles.time} {...decorative()} testID="drawn-time">
                <View style={[styles.track, { backgroundColor: colors.meterTrack }]} onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
                  <Moving.View style={[styles.track, { backgroundColor: colors.primary }, gone]} />
                </View>
                <Moving.View style={[styles.knob, { backgroundColor: colors.primary }, knob]} />
              </View>
            </GestureDetector>
          </View>
          <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('post.drawn.note')}</Text>
        </View>
      </View>
    </BottomSheet>
  );
}

const BUTTON = 52;
const KNOB = 20;
const TRACK = 6;

const styles = StyleSheet.create({
  all: { gap: spacing.md, paddingBottom: spacing.sm },
  page: { alignSelf: 'center' },
  under: { gap: spacing.md },
  player: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  button: { width: BUTTON, height: BUTTON, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  time: { flex: 1, height: MIN_TOUCH_TARGET + 4, justifyContent: 'center' },
  track: { height: TRACK, borderRadius: radii.pill },
  knob: { position: 'absolute', left: -KNOB / 2, width: KNOB, height: KNOB, borderRadius: radii.pill },
  note: { fontSize: typography.sizes.text },
});
