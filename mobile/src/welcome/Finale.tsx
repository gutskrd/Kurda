import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { offersJump, treeSvg, type RoadPlan } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { isGoogleConfigured } from '../auth/google';
import { useLastWayIn, type WayIn } from '../auth/lastWayIn';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { AgreeLine } from '../legal/links';
import { useDirection } from '../reports/direction';
import { Tagged, useSocialSignIn } from '../screens/auth/SocialSignIn';
import { GoogleMark } from '../theme/BrandMark';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { radii } from '../theme/tokens';
import { RING_PICTURES } from './art';
import { Bubble } from './Bubble';
import { Emphasis } from './Emphasis';
import { hover } from './hive';
import { OUT, SOFT, SPRING, arrive, partStyle, run } from './motion';
import { Pill } from './Pill';
import { SKY_GREEN } from './SkyParts';
import { guideBee, useWorld } from './world';

/** The oak's stages, from the cracked seed to grown, each drawn once and kept. */
const STAGES = [0, 1, 2, 3, 4, 5, 6] as const;
const drawn = new Map<string, string>();
function oak(key: string, make: () => string): string {
  const kept = drawn.get(key);
  if (kept) return kept;
  const svg = make();
  drawn.set(key, svg);
  return svg;
}
const stageSvg = (s: (typeof STAGES)[number]): string => oak(`s${s}`, () => treeSvg({ species: 'beru', stage: s, size: 340, season: 'summer', idPrefix: `fo${s}` }));
const seedPart = (part: 'ground' | 'front'): string => oak(part, () => treeSvg({ species: 'beru', stage: 0, size: 340, season: 'summer', part, idPrefix: `fo${part}` }));
// The acorn before it cracks: the seed drawn thirsty is the shut one.
const acornSvg = (): string => oak('shut', () => treeSvg({ species: 'beru', stage: 0, size: 340, season: 'summer', part: 'plant', health: 'thirsty', idPrefix: 'foshut' }));

/** Where the seed lies in the oak's drawing, as parts of its box. */
const SEED = { x: 99.54 / 200, y: 161.17 / 200 } as const;
/** How far the acorn hangs under the bee, and how it hangs when still, in degrees. */
const HANG = 40;
const UPRIGHT = 70;

/** A tween on the screen's frames, for what follows the bee rather than a fixed curve. */
function tween(ms: number, step: (u: number) => void, alive: { current: boolean }): Promise<void> {
  return new Promise((done) => {
    const t0 = Date.now();
    const frame = (): void => {
      if (!alive.current) return done();
      const u = Math.min(1, (Date.now() - t0) / ms);
      step(u);
      if (u < 1) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
}

/**
 * The welcome's end, a page of its own over the sky, in place of the sign-in choice: the pictures of the app's world
 * gather in a slow ring, the guide bee carries an acorn in on a thread and lets it drop into the ground, and the oak
 * grows stage by stage while the bee circles it; then the ways on arrive. With a path just built, the first lesson
 * leads and an account can be made now or after it (lesson/components/SaveProgressOffer.tsx); without one, the ways to
 * an account lead and trying first is a small link. Apple, Google and email stand together at the same size, as the
 * stores ask; the way used last on this phone wears a small tag. A light tap as the acorn lands, and one celebration
 * when the oak stands grown; seen once, the oak is simply there when the page comes back.
 */
export function Finale({
  road,
  onEmail,
  onSignIn,
  onGuest,
  onFirstLesson,
  starting = false,
  startError = null,
  onChildCode,
  beforeProvider,
  onBack,
}: {
  road: RoadPlan | null;
  onEmail: () => void;
  onSignIn: () => void;
  onGuest: () => void;
  onFirstLesson?: () => void;
  starting?: boolean;
  startError?: string | null;
  onChildCode: () => void;
  beforeProvider: () => void;
  onBack?: (() => void) | null;
}): React.JSX.Element {
  const world = useWorld();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const alive = useMotionAlive();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { appleAvailable, onApple, onGoogle } = useSocialSignIn();
  const last = useLastWayIn();
  const tagFor = (way: WayIn): string | null => (last === way ? t('welcome.lastUsed') : null);
  const lesson = road && onFirstLesson ? { level: road.level, start: onFirstLesson } : null;
  const grown = world.grown.current || reduce;

  // The oak stands between the words at the top and the ways on at the foot, as large as the room between allows.
  const [room, setRoom] = useState<{ top: number; bottom: number } | null>(null);
  const headBottom = useRef<number | null>(null);
  const actionsTop = useRef<number | null>(null);
  const measured = (): void => {
    if (headBottom.current !== null && actionsTop.current !== null) setRoom({ top: headBottom.current, bottom: actionsTop.current });
  };
  const span = room ? room.bottom - room.top : H * 0.4;
  const S = Math.max(120, Math.min(200, span * 0.62));
  const cy = room ? (room.top + room.bottom) / 2 + S * 0.2 : H * 0.45;
  const ringR = Math.max(96, Math.min(150, W / 2 - 34, span / 2 + 6));
  const box = { left: W / 2 - S / 2, top: cy - S * 0.75 };
  const seed = { x: box.left + SEED.x * S, y: box.top + SEED.y * S };

  const [v] = useState(() => ({
    head: [new Animated.Value(0), new Animated.Value(0)],
    actions: [0, 1, 2, 3, 4, 5].map(() => new Animated.Value(0)),
    ground: new Animated.Value(0),
    front: new Animated.Value(0),
    glow: new Animated.Value(0),
    stages: STAGES.map(() => new Animated.Value(0)),
    ring: RING_PICTURES.map(() => new Animated.Value(0)),
    spin: new Animated.Value(0),
    acorn: { x: new Animated.Value(0), y: new Animated.Value(0), r: new Animated.Value(0), on: new Animated.Value(0) },
    thread: { x: new Animated.Value(0), y: new Animated.Value(0), r: new Animated.Value(0), len: new Animated.Value(HANG), on: new Animated.Value(0) },
    crumbs: [0, 1, 2, 3, 4, 5].map(() => new Animated.Value(0)),
  }));

  // The ring turns slowly for as long as the page is in front, each picture turning back so it stays upright.
  useEffect(() => {
    if (!alive) return;
    const turn = Animated.loop(Animated.timing(v.spin, { toValue: 1, duration: 44000, easing: Easing.linear, useNativeDriver: true }));
    turn.start();
    return () => turn.stop();
  }, [alive, v]);

  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  const play = useEffectEvent(async () => {
    const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
    const circle = (): void => {
      const guide = guideBee(world, { x: -60, y: box.top }, 32);
      world.hive.sizeTo(guide, 32, 500);
      void world.hive.flyTo(guide, hover(W / 2, cy - 40, Math.min(96, ringR * 0.64), 40, 0.95, 0.6), 1100, 40);
      setTimeout(() => live.current && void world.hive.flyTo(guide, hover(W / 2, cy - 102, Math.min(128, ringR * 0.85), 56, 0.8, 2), 1400, 30), 1300);
    };
    if (grown) {
      [...v.head, ...v.actions, v.ground, v.glow, v.stages[6]!, ...v.ring].forEach((x) => x.setValue(1));
      if (!reduce) circle();
      return;
    }
    await wait(260);
    if (!live.current) return;
    arrive(v.head, { step: 90, ms: 700 }).start();
    v.ring.forEach((x, i) => run(x, 1, 1100, SPRING, 1500 + i * 55).start());
    run(v.ground, 1, 900, SOFT, 200).start();

    // The guide comes in from the side with the acorn hanging from it on a thread, swinging as it flies.
    const guide = guideBee(world, { x: -60, y: box.top - 20 }, 32);
    world.hive.place(guide, -60, box.top - 20, 32);
    let held = { x: seed.x, y: seed.y - 140, r: UPRIGHT };
    const carry = (now: number): void => {
      const sw = Math.max(-0.55, Math.min(0.55, -guide.vx / 700)) + 0.07 * Math.sin(now * 3.1);
      const x = guide.x + Math.sin(sw) * HANG;
      const y = guide.y + 6 + Math.cos(sw) * HANG;
      held = { x, y, r: UPRIGHT - sw * 57.3 };
      v.acorn.x.setValue(x - seed.x);
      v.acorn.y.setValue(y - seed.y);
      v.acorn.r.setValue(held.r);
      v.thread.x.setValue(guide.x + 1);
      v.thread.y.setValue(guide.y + 7);
      v.thread.r.setValue(-sw * 57.3);
    };
    const unwatch = world.hive.watch(carry);
    v.acorn.on.setValue(1);
    v.thread.on.setValue(1);
    await world.hive.flyTo(guide, hover(seed.x + 2, seed.y - HANG - 34, 7, 4, 1.9), 1700, 60);
    await wait(450);
    if (!live.current) return unwatch();

    // Let go: the acorn drops into the hollow, settles over on its side, and a few crumbs fly.
    unwatch();
    v.thread.on.setValue(0);
    const from = { ...held };
    void world.hive.flyTo(guide, hover(seed.x + 70, seed.y - 150, 22, 10, 1.4), 900, -50);
    await tween(
      430,
      (u) => {
        v.acorn.x.setValue((from.x - seed.x) * (1 - u));
        v.acorn.y.setValue((from.y - seed.y) * (1 - u * u));
        v.acorn.r.setValue(from.r * (1 - u) ** 3);
      },
      live,
    );
    haptic('tap');
    void tween(
      300,
      (u) => {
        v.acorn.y.setValue(-5 * Math.sin(Math.PI * u));
        v.acorn.r.setValue(4 * Math.sin(Math.PI * u));
      },
      live,
    );
    v.crumbs.forEach((c) => run(c, 1, 620, Easing.linear).start());
    await wait(240);

    // The earth comes up over it, then the seed cracks and the glow warms round it.
    run(v.front, 1, 420, SPRING).start();
    run(v.glow, 1, 2600, OUT, 100).start();
    await wait(360);
    await new Promise<void>((done) => run(v.stages[0]!, 1, 260).start(() => done()));
    [v.ground, v.front, v.acorn.on].forEach((x) => x.setValue(0));
    circle();

    // Each stage grows out of the one before, overlapping, so the oak seems to grow rather than change.
    for (let s = 1; s < STAGES.length; s++) {
      if (!live.current) return;
      run(v.stages[s - 1]!, 2, 560, Easing.inOut(Easing.quad), 120).start();
      run(v.stages[s]!, 1, 700, Easing.bezier(0.25, 0.8, 0.3, 1)).start();
      await wait(s < 3 ? 380 : 320);
    }
    await wait(300);
    if (!live.current) return;
    world.grown.current = true;
    haptic('celebrate');
    arrive(v.actions, { step: 70, ms: 620 }).start();
  });
  const started = useRef(false);
  useEffect(() => {
    if (!room || started.current) return;
    started.current = true;
    void play();
  }, [room]);

  const onHead = (e: LayoutChangeEvent): void => {
    headBottom.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
    measured();
  };
  const onActions = (e: LayoutChangeEvent): void => {
    actionsTop.current = e.nativeEvent.layout.y;
    measured();
  };

  const turn = v.spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const unturn = v.spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });
  const tree = (svg: string): React.JSX.Element => <SvgXml xml={svg} width={S} height={S} />;
  const link = (label: string, onPress: () => void, main: boolean, testID: string): React.JSX.Element => (
    <Pressable onPress={onPress} accessibilityRole="button" reachSize={{ height: 22 }} testID={testID}>
      <Text style={[styles.link, main && styles.linkMain]}>{label}</Text>
    </Pressable>
  );
  let part = 0;
  const next = (): Animated.Value => v.actions[Math.min(part++, v.actions.length - 1)]!;
  return (
    <View style={StyleSheet.absoluteFill} testID="welcome-end">
      {onBack ? (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('common.back')} style={[styles.back, { top: insets.top + 10 }, dir.rtl ? { right: 18 } : { left: 18 }]} testID="step-back">
          <Icon name="chevron-left" size={16} color="rgba(255,255,255,0.85)" weight="bold" style={dir.flip ?? undefined} />
        </Pressable>
      ) : null}

      <View style={[styles.head, { top: insets.top + 44 }]} onLayout={onHead} pointerEvents="none">
        <Animated.View style={partStyle(v.head[0]!, 18, -30)}>
          <Emphasis text={t('welcome.end.title')} style={styles.title} accessibilityRole="header" />
        </Animated.View>
        <Animated.View style={partStyle(v.head[1]!, 18, -30)}>
          <Text style={styles.lead}>{lesson ? t('welcome.end.lead') : t('welcome.title')}</Text>
        </Animated.View>
      </View>

      {/* The oak's world: the glow, the ring of pictures, the ground and the tree, all pictures only. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.glow, { left: W / 2 - 150, top: cy - 170, opacity: v.glow, transform: [{ scale: v.glow.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
          <Svg width={300} height={300}>
            <Defs>
              <RadialGradient id="finaleGlow" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor="#ffe2a0" stopOpacity={0.5} />
                <Stop offset="0.4" stopColor="#ffbe6e" stopOpacity={0.18} />
                <Stop offset="0.7" stopColor="#ffbe6e" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={150} cy={150} rx={150} ry={150} fill="url(#finaleGlow)" />
          </Svg>
        </Animated.View>
        <Animated.View style={[styles.ring, { left: W / 2, top: cy, transform: [{ rotate: turn }] }]}>
          {RING_PICTURES.map((picture, i) => {
            const a = (i / RING_PICTURES.length) * Math.PI * 2 - Math.PI / 2;
            const s = i % 3 === 0 ? 52 : 42;
            const x = Math.cos(a) * ringR;
            const y = Math.sin(a) * ringR * 0.92;
            const k = v.ring[i]!;
            return (
              <Animated.View
                key={picture}
                style={[
                  styles.ringOne,
                  {
                    left: x - s / 2,
                    top: y - s / 2,
                    opacity: k.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                    transform: [
                      { translateX: k.interpolate({ inputRange: [0, 1], outputRange: [-x, 0] }) },
                      { translateY: k.interpolate({ inputRange: [0, 1], outputRange: [-y, 0] }) },
                      { scale: k.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) },
                      { rotate: unturn },
                    ],
                  },
                ]}
              >
                <Bubble picture={picture} size={s} />
              </Animated.View>
            );
          })}
        </Animated.View>
        <View style={[styles.tree, { left: box.left, top: box.top, width: S, height: S }]}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { opacity: v.ground, transformOrigin: '50% 84%', transform: [{ scale: v.ground.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] },
            ]}
          >
            {tree(seedPart('ground'))}
          </Animated.View>
          {STAGES.map((s, i) => (
            <Animated.View
              key={s}
              style={[
                StyleSheet.absoluteFill,
                {
                  transformOrigin: '50% 84%',
                  opacity: v.stages[i]!.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
                  transform: [{ scale: v.stages[i]!.interpolate({ inputRange: [0, 0.7, 1, 2], outputRange: [0.9, 1.025, 1, 1] }) }],
                },
              ]}
            >
              {tree(stageSvg(s))}
            </Animated.View>
          ))}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: v.acorn.on,
                transformOrigin: `${SEED.x * 100}% ${SEED.y * 100}%`,
                transform: [{ translateX: v.acorn.x }, { translateY: v.acorn.y }, { rotate: v.acorn.r.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] }) }],
              },
            ]}
          >
            {tree(acornSvg())}
          </Animated.View>
          {v.crumbs.map((c, k) => {
            const dx = (k - 2.5) * 9 + (k % 2 ? 3 : -3);
            const up = 10 + (k % 3) * 5;
            return (
              <Animated.View
                key={k}
                style={[
                  styles.crumb,
                  {
                    left: SEED.x * S + (k - 2.5) * 3,
                    top: (164 / 200) * S,
                    opacity: c.interpolate({ inputRange: [0, 0.01, 0.45, 1], outputRange: [0, 1, 1, 0] }),
                    transform: [
                      { translateX: c.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, dx * 0.6, dx] }) },
                      { translateY: c.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, -up, 4] }) },
                    ],
                  },
                ]}
              />
            );
          })}
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { opacity: v.front, transformOrigin: `${SEED.x * 100}% 84%`, transform: [{ scaleY: v.front.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }] },
            ]}
          >
            {tree(seedPart('front'))}
          </Animated.View>
        </View>
        {/* The thread the acorn hangs from, under the bee. */}
        <Animated.View
          style={[
            styles.thread,
            {
              opacity: v.thread.on,
              transformOrigin: 'top',
              transform: [{ translateX: v.thread.x }, { translateY: v.thread.y }, { rotate: v.thread.r.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] }) }],
            },
          ]}
        />
      </View>

      <View style={[styles.actions, { bottom: Math.max(insets.bottom, 20) }]} onLayout={onActions} pointerEvents="box-none">
        {lesson ? (
          <Animated.View style={partStyle(next(), 20, -30)}>
            <Pill
              // Someone who knows some Kurdish starts on the path, offered the test to skip ahead, rather than lesson one.
              label={offersJump(lesson.level) ? t('guide.guest.start') : t('welcome.firstLesson')}
              onPress={lesson.start}
              busy={starting}
              testID="welcome-first-lesson"
            />
            {startError ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {startError}
              </Text>
            ) : null}
          </Animated.View>
        ) : null}
        {appleAvailable ? (
          <Animated.View style={partStyle(next(), 20, -30)}>
            <Tagged tag={tagFor('apple')} colors={TAG}>
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                // White on the dark of the sky, as Apple asks of its button on a dark page.
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={METHOD / 2}
                style={styles.apple}
                onPress={() => {
                  haptic('tap');
                  beforeProvider();
                  void onApple();
                }}
              />
            </Tagged>
          </Animated.View>
        ) : null}
        {/* Only in builds with Google client ids: a button that leads nowhere reads as an unfinished app. */}
        {isGoogleConfigured ? (
          <Animated.View style={partStyle(next(), 20, -30)}>
            <Tagged tag={tagFor('google')} colors={TAG}>
              <Pill
                label={t('welcome.google')}
                tone="dark"
                felt
                height={METHOD}
                mark={<GoogleMark size={18} />}
                onPress={() => {
                  beforeProvider();
                  void onGoogle();
                }}
              />
            </Tagged>
          </Animated.View>
        ) : null}
        <Animated.View style={partStyle(next(), 20, -30)}>
          <Tagged tag={tagFor('email')} colors={TAG}>
            <Pill label={t('welcome.email')} tone="glass" felt height={METHOD} onPress={onEmail} testID="welcome-email" />
          </Tagged>
        </Animated.View>
        <Animated.View style={[styles.links, partStyle(next(), 20, -30)]}>
          <View style={[styles.linkRow, { flexDirection: dir.row }]}>{link(t('welcome.haveAccount'), onSignIn, true, 'welcome-sign-in')}</View>
          <View style={[styles.linkRow, { flexDirection: dir.row }]}>
            {/* Small beside the ways in: for someone not ready to choose, and a child's own phone. */}
            {lesson ? null : link(t('welcome.tryFirst'), onGuest, false, 'welcome-guest')}
            {link(t('child.code.entry'), onChildCode, false, 'welcome-child-code')}
          </View>
        </Animated.View>
        <Animated.View style={partStyle(next(), 20, -30)}>
          {/* Terms and privacy: guest sessions, Apple and Google make accounts too. */}
          <AgreeLine style={styles.agree} linkStyle={styles.agreeLink} />
          {__DEV__ ? <ApiCheck /> : null}
        </Animated.View>
      </View>
    </View>
  );
}

/** The sign-in methods are a little lower than the way on, all three alike. */
const METHOD = 46;
const TAG = { back: SKY_GREEN, ink: '#0A2A17' };

/** Development only: which API this build talks to and whether it answers, so a silent sign-in has an obvious cause. */
function ApiCheck(): React.JSX.Element {
  const { baseUrl } = useAuth();
  const [conn, setConn] = useState<'checking' | 'ok' | 'fail'>('checking');
  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    fetch(`${baseUrl}/health`, { signal: ctrl.signal })
      .then((r) => active && setConn(r.ok ? 'ok' : 'fail'))
      .catch(() => active && setConn('fail'))
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [baseUrl]);
  return (
    <Text style={styles.diag} numberOfLines={1}>
      API: {baseUrl.replace(/^https?:\/\//, '')} · {conn === 'checking' ? 'checking…' : conn === 'ok' ? 'reachable ✓' : 'unreachable ✗'}
    </Text>
  );
}

const styles = StyleSheet.create({
  back: {
    position: 'absolute',
    zIndex: 2,
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.08)',
    boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  head: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  title: { fontSize: 30, lineHeight: 33, fontWeight: '600', letterSpacing: -0.6, color: '#FFFFFF', textAlign: 'center' },
  lead: { marginTop: 10, maxWidth: 300, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.72)', textAlign: 'center' },
  glow: { position: 'absolute', width: 300, height: 300 },
  ring: { position: 'absolute', width: 0, height: 0 },
  ringOne: { position: 'absolute' },
  tree: { position: 'absolute' },
  crumb: { position: 'absolute', width: 4, height: 3, borderRadius: radii.pill, backgroundColor: '#7a5131' },
  thread: { position: 'absolute', left: 0, top: 0, width: 0.9, height: HANG - 9, backgroundColor: 'rgba(52,30,18,0.85)' },
  actions: { position: 'absolute', left: 24, right: 24, gap: 10 },
  apple: { height: METHOD, width: '100%' },
  error: { marginTop: 8, fontSize: 13.5, lineHeight: 19, color: '#ffb4a8', textAlign: 'center' },
  links: { gap: 4, marginTop: 2 },
  linkRow: { justifyContent: 'center', flexWrap: 'wrap', columnGap: 18, rowGap: 4 },
  link: { fontSize: 13, lineHeight: 22, fontWeight: '500', color: 'rgba(255,255,255,0.8)', textAlign: 'center' },
  linkMain: { fontWeight: '600', color: '#FFFFFF' },
  agree: { fontSize: 11.5, lineHeight: 16, color: 'rgba(255,255,255,0.5)', textAlign: 'center', paddingHorizontal: 12 },
  agreeLink: { color: 'rgba(255,255,255,0.8)' },
  diag: { marginTop: 6, fontSize: 11, color: 'rgba(255,255,255,0.4)', textAlign: 'center' },
});
