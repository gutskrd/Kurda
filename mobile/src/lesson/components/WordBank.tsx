import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Moving from 'react-native-reanimated';
import { Pressable } from '../../theme/Pressable';
import { liftTile, placeTile, scriptDialect, tileAnswer } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { haptic, stayStill } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { useCloseUp } from '../../theme/closeUp';
import { springTo } from '../../theme/animate';
import { Icon } from '../../theme/Icon';
import { AnswerMotion } from '../../theme/MotionParts';
import { LIP, Tile, type TileState } from '../../theme/Tile';
import { useTheme } from '../../theme/ThemeProvider';
import { display } from '../../theme/fonts';
import { radii, spacing, typography } from '../../theme/tokens';
import type { AnswerMode } from '../answerModePref';
import { pressedDim } from '../../theme/motion';
import { useAnimated } from '../../theme/useAnimated';
import { useNewest } from '../../theme/useNewest';
import { useSteady } from '../../theme/useSteady';
import { useShortPhone } from '../shortPhone';
import { useValley } from '../ValleyScope';
import { CARD } from '../valley';
import { TipSpot } from './TipSpot';

/** A tile's height before measurement: a fingertip and its lip. */
const TILE_HEIGHT = MIN_TOUCH_TARGET + LIP;

/** The gap between tiles, across and between lines. */
const GAP = spacing.sm;

interface Rect {
  x: number;
  y: number;
  w: number;
}

/** A tile in flight: from the bank to the end of the line, or back to its place in the bank. */
interface Flight {
  id: number;
  index: number;
  /** Its start and end relative to the bank's corner; null until both are measured. */
  from: Rect | null;
  to: Rect | null;
}

interface Props {
  bank: string[];
  /** The bank's tiles on the line, by bank index, in the order laid. */
  placed: number[];
  onChange: (placed: number[]) => void;
  disabled: boolean;
  /** How the answer was graded, once it has been; the line's tiles turn its colour. */
  verdict?: 'right' | 'wrong' | null;
  /** The line's screen-reader name: "Your translation", "What you heard". */
  lineLabel: string;
}

/**
 * An answer built from word tiles: two ruled lines over a bank of small cream cards in the display face. A tapped
 * bank tile flies on a spring to the end of the line, leaving a same-size ghost so the bank never shuffles; a line
 * tile flies back to its ghost. Under Reduce Motion it moves instantly. It lands with a light haptic and screen
 * readers hear the new answer. Soranî tiles read from the right. The line is sent as a typed answer (shared
 * `tileAnswer`).
 */
export function WordBank({ bank, placed, onChange, disabled, verdict = null, lineLabel }: Props): React.JSX.Element {
  const valley = useValley();
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const short = useShortPhone();
  const closeUp = useCloseUp();
  const root = useRef<View>(null);
  const slots = useRef(new Map<number, View | null>());
  const onLine = useRef(new Map<number, View | null>());
  const [flights, setFlights] = useState<Flight[]>([]);
  const nextId = useRef(0);
  const [tileHeight, setTileHeight] = useState(TILE_HEIGHT);
  const [lineHeight, setLineHeight] = useState(0);
  // Arabic-script words (Soranî) read from the right: the line fills from there, and the bank starts there.
  const rtl = scriptDialect(bank.join(' ')) === 'sorani';
  const flow = rtl ? 'row-reverse' : 'row';

  const say = useCallback(
    (line: number[]) => {
      const answer = tileAnswer(bank, line);
      AccessibilityInfo.announceForAccessibility(answer ? t('lesson.tiles.answer', { answer }) : t('lesson.tiles.empty'));
    },
    [bank, t],
  );

  // What is on the line now, for a flight that lands after something else was laid or removed.
  const latest = useRef(placed);
  useNewest(latest, placed);

  /** A view's position relative to the bank's corner; null when it is not on screen to measure. */
  const where = useCallback((view: View | null | undefined, then: (rect: Rect | null) => void): void => {
    const box = root.current;
    if (!view || !box) {
      then(null);
      return;
    }
    box.measureInWindow((rx, ry) => view.measureInWindow((x, y, w) => then({ x: x - rx, y: y - ry, w })));
  }, []);

  const land = useCallback((id: number) => {
    setFlights((all) => all.filter((f) => f.id !== id));
    haptic('tap');
  }, []);

  // A tile laid on the line is measured there and in its bank place, then flies between them; one that cannot be
  // measured simply appears.
  useEffect(() => {
    for (const f of flights) {
      if (f.from && f.to) continue;
      where(slots.current.get(f.index), (from) =>
        where(onLine.current.get(f.index), (to) =>
          from && to ? setFlights((all) => all.map((g) => (g.id === f.id ? { ...g, from, to } : g))) : land(f.id),
        ),
      );
    }
  }, [flights, where, land]);

  // Steady, so that a word laid draws again only the tiles it is about.
  const place = useSteady((index: number): void => {
    const next = placeTile(placed, index);
    say(next);
    onChange(next);
    if (reduce) {
      haptic('tap');
      return;
    }
    // Felt once, as it lands.
    stayStill();
    setFlights((all) => [...all, { id: nextId.current++, index, from: null, to: null }]);
  });

  const lift = useSteady((index: number): void => {
    say(liftTile(placed, index));
    if (reduce) {
      onChange(liftTile(placed, index));
      haptic('tap');
      return;
    }
    stayStill();
    // Measured on the line before it leaves; it lands on its ghost, which never moves.
    where(onLine.current.get(index), (from) =>
      where(slots.current.get(index), (to) => {
        if (from && to) setFlights((all) => [...all, { id: nextId.current++, index, from, to }]);
        else haptic('tap');
        onChange(liftTile(latest.current, index));
      }),
    );
  });
  const atSlot = useCallback((index: number, view: View | null): void => void slots.current.set(index, view), []);
  const atLine = useCallback((index: number, view: View | null): void => void onLine.current.set(index, view), []);

  const flying = (index: number): boolean => flights.some((f) => f.index === index);
  const rows = Math.max(2, Math.round((lineHeight + GAP) / (tileHeight + GAP)));
  const lineState = verdict ?? 'idle';
  const rule = valley.line;

  return (
    <View ref={root} style={[styles.wrap, short && styles.closer]}>
      <AnswerMotion verdict={verdict}>
        <View style={{ minHeight: rows * (tileHeight + GAP) }} accessibilityLabel={lineLabel}>
          {Array.from({ length: rows }, (_, r) => (
            <View key={r} style={[styles.rule, { top: r * (tileHeight + GAP) + tileHeight + GAP / 2 - 1, backgroundColor: rule }]} />
          ))}
          <View style={[styles.flow, { flexDirection: flow }]} onLayout={(e) => setLineHeight(e.nativeEvent.layout.height)} testID="word-line">
            {placed.map((index) => (
              <LineTile key={index} index={index} word={bank[index]} state={lineState} disabled={disabled} flying={flying(index)} rtl={rtl} onLift={lift} onView={atLine} />
            ))}
          </View>
        </View>
      </AnswerMotion>

      <TipSpot name="bank">
        <Moving.View layout={closeUp} style={[styles.flow, styles.bank, { flexDirection: flow }]} testID="word-bank">
          {bank.map((word, index) => (
            <BankTile
              key={index}
              index={index}
              word={word}
              gone={placed.includes(index) || flying(index)}
              disabled={disabled}
              rtl={rtl}
              onPlace={place}
              onView={atSlot}
              onHeight={index === 0 ? setTileHeight : undefined}
            />
          ))}
        </Moving.View>
      </TipSpot>

      {flights.map((f) =>
        f.from && f.to ? <FlyingTile key={f.id} word={bank[f.index] ?? ''} from={f.from} to={f.to} rtl={rtl} onLand={() => land(f.id)} /> : null,
      )}
    </View>
  );
}

const wordStyle = (rtl: boolean): StyleProp<TextStyle> => (rtl ? [styles.word, styles.rtl] : styles.word);

interface TileProps {
  word: string | undefined;
  /** Its place in the bank, by which it is known on the line too. */
  index: number;
  disabled: boolean;
  rtl: boolean;
  /** Told where it stands, to be measured for a flight. */
  onView: (index: number, view: View | null) => void;
}

/** A word on the line, which goes back to the bank at a tap. */
const LineTile = memo(function LineTile({
  word,
  index,
  disabled,
  rtl,
  onView,
  state,
  flying,
  onLift,
}: TileProps & { state: TileState; flying: boolean; onLift: (index: number) => void }): React.JSX.Element {
  const { t } = useI18n();
  const closeUp = useCloseUp();
  return (
    <Moving.View layout={closeUp}>
      <Tile
        ref={(el: View | null) => onView(index, el)}
        label={word}
        state={state}
        disabled={disabled || flying}
        onPress={() => onLift(index)}
        accessibilityHint={t('lesson.tiles.removeHint')}
        faceStyle={styles.face}
        textStyle={wordStyle(rtl)}
        style={flying ? styles.hidden : null}
      />
    </Moving.View>
  );
});

/** A word in the bank, or the ghost that keeps its place while it is on the line. */
const BankTile = memo(function BankTile({
  word,
  index,
  disabled,
  rtl,
  onView,
  gone,
  onPlace,
  onHeight,
}: TileProps & { gone: boolean; onPlace: (index: number) => void; onHeight?: (height: number) => void }): React.JSX.Element {
  const valley = useValley();
  const { t } = useI18n();
  return (
    <View ref={(el) => onView(index, el)} onLayout={onHeight && ((e) => onHeight(e.nativeEvent.layout.height))}>
      {gone ? <View style={[styles.ghost, { backgroundColor: valley.track }]} /> : null}
      <View aria-hidden={gone} style={gone ? styles.hidden : null}>
        <Tile
          label={word}
          state={disabled ? 'disabled' : 'idle'}
          disabled={gone}
          onPress={() => onPlace(index)}
          accessibilityHint={t('lesson.tiles.addHint')}
          faceStyle={styles.face}
          textStyle={wordStyle(rtl)}
        />
      </View>
    </View>
  );
});

/** A copy of a tile carried on a spring from where it was to where it goes, over everything. */
function FlyingTile({ word, from, to, rtl, onLand }: { word: string; from: Rect; to: Rect; rtl: boolean; onLand: () => void }): React.JSX.Element {
  const x = useAnimated(from.x);
  const y = useAnimated(from.y);
  const landed = useRef(onLand);
  useNewest(landed, onLand);
  useEffect(() => {
    const run = Animated.parallel([springTo(x, to.x, 'release', 0, 'points'), springTo(y, to.y, 'release', 0, 'points')]);
    run.start(({ finished }) => {
      if (finished) landed.current();
    });
    return () => run.stop();
  }, [x, y, to.x, to.y]);
  return (
    <Animated.View pointerEvents="none" aria-hidden style={[styles.flying, { width: from.w, transform: [{ translateX: x }, { translateY: y }] }]}>
      <Tile label={word} faceStyle={styles.face} textStyle={wordStyle(rtl)} />
    </Animated.View>
  );
}

/** "Use keyboard" / "Use word tiles": a small round button swapping one for the other. */
export function AnswerModeSwitch({ mode, onChange, end }: { mode: AnswerMode; onChange: (mode: AnswerMode) => void; end: 'left' | 'right' }): React.JSX.Element {
  const { colors } = useTheme();
  const valley = useValley();
  const { t } = useI18n();
  const tiles = mode === 'tiles';
  return (
    <Pressable
      onPress={() => onChange(tiles ? 'keyboard' : 'tiles')}
      accessibilityRole="button"
      accessibilityLabel={t(tiles ? 'lesson.tiles.useKeyboard' : 'lesson.tiles.useTiles')}
      style={({ pressed }) => [
        styles.switch,
        { alignSelf: end === 'right' ? 'flex-end' : 'flex-start', backgroundColor: valley.card, borderColor: valley.line },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={tiles ? 'keyboard' : 'tiles'} size={22} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xl },
  closer: { gap: spacing.md },
  rule: { position: 'absolute', left: 0, right: 0, height: CARD.edge, borderRadius: radii.pill },
  flow: { flexWrap: 'wrap', gap: GAP },
  bank: { justifyContent: 'center' },
  // A word tile: a smaller card than an answer, on the app's tile edge.
  face: { borderRadius: radii.md + 2 },
  // The Kurdish words in the headings' display face.
  word: { ...display(typography.sizes.text) },
  ghost: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radii.md + 2 },
  hidden: { opacity: 0 },
  rtl: { writingDirection: 'rtl' },
  flying: { position: 'absolute', left: 0, top: 0, zIndex: 2 },
  switch: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: radii.pill,
    borderWidth: CARD.edge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: pressedDim },
});
