import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Moving, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { LinearGradient } from 'expo-linear-gradient';
import { GOAL_OPTIONS, defaultRoadTitle, roadInitial, roadName, type GoalOption, type RoadFor, type RoadLevel } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import type { StepTools } from '../auth/guide/StepFlow';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { RoadSeal } from '../road/RoadSeal';
import { GOAL_WORDS } from '../road/words';
import { Icon } from '../theme/Icon';
import { DRAG_SLOP } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { letGo } from '../theme/settle';
import { Text, TextInput } from '../theme/Text';
import { radii } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
import type { Picture } from './art';
import { Bubble } from './Bubble';
import { useSerif } from './Emphasis';
import { OUT, SPRING, arrive, partStyle, run } from './motion';
import { SERIF } from './serif';
import { useMaybeWorld, visit } from './world';

/** The one accent on the sky: a chosen answer, a name that will do, how far along. */
export const SKY_GREEN = '#32D46B';
/** The dark ink on that green. */
const ON_GREEN = '#0A2A17';

/** The guide bee comes to hover over what was just chosen. */
function useVisit(): (view: View | null, dx?: number, dy?: number) => void {
  const world = useMaybeWorld();
  return (view, dx, dy) => {
    if (!world || !view) return;
    view.measureInWindow((x, y, w, h) => visit(world, { x: x + w / 2, y: y + h / 2 }, dx, dy));
  };
}

export interface SkyOption<T> {
  value: T;
  label: string;
  note?: string;
  /** Drawn before the words: a picture in its bubble, the level's bars. */
  lead?: ReactNode;
}

/**
 * Answers in a list on the sheet, one to choose: each row arrives after the one above it, its picture tilted like a
 * card laid on a table and straightening. Choosing fills the round mark green with a tick, swells the row's picture,
 * gives a selection tick under the finger, and brings the guide bee over to it.
 */
export function SkyRows<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  height = 54,
  testID,
}: {
  legend: string;
  options: readonly SkyOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  height?: number;
  testID?: string;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const [rows] = useState(() => options.map(() => new Animated.Value(reduce ? 1 : 0)));
  useEffect(() => {
    if (!reduce) arrive(rows, { step: 45, delay: 160 }).start();
  }, [reduce, rows]);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={legend} testID={testID}>
      {options.map((o, i) => (
        <Animated.View key={String(o.value)} style={partStyle(rows[i] ?? rows[0]!)}>
          <Row option={o} on={value === o.value} last={i === options.length - 1} height={o.note ? height + 10 : height} onPress={() => onChange(o.value)} k={i} testID={testID ? `${testID}-${o.value}` : undefined} />
        </Animated.View>
      ))}
    </View>
  );
}

function Row<T>({ option, on, last, height, onPress, k, testID }: { option: SkyOption<T>; on: boolean; last: boolean; height: number; onPress: () => void; k: number; testID?: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const dir = useDirection();
  const bring = useVisit();
  const lead = useRef<View>(null);
  const [mark] = useState(() => new Animated.Value(on ? 1 : 0));
  const [squeeze] = useState(() => new Animated.Value(1));
  const [swell] = useState(() => new Animated.Value(1));
  const [tilt] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    if (!reduce) run(tilt, 1, 760, SPRING, 200 + k * 45).start();
  }, [reduce, tilt, k]);
  useEffect(() => {
    if (reduce) {
      mark.setValue(on ? 1 : 0);
      return;
    }
    if (!on) {
      run(mark, 0, 160).start();
      return;
    }
    run(mark, 1, 480, SPRING).start();
    Animated.sequence([run(squeeze, 0.82, 140, Easing.out(Easing.quad)), run(squeeze, 1, 280, Easing.out(Easing.quad))]).start();
    Animated.sequence([run(swell, 1.16, 200, Easing.out(Easing.quad)), run(swell, 1, 320, Easing.out(Easing.quad))]).start();
  }, [on, reduce, mark, squeeze, swell]);
  return (
    <Pressable
      onPress={() => {
        if (!on) haptic('select');
        onPress();
        bring(lead.current, option.lead ? 16 : 0, -22);
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={option.note ? `${option.label}, ${option.note}` : option.label}
      style={[styles.row, { minHeight: height, flexDirection: dir.row }, !last && styles.rowLine]}
      testID={testID}
    >
      {option.lead ? (
        <Animated.View
          ref={lead}
          collapsable={false}
          style={{
            transform: [
              { rotate: tilt.interpolate({ inputRange: [0, 1], outputRange: ['-16deg', '0deg'] }) },
              { scale: Animated.multiply(tilt.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }), swell) },
            ],
          }}
        >
          {option.lead}
        </Animated.View>
      ) : null}
      <View style={styles.rowWords} ref={option.lead ? undefined : lead} collapsable={false}>
        <Text style={[styles.rowName, dir.free, height < 50 && styles.rowNameSmall]}>{option.label}</Text>
        {option.note ? <Text style={[styles.rowNote, dir.free, !dir.rtl && styles.rowNoteStart]}>{option.note}</Text> : null}
      </View>
      <Animated.View style={[styles.radio, { transform: [{ scale: squeeze }] }]}>
        <Animated.View style={[styles.radioFill, { opacity: mark, transform: [{ scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }] }]} />
        <Animated.View
          style={{
            opacity: mark,
            transform: [
              { rotate: mark.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) },
              { scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
            ],
          }}
        >
          <Icon name="check" size={13} color={ON_GREEN} weight="bold" />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** A picture in its own little bubble, before a row's words. */
export function Thumb({ picture }: { picture: Picture }): React.JSX.Element {
  return <Bubble picture={picture} size={42} shadow={false} />;
}

/** Who the path is for, each with its picture. */
export const FOR_PICTURES: Record<RoadFor, Picture> = {
  family: 'gift:mal',
  partner: 'gift:sev-mexek',
  children: 'photo:children',
  self: 'photo:myself',
  curious: 'gift:sev',
};

/** How much Kurdish, as one, two or three bars lit. */
export function Bars({ level }: { level: RoadLevel }): React.JSX.Element {
  const lit = level === 'new' ? 1 : level === 'some' ? 2 : 3;
  return (
    <View style={styles.bars}>
      {[1, 2, 3].map((j) => (
        <View key={j} style={[styles.barsOne, { height: 6 + j * 4, backgroundColor: j <= lit ? '#8fe38a' : 'rgba(255,255,255,0.2)' }]} />
      ))}
    </View>
  );
}

/** The daily goals' cards: each one's picture and colours. */
const GOAL_CARDS: Record<GoalOption, { picture: Picture; colors: readonly [string, string] }> = {
  10: { picture: 'gift:cay', colors: ['#f2a65a', '#b8521f'] },
  20: { picture: 'gift:qehwe', colors: ['#e0744f', '#8f2f2a'] },
  30: { picture: 'gift:saz', colors: ['#c06a9a', '#5b2a63'] },
  50: { picture: 'gift:pet', colors: ['#f0643c', '#7a1410'] },
};
/** How far apart the cards stand, and the deck's own size. */
const CARD_STEP = 168;
const CARD = { w: 214, h: 290 } as const;
/** The spring a card settles in front on, with a little life in it. */
const DECK_SPRING = { stiffness: 303, damping: 25, mass: 1 } as const;
/** How far a flick carries the deck on, in seconds of its speed. */
const FLICK_CARRIES = 0.35;
/** The depth the cards stand in, and how much further back each one from the front is. */
const DEPTH = 900;
const STEP_BACK = 120;

/**
 * The daily goal as cards standing in depth, the chosen one in front: a swipe carries them with the finger, ticking as
 * each passes the front, and on letting go the nearest settles there and is the goal. A tap on one at the side brings
 * it forward. A screen reader hears one control it can step up and down.
 */
export function GoalDeck({ value, onChange }: { value: GoalOption | null; onChange: (goal: GoalOption) => void }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const sign = dir.row === 'row-reverse' ? -1 : 1;
  const index = Math.max(0, value === null ? 0 : GOAL_OPTIONS.indexOf(value));
  const at = useSharedValue(index);
  const from = useSharedValue(index);
  const movedAt = useSharedValue(0);
  const [front, setFront] = useState(index);
  const last = GOAL_OPTIONS.length - 1;

  // The deck always has a goal in front, so the step can go on as it stands.
  const choose = useSteady((to: number) => onChange(GOAL_OPTIONS[to]!));
  useEffect(() => {
    if (value === null) choose(0);
  }, [value, choose]);

  // Another card in front, by a finger or a spring: a tick for the hand, and it is drawn over the others.
  const pass = useSteady((to: number) => {
    haptic('select');
    setFront(to);
  });
  useAnimatedReaction(
    () => Math.round(Math.max(0, Math.min(last, at.get()))),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(pass, now);
    },
  );

  /** Springs to the card nearest `to`, which is then the goal. */
  const go = (to: number): void => {
    const target = Math.max(0, Math.min(last, to));
    at.set(withSpring(target, DECK_SPRING));
    choose(target);
  };
  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-DRAG_SLOP, DRAG_SLOP])
        .failOffsetY([-DRAG_SLOP, DRAG_SLOP])
        .onStart((e) => {
          cancelAnimation(at);
          from.set(at.get() + (e.translationX * sign) / CARD_STEP);
        })
        .onUpdate((e) => {
          const next = from.get() - (e.translationX * sign) / CARD_STEP;
          // Past either end the deck gives a little and no more.
          const held = Math.max(0, Math.min(last, next));
          at.set(held + (next - held) * 0.3);
          movedAt.set(Date.now());
        })
        .onEnd((e) => {
          const speed = (-letGo(e.velocityX, movedAt.get()) * sign) / CARD_STEP;
          const target = Math.max(0, Math.min(last, Math.round(at.get() + speed * FLICK_CARRIES)));
          at.set(withSpring(target, { ...DECK_SPRING, velocity: speed }));
          scheduleOnRN(choose, target);
        }),
    [at, from, movedAt, sign, last, choose],
  );

  const goal = GOAL_OPTIONS[front]!;
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('start.goal.title')}
      accessibilityValue={{ text: `${t(GOAL_WORDS[goal].label)}, ${t(GOAL_WORDS[goal].note)}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => go(front + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
      testID="goal-deck"
    >
      <GestureDetector gesture={swipe}>
        <View style={styles.deck}>
          {/* The nearer to the front, the later it is drawn. */}
          {GOAL_OPTIONS.map((g, i) => (
            <GoalCard key={g} goal={g} i={i} at={at} sign={sign} layer={GOAL_OPTIONS.length - Math.abs(i - front)} onPress={() => go(i)} />
          ))}
        </View>
      </GestureDetector>
      <View style={[styles.dots, { flexDirection: dir.row }]}>
        {GOAL_OPTIONS.map((g, i) => (
          <GoalDot key={g} i={i} at={at} />
        ))}
      </View>
    </View>
  );
}

/** One card's dot under the deck, drawn out into a line as its card comes to the front. */
function GoalDot({ i, at }: { i: number; at: SharedValue<number> }): React.JSX.Element {
  const round = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(at.get() - i)) }));
  const long = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.abs(at.get() - i)) }));
  return (
    <View style={styles.dotSlot}>
      <Moving.View style={[styles.dot, round]} />
      <Moving.View style={[styles.dotLong, long]} />
    </View>
  );
}

function GoalCard({
  goal,
  i,
  at,
  sign,
  layer,
  onPress,
}: {
  goal: GoalOption;
  i: number;
  at: SharedValue<number>;
  sign: number;
  layer: number;
  onPress: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const serif = useSerif();
  const card = GOAL_CARDS[goal];
  // Each step from the front is further back, turned a little more and fainter.
  const stands = useAnimatedStyle(() => {
    const k = i - at.get();
    const away = Math.abs(k);
    const depth = DEPTH / (DEPTH + away * STEP_BACK);
    return {
      opacity: away <= 1 ? 1 - away * 0.28 : Math.max(0, 0.72 - (away - 1) * 0.9),
      transform: [{ perspective: DEPTH }, { translateX: sign * k * CARD_STEP * depth }, { scale: depth }, { rotateY: `${-sign * k * 34}deg` }],
    };
  });
  const shaded = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.abs(i - at.get())) * 0.3 }));
  return (
    <Moving.View style={[styles.card, { zIndex: layer }, stands]}>
      <Pressable onPress={onPress} style={styles.cardPress} accessible={false}>
        <LinearGradient colors={card.colors} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.cardPic}>
          <Bubble picture={card.picture} size={150} />
        </View>
        <Text style={styles.cardLabel}>{t(GOAL_WORDS[goal].label)}</Text>
        <Text style={[styles.cardNote, serif && { fontFamily: SERIF, fontStyle: 'normal' }]}>{t(GOAL_WORDS[goal].note)}</Text>
        {/* The cards away from the front are in shade. */}
        <Moving.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shade, shaded]} />
      </Pressable>
    </Moving.View>
  );
}

/**
 * The name the path carries, set into its wax seal: the first letter presses into the seal as it is typed, with a
 * light knock; a green tick says the name will do; and the path's name forms under it. Sealing presses the seal in.
 */
export function NameSeal({
  tools,
  name,
  onName,
  title,
  onTitle,
  naming,
  onNaming,
  sealed,
  maxName,
  maxTitle,
}: {
  tools: StepTools;
  name: string;
  onName: (name: string) => void;
  title: string;
  onTitle: (title: string) => void;
  naming: boolean;
  onNaming: () => void;
  sealed: boolean;
  maxName: number;
  maxTitle: number;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const serif = useSerif();
  const reduce = useReducedMotion();
  const bring = useVisit();
  const seal = useRef<View>(null);
  const letter = roadInitial(name, locale);
  const good = roadName(name) !== null;
  const [set] = useState(() => new Animated.Value(letter ? 1 : 0));
  const [ok] = useState(() => new Animated.Value(good ? 1 : 0));
  const [press] = useState(() => new Animated.Value(1));
  const [named] = useState(() => new Animated.Value(name.trim() ? 1 : 0));

  // The letter sets into the wax as it first appears, and again as it changes.
  const had = useRef(letter);
  useEffect(() => {
    if (letter === had.current) return;
    had.current = letter;
    if (!letter) {
      set.setValue(0);
      return;
    }
    haptic('strike');
    if (reduce) set.setValue(1);
    else {
      set.setValue(0);
      run(set, 1, 560, SPRING).start();
    }
  }, [letter, reduce, set]);
  useEffect(() => {
    if (reduce) ok.setValue(good ? 1 : 0);
    else run(ok, good ? 1 : 0, good ? 520 : 160, good ? SPRING : OUT).start();
  }, [good, reduce, ok]);
  const hasName = name.trim() !== '';
  useEffect(() => {
    if (reduce) named.setValue(hasName ? 1 : 0);
    else run(named, hasName ? 1 : 0, 420).start();
  }, [hasName, reduce, named]);
  // Sealing: the seal presses in, gives back a little, and settles, with a firm tap at the bottom of the press.
  useEffect(() => {
    if (!sealed || reduce) return;
    Animated.sequence([run(press, 0.84, 217, Easing.out(Easing.quad)), run(press, 1.05, 217, Easing.out(Easing.quad)), run(press, 1, 186, OUT)]).start();
    const knock = setTimeout(() => haptic('tap'), 210);
    return () => clearTimeout(knock);
  }, [sealed, reduce, press]);

  const path = title.trim() || (hasName ? defaultRoadTitle(name.trim(), locale) : '');
  return (
    <View style={styles.naming}>
      <Animated.View ref={seal} collapsable={false} style={[styles.sealBox, { transform: [{ scale: press }] }]}>
        <RoadSeal name="" size={108} />
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.letterBox,
            { opacity: set, transform: [{ scale: set.interpolate({ inputRange: [0, 1], outputRange: [1.7, 1] }) }] },
          ]}
        >
          <Text style={[styles.letter, serif ? { fontFamily: SERIF } : styles.letterPlain]}>{letter}</Text>
        </Animated.View>
      </Animated.View>
      <View style={styles.fieldRow}>
        <TextInput
          value={name}
          onChangeText={(next) => {
            if (!name) bring(seal.current, 66, -34);
            onName(next);
            tools.edited();
          }}
          onSubmitEditing={tools.submit}
          editable={!sealed && !tools.busy}
          placeholder={t('start.name.label')}
          placeholderTextColor="rgba(255,255,255,0.3)"
          accessibilityLabel={t('start.name.label')}
          autoComplete="given-name"
          textContentType="givenName"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={maxName}
          returnKeyType={naming ? 'next' : 'done'}
          selectionColor={SKY_GREEN}
          cursorColor={SKY_GREEN}
          style={styles.nameInput}
          testID="road-name"
        />
        <Animated.View style={[styles.ok, { opacity: ok, transform: [{ scale: ok }] }]}>
          <Icon name="check" size={12} color={ON_GREEN} weight="bold" />
        </Animated.View>
      </View>
      <View style={styles.underline} />
      <Animated.View style={{ opacity: named, transform: [{ translateY: named.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
        <Text style={[styles.pathName, serif ? { fontFamily: SERIF, fontStyle: 'normal' } : null]} numberOfLines={1}>
          {path}
        </Text>
      </Animated.View>
      {naming ? (
        <TextInput
          value={title}
          onChangeText={(next) => {
            onTitle(next);
            tools.edited();
          }}
          onSubmitEditing={tools.submit}
          editable={!sealed && !tools.busy}
          placeholder={hasName ? defaultRoadTitle(name.trim(), locale) : t('start.title.label')}
          placeholderTextColor="rgba(255,255,255,0.3)"
          accessibilityLabel={t('start.title.label')}
          autoCapitalize="words"
          maxLength={maxTitle}
          returnKeyType="done"
          selectionColor={SKY_GREEN}
          cursorColor={SKY_GREEN}
          style={styles.titleInput}
          testID="road-title"
        />
      ) : !sealed ? (
        <Pressable onPress={onNaming} accessibilityRole="button" style={styles.rename} testID="road-rename">
          <Text style={styles.renameText}>{t('start.title.change')}</Text>
        </Pressable>
      ) : null}
      <Text style={styles.private}>{t('road.private')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // The height is a floor: a note that wraps (longer in Soranî) makes its row taller rather than running into the next.
  row: { alignItems: 'center', gap: 14, paddingVertical: 6 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.1)' },
  rowWords: { flex: 1 },
  rowName: { fontSize: 16, fontWeight: '500', color: '#FFFFFF' },
  rowNameSmall: { fontSize: 15.5 },
  rowNote: { fontSize: 12.5, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  // a sample in another script keeps its own direction but starts under its label
  rowNoteStart: { textAlign: 'left' },
  radio: { width: 24, height: 24, borderRadius: radii.pill, boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center' },
  radioFill: { position: 'absolute', left: 0, top: 0, width: 24, height: 24, borderRadius: radii.pill, backgroundColor: SKY_GREEN },
  bars: { flexDirection: 'row', gap: 3, alignItems: 'flex-end', width: 22, height: 18 },
  barsOne: { width: 5, borderRadius: radii.pill },
  deck: { height: 330, marginTop: -6 },
  card: { position: 'absolute', left: '50%', top: 6, width: CARD.w, height: CARD.h, marginLeft: -CARD.w / 2, borderRadius: radii.xl, boxShadow: '0 24px 50px rgba(0,0,0,0.45)' },
  cardPress: { flex: 1, borderRadius: radii.xl, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end', padding: 18, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35)' },
  cardPic: { position: 'absolute', top: 18, left: (CARD.w - 150) / 2 },
  cardLabel: { fontSize: 17, fontWeight: '600', color: '#FFFFFF', textAlign: 'center' },
  cardNote: { fontSize: 17, fontStyle: 'italic', color: 'rgba(255,255,255,0.82)', marginTop: 2, textAlign: 'center' },
  shade: { backgroundColor: '#000000' },
  dots: { justifyContent: 'center', gap: 0, marginTop: -8 },
  dotSlot: { width: 22, height: 6, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: 6, height: 6, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.25)' },
  dotLong: { position: 'absolute', width: 18, height: 6, borderRadius: radii.pill, backgroundColor: '#FFFFFF' },
  naming: { alignItems: 'center' },
  sealBox: { width: 108, height: 108, marginTop: 8 },
  letterBox: { alignItems: 'center', justifyContent: 'center', paddingBottom: 4 },
  letter: { fontSize: 40, color: 'rgba(255,235,220,0.92)', textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: -1 }, textShadowRadius: 0 },
  letterPlain: { fontWeight: '700', fontStyle: 'italic', fontSize: 34 },
  fieldRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 26, minHeight: 40, paddingLeft: 30 },
  nameInput: { minWidth: 120, maxWidth: 240, fontSize: 28, fontWeight: '600', letterSpacing: -0.5, color: '#FFFFFF', textAlign: 'center', padding: 0 },
  ok: { width: 22, height: 22, borderRadius: radii.pill, backgroundColor: SKY_GREEN, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  underline: { width: 220, height: StyleSheet.hairlineWidth * 2, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.18)' },
  pathName: { marginTop: 14, fontSize: 21, fontStyle: 'italic', color: 'rgba(255,255,255,0.75)', minHeight: 28, textAlign: 'center' },
  titleInput: { marginTop: 10, minWidth: 200, fontSize: 18, fontWeight: '500', color: '#FFFFFF', textAlign: 'center', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: 'rgba(255,255,255,0.18)' },
  rename: { marginTop: 6, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  renameText: { fontSize: 13.5, fontWeight: '500', color: 'rgba(255,255,255,0.8)' },
  private: { marginTop: 4, fontSize: 12.5, color: 'rgba(255,255,255,0.45)' },
});
