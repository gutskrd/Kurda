import { useEffect, useId, useRef, useState, type ComponentProps } from 'react';
import { Animated, Easing, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { kurdistanFlagSvg } from '@kurda/shared/src/kurdistan-flag';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { StepFlow, type FlowFrame } from '../auth/guide/StepFlow';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from '../theme/Icon';
import { ScrollView } from '../theme/Scroll';
import { KEYBOARD_ROOM } from '../theme/keyboard';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { usePageSize } from '../theme/pageWidth';
import { radii } from '../theme/tokens';
import { drawingOf, placeOf, scopeOf } from './art';
import { Emphasis } from './Emphasis';
import { EASE_AWAY, hover, still } from './hive';
import { OUT, SOFT, SPRING, arrive, partStyle, rise, run } from './motion';
import { Pill } from './Pill';
import { Sky } from './Sky';
import { SHEET_FOOT, SHEET_MIDDLE, SHEET_TOP, WelcomeWorld, guideBee, useMaybeWorld, useWorld } from './world';

/**
 * The round sign over each question, by the step's key: its colours and its glyph, or a picture that fills it. Which
 * Kurdish to learn is asked under Kurdistan's flag.
 */
type Look = { colors: readonly [string, string]; icon: IconName } | { picture: string };
const LOOKS: Record<string, Look> = {
  dialect: { picture: kurdistanFlagSvg(true) },
  language: { colors: ['#5aa7ff', '#2f6fd6'], icon: 'globe' },
  for: { colors: ['#ff8aa5', '#e0466b'], icon: 'heart' },
  level: { colors: ['#7fe08f', '#2c9e57'], icon: 'mountains' },
  goal: { colors: ['#ffb36b', '#e85d2a'], icon: 'target' },
  when: { colors: ['#ffcf5a', '#f08a1c'], icon: 'clock' },
  name: { colors: ['#ff7a6b', '#c22f2f'], icon: 'pencil' },
  username: { colors: ['#7fb8d8', '#2f6f96'], icon: 'person' },
  method: { colors: ['#7fb8d8', '#2f6f96'], icon: 'person' },
  age: { colors: ['#5fe0c8', '#1f9e8a'], icon: 'calendar' },
  month: { colors: ['#5fe0c8', '#1f9e8a'], icon: 'calendar' },
  email: { colors: ['#6fd0ff', '#2a86c9'], icon: 'mail' },
  address: { colors: ['#6fd0ff', '#2a86c9'], icon: 'mail' },
  sent: { colors: ['#6fd0ff', '#2a86c9'], icon: 'mail' },
  password: { colors: ['#9fb4c0', '#4b6878'], icon: 'lock' },
  terms: { colors: ['#7fd6b0', '#2b8f6c'], icon: 'shield' },
  code: { colors: ['#ffd36b', '#e0a01c'], icon: 'seal-check' },
  hello: { colors: ['#7fe08f', '#2c9e57'], icon: 'handshake' },
  child: { colors: ['#ffd36b', '#e0a01c'], icon: 'link' },
  parent: { colors: ['#ff8aa5', '#e0466b'], icon: 'people' },
};
const PLAIN: Look = { colors: ['#7fe08f', '#2c9e57'], icon: 'star' };

/** The sheet's own top edge sits just under the status bar, leaving a line of sky above it. */
const SHEET_GAP = 11;
/** The round sign's width and height. */
const CHIP = 40;
/** Where the round sign's middle stands, down from the sheet's top. */
const CHIP_MIDDLE = 102;

/**
 * A step-by-step flow (auth/guide/StepFlow) drawn on the welcome's evening sky: the sign-in, the reset, the emailed
 * code and the rest look and feel like the welcome. Inside the welcome's own world where there is one; otherwise in a
 * world of its own, already open.
 */
export function SkyFlow(props: Omit<ComponentProps<typeof StepFlow>, 'frame'>): React.JSX.Element {
  const world = useMaybeWorld();
  const flow = (
    <View style={styles.flex}>
      <Sky />
      <StepFlow {...props} frame={(now) => <SkySheet now={now} />} />
    </View>
  );
  return world ? flow : <WelcomeWorld opened>{flow}</WelcomeWorld>;
}

/**
 * How a flow's steps stand on the sky. A step that draws its own page (the welcome, the end) fills the screen; the
 * questions stand on a sheet that rises from the foot: a grab, the way back, the lesson's own bar for how far along,
 * Skip, a round sign that turns from question to question, and under it the question, Hevalo's line and the answer,
 * with the white pill to go on. Each question's parts come up into place one after another as the last ones rise
 * away; the guide bee crosses to the round sign each time. A step that leaves stays a moment to finish leaving.
 */
export function SkySheet({ now }: { now: FlowFrame }): React.JSX.Element {
  const world = useWorld();
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const { height: H, width: W } = usePageSize();
  const insets = useSafeAreaInsets();
  const key = now.step.key;
  const isSheet = !now.step.alone;

  // Each step's latest frame, so a step that has gone can still be drawn while it leaves.
  const frames = useRef(new Map<string, FlowFrame>());
  frames.current.set(key, now);
  const [trail, setTrail] = useState<string[]>([key]);
  if (trail[trail.length - 1] !== key) setTrail([...trail.filter((k) => k !== key), key]);
  const gone = (k: string): void => setTrail((t) => t.filter((x) => x !== k || x === t[t.length - 1]));

  // The sheet rises under the first question and sinks away before a page of its own.
  const [sheetShown, setSheetShown] = useState(isSheet);
  const [sheetY] = useState(() => new Animated.Value(H));
  useEffect(() => {
    if (isSheet) {
      setSheetShown(true);
      if (reduce) sheetY.setValue(0);
      else run(sheetY, 0, 760, SOFT).start();
      return;
    }
    if (reduce) {
      setSheetShown(false);
      return;
    }
    run(sheetY, H, 620, Easing.bezier(0.6, 0, 0.8, 0.4)).start(({ finished }) => finished && setSheetShown(false));
  }, [isSheet, reduce, sheetY, H]);

  // The guide crosses to the round sign at each question, waiting on one side of it and then the other.
  const top = insets.top + SHEET_GAP;
  useEffect(() => {
    if (!isSheet || reduce) return;
    const guide = guideBee(world, { x: W + 40, y: top + 40 }, 26);
    world.hive.sizeTo(guide, 26, 600);
    world.side.current = world.side.current === 1 ? -1 : 1;
    const side = world.side.current;
    void world.hive.flyTo(guide, hover(W / 2 - side * 58, top + CHIP_MIDDLE - 10, 11, 6, 1.6), 760, 44 * side);
  }, [key, isSheet, reduce, world, W, top]);
  // Leaving for a page of its own, the guide leaves the screen too; that page brings it back if it wants it.
  useEffect(() => {
    if (isSheet || !world.guide.current) return;
    void world.hive.flyTo(world.guide.current, still(-70, top + 90), 640, 40, EASE_AWAY);
  }, [isSheet, world, top]);

  const sheetKeys = trail.filter((k) => !frames.current.get(k)?.step.alone);
  const shownSheet = sheetKeys.length ? frames.current.get(sheetKeys[sheetKeys.length - 1]!)! : null;
  return (
    <View style={StyleSheet.absoluteFill} testID="sky-flow">
      {trail
        .filter((k) => frames.current.get(k)?.step.alone)
        .map((k) => (
          <Page key={k} frame={frames.current.get(k)!} leaving={k !== key} onGone={() => gone(k)} />
        ))}
      {sheetShown && shownSheet ? (
        <Animated.View style={[styles.sheetShadow, { top, transform: [{ translateY: sheetY }] }]}>
          <View style={styles.sheet}>
            <LinearGradient colors={[SHEET_TOP, SHEET_MIDDLE, SHEET_FOOT]} locations={[0, 0.38, 1]} style={StyleSheet.absoluteFill} />
            <KeyboardAvoidingView style={styles.flex} behavior={KEYBOARD_ROOM} keyboardVerticalOffset={top}>
              <View style={styles.grab} />
              <Bar frame={shownSheet} />
              <Chip look={LOOKS[shownSheet.step.key] ?? PLAIN} turn={shownSheet.step.key} />
              <View style={styles.stage}>
                {sheetKeys.map((k) => (
                  <Question key={k} frame={frames.current.get(k)!} leaving={k !== key} delay={sheetKeys.length > 1 ? 90 : 300} onGone={() => gone(k)} />
                ))}
              </View>
              {shownSheet.step.choices ? null : (
                <View style={[styles.cta, { paddingBottom: Math.max(insets.bottom, 20) }]}>
                  <Pill
                    label={shownSheet.step.action ?? t('common.continue')}
                    onPress={shownSheet.submit}
                    busy={shownSheet.busy}
                    disabled={shownSheet.step.ready === false || shownSheet.holding}
                    // The flow itself buzzes as an answer goes through, and again if the server turns it back.
                    felt={false}
                    testID="step-continue"
                  />
                </View>
              )}
            </KeyboardAvoidingView>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * A step that draws its own page, over the sky; leaving, it is kept a moment to finish what it does as it goes (at once
 * under Reduce Motion, where nothing goes anywhere), and is no longer read out meanwhile.
 */
function Page({ frame, leaving, onGone }: { frame: FlowFrame; leaving: boolean; onGone: () => void }): React.JSX.Element {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!leaving) return;
    const done = setTimeout(onGone, reduce ? 0 : 760);
    return () => clearTimeout(done);
  }, [leaving, onGone, reduce]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={leaving ? 'none' : 'box-none'} aria-hidden={leaving}>
      {frame.step.render(frame.tools)}
    </View>
  );
}

/** Along the sheet's top: the way back, the lesson's own bar for how far along, and Skip. */
function Bar({ frame }: { frame: FlowFrame }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const p = frame.progress ? (frame.progress.at + 1) / (frame.progress.count + 1) : 0;
  // A flow carried on from another screen starts one step back and fills on, as if it had simply turned.
  const [fill] = useState(() => new Animated.Value(frame.progress?.from != null ? (frame.progress.from + 1) / (frame.progress.count + 1) : 0));
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (reduce) fill.setValue(p);
    else run(fill, p, 400, OUT).start();
  }, [p, reduce, fill]);
  const sign = dir.row === 'row-reverse' ? -1 : 1;
  return (
    <View style={[styles.bar, { flexDirection: dir.row }]}>
      {frame.back ? (
        <Pressable onPress={frame.back} accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.round} testID="step-back">
          <Icon name="chevron-left" size={16} color="rgba(255,255,255,0.85)" weight="bold" style={dir.flip ?? undefined} grows />
        </Pressable>
      ) : (
        <View style={styles.roundSpace} />
      )}
      <View
        style={[styles.track, !frame.progress && styles.hidden]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible={Boolean(frame.progress)}
        accessibilityRole="progressbar"
        accessibilityLabel={frame.progress ? t('guide.step', { step: frame.progress.at + 1, count: frame.progress.count }) : undefined}
        aria-valuemin={frame.progress ? 1 : undefined}
        aria-valuemax={frame.progress?.count}
        aria-valuenow={frame.progress ? frame.progress.at + 1 : undefined}
        testID={frame.progress ? 'step-progress' : undefined}
      >
        <Animated.View style={[styles.fill, { transform: [{ translateX: fill.interpolate({ inputRange: [0, 1], outputRange: [-width * sign, 0] }) }] }]}>
          <View style={styles.fillLight} />
        </Animated.View>
      </View>
      {frame.corner ? (
        <Pressable onPress={frame.corner.onPress} accessibilityRole="button" reachSize={{ width: 36, height: 36 }} testID={frame.corner.testID} style={styles.corner}>
          <Text style={styles.cornerText}>{frame.corner.label}</Text>
        </Pressable>
      ) : (
        <View style={styles.roundSpace} />
      )}
    </View>
  );
}

/** The round sign over the questions: the same sign throughout, its colour washing over and its glyph turning into the next. */
function Chip({ look, turn }: { look: Look; turn: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const [faces, setFaces] = useState<{ id: string; look: Look }[]>([{ id: turn, look }]);
  if (faces[faces.length - 1]!.id !== turn) setFaces([...faces.filter((f) => f.id !== turn), { id: turn, look }]);
  const [squeeze] = useState(() => new Animated.Value(reduce ? 1 : 0));
  const first = useRef(true);
  useEffect(() => {
    if (reduce) return;
    if (first.current) {
      first.current = false;
      run(squeeze, 1, 700, SPRING, 260).start();
      return;
    }
    squeeze.setValue(1);
    Animated.sequence([run(squeeze, 0.88, 170, Easing.out(Easing.quad)), run(squeeze, 1, 390, Easing.out(Easing.quad))]).start();
  }, [turn, reduce, squeeze]);
  // A face that has been washed over goes once the new one is in.
  useEffect(() => {
    if (faces.length < 2) return;
    const tidy = setTimeout(() => setFaces((f) => f.slice(-1)), 620);
    return () => clearTimeout(tidy);
  }, [faces]);
  const rotate = squeeze.interpolate({ inputRange: [0, 1], outputRange: ['-30deg', '0deg'], extrapolate: 'clamp' });
  return (
    <Animated.View style={[styles.chip, { transform: [{ scale: squeeze }, { rotate }] }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {faces.map((f, i) => (
        <ChipFace key={f.id} look={f.look} fresh={i > 0} leaving={i < faces.length - 1} />
      ))}
    </Animated.View>
  );
}

function ChipFace({ look, fresh, leaving }: { look: Look; fresh: boolean; leaving: boolean }): React.JSX.Element {
  const reduce = useReducedMotion();
  const [wash] = useState(() => new Animated.Value(fresh && !reduce ? 0 : 1));
  const [glyph] = useState(() => new Animated.Value(fresh && !reduce ? 0 : 1));
  useEffect(() => {
    if (!fresh || reduce) return;
    run(wash, 1, 360).start();
    run(glyph, 1, 560, SPRING, 80).start();
  }, [fresh, reduce, wash, glyph]);
  useEffect(() => {
    if (leaving && !reduce) run(glyph, 2, 240, Easing.in(Easing.quad)).start();
  }, [leaving, reduce, glyph]);
  if ('picture' in look) {
    // A picture is the whole face: it washes in like the colours, with no glyph to turn in over it.
    return (
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: wash }]} testID="sign-picture">
        <SvgXml xml={look.picture} width={CHIP} height={CHIP} />
      </Animated.View>
    );
  }
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: wash }]}>
      <LinearGradient colors={look.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Animated.View
        style={[
          styles.glyph,
          {
            opacity: glyph.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
            transform: [
              { rotate: glyph.interpolate({ inputRange: [0, 1, 2], outputRange: ['80deg', '0deg', '-80deg'] }) },
              { scale: glyph.interpolate({ inputRange: [0, 1, 2], outputRange: [0.4, 1, 0.4] }) },
            ],
          },
        ]}
      >
        <Icon name={look.icon} size={20} color="#FFFFFF" weight="bold" />
      </Animated.View>
    </Animated.View>
  );
}

/**
 * One question on the sheet: the question with the word it leans on in the serif, Hevalo's line beside his face, the
 * answer, why it was refused, and the links under it. Its parts come up into place one after another; leaving, they
 * rise away together.
 */
function Question({ frame, leaving, delay, onGone }: { frame: FlowFrame; leaving: boolean; delay: number; onGone: () => void }): React.JSX.Element {
  const reduce = useReducedMotion();
  const dir = useDirection();
  const [parts] = useState(() => [0, 1, 2, 3].map(() => new Animated.Value(reduce ? 1 : 0)));
  const [start] = useState(delay);
  useEffect(() => {
    if (!reduce) arrive(parts, { step: 45, delay: start }).start();
  }, [reduce, parts, start]);
  useEffect(() => {
    if (!leaving) return;
    if (reduce) {
      onGone();
      return;
    }
    rise(parts).start(() => onGone());
  }, [leaving, reduce, parts, onGone]);
  const { step } = frame;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={leaving ? 'none' : 'auto'} importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View style={partStyle(parts[0]!)}>
          <Emphasis text={step.question} style={styles.question} accessibilityRole="header" />
          {step.subtitle ? <Text style={styles.subtitle}>{step.subtitle}</Text> : null}
        </Animated.View>
        <Animated.View style={[styles.says, { flexDirection: dir.row }, partStyle(parts[1]!)]}>
          <Face />
          <Text style={[styles.saysText, dir.text]} accessibilityLiveRegion="polite" testID={leaving ? undefined : 'speech-bubble'}>
            {frame.says}
          </Text>
        </Animated.View>
        <Animated.View style={[styles.answer, partStyle(parts[2]!)]}>
          {frame.notice ? <View style={styles.notice}>{frame.notice}</View> : null}
          <Animated.View style={{ transform: [{ translateX: frame.shake }] }}>
            {step.render(frame.tools)}
            {frame.error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite" accessibilityRole="alert" testID="step-error">
                {frame.error}
              </Text>
            ) : null}
          </Animated.View>
        </Animated.View>
        {step.footer ? (
          <Animated.View style={[styles.footer, partStyle(parts[3]!)]}>
            {typeof step.footer === 'function' ? step.footer(frame.tools) : step.footer}
          </Animated.View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** Hevalo's face beside his line, painted on its round plate. */
function Face({ size = 22 }: { size?: number }): React.JSX.Element {
  const placed = placeOf('head:hevalo');
  const scope = scopeOf(useId());
  const [drawn] = useState(() => drawingOf('head:hevalo', `face${scope}`));
  const [l, t, w, h] = placed.box;
  return (
    <View style={[styles.face, { width: size, height: size, borderRadius: size / 2, backgroundColor: placed.plate }]}>
      {'svg' in drawn ? <SvgXml xml={drawn.svg} width={w * size} height={h * size} style={{ position: 'absolute', left: l * size, top: t * size }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hidden: { opacity: 0 },
  sheetShadow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    boxShadow: '0 -1px 0 rgba(255,255,255,0.1), 0 -20px 60px rgba(0,0,0,0.35)',
  },
  sheet: { flex: 1, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden' },
  grab: { width: 38, height: 5, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.22)', marginTop: 8, alignSelf: 'center' },
  bar: { alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingTop: 10, height: 58 },
  round: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.08)',
    boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundSpace: { width: 36, height: 36 },
  // The lesson's own bar: a chunky pill, the accent on the slate of what is still to come, one soft light along its top.
  track: { flex: 1, height: 16, borderRadius: radii.pill, backgroundColor: '#2E3C43', overflow: 'hidden' },
  fill: { width: '100%', height: '100%', borderRadius: radii.pill, backgroundColor: '#32D46B' },
  fillLight: { position: 'absolute', top: 4, left: 8, right: 8, height: 4, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.28)' },
  corner: { minWidth: 36, minHeight: 36, alignItems: 'flex-end', justifyContent: 'center' },
  cornerText: { fontSize: 14, fontWeight: '500', color: 'rgba(255,255,255,0.6)' },
  chip: {
    width: CHIP,
    height: CHIP,
    borderRadius: radii.pill,
    overflow: 'hidden',
    alignSelf: 'center',
    marginTop: 11,
    boxShadow: '0 6px 20px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.35)',
  },
  glyph: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, marginTop: 14 },
  body: { paddingHorizontal: 24, paddingBottom: 24 },
  question: { fontSize: 25, lineHeight: 28, fontWeight: '600', letterSpacing: -0.5, color: '#FFFFFF', textAlign: 'center' },
  subtitle: { marginTop: 8, fontSize: 13.5, lineHeight: 19, color: 'rgba(255,255,255,0.6)', textAlign: 'center' },
  // Room for two lines from the start, so an answer longer than the question's own line does not move the choices.
  says: { gap: 8, alignItems: 'flex-start', justifyContent: 'center', marginTop: 12, alignSelf: 'center', maxWidth: 310, minHeight: 39 },
  saysText: { flexShrink: 1, fontSize: 13.5, lineHeight: 19.5, color: 'rgba(255,255,255,0.66)' },
  face: { overflow: 'hidden', marginTop: -1 },
  answer: { marginTop: 22 },
  notice: { marginBottom: 14 },
  error: { marginTop: 12, fontSize: 13.5, lineHeight: 19, color: '#ffb4a8', textAlign: 'center' },
  footer: { marginTop: 18, alignItems: 'center' },
  cta: { paddingHorizontal: 24, paddingTop: 12 },
});
