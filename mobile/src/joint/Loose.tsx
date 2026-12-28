import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import {
  JOINT_LIVE_MS, NOTE_TURN_MAX, PAPER_H, PAPER_W, PHOTO_SIZES, PHOTO_TURN_MAX, STICKER_SIZES, STICKER_TURN_MAX,
  type JointThing, type JointWhat, type PaperTone,
} from '@kurda/shared';
import { reachSlop } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { SHARP, type SheetAt } from '../draw/DrawSheet';
import { useI18n } from '../i18n/I18nContext';
import { NoteMark, noteReach } from '../letters/PaperSheet';
import { PaperPrint, printBox } from '../letters/PaperPrint';
import { StickerArt, stickerName } from '../letters/StickerArt';
import { useSteady } from '../theme/useSteady';
import { useHeld, useHolding, type Held, type Holding } from '../theme/useHolding';
import type { Limits, Pose } from '../theme/holding';
import { useCarried, type Carried, type Together } from './together';

/**
 * The stickers, notes and photos on a page made together, in the order they were laid. One's own are taken by a finger and
 * moved, two enlarge and turn them; the others' lie still, and move as they are carried by whose they are. They are laid
 * out once and moved with the sheet on the phone's own thread, so they stay on it while it is brought closer.
 */

export type LooseThing = Exclude<JointThing, { kind: 'line' }>;
export const isLoose = (thing: JointThing): thing is LooseThing => thing.kind !== 'line';

const X = [0, PAPER_W] as const;
const Y = [0, PAPER_H] as const;
const LIMITS: Readonly<Record<LooseThing['kind'], Limits>> = {
  sticker: { x: X, y: Y, size: STICKER_SIZES, turn: [-STICKER_TURN_MAX, STICKER_TURN_MAX] },
  photo: { x: X, y: Y, size: PHOTO_SIZES, turn: [-PHOTO_TURN_MAX, PHOTO_TURN_MAX] },
  note: { x: X, y: Y, size: [1, 1], turn: [-NOTE_TURN_MAX, NOTE_TURN_MAX] },
};

export function poseOf(thing: LooseThing): Pose {
  if (thing.kind === 'note') return { x: thing.note.x, y: thing.note.y, size: 1, turn: thing.note.turn };
  const { x, y, size, turn } = thing.kind === 'sticker' ? thing.sticker : thing.photo;
  return { x, y, size, turn };
}
const within = (v: number, [least, most]: readonly [number, number]): number => Math.max(least, Math.min(most, v));

/** The thing where a finger put it, kept to what may be sent. */
export function putAt(thing: LooseThing, pose: Pose): JointWhat {
  const limits = LIMITS[thing.kind];
  const [x, y, size] = [Math.round(within(pose.x, limits.x)), Math.round(within(pose.y, limits.y)), Math.round(within(pose.size, limits.size))];
  const turn = Math.round(within(pose.turn, limits.turn!) * 10) / 10 || 0;
  if (thing.kind === 'note') return { kind: 'note', note: { ...thing.note, x, y, turn } };
  return thing.kind === 'sticker' ? { kind: 'sticker', sticker: { ...thing.sticker, x, y, size, turn } } : { kind: 'photo', photo: { x, y, size, turn }, mediaKey: thing.mediaKey };
}
/** How many times as tall as wide it is, as its controls stand at its corners. */
export function tallOf(thing: LooseThing): number {
  if (thing.kind !== 'photo') return 1;
  const { width, height } = printBox(thing.photo, thing.picture ?? { width: null, height: null }, 1);
  return height / width;
}

/** A thing in the hand, for its controls to stand over everything. */
export interface Picked {
  id: string;
  thing: Held;
  holding: Holding;
}

interface Laid {
  at: SheetAt;
  tone: PaperTone;
}

export function LooseThings({
  things,
  me,
  picked,
  active,
  here,
  at,
  tone,
  onPick,
  onOpen,
  onSeen,
  onPut,
  onCarry,
}: Laid & {
  things: readonly LooseThing[];
  me: string;
  picked: string | null;
  /** One's own can be taken; otherwise a hand is drawing over them. */
  active: boolean;
  here: Together;
  /** A finger is on it. */
  onPick: (id: string) => void;
  /** It was tapped, not moved: a note's words are opened. */
  onOpen: (id: string) => void;
  onSeen: (picked: Picked) => void;
  onPut: (thing: LooseThing, what: JointWhat) => void;
  /** Where one's own thing is in the finger this moment. */
  onCarry: (thing: LooseThing, at: Carried) => void;
}): React.JSX.Element {
  // A gesture knows a thing by a number that stays its own.
  const keys = useRef(new Map<string, number>());
  const keyOf = (id: string): number => {
    const known = keys.current.get(id) ?? keys.current.size;
    keys.current.set(id, known);
    return known;
  };
  const byKey = (key: number): LooseThing | undefined => things.find((thing) => keys.current.get(thing.id) === key);
  const carrying = useRef<{ held: Held | null; beat: ReturnType<typeof setInterval> | null }>({ held: null, beat: null });
  const stop = (): void => {
    if (carrying.current.beat) clearInterval(carrying.current.beat);
    carrying.current.beat = null;
  };
  useEffect(() => stop, []);
  const say = useSteady((key: number) => {
    const [thing, held] = [byKey(key), carrying.current.held];
    if (!thing || held?.key !== key) return;
    const [x, y, size, turn] = [held.x.get(), held.y.get(), held.size.get(), held.turn.get()].map((v) => Math.round(v * 10) / 10) as [number, number, number, number];
    const [ox, oy] = [within(x, X), within(y, Y)];
    onCarry(thing, { id: thing.id, x: ox, y: oy, ...(thing.kind === 'note' ? {} : { size: within(size, LIMITS[thing.kind].size) }), turn });
  });
  const carry = (key: number): void => {
    stop();
    say(key);
    carrying.current.beat = setInterval(() => say(key), JOINT_LIVE_MS);
  };
  const { scale, left, top } = at.frame;
  const overhang = useMemo(() => reachSlop(null, null, { edge: STICKER_SIZES[1] * scale * 0.75 }), [scale]);
  const holding = useHolding(
    { scale: scale || 1, left, top, overhang },
    {
      onTake: (key) => {
        const thing = byKey(key);
        if (thing) onPick(thing.id);
      },
      onMove: carry,
      onLetGo: stop,
      onPull: (key, on) => (on ? carry(key) : stop()),
      onPut: (key, pose) => {
        const thing = byKey(key);
        if (thing) onPut(thing, putAt(thing, pose));
      },
    },
  );
  const seen = useSteady((thing: Held) => {
    carrying.current.held = thing;
    const loose = byKey(thing.key);
    if (loose) onSeen({ id: loose.id, thing, holding });
  });
  return (
    <GestureDetector gesture={holding.fingers}>
      <Moving.View style={StyleSheet.absoluteFill} animatedProps={holding.net}>
        {things.map((thing) =>
          active && thing.by === me ? (
            <Own key={thing.id} id={keyOf(thing.id)} thing={thing} at={at} tone={tone} holding={holding} selected={picked === thing.id} onPick={() => onPick(thing.id)} onOpen={() => onOpen(thing.id)} onSeen={seen} onPut={(what) => onPut(thing, what)} />
          ) : (
            <Resting key={thing.id} thing={thing} at={at} tone={tone} here={thing.by === me ? null : here} />
          ),
        )}
      </Moving.View>
    </GestureDetector>
  );
}

type Spot = Pick<Held, 'x' | 'y' | 'size' | 'turn'>;
/** Where a thing laid out at `from`, SHARP times larger than whole, stands on the sheet. */
function useStands({ x, y, size, turn }: Spot, from: number, { scale, view }: SheetAt, turns = true) {
  return useAnimatedStyle(() => {
    const { zoom, x: left, y: top } = view.get();
    return {
      transform: [
        { translateX: left + x.get() * scale * zoom },
        { translateY: top + y.get() * scale * zoom },
        { rotate: `${turns ? turn.get() : 0}deg` },
        { scale: ((size.get() / from) * zoom) / SHARP },
      ],
    };
  });
}

/** One of one's own, which a finger can take. A screen reader moves it a step at a time. */
function Own({
  id,
  thing,
  at,
  tone,
  holding,
  selected,
  onPick,
  onOpen,
  onSeen,
  onPut,
}: Laid & { id: number; thing: LooseThing; holding: Holding; selected: boolean; onPick: () => void; onOpen: () => void; onSeen: (thing: Held) => void; onPut: (what: JointWhat) => void }): React.JSX.Element {
  const { t } = useI18n();
  const pose = poseOf(thing);
  const side = pose.size * at.frame.scale;
  const small = thing.kind === 'note' ? thing.note.size : null;
  const reach = useMemo(() => (small ? noteReach(small, at.frame.scale) : reachSlop(side, side)), [small, side, at.frame.scale]);
  const { thing: held, touch, from } = useHeld(holding, { key: id, pose, limits: LIMITS[thing.kind], reach, onTap: onOpen });
  // After the page's own handlers know of it, which they do not yet as something new is laid out.
  useEffect(() => {
    if (selected) onSeen(held);
  }, [selected, held, onSeen]);
  const stands = useStands(held, from, at, thing.kind !== 'note');
  const steps = [
    { name: 'up', label: t('letters.paper.move.up'), dx: 0, dy: -STEP },
    { name: 'down', label: t('letters.paper.move.down'), dx: 0, dy: STEP },
    { name: 'left', label: t('letters.paper.move.left'), dx: -STEP, dy: 0 },
    { name: 'right', label: t('letters.paper.move.right'), dx: STEP, dy: 0 },
  ];
  const actions = [{ name: 'activate', label: nameOf(t, thing) }, ...steps.map(({ name, label }) => ({ name, label }))];
  const act = (name: string): void => {
    if (name === 'activate') {
      onPick();
      return onOpen();
    }
    const step = steps.find((one) => one.name === name);
    if (step) onPut(putAt(thing, { ...pose, x: pose.x + step.dx, y: pose.y + step.dy }));
  };
  if (thing.kind === 'note') {
    return (
      <NoteMark
        note={thing.note}
        tone={tone}
        scale={at.scale * SHARP}
        selected={selected}
        held={{ thing: held, touch, reach, stands }}
        label={nameOf(t, thing)}
        actions={actions}
        onAction={act}
        testID={`joint-thing-${thing.id}`}
      />
    );
  }
  return (
    <Placed thing={thing} from={from} at={at} stands={stands} picked={selected}>
      <GestureDetector gesture={touch}>
        <View
          hitSlop={reach}
          accessible
          accessibilityRole="image"
          accessibilityLabel={nameOf(t, thing)}
          accessibilityState={{ selected }}
          accessibilityActions={actions}
          onAccessibilityAction={(e) => act(e.nativeEvent.actionName)}
          style={StyleSheet.absoluteFill}
          testID={`joint-thing-${thing.id}`}
        />
      </GestureDetector>
    </Placed>
  );
}
/** How far a screen reader's step takes a thing, in page units. */
const STEP = 60;

type Say = ReturnType<typeof useI18n>['t'];
function nameOf(t: Say, thing: LooseThing): string {
  if (thing.kind === 'note') return thing.note.text ? t('letters.paper.noteSaid', { text: thing.note.text }) : t('letters.paper.note');
  return thing.kind === 'sticker' ? stickerName(t, thing.sticker.kind) : t('roj.make.photo');
}

/** One that this hand does not hold: a friend's, or any while the hand draws. A friend's is seen moving in their fingers. */
function Resting({ thing, at, tone, here }: Laid & { thing: LooseThing; here: Together | null }): React.JSX.Element {
  const { t } = useI18n();
  const pose = poseOf(thing);
  const [x, y, size, turn] = [useSharedValue(pose.x), useSharedValue(pose.y), useSharedValue(pose.size), useSharedValue(pose.turn)];
  const [from] = useState(pose.size);
  const spot = useMemo(() => ({ x, y, size, turn }), [x, y, size, turn]);
  const stands = useStands(spot, from, at, thing.kind !== 'note');
  const mark =
    thing.kind === 'note' ? (
      <Moving.View pointerEvents="none" style={[styles.corner, stands]} testID={`joint-resting-${thing.id}`}>
        <NoteMark note={{ ...thing.note, x: 0, y: 0 }} tone={tone} scale={at.scale * SHARP} label={thing.note.text} />
      </Moving.View>
    ) : (
      <Placed thing={thing} from={from} at={at} stands={stands}>
        <View pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel={nameOf(t, thing)} style={StyleSheet.absoluteFill} testID={`joint-resting-${thing.id}`} />
      </Placed>
    );
  return (
    <>
      <Follows id={thing.id} here={here ?? NOBODY} pose={pose} spot={spot} />
      {mark}
    </>
  );
}

function Follows({ id, here, pose, spot }: { id: string; here: Together; pose: Pose; spot: Spot }): null {
  const carried = useCarried(here, id);
  const reduce = useReducedMotion();
  const { x, y, size, turn } = carried ? { ...pose, ...carried, size: carried.size ?? pose.size } : pose;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const glide = { duration: reduce ? 0 : JOINT_LIVE_MS * 1.25, easing: Easing.linear };
    const go = (value: SharedValue<number>, to: number): void => value.set(withTiming(to, glide));
    go(spot.x, x);
    go(spot.y, y);
    go(spot.size, size);
    go(spot.turn, turn);
  }, [x, y, size, turn, reduce, spot]);
  return null;
}
/** Nobody carries anything of one's own but oneself. */
const NOBODY = { subscribe: () => () => undefined, carried: () => null } as unknown as Together;

/** A sticker or a print, laid out round the sheet's corner and moved from there. */
function Placed({ thing, from, at, stands, picked = false, children }: { thing: Exclude<LooseThing, { kind: 'note' }>; from: number; at: SheetAt; stands: ReturnType<typeof useStands>; picked?: boolean; children?: ReactNode }): React.JSX.Element {
  const { t } = useI18n();
  const base = at.scale * SHARP;
  const size = poseOf(thing).size;
  const tall = tallOf(thing);
  const [laid, side] = [from * base, size * base];
  // Drawn at the size it has now, inside a box as large as it had first, which is what the fingers stretch.
  const inside = { left: (laid - side) / 2, top: ((laid - side) * tall) / 2, width: side, height: side * tall, transform: [{ scale: from / size }] };
  return (
    <Moving.View pointerEvents="box-none" style={[styles.placed, { left: -laid / 2, top: (-laid * tall) / 2, width: laid, height: laid * tall }, picked && styles.lifted, stands]}>
      <View pointerEvents="box-none" style={[styles.placed, inside]}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {thing.kind === 'sticker' ? (
            <StickerArt kind={thing.sticker.kind} size={side} />
          ) : (
            <PaperPrint
              photo={{ picture: 0, x: size / 2, y: (size * tall) / 2, size, turn: 0 }}
              image={{ url: thing.picture?.url ?? null, width: thing.picture?.width ?? null, height: thing.picture?.height ?? null, alt: null }}
              waits={!thing.picture?.url}
              scale={base}
              place={t('roj.make.photo')}
            />
          )}
        </View>
        {children}
      </View>
    </Moving.View>
  );
}

const styles = StyleSheet.create({
  placed: { position: 'absolute' },
  corner: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  lifted: { zIndex: 1 },
});
