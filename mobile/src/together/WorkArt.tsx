/**
 * What a circle builds, as it stands (shared circle-works.ts): the pieces laid so far on their patch of meadow, with the
 * finished thing faint behind them. Pieces laid since this phone last showed it come down onto it and are felt once.
 */
import { useEffect, useId, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { circleWorkSvg, workPartsAt, workPartsOf, type CircleWorkArtOptions, type CircleWorkKey, type TogetherWork } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { deviceStore } from '../keyboard/deviceStore';
import { timing } from '../theme/animate';
import { ConfettiBurst, useCelebration } from '../theme/CelebrationParts';
import { BURST } from '../theme/celebration';
import { useTheme } from '../theme/ThemeProvider';
import { useAnimated } from '../theme/useAnimated';

/** How strongly the finished thing shows behind what stands. */
const GHOST = 0.24;
/** A piece's way down: how far, as a share of the picture, and how long. */
const FALL = 0.14;
const FALL_MS = 280;
/** A moment to look at what stands before the new pieces come. */
const WAIT_MS = 220;

/** The meadow's sides in the art's window, and how much of the window is empty above each finished work, as shares of it. */
const SIDE = 0.09;
const ABOVE: Record<CircleWorkKey, number> = { kani: 0.13, pir: 0.5, colan: 0.12, kepir: 0.07, tevn: 0.1, kevokxane: 0.11, koz: 0.47, kela: 0.06 };

/**
 * The window's side for art whose meadow is to be `width` wide, and the room it stands in: no empty air above a low work.
 * The art reaches out of that room, so it takes no touches of what it reaches over.
 */
function workRoom(kinds: readonly CircleWorkKey[], width: number): { size: number; box: ViewStyle; art: ViewStyle } {
  const size = Math.max(0, width) / (1 - SIDE * 2);
  const above = Math.min(...kinds.map((kind) => ABOVE[kind]));
  return { size, box: { width: Math.max(0, width), height: size * (1 - above) }, art: { position: 'absolute', left: -size * SIDE, top: -size * above } };
}

/** A part of the art as a picture, its gradients under a name of its own. */
export function WorkPicture({ size, faint = false, ...of }: Omit<CircleWorkArtOptions, 'dark' | 'title' | 'idPrefix' | 'size'> & { size: number; faint?: boolean }): React.JSX.Element {
  const { scheme } = useTheme();
  const id = useId().replace(/\W/g, '');
  const { kind, from, to, ground } = of;
  // Nothing until the window has been measured, which leaves no room to draw in.
  const xml = useMemo(
    () => (size > 0 ? circleWorkSvg({ kind, from, to, ground, dark: scheme === 'dark', size, idPrefix: `cw${id}` }) : null),
    [kind, from, to, ground, scheme, size, id],
  );
  return (
    <View style={faint && { opacity: GHOST }} {...decorative()}>
      {xml ? <SvgXml xml={xml} width={size} height={size} /> : null}
    </View>
  );
}

/** A finished work on its meadow, `width` wide. */
export function WorkWhole({ kind, beside = [], width }: { kind: CircleWorkKey; beside?: readonly CircleWorkKey[]; width: number }): React.JSX.Element {
  const room = workRoom([kind, ...beside], width);
  return (
    <View pointerEvents="none" style={room.box}>
      <View style={room.art}>
        <WorkPicture kind={kind} ground size={room.size} />
      </View>
    </View>
  );
}

/** A work with `parts` of it standing on its meadow, the finished thing faint behind them. */
export function WorkStanding({ kind, parts, width }: { kind: CircleWorkKey; parts: number; width: number }): React.JSX.Element {
  const room = workRoom([kind], width);
  return (
    <View pointerEvents="none" style={room.box}>
      <View style={room.art}>
        <Standing kind={kind} parts={parts} size={room.size} />
      </View>
    </View>
  );
}

function Standing({ kind, parts, size }: { kind: CircleWorkKey; parts: number; size: number }): React.JSX.Element {
  return (
    <View style={{ width: size, height: size }}>
      <WorkPicture kind={kind} to={parts} ground size={size} />
      {parts < workPartsOf(kind) ? (
        <View style={StyleSheet.absoluteFill}>
          <WorkPicture kind={kind} from={parts} size={size} faint />
        </View>
      ) : null}
    </View>
  );
}

const KEY = 'hevalo_circle_works_v1';
/** By circle: which of its works this phone last showed, and how many parts of it stood. */
type Seen = Record<string, { n: number; parts: number }>;

async function readSeen(): Promise<Seen> {
  try {
    return (JSON.parse((await deviceStore.get(KEY)) ?? '{}') as Seen | null) ?? {};
  } catch {
    return {};
  }
}

interface Coming {
  /** the parts that stood when this phone last showed it */
  from: number;
  to: number;
  /** this phone has shown this work before, so what comes now is news */
  known: boolean;
}

/** What came since this phone last showed the work, once it has looked; what it shows now is what it remembers. */
function useComing(circleId: string, n: number, parts: number): Coming | null {
  const [coming, setComing] = useState<Coming | null>(null);
  useEffect(() => {
    let live = true;
    void readSeen().then((all) => {
      if (!live) return;
      const was = all[circleId]?.n === n ? all[circleId] : undefined;
      setComing({ from: Math.min(was?.parts ?? 0, parts), to: parts, known: was !== undefined });
      if (was?.parts !== parts) void deviceStore.set(KEY, JSON.stringify({ ...all, [circleId]: { n, parts } }));
    });
    return () => {
      live = false;
    };
  }, [circleId, n, parts]);
  return coming;
}

/** The work a circle is on, with what came since last time landing on it. */
export function WorkSite({ circleId, work, kind, width }: { circleId: string; work: TogetherWork; kind: CircleWorkKey; width: number }): React.JSX.Element {
  const room = workRoom([kind], width);
  const { size } = room;
  const reduce = useReducedMotion();
  const coming = useComing(circleId, work.n, workPartsAt(kind, work.pieces, work.of));
  const fall = useAnimated(0);
  const [landed, setLanded] = useState<Coming | null>(null);
  const { built } = work;

  useEffect(() => {
    if (!coming || coming.from === coming.to) return;
    fall.setValue(0);
    const run = timing(fall, 1, FALL_MS, { delay: WAIT_MS, easing: Easing.in(Easing.quad) });
    run.start(({ finished }) => {
      if (!finished) return;
      setLanded(coming);
      // A finished work is felt in its own moment.
      if (coming.known && !built) haptic('tap');
    });
    return () => run.stop();
  }, [coming, fall, built]);

  const down = coming !== null && (coming.from === coming.to || landed === coming);
  return (
    <View pointerEvents="none" style={room.box} testID={`together-site-${circleId}`}>
      <View style={room.art}>
        {/* Bare until the phone has said what stood, a moment nobody sees: nothing would be drawn to be drawn over. */}
        {coming ? <Standing kind={kind} parts={down ? coming.to : coming.from} size={size} /> : null}
        {coming && !down ? (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: fall.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
                transform: reduce ? [] : [{ translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-size * FALL, 0] }) }],
              },
            ]}
          >
            <WorkPicture kind={kind} from={coming.from} to={coming.to} size={size} />
          </Animated.View>
        ) : null}
      </View>
      {built && landed ? <Finished seed={work.n} reach={width * 0.62} /> : null}
    </View>
  );
}

/** The last piece is down: the one moment a work has. */
function Finished({ seed, reach }: { seed: number; reach: number }): React.JSX.Element | null {
  const { colors } = useTheme();
  const moment = useCelebration({ sound: 'complete' });
  if (!moment.plan.travel) return null;
  return <ConfettiBurst progress={moment.burst} count={BURST.lesson} seed={seed * 17 + 5} colours={[colors.gold, colors.success, '#E5484D', '#FFFFFF']} reach={reach} />;
}
