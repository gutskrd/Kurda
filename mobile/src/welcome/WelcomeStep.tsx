import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Moving, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useMotionAlive } from '../a11y/useMotionAlive';
import type { StepTools } from '../auth/guide/StepFlow';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { HevaloName } from '../theme/HevaloName';
import { Icon } from '../theme/Icon';
import { DRAG_SLOP } from '../theme/motion';
import { useNameFace } from '../theme/nameFace';
import { Pressable } from '../theme/Pressable';
import { usePageSize } from '../theme/pageWidth';
import { letGo, settle } from '../theme/settle';
import { Text } from '../theme/Text';
import { useSteady } from '../theme/useSteady';
import { BubbleField } from './BubbleField';
import { snapshotOf } from './Glass';
import type { Snapshot } from './glassTypes';
import { Emphasis } from './Emphasis';
import { EASE_AWAY, bezier, hover, still, type Bee } from './hive';
import { HUB, HubWord } from './HubWord';
import { DRAW_IN, IN, OUT, arrive, partStyle, rise, run } from './motion';
import { OpeningLens, farFrom, type Box } from './OpeningLens';
import { Pill } from './Pill';
import { guideBee, useWorld } from './world';
import { fontScaleCap } from '../theme/tokens';

/** How large the word's bubble stands at the opening, wide enough to hold the whole screen. */
const BIG = 13.5;
/** How far up a swipe must carry before letting go opens the welcome. */
const SWIPE = 70;
/** A flick at least this fast opens it from any height, in points per second. */
const FLICK = 600;
/** The furthest a swipe is followed, and how much of the finger's way the hint goes with it. */
const PULL_MAX = 160;
const LIFT = 0.6;
/** How long the opening's bubble takes to rise from the knob and hold the screen. */
const RISE_MS = 1600;
const RISE = Easing.bezier(0.65, 0, 0.35, 1);
/** The knob's size, in points. */
const KNOB = 34;

/**
 * The first screen, as one moment (its timings are the welcome's own, see motion.ts). On a first launch it opens on
 * the name over a low evening sun, waiting for a swipe up; the swipe sends the sun climbing, and one great bubble of
 * glass rises from the knob through the name, bending it, fills the screen and draws in to a Kurdish word, with
 * pictures of the app's world flying out from behind it.
 * Then the welcome's words and its two ways on arrive. Coming back to it, it is simply there. A soft tick marks the
 * swipe taking, a light tap the bubble settling: the welcome is the one place a screen buzzes for what it does itself.
 */
export function WelcomeStep({ tools, onHaveAccount }: { tools: StepTools; onHaveAccount: () => void }): React.JSX.Element {
  const world = useWorld();
  const { t } = useI18n();
  const lettered = useNameFace();
  const reduce = useReducedMotion();
  const alive = useMotionAlive();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = usePageSize();
  const foot = Math.max(insets.bottom, 20);

  const [open, setOpen] = useState(world.opened.current);
  const [leaving, setLeaving] = useState(false);
  /** How far down the words come, so a bubble rising to them pops before it lies behind them. */
  const [wordsFoot, setWordsFoot] = useState(0);
  // The word's bubble keeps under them too, where large letters bring them down to it.
  const hub = { x: W / 2 + 5, y: Math.max(H * 0.557, Math.min(H * 0.7, wordsFoot + HUB / 2 + 14)) };
  // Whether the word's own bubble shows; until it does, the opening's bubble stands in for it.
  const [ball, setBall] = useState(world.opened.current);
  // The name's picture, which the opening's bubble carries and bends; none where it cannot be taken.
  const [shot, setShot] = useState<{ picture: Snapshot; at: Box } | null>(null);
  const markView = useRef<View>(null);
  const markBox = useRef<Box | null>(null);
  const knobAt = useRef<number | null>(null);
  const [from, setFrom] = useState(() => ({ x: W / 2, y: H * 0.9 }));
  const settled = useRef(false);
  const [v] = useState(() => {
    const was = world.opened.current;
    return {
      mark: new Animated.Value(0),
      markOut: new Animated.Value(0),
      splash: new Animated.Value(0),
      splashOut: new Animated.Value(0),
      nudge: new Animated.Value(0),
      hubScale: new Animated.Value(was ? 0.86 : BIG),
      hubOpacity: new Animated.Value(0),
      lens: new Animated.Value(-1),
      fade: new Animated.Value(0),
      focus: new Animated.Value(0),
      rush: new Animated.Value(0),
      head: [new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)],
      actions: [new Animated.Value(0), new Animated.Value(0)],
    };
  });

  // Timers belong to this screen and stop with it.
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, then: () => void): void => {
    timers.current.push(setTimeout(then, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // The two bees that keep the welcome company, low on either side of the buttons.
  const pair = useRef<Bee[]>([]);
  const bringBees = (delay: number): void => {
    if (pair.current.length) return;
    later(delay, () => {
      const b1 = world.hive.add(-40, H * 0.77, 30, 0.37);
      const b2 = world.hive.add(W + 40, H * 0.66, 25, 0.71);
      pair.current = [b1, b2];
      void world.hive.flyTo(b1, hover(W * 0.3, H * 0.7, 62, 32, 1.3, 1.2), 1700, 40);
      void world.hive.flyTo(b2, hover(W * 0.72, H * 0.754, 52, 40, 1.05, 2.4), 2000, -40);
    });
  };
  useEffect(
    () => () => {
      pair.current.forEach((b) => world.hive.remove(b));
      pair.current = [];
    },
    [world],
  );

  /** The welcome's words and ways on, coming up into place. */
  const welcomeIn = (delay: number): void => {
    later(delay, () => {
      arrive(v.head, { step: 80, ms: 700 }).start();
      later(300, () => arrive(v.actions, { step: 70, ms: 620 }).start());
    });
    bringBees(delay);
  };

  // Arriving: the opening waits for its swipe; a welcome already opened gathers itself at once.
  const arrived = useEffectEvent(() => {
    if (reduce) {
      [v.mark, v.splash, v.focus, v.hubOpacity, ...v.head, ...v.actions].forEach((x) => x.setValue(1));
      v.hubScale.setValue(world.opened.current ? 1 : BIG);
      return;
    }
    if (world.opened.current) {
      Animated.parallel([run(v.hubOpacity, 1, 420), Animated.spring(v.hubScale, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }), run(v.focus, 1, 700)]).start();
      welcomeIn(160);
      return;
    }
    run(v.mark, 1, 900).start(({ finished }) => {
      if (!finished) return;
      settled.current = true;
      shoot();
    });
    run(v.splash, 1, 700, OUT, 250).start();
    const guide = guideBee(world, { x: -40, y: H * 0.39 }, 34);
    void world.hive.flyTo(guide, hover(W / 2, H * 0.443, 118, 40, 1.15, 0.4), 1500, 30);
  });
  // Once, as the screen arrives: what it does next is the swipe's.
  useEffect(() => arrived(), []);

  // A picture of the name for the opening's bubble to carry, taken once the name has settled and again when its face
  // has loaded and been drawn.
  const shoot = useEffectEvent(() => {
    const at = markBox.current;
    if (reduce || world.opened.current || !settled.current || !at) return;
    void snapshotOf(markView).then((picture) => {
      if (picture && !world.opened.current) setShot({ picture, at });
    });
  });
  useEffect(() => {
    if (!lettered) return;
    const again = setTimeout(() => shoot(), 150);
    return () => clearTimeout(again);
  }, [lettered]);

  // While it waits, the low sun breathes and the knob nudges upwards.
  useEffect(() => {
    if (open || !alive) return;
    const ease = Easing.inOut(Easing.sin);
    const breath = Animated.loop(Animated.sequence([run(world.breath, 1.06, 1200, ease), run(world.breath, 1, 1200, ease)]));
    const nudge = Animated.loop(Animated.sequence([run(v.nudge, 1, 600, ease), run(v.nudge, 0, 600, ease)]));
    breath.start();
    nudge.start();
    return () => {
      breath.stop();
      nudge.stop();
      run(world.breath, 1, 300).start();
      v.nudge.setValue(0);
    };
  }, [open, alive, world, v]);

  const opening = useRef(false);
  const openUp = (lift = 0): void => {
    if (opening.current || world.opened.current) return;
    opening.current = true;
    world.opened.current = true;
    setOpen(true);
    if (reduce) {
      world.day.setValue(1);
      world.sun.setValue(1);
      world.glow.setValue(0.15);
      v.hubScale.setValue(1);
      setBall(true);
      v.markOut.setValue(1);
      v.splashOut.setValue(1);
      return;
    }
    const guide = world.guide.current;
    if (guide) void world.hive.flyTo(guide, still(W + 60, -80), 760, -60, bezier(0.5, 0, 0.7, 1));
    run(v.splashOut, 1, 460, Easing.bezier(0.4, 0, 0.2, 1)).start();
    // The bubble rises from the knob, where it was let go, and the name fades as it passes.
    setFrom({ x: W / 2, y: (knobAt.current ?? H * 0.9) + lift });
    v.lens.setValue(0);
    Animated.timing(v.lens, { toValue: 1, duration: RISE_MS, easing: RISE, useNativeDriver: false }).start();
    run(v.markOut, 1, 700, IN, 450).start();
    Animated.timing(v.fade, { toValue: 1, duration: 700, easing: IN, delay: 450, useNativeDriver: false }).start();
    run(world.sun, 1, 1700, Easing.bezier(0.3, 0.1, 0.2, 1)).start();
    run(world.glow, 0.4, 1700, Easing.bezier(0.3, 0.1, 0.2, 1)).start();
    run(world.day, 1, 1500, Easing.inOut(Easing.quad), 150).start();
    // The word and the pictures show once the bubble has risen past the middle, inside it.
    run(v.hubOpacity, 1, 600, OUT, 650).start();
    // A while inside the bubble, its word changing once, then it draws in to the middle and the room comes clear.
    later(2600, () => {
      run(world.glow, 0.15, 900).start();
      run(v.hubScale, 1, 1050, DRAW_IN).start();
      Animated.timing(v.lens, { toValue: 2, duration: 1050, easing: DRAW_IN, useNativeDriver: false }).start(({ finished }) => finished && setBall(true));
      run(v.focus, 1, 1050, DRAW_IN).start();
      welcomeIn(620);
    });
  };

  // A swipe up anywhere carries the hint with the finger; past the line it ticks, and letting go there opens.
  const drag = useSharedValue(0);
  const passed = useSharedValue(false);
  const movedAt = useSharedValue(0);
  const tick = useSteady(() => haptic('select'));
  const goUp = useSteady(openUp);
  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!open)
        .activeOffsetY(-DRAG_SLOP)
        .failOffsetY(DRAG_SLOP)
        .failOffsetX([-DRAG_SLOP, DRAG_SLOP])
        .onUpdate((e) => {
          drag.set(Math.max(-PULL_MAX, Math.min(0, e.translationY)));
          movedAt.set(Date.now());
          const past = e.translationY < -SWIPE;
          if (past && !passed.get()) scheduleOnRN(tick);
          passed.set(past);
        })
        .onEnd((e, success) => {
          const speed = letGo(e.velocityY, movedAt.get());
          if (success && (e.translationY < -SWIPE || speed < -FLICK)) scheduleOnRN(goUp, drag.get() * LIFT);
          passed.set(false);
          drag.set(settle(0, speed));
        }),
    [open, drag, passed, movedAt, tick, goUp],
  );
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: drag.get() * LIFT }] }));

  // Get started: everything rushes past as if flown through, and the first question rises on its sheet.
  const start = (): void => {
    if (leaving) return;
    setLeaving(true);
    if (reduce) {
      tools.submit();
      return;
    }
    run(v.rush, 1, 700, IN).start();
    run(v.hubScale, 3.2, 620, IN).start();
    run(v.hubOpacity, 0, 620, IN).start();
    rise([...v.head, ...v.actions], 380).start();
    const [b1, b2] = pair.current;
    pair.current = [];
    for (const [b, x, y] of [
      [b1, -140, H * 0.9],
      [b2, W + 150, H * 0.92],
    ] as const) {
      if (!b) continue;
      void world.hive.flyTo(b, still(x, y), 640, 20, EASE_AWAY).then(() => world.hive.remove(b));
      world.hive.sizeTo(b, 90, 640);
    }
    later(260, tools.submit);
  };

  const fieldStyle = {
    opacity: Animated.multiply(
      Animated.multiply(v.focus.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }), v.hubOpacity),
      v.rush.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    ),
    transform: [
      { scale: Animated.add(v.focus.interpolate({ inputRange: [0, 1], outputRange: [1.14, 1] }), v.rush.interpolate({ inputRange: [0, 1], outputRange: [0, 0.6] })) },
    ],
  };

  return (
    <GestureDetector gesture={swipe}>
      <View style={StyleSheet.absoluteFill} testID="welcome">
        {open ? (
          <Animated.View style={[StyleSheet.absoluteFill, fieldStyle]} pointerEvents="none">
            <BubbleField cx={hub.x} cy={hub.y} top={Math.max(H * 0.28, wordsFoot)} />
          </Animated.View>
        ) : null}
        {ball || reduce ? null : (
          <OpeningLens from={from} to={hub} far={farFrom(hub, W, H, (BIG * HUB) / 2)} rest={HUB / 2} lens={v.lens} markOut={v.fade} mark={open ? shot : null} />
        )}
        {open ? <HubWord x={hub.x} y={hub.y} scale={v.hubScale} opacity={v.hubOpacity} ball={ball} words={!leaving && alive} /> : null}

        {/* The opening: the name, and under it the hint to swipe up. Once open it is only faded out, so it is not read out. */}
        {/* While the opening's bubble carries the name, the name is its picture there. A plain view hides it: an Android phone keeps an animated
            opacity where it was when a number takes its place. */}
        <View style={[StyleSheet.absoluteFill, open && shot && !ball ? styles.carried : null]} pointerEvents="none">
          <Animated.View
            ref={markView}
            collapsable={false}
            onLayout={(e) => {
              const { x, y, width, height } = e.nativeEvent.layout;
              markBox.current = [x, y, width, height];
            }}
            pointerEvents="none"
            aria-hidden={open}
            style={[
              styles.mark,
              {
                top: H * 0.417,
                opacity: Animated.multiply(v.mark, v.markOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
                transform: [{ scale: Animated.add(v.mark.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }), v.markOut.interpolate({ inputRange: [0, 1], outputRange: [0, 0.12] })) }],
              },
            ]}
          >
            <HevaloName style={styles.wordmark} accessibilityRole="header" />
            <Text style={styles.tagline}>{t('welcome.tagline')}</Text>
          </Animated.View>
        </View>
        {open && reduce ? null : (
          <Moving.View
            pointerEvents={open ? 'none' : 'box-none'}
            onLayout={(e) => {
              knobAt.current = e.nativeEvent.layout.y + KNOB / 2;
            }}
            style={[styles.splash, { bottom: foot + 6 }, lifted]}
          >
            <Animated.View
              pointerEvents="box-none"
              style={[
                styles.splashIn,
                {
                  opacity: Animated.multiply(v.splash, v.splashOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
                  transform: [
                    {
                      translateY: Animated.add(
                        v.splash.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }),
                        v.splashOut.interpolate({ inputRange: [0, 1], outputRange: [0, -90] }),
                      ),
                    },
                  ],
                },
              ]}
            >
              <Pressable
                onPress={() => {
                  haptic('tap');
                  openUp();
                }}
                accessibilityRole="button"
                accessibilityLabel={t('welcome.swipe')}
                reachSize={{ width: KNOB, height: KNOB }}
                testID="welcome-open"
              >
                <Animated.View style={[styles.knob, { transform: [{ translateY: v.nudge.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }] }]}>
                  <Icon name="chevron-down" size={16} color="#8a3418" weight="bold" style={styles.up} />
                </Animated.View>
              </Pressable>
              <Text style={styles.hint} importantForAccessibility="no" accessibilityElementsHidden>
                {t('welcome.swipe')}
              </Text>
            </Animated.View>
          </Moving.View>
        )}

        {/* The welcome itself. */}
        {open ? (
          <>
            <View
              style={[styles.head, { top: insets.top + 49 }]}
              pointerEvents="none"
              onLayout={(e) => setWordsFoot(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
            >
              <Animated.View style={partStyle(v.head[0]!, 18, -30)}>
                <Text style={styles.eyebrow}>{t('welcome.eyebrow')}</Text>
              </Animated.View>
              <Animated.View style={partStyle(v.head[1]!, 18, -30)}>
                <Emphasis text={t('welcome.sky.title')} style={styles.title} accessibilityRole="header" />
              </Animated.View>
              <Animated.View style={partStyle(v.head[2]!, 18, -30)}>
                <Text style={styles.lead} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                  {t('welcome.hero.lead')}
                </Text>
              </Animated.View>
            </View>
            <View style={[styles.actions, { bottom: foot }]} pointerEvents={leaving ? 'none' : 'box-none'}>
              <Animated.View style={partStyle(v.actions[0]!, 20, -30)}>
                <Pill label={t('welcome.start')} onPress={start} testID="welcome-start" />
              </Animated.View>
              <Animated.View style={partStyle(v.actions[1]!, 20, -30)}>
                <Pill label={t('welcome.haveAccount')} tone="glass" felt onPress={onHaveAccount} testID="welcome-sign-in" />
              </Animated.View>
            </View>
          </>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  mark: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  carried: { opacity: 0 },
  wordmark: { fontSize: 64, lineHeight: 72, color: '#fff4ea', fontWeight: '700' },
  tagline: { marginTop: 10, paddingHorizontal: 24, textAlign: 'center', fontSize: 11, fontWeight: '500', letterSpacing: 2.6, color: 'rgba(255,255,255,0.6)' },
  splash: { position: 'absolute', left: 0, right: 0 },
  splashIn: { alignItems: 'center', gap: 10 },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 18px rgba(120,40,0,0.35)',
  },
  up: { transform: [{ rotate: '180deg' }] },
  hint: { paddingHorizontal: 24, textAlign: 'center', fontSize: 13, fontWeight: '500', color: 'rgba(255,255,255,0.92)', letterSpacing: 0.1 },
  head: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  eyebrow: { fontSize: 10.5, fontWeight: '600', letterSpacing: 2.4, color: 'rgba(255,255,255,0.72)', marginBottom: 14 },
  title: { fontSize: 30, lineHeight: 33, fontWeight: '600', letterSpacing: -0.6, color: '#FFFFFF', textAlign: 'center' },
  lead: { marginTop: 14, maxWidth: 300, fontSize: 13.5, lineHeight: 19.5, color: 'rgba(255,255,255,0.78)', textAlign: 'center' },
  actions: { position: 'absolute', left: 24, right: 24, gap: 10 },
});
