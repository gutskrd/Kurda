import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GARDEN_FIRST_PATCH, GARDEN_FIRST_WELL, GARDEN_MIDDLE, GUEST_IDLE_DAYS, gardenCamera, offersJump, squareMiddle, stageOf, treeSvg, type RoadPlan } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { GardenScene, type SceneThing } from '../garden/GardenScene';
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
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { usePageSize } from '../theme/pageWidth';
import { radii } from '../theme/tokens';
import { RING_PICTURES } from './art';
import { Bubble } from './Bubble';
import { Emphasis } from './Emphasis';
import { GlassSkin } from './Glass';
import { seedOf } from './glassShader';
import { hover } from './hive';
import { OUT, SOFT, SPRING, arrive, partStyle, run } from './motion';
import { Pill } from './Pill';
import { SKY_GREEN } from './SkyParts';
import { guideBee, useWorld } from './world';
import { shareOrigin } from '../theme/turnPoint';

// The acorn before it cracks: the seed drawn thirsty is the shut one, drawn once and kept.
let acorn: string | null = null;
const acornSvg = (): string => (acorn ??= treeSvg({ species: 'beru', stage: 0, size: 340, season: 'summer', part: 'plant', health: 'thirsty', idPrefix: 'foshut' }));

/** Where the seed lies in the acorn's drawing, as parts of its box. */
const SEED = { x: 99.54 / 200, y: 161.17 / 200 } as const;

/** The garden every learner starts with (`newGarden`), as it stands once the oak has grown. */
const OAK: SceneThing = { id: 'oak', kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, stage: 2, ready: false, level: 1 };
const PATCH: SceneThing = { id: 'patch', kind: GARDEN_FIRST_PATCH.kind, u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v, stage: stageOf(GARDEN_FIRST_PATCH), ready: false, level: 1 };
const WELL: SceneThing = { id: 'well', kind: 'well', ...GARDEN_FIRST_WELL, stage: 0, ready: false, level: 1 };
const GROWN: readonly SceneThing[] = [OAK, PATCH, WELL];
const NONE: ReadonlySet<string> = new Set();
/** What is planted comes up out of the ground; the well is set down. */
const PLANTED: ReadonlySet<string> = new Set([OAK.id!, PATCH.id!]);
/** How much of the painting the bubble shows across, in its units, and how far down the bubble the oak's square sits. */
const ACROSS = 140;
const LAND = 0.6;
/** The largest of the ring's pictures, and how much lower than wide the ring lies. */
const RING_PICTURE = 52;
const RING_FLAT = 0.92;
/** Less room than this between the words and the ways on, with the largest letters on a small phone, and the page goes without its picture. */
const LEAST_SPAN = 160;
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
 * gather in a slow ring round a glass bubble that holds the learner's first garden on its hill; the guide bee carries an
 * acorn in on a thread and lets it drop onto the middle square, the oak comes up and grows while the bee circles, the
 * tomato patch comes up beside it and the well is set down; then the ways on arrive. With a path just built, the first lesson
 * leads and an account can be made now or after it (lesson/components/SaveProgressOffer.tsx); without one, the ways to
 * an account lead and trying first is a small link. Apple, Google and email stand together at the same size, as the
 * stores ask; the way used last on this phone wears a small tag. A light tap as the acorn lands, and one celebration
 * when the oak stands grown; seen once, the oak is simply there when the page comes back.
 */
export function Finale({
  road,
  ended = null,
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
  /** The server ended the session of whoever was here: the page says so, and is theirs to use at once. */
  ended?: 'account' | 'guest' | null;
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
  const { width: W, height: H } = usePageSize();
  const { appleAvailable, onApple, onGoogle } = useSocialSignIn();
  const last = useLastWayIn();
  const tagFor = (way: WayIn): string | null => (last === way ? t('welcome.lastUsed') : null);
  const gone =
    ended === 'account' ? t('error.sessionExpired') : ended === 'guest' ? `${t('settings.delete.guestDone')} ${t('guest.idle', { days: GUEST_IDLE_DAYS })}` : null;
  const lesson = road && onFirstLesson ? { level: road.level, start: onFirstLesson } : null;
  const grown = world.grown.current || reduce || ended !== null;

  // The garden stands between the words at the top and the ways on at the foot, as large as the room between allows.
  const [room, setRoom] = useState<{ top: number; bottom: number } | null>(null);
  const headBottom = useRef<number | null>(null);
  const actionsTop = useRef<number | null>(null);
  const measured = (): void => {
    if (headBottom.current !== null && actionsTop.current !== null) setRoom({ top: headBottom.current, bottom: actionsTop.current });
  };
  const span = room ? room.bottom - room.top : H * 0.4;
  const crowded = room !== null && span < LEAST_SPAN;
  const cy = room ? (room.top + room.bottom) / 2 : H * 0.45;
  // On a short phone the ring draws in, so its pictures keep off the words over it and the button under it.
  const ringR = Math.max(76, Math.min(150, W / 2 - 34, (span / 2 - RING_PICTURE / 2 - 8) / RING_FLAT));
  // The bubble fills the ring inside its pictures; the painting in it is placed so the oak's square sits at `LAND`.
  const D = Math.round(Math.max(92, Math.min(2 * (ringR - 30), span * 0.8, 230)));
  const bubble = { left: W / 2 - D / 2, top: cy - D / 2 };
  const view = gardenCamera(1);
  const k = D / ACROSS;
  const [mx, my] = squareMiddle(GARDEN_MIDDLE, GARDEN_MIDDLE);
  const scene = { left: D / 2 - (mx - view.left) * k, top: D * LAND - (my - view.top) * k, width: view.width * k };
  const seed = { x: W / 2, y: bubble.top + D * LAND };
  const A = Math.round(Math.max(110, Math.min(160, D * 0.7)));
  const box = { left: seed.x - SEED.x * A, top: seed.y - SEED.y * A };
  const [things, setThings] = useState<readonly SceneThing[]>(() => (grown ? GROWN : []));
  const [grew, setGrew] = useState<ReadonlySet<string>>(NONE);

  const [v] = useState(() => ({
    head: [new Animated.Value(0), new Animated.Value(0)],
    actions: [0, 1, 2, 3, 4, 5].map(() => new Animated.Value(0)),
    bubble: new Animated.Value(0),
    glow: new Animated.Value(0),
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
    // The guide circles over the bubble's crown, clear of the garden in it.
    const circle = (): void => {
      const guide = guideBee(world, { x: -60, y: bubble.top }, 32);
      world.hive.sizeTo(guide, 32, 500);
      void world.hive.flyTo(guide, hover(W / 2, bubble.top + 8, D * 0.4, 16, 0.95, 0.6), 1100, 40);
      setTimeout(() => live.current && void world.hive.flyTo(guide, hover(W / 2, bubble.top - 10, Math.min(128, ringR * 0.85), 26, 0.8, 2), 1400, 30), 1300);
    };
    if (grown || crowded) {
      [...v.head, ...v.actions, v.bubble, v.glow, ...v.ring].forEach((x) => x.setValue(1));
      if (!reduce && !crowded) circle();
      return;
    }
    await wait(260);
    if (!live.current) return;
    arrive(v.head, { step: 90, ms: 700 }).start();
    v.ring.forEach((x, i) => run(x, 1, 1100, SPRING, 1500 + i * 55).start());
    run(v.bubble, 1, 900, SOFT, 200).start();

    // The guide comes in from the side with the acorn hanging from it on a thread, swinging as it flies.
    const guide = guideBee(world, { x: -60, y: bubble.top - 20 }, 32);
    world.hive.place(guide, -60, bubble.top - 20, 32);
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

    // Let go: the acorn drops onto the oak's square, settles over on its side, and a few crumbs fly.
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
    // The ways on come now, while the garden grows, so nobody waits for the end of it.
    arrive(v.actions, { step: 70, ms: 620 }).start();
    await wait(320);
    if (!live.current) return;

    // The acorn sinks away as the oak comes up out of the ground where it lay, and the glow warms round the bubble.
    run(v.acorn.on, 0, 260).start();
    setThings([{ ...OAK, stage: 0 }]);
    run(v.glow, 1, 2600, OUT, 100).start();
    circle();
    await wait(900);

    // It grows twice, springing up each time, then its patch comes up beside it and the well is set down.
    for (const stage of [1, 2] as const) {
      if (!live.current) return;
      setThings([{ ...OAK, stage }]);
      setGrew(PLANTED);
      haptic('select');
      await wait(700);
      setGrew(NONE);
    }
    if (!live.current) return;
    setThings([OAK, PATCH]);
    await wait(520);
    if (!live.current) return;
    setThings(GROWN);
    await wait(900);
    if (!live.current) return;
    world.grown.current = true;
    haptic('celebrate');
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
  const swell = { opacity: v.bubble, transform: [{ scale: v.bubble.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] };
  const round = { left: bubble.left, top: bubble.top, width: D, height: D, borderRadius: D / 2 };
  const link = (label: string, onPress: () => void, main: boolean, testID: string): React.JSX.Element => (
    <Pressable onPress={onPress} accessibilityRole="button" reachSize={{ height: 22 }} style={styles.linkPress} testID={testID}>
      <Text style={[styles.link, main && styles.linkMain]}>{label}</Text>
    </Pressable>
  );
  let part = 0;
  const next = (): Animated.Value => v.actions[Math.min(part++, v.actions.length - 1)]!;
  return (
    <View style={StyleSheet.absoluteFill} testID="welcome-end">
      {/* The garden's world: the glow, the ring of pictures, the bubble with the garden in it and the acorn, all pictures only. */}
      {crowded ? null : (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[styles.glow, { left: W / 2 - 150, top: cy - 150, opacity: v.glow, transform: [{ scale: v.glow.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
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
              const s = i % 3 === 0 ? RING_PICTURE : 42;
              const x = Math.cos(a) * ringR;
              const y = Math.sin(a) * ringR * RING_FLAT;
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
          {/* The garden on its hill, seen through a bubble: the painting clipped round, its things coming as they grow. */}
          <Animated.View style={[styles.bubble, round, swell]}>
            <View style={[styles.inside, { borderRadius: D / 2 }]}>
              <View style={[styles.scene, { left: scene.left, top: scene.top }]}>
                <GardenScene level={1} things={things} width={scene.width} label={t('garden.scene')} grew={grew} sprout={PLANTED} />
              </View>
            </View>
          </Animated.View>
          <View style={[styles.acorn, { left: box.left, top: box.top, width: A, height: A }]}>
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                {
                  opacity: v.acorn.on,
                  transformOrigin: shareOrigin(SEED.x, SEED.y),
                  transform: [{ translateX: v.acorn.x }, { translateY: v.acorn.y }, { rotate: v.acorn.r.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] }) }],
                },
              ]}
            >
              <SvgXml xml={acornSvg()} width={A} height={A} />
            </Animated.View>
            {v.crumbs.map((c, n) => {
              const dx = (n - 2.5) * 9 + (n % 2 ? 3 : -3);
              const up = 10 + (n % 3) * 5;
              return (
                <Animated.View
                  key={n}
                  style={[
                    styles.crumb,
                    {
                      left: SEED.x * A + (n - 2.5) * 3,
                      top: (164 / 200) * A,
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
          </View>
          {/* The bubble's skin over the garden and over the acorn as it falls in. */}
          <Animated.View style={[styles.skin, round, swell]}>
            <GlassSkin size={D} seed={seedOf('garden')} />
          </Animated.View>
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
      )}

      {/* The words and the ways on, which scroll where the largest letters need more than the page. */}
      <ScrollView
        style={StyleSheet.absoluteFill}
        contentContainerStyle={[styles.page, { paddingTop: insets.top + 44, paddingBottom: Math.max(insets.bottom, 20) }]}
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
      >
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('common.back')} style={[styles.back, { top: insets.top + 10 }, dir.rtl ? { right: 18 } : { left: 18 }]} testID="step-back">
            <Icon name="chevron-left" size={16} color="rgba(255,255,255,0.85)" weight="bold" style={dir.flip ?? undefined} grows />
          </Pressable>
        ) : null}

        <View style={styles.head} onLayout={onHead} pointerEvents="none">
          <Animated.View style={partStyle(v.head[0]!, 18, -30)}>
            <Emphasis text={t('welcome.end.title')} style={styles.title} accessibilityRole="header" />
          </Animated.View>
          <Animated.View style={partStyle(v.head[1]!, 18, -30)}>
            <Text style={styles.lead}>{gone ?? (lesson ? t('welcome.end.lead') : t('welcome.title'))}</Text>
          </Animated.View>
        </View>

        <View style={styles.actions} onLayout={onActions}>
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
      </ScrollView>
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
  page: { flexGrow: 1, justifyContent: 'space-between', gap: 24, paddingHorizontal: 24 },
  head: { alignItems: 'center' },
  title: { fontSize: 30, lineHeight: 33, fontWeight: '600', letterSpacing: -0.6, color: '#FFFFFF', textAlign: 'center' },
  lead: { marginTop: 10, maxWidth: 320, fontSize: 14, lineHeight: 20, fontWeight: '500', color: '#FFFFFF', textAlign: 'center', textShadowColor: 'rgba(84,22,4,0.6)', textShadowRadius: 8 },
  glow: { position: 'absolute', width: 300, height: 300 },
  ring: { position: 'absolute', width: 0, height: 0 },
  ringOne: { position: 'absolute' },
  bubble: { position: 'absolute', boxShadow: '0 12px 26px rgba(20,0,0,0.28)' },
  inside: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden' },
  scene: { position: 'absolute' },
  acorn: { position: 'absolute' },
  skin: { position: 'absolute' },
  crumb: { position: 'absolute', width: 4, height: 3, borderRadius: radii.pill, backgroundColor: '#7a5131' },
  thread: { position: 'absolute', left: 0, top: 0, width: 0.9, height: HANG - 9, backgroundColor: 'rgba(52,30,18,0.85)' },
  actions: { gap: 10 },
  apple: { height: METHOD, width: '100%' },
  error: { marginTop: 8, fontSize: 13.5, lineHeight: 19, color: '#ffb4a8', textAlign: 'center' },
  links: { gap: 4, marginTop: 2 },
  linkRow: { justifyContent: 'center', flexWrap: 'wrap', columnGap: 18, rowGap: 4 },
  linkPress: { maxWidth: '100%' },
  link: { fontSize: 13, lineHeight: 22, fontWeight: '500', color: 'rgba(255,255,255,0.8)', textAlign: 'center' },
  linkMain: { fontWeight: '600', color: '#FFFFFF' },
  agree: { fontSize: 11.5, lineHeight: 16, color: 'rgba(255,255,255,0.5)', textAlign: 'center', paddingHorizontal: 12 },
  agreeLink: { color: 'rgba(255,255,255,0.8)' },
  diag: { marginTop: 6, fontSize: 11, color: 'rgba(255,255,255,0.4)', textAlign: 'center' },
});
