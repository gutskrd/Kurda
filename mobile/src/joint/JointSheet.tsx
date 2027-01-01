import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  JOINT_LIVE_MS, PAPER_H, PAPER_W, thingsOn,
  type JointBoard, type JointChange, type JointLive, type JointPerson, type JointPicture, type JointThing, type JointWhat, type PaperNote, type PaperStroke,
} from '@kurda/shared';
import { generateRequestId } from '../api/client';
import { DrawSheet, type SheetHandle } from '../draw/DrawSheet';
import type { LiveLine } from '../draw/useHand';
import type { Tools } from '../draw/useTools';
import { useI18n } from '../i18n/I18nContext';
import { HeldControls } from '../letters/HeldControls';
import { useSteady } from '../theme/useSteady';
import { roomToDraw } from './desk';
import { FriendLines } from './FriendLines';
import { Hands } from './Hands';
import { LooseThings, isLoose, putAt, tallOf, type LooseThing, type Picked } from './Loose';
import { besideOf } from './places';
import { ThrownFaces } from './Thrown';
import type { Together } from './together';

/**
 * One page of a board made together, under this phone's hand (draw/DrawSheet.tsx): what everybody drew as one drawing, the
 * photos under it and the notes and stickers over it, the lines growing under the others' pens, and their faces. The hand
 * draws, or with no tool in it takes its own things and moves the sheet.
 */

/** A photo of one's own still on its way up. */
export interface PhotoComing {
  id: string;
  page: string;
  picture: JointPicture;
  photo: Extract<JointWhat, { kind: 'photo' }>['photo'];
}

export interface JointSheetProps {
  ref?: Ref<SheetHandle>;
  board: JointBoard;
  page: string;
  me: string;
  /** Everybody else on the board. */
  others: readonly JointPerson[];
  here: Together;
  tools: Tools;
  /** The hand draws; otherwise it takes what lies there. */
  drawing: boolean;
  /** Nothing may be changed now, only looked at. */
  still: boolean;
  /** The note being written, in place of the one on the board. */
  writing: { id: string; note: PaperNote } | null;
  coming: readonly PhotoComing[];
  /** This phone's own copies of its photos, by their key. */
  own: ReadonlyMap<string, JointPicture>;
  picked: string | null;
  onPick: (thing: LooseThing | null) => void;
  /** One of this person's notes was tapped, to be written on. */
  onWrite: (id: string, note: PaperNote) => void;
  onChange: (changes: readonly JointChange[]) => void;
  /** The note being written was carried elsewhere. */
  onNote: (note: PaperNote) => void;
  onUndo: () => void;
  onRedo: () => void;
  onTaken: () => void;
  say: (live: Partial<JointLive>) => void;
  label: string;
  children?: ReactNode;
}

/** The thing where it is in the finger. */
function carriedTo(thing: LooseThing, { x, y, size, turn }: NonNullable<JointLive['held']>): LooseThing {
  return { ...thing, ...putAt(thing, { x, y, size: size ?? 1, turn }) } as LooseThing;
}

const tenth = (v: number): number => Math.round(v * 10) / 10;

/**
 * The lines as the sheet draws them: each person's carry a number of their own (this hand's none), so an eraser goes over
 * its own hand's only. The same list while nobody drew, so the drawing is not painted again when a sticker moves.
 */
function useHanded(lines: ReadonlyArray<Extract<JointThing, { kind: 'line' }>>, me: string, others: readonly JointPerson[]): readonly PaperStroke[] {
  const handed = useRef(new WeakMap<PaperStroke, { hand: number; stroke: PaperStroke }>());
  const all = lines.map(({ line, by }) => {
    const hand = by === me ? 0 : others.findIndex((person) => person.id === by) + 1 || others.length + 1;
    if (hand === 0) return line;
    const known = handed.current.get(line);
    if (known?.hand === hand) return known.stroke;
    const stroke = { ...line, hand };
    handed.current.set(line, { hand, stroke });
    return stroke;
  });
  const was = useRef(all);
  if (was.current.length !== all.length || all.some((stroke, i) => stroke !== was.current[i])) was.current = all;
  return was.current;
}

export function JointSheet({
  ref, board, page, me, others, here, tools, drawing, still, writing, coming, own, picked, onPick, onWrite, onChange, onNote, onUndo, onRedo, onTaken, say, label, children,
}: JointSheetProps): React.JSX.Element {
  const { t } = useI18n();
  const { paper } = board;
  const on = useMemo(() => thingsOn(board, page), [board, page]);

  // ── the drawing

  const lines = on.filter((thing): thing is Extract<JointThing, { kind: 'line' }> => thing.kind === 'line');
  const strokes = useHanded(lines, me, others);
  const room = roomToDraw(board, page);

  /** A line has its name from its first point, so the others know it again when it is laid. */
  const names = useRef(new Map<number, string>());
  const nameOf = (n: number): string => {
    const known = names.current.get(n) ?? generateRequestId();
    names.current.set(n, known);
    return known;
  };
  const grew = (n: number, from: number, points: number[]): void => {
    const { pen } = tools;
    const at: [number, number] = [tenth(points[points.length - 2]!), tenth(points[points.length - 1]!)];
    if (!pen || pen.tool === 'eraser') return say({ page, doing: 'line', at });
    say({ page, doing: 'line', at, line: { id: nameOf(n), from, points: points.map(tenth), ...(from === 0 ? { look: { tool: pen.tool, color: pen.color, width: pen.width } } : {}) } });
  };
  useEffect(() => here.laid((id) => board.things.has(id)), [here, board]);

  // ── what lies loose on it

  const loose = useMemo(() => {
    const lies = on.filter(isLoose).map((thing): LooseThing => {
      if (thing.kind === 'photo' && own.has(thing.mediaKey)) return { ...thing, picture: own.get(thing.mediaKey) };
      return thing.kind === 'note' && thing.id === writing?.id ? { ...thing, note: writing.note } : thing;
    });
    const most = on.length > 0 ? on[on.length - 1]!.n : 0;
    if (writing && !lies.some((thing) => thing.id === writing.id)) lies.push({ kind: 'note', note: writing.note, id: writing.id, page, by: me, n: most + 1 });
    for (const { id, picture, photo } of coming.filter((one) => one.page === page)) lies.push({ kind: 'photo', photo, mediaKey: '', picture, id, page, by: '', n: most + 1 });
    return { prints: lies.filter((thing) => thing.kind === 'photo'), over: lies.filter((thing) => thing.kind !== 'photo') };
  }, [on, own, writing, coming, page, me]);
  const [held, setHeld] = useState<Picked | null>(null);
  const inHand = held && held.id === picked && !drawing && !still ? [...loose.prints, ...loose.over].find((thing) => thing.id === picked) : undefined;

  const things = {
    me,
    picked,
    active: !drawing && !still,
    here,
    tone: paper.tone,
    onPick: (id: string): void => {
      const thing = [...loose.prints, ...loose.over].find((one) => one.id === id);
      if (!thing) return;
      say({ page, doing: thing.kind, at: besideOf(thing) });
      onPick(thing);
    },
    onOpen: (id: string): void => {
      const thing = loose.over.find((one) => one.id === id);
      if (thing?.kind === 'note') onWrite(thing.id, thing.note);
    },
    onSeen: setHeld,
    onPut: (thing: LooseThing, what: JointWhat): void => {
      if (what.kind === 'note' && thing.id === writing?.id) return onNote(what.note);
      onChange([{ put: { id: thing.id, page, ...what } }]);
      say({ page, doing: thing.kind, at: besideOf({ ...thing, ...what } as LooseThing) });
    },
    onCarry: (thing: LooseThing, at: NonNullable<JointLive['held']>): void => say({ page, doing: thing.kind, at: besideOf(carriedTo(thing, at)), held: at }),
  };

  return (
    <DrawSheet
      ref={ref}
      paper={paper}
      length={PAPER_H}
      label={label}
      // The keyboard leaves little of the page: the words being written stay in the middle of what is left.
      near={writing ? { x: PAPER_W / 2, y: writing.note.y } : null}
      strokes={strokes}
      does={drawing && !still ? (tools.pen ?? 'pour') : 'move'}
      paint={tools.paint}
      room={room.points}
      linesLeft={room.strokes}
      onStroke={(stroke, n) => {
        const id = n === null ? generateRequestId() : nameOf(n);
        onChange([{ put: { id, page, kind: 'line', line: stroke } }]);
        const { points } = stroke;
        say({ page, doing: 'line', at: [points[points.length - 2]!, points[points.length - 1]!] });
      }}
      onRepaint={(at) => {
        const line = lines[at];
        if (line) onChange([{ put: { id: line.id, page, kind: 'line', line: { ...line.line, color: tools.paint } } }]);
      }}
      onTap={(x, y) => {
        onPick(null);
        say({ page, doing: 'look', at: [tenth(x), tenth(y)] });
      }}
      onUndo={onUndo}
      onRedo={onRedo}
      onTaken={onTaken}
      onLines={(growing) => <TellLines lines={growing} onGrew={grew} />}
      under={(at) => <LooseThings {...things} things={loose.prints} at={at} />}
      over={(at) => (
        <>
          <FriendLines here={here} page={page} tone={paper.tone} length={PAPER_H} at={at} />
          <LooseThings {...things} things={loose.over} at={at} />
        </>
      )}
      things={(at) => (
        <>
          {inHand && inHand.kind !== 'note' ? (
            <HeldControls
              key={held!.thing.key}
              thing={held!.thing}
              holding={held!.holding}
              scale={at.scale}
              at={at.frame}
              view={at.view}
              tall={tallOf(inHand)}
              removeLabel={t(inHand.kind === 'sticker' ? 'letters.sticker.remove' : 'joint.photo.remove')}
              onRemove={() => {
                onChange([{ take: inHand.id }]);
                onPick(null);
              }}
              testID="joint-held"
            />
          ) : null}
          <Hands here={here} people={others} page={page} at={at} />
          <ThrownFaces here={here} people={others} page={page} at={at} />
        </>
      )}
      testID="joint"
    >
      {children}
    </DrawSheet>
  );
}

/** Hands on what is new of the line under the finger, no more often than it is told to the others. */
function TellLines({ lines, onGrew }: { lines: SharedValue<LiveLine[]>; onGrew: (n: number, from: number, points: number[]) => void }): null {
  const grew = useSteady(onGrew);
  const said = useSharedValue({ n: -1, points: 0, at: 0 });
  useAnimatedReaction(
    () => {
      const all = lines.get();
      const one = all[all.length - 1];
      return one && !one.neat ? { n: one.n, points: one.line.points.length } : null;
    },
    (now) => {
      if (!now) return;
      const was = said.get();
      const from = was.n === now.n ? was.points : 0;
      const time = Date.now();
      if (now.points <= from || (was.n === now.n && time - was.at < JOINT_LIVE_MS * 0.9)) return;
      const line = lines.get().find((one) => one.n === now.n)?.line;
      if (!line) return;
      said.set({ n: now.n, points: now.points, at: time });
      scheduleOnRN(grew, now.n, from / 2, line.points.slice(from));
    },
  );
  return null;
}
