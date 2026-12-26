import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { ROJ_MARKS, ROJ_NOW, type MessageMark, type RojMark } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useHardwareBack } from '../navigation/hardwareBack';
import { useDirection } from '../reports/direction';
import { springTo, timing } from '../theme/animate';
import { duration } from '../theme/motion';
import { PressableScale } from '../theme/MotionParts';
import { fetchAhead } from '../theme/Picture';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { spacing } from '../theme/tokens';
import { FaceRound } from './FaceRound';
import type { FacesNow } from './faces';

/**
 * The row of faces to answer a day or a post with, your own where you have made them. One tap sends one and the row goes
 * back the way it came. A tap on the chosen one takes it off again, and holding one lets the row be changed: every one
 * you made then sways and carries a ✕, and a tap on it deletes it. A tap beside the row puts it away.
 */

/** Behind the smile, there to pick from, or there to be changed. */
export type FaceRowState = 'shut' | 'open' | 'change';

/** How far the row is on its way in, and the size of what makes room for it. */
export interface Coming {
  come: Animated.Value;
  /** True until the row is gone again. */
  here: boolean;
  /** From 1 to 0 as the row sets out, for the buttons it takes the place of. */
  away: Animated.AnimatedInterpolation<number>;
}

export function FaceRow({
  mine,
  mineFace,
  faces,
  row,
  coming: { come, here },
  width,
  bottom,
  ink,
  onPick,
  onRow,
  onDelete,
}: {
  /** The answer given, with the face behind it. */
  mine: RojMark | null;
  mineFace: string | null;
  faces: FacesNow;
  row: FaceRowState;
  coming: Coming;
  /** The room from side to side, which the row is centred in. */
  width: number;
  bottom: number;
  /** The ink of the page it stands on; over a picture there is none, and each round brings dark glass of its own. */
  ink?: string;
  /** A tap: sends it, or takes the chosen one off. */
  onPick: (mark: RojMark) => void;
  onRow: (row: FaceRowState) => void;
  /** One of the reader's own, to be made anew at the next tap. */
  onDelete: (mark: RojMark) => void;
}): React.JSX.Element | null {
  const { t } = useI18n();
  const dir = useDirection();
  const still = useReducedMotion();
  const changing = row === 'change';
  const lean = useSway(changing, dir.rtl);
  /** One step back: from changing the faces to picking one, and from there to the smile. */
  const back = (): void => onRow(changing ? 'open' : 'shut');
  useHardwareBack(row === 'shut' ? null : back);
  // The faces are there with the row, not a moment after it.
  const kept = ROJ_MARKS.map((mark) => faces.face(mark)).filter((face) => face !== null).join(' ');
  useEffect(() => fetchAhead(kept.split(' ')), [kept]);
  if (!here) return null;
  const pitch = Math.min(WIDEST, (width - 2 * spacing.sm) / ROJ_MARKS.length);
  const round = Math.round(Math.min(ROUND, pitch - AIR));
  return (
    <>
      {row === 'shut' ? null : (
        <Pressable onPress={back} haptic={false} reach="none" accessibilityRole="button" accessibilityLabel={t(changing ? 'common.done' : 'common.close')} style={StyleSheet.absoluteFill} testID={changing ? 'roj-react-done' : 'roj-react-shut'} />
      )}
      <Animated.View
        style={[
          styles.row,
          { flexDirection: dir.row, bottom },
          {
            opacity: come.interpolate({ inputRange: [CLEAR, 0.35], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [{ translateX: come.interpolate({ inputRange: [0, 1], outputRange: [still ? 0 : width * (dir.rtl ? -1 : 1), 0] }) }],
          },
        ]}
        pointerEvents={row === 'shut' ? 'none' : 'auto'}
        accessibilityRole="radiogroup"
        accessibilityLabel={t('chat.reactions.label')}
        testID="roj-react-row"
      >
        <ReachGroup gap={0}>
          {ROJ_MARKS.map((mark, at) => (
            <FaceButton
              key={mark}
              mark={mark}
              chosen={mine === mark}
              mineFace={mineFace}
              faces={faces}
              changing={changing}
              lean={lean}
              size={{ width: pitch, height: FACE_ROW, round }}
              ink={ink}
              onPick={onPick}
              onRow={onRow}
              onDelete={onDelete}
              testID={`roj-react-${at}`}
            />
          ))}
        </ReachGroup>
      </Animated.View>
    </>
  );
}

/** One of a row of reactions, the reader's own face where there is one: a tap picks it, holding it lets the row be changed. */
export function FaceButton<Mark extends MessageMark>({
  mark,
  chosen,
  mineFace,
  faces,
  changing,
  lean,
  size,
  ink,
  onPick,
  onRow,
  onDelete,
  testID,
}: {
  mark: Mark;
  /** It is the answer given, with the face that went with it. */
  chosen: boolean;
  mineFace: string | null;
  faces: FacesNow;
  changing: boolean;
  /** How far the faces lean now (`useSway`). */
  lean: Animated.AnimatedInterpolation<string>;
  size: { width: number; height: number; round: number };
  ink?: string;
  onPick: (mark: Mark) => void;
  onRow: (row: FaceRowState) => void;
  onDelete: (mark: Mark) => void;
  testID: string;
}): React.JSX.Element {
  const { t } = useI18n();
  const made = faces.face(mark);
  const face = chosen ? mineFace : made;
  const own = made !== null || faces.plain(mark);
  const { round } = size;
  const change = (): void => {
    haptic('select');
    onRow('change');
  };
  return (
    <PressableScale
      onPress={() => (!changing ? onPick(mark) : own ? onDelete(mark) : onRow('open'))}
      onLongPress={own && !changing ? change : undefined}
      delayLongPress={HOLD_MS}
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={mark === ROJ_NOW ? t('roj.face.now') : t(face ? 'roj.face.mine' : 'chat.reactions.with', { emoji: mark })}
      accessibilityActions={own ? [{ name: 'delete', label: t('common.delete') }] : undefined}
      onAccessibilityAction={own ? () => onDelete(mark) : undefined}
      testID={testID}
      style={[styles.reaction, { width: size.width, height: size.height }]}
    >
      <Animated.View style={own && { transform: [{ rotate: lean }] }}>
        <Fading face={face} mark={mark} size={round}>
          <FaceRound mark={mark} face={face} size={round} ink={ink} ring={chosen} empty={mark !== ROJ_NOW && faces.way(mark) === 'take'} cross={changing && own} />
        </Fading>
      </Animated.View>
    </PressableScale>
  );
}

/**
 * The row coming in from the side the smile is on, and going back there: `come` runs from 0 to 1 and back from wherever
 * it is, and `here` stays true until it is gone. Under Reduce Motion it only fades.
 */
export function useComing(on: boolean): Coming {
  const reduce = useReducedMotion();
  const [come] = useState(() => new Animated.Value(on ? 1 : 0));
  const [here, setHere] = useState(on);
  if (on && !here) setHere(true);
  useEffect(() => {
    const to = on ? 1 : 0;
    const run = reduce ? timing(come, to, duration.quick) : springTo(come, to, 'arrive');
    run.start(({ finished }) => {
      if (finished && !on) setHere(false);
    });
    return () => run.stop();
  }, [on, come, reduce]);
  const away = useMemo(() => come.interpolate({ inputRange: [0, CLEAR], outputRange: [1, 0], extrapolate: 'clamp' }), [come]);
  return { come, here, away };
}

/**
 * How the rounds sway while the row is being changed: from upright over to one side and back, all to one beat. Each
 * there-and-back is a single timing with its easing written into the interpolation, because only that loops wholly on
 * the native side, without a wait for JavaScript at either end. Upright under Reduce Motion.
 */
export function useSway(on: boolean, rtl: boolean): Animated.AnimatedInterpolation<string> {
  const alive = useMotionAlive();
  const [beat] = useState(() => new Animated.Value(0));
  const [much] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on || !alive) return undefined;
    beat.setValue(0);
    much.setValue(1);
    const run = Animated.loop(timing(beat, 1, 2 * SWAY_MS, { easing: Easing.linear }));
    run.start();
    return () => timing(much, 0, UPRIGHT_MS).start(() => run.stop());
  }, [on, alive, beat, much]);
  return useMemo(
    () =>
      Animated.multiply(beat.interpolate({ inputRange: SWAY.map((_, i) => i / (SWAY.length - 1)), outputRange: SWAY }), much).interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', `${rtl ? LEAN : -LEAN}deg`],
      }),
    [beat, much, rtl],
  );
}

/** A round whose face was just deleted: the picture melts into the empty place it leaves. */
function Fading({ face, mark, size, children }: { face: string | null; mark: MessageMark; size: number; children: ReactElement }): React.JSX.Element {
  const reduce = useReducedMotion();
  const [was, setWas] = useState(face);
  const [gone, setGone] = useState<string | null>(null);
  if (was !== face) {
    setWas(face);
    setGone(face === null && !reduce ? was : null);
  }
  const over = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (gone === null) return undefined;
    over.setValue(1);
    const run = timing(over, 0, FADE_MS);
    run.start(({ finished }) => {
      if (finished) setGone(null);
    });
    return () => run.stop();
  }, [gone, over]);
  return (
    <View>
      {children}
      {gone !== null ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: over }]} pointerEvents="none">
          <FaceRound mark={mark} face={gone} size={size} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The room each reaction takes across a wide screen, the round in it, and the air between two of them. */
const WIDEST = 56;
const ROUND = 44;
const AIR = 11;
/** How high the row is. */
export const FACE_ROW = 60;
/** How far the row is on its way when it has cleared the buttons, which it never crosses. */
const CLEAR = 0.12;
/** How long a finger rests on a face before the row can be changed. */
const HOLD_MS = 350;
/** From upright to the far side, and how far that is, in degrees. */
const SWAY_MS = 150;
const LEAN = 10;
/** Upright again once the row is done with. */
const UPRIGHT_MS = 120;
/** One sway, 0 upright and 1 at the far side, eased at both ends. */
const SWAY: number[] = (() => {
  const eased = Easing.bezier(0.42, 0, 0.58, 1);
  const over = Array.from({ length: 13 }, (_, i) => eased(i / 12));
  return [...over, ...over.slice(0, -1).reverse()];
})();
const FADE_MS = 220;

const styles = StyleSheet.create({
  row: { position: 'absolute', left: spacing.sm, right: spacing.sm, justifyContent: 'center' },
  reaction: { alignItems: 'center', justifyContent: 'center' },
});
