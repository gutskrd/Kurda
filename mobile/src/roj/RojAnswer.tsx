import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactElement, type RefObject } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROJ_MARKS, ROJ_NOW, type RojItem, type RojMark } from '@kurda/shared';
import { decorative, MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useHardwareBack } from '../navigation/hardwareBack';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useParentalOff } from '../parental/supervision';
import { useDirection } from '../reports/direction';
import { springTo, timing } from '../theme/animate';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { duration } from '../theme/motion';
import { PressableScale } from '../theme/MotionParts';
import { fetchAhead } from '../theme/Picture';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text, TextInput } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { FaceRound } from './FaceRound';
import type { FacesNow } from './faces';
import type { Stage } from './stage';

/**
 * Answering somebody's Roj, under it: a smile, and beside it, for a friend's, a button to write something, which goes to
 * your chat with them. Each is there only where its owner lets you. The smile brings in a row of faces, your own where you have made them; one tap sends one, the row goes back the
 * way it came and the face stands where the answer is kept. A tap on the chosen one takes it off again, and holding one
 * lets the row be changed: every one you made then sways and carries a ✕, and a tap on it deletes it. Words are written
 * over the picture, so it is still seen.
 */

/** The faces: behind the smile, there to pick from, or there to be changed. */
export type FaceRow = 'shut' | 'open' | 'change';

const LONGEST = 1000;
type Field = ComponentRef<typeof TextInput>;

export function RojAnswer({
  item,
  to,
  name,
  faces,
  stage,
  offer,
  row,
  onPick,
  onRow,
  onMine,
  onDelete,
  onWriting,
  onSaid,
}: {
  item: RojItem;
  /** whose Roj it is */
  to: string;
  name: string;
  faces: FacesNow;
  /** Where the picture lies: what belongs to it keeps to its sides, and what is under it to the room there. */
  stage: Stage;
  /** The way from a card to what it shows: a visit to the garden, or the lessons. */
  offer: { label: string; icon: IconName; onPress: () => void } | null;
  row: FaceRow;
  /** A tap: sends it, or takes the chosen one off. */
  onPick: (mark: RojMark) => void;
  onRow: (row: FaceRow) => void;
  /** The answer given, to be looked at. */
  onMine: () => void;
  /** One of the reader's own, to be made anew at the next tap. */
  onDelete: (mark: RojMark) => void;
  /** The field is open: the time waits. */
  onWriting: (writing: boolean) => void;
  /** Something to tell the reader, over the picture. */
  onSaid: (text: string) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const chatOff = useParentalOff('chat');
  const still = useReducedMotion();
  const [writing, setWriting] = useState(false);
  const field = useRef<Field>(null);
  const mine = item.reaction;
  const changing = row === 'change';
  const lean = useSway(changing, dir.rtl);
  const { come, here } = useComing(row !== 'shut');
  const change = (): void => {
    haptic('select');
    onRow('change');
  };
  /** One step back: from changing the faces to picking one, and from there to the smile. */
  const back = (): void => onRow(changing ? 'open' : 'shut');
  useHardwareBack(row === 'shut' ? null : back);
  // The next Roj starts with its faces away.
  useEffect(() => () => onRow('shut'), [onRow]);
  // The faces are there with the row, not a moment after it.
  const kept = ROJ_MARKS.map((mark) => faces.face(mark)).filter((face) => face !== null).join(' ');
  useEffect(() => fetchAhead(kept.split(' ')), [kept]);

  const write = (on: boolean): void => {
    setWriting(on);
    onWriting(on);
  };

  if (writing) return <Writing id={item.id} to={to} name={name} field={field} onDone={() => write(false)} onSaid={onSaid} />;

  const pitch = Math.min(WIDEST, (width - 2 * spacing.sm) / ROJ_MARKS.length);
  const round = Math.round(Math.min(ROUND, pitch - AIR));
  const foot = Math.max(insets.bottom, spacing.sm);
  const side = stage.left + spacing.ms;
  const tools = { transform: [{ scale: come.interpolate({ inputRange: [0, CLEAR], outputRange: [1, 0], extrapolate: 'clamp' }) }] };
  return (
    <>
      {row === 'shut' ? null : (
        <Pressable onPress={back} haptic={false} reach="none" accessibilityRole="button" accessibilityLabel={t(changing ? 'common.done' : 'common.close')} style={StyleSheet.absoluteFill} testID={changing ? 'roj-react-done' : 'roj-react-shut'} />
      )}
      <View style={[styles.tools, { flexDirection: dir.row, bottom: foot, left: side, right: side }]} pointerEvents={row === 'shut' ? 'box-none' : 'none'} {...(row === 'shut' ? {} : decorative())}>
        {mine ? (
          <Animated.View style={tools}>
            <PressableScale onPress={onMine} accessibilityRole="button" accessibilityLabel={mine === ROJ_NOW ? t('roj.face.yours') : `${t('roj.face.yours')} ${mine}`} testID="roj-react-mine" style={styles.mine}>
              <FaceRound mark={mine} face={item.reactionFace ?? null} size={TOOL} />
            </PressableScale>
          </Animated.View>
        ) : null}
        <View style={styles.between} pointerEvents="none" />
        {chatOff || item.mayWrite === false ? null : (
          <Animated.View style={tools}>
            <MediaGlassButton icon="chat" iconSize={MARK} label={t('roj.write', { name })} size={TOOL} onPress={() => write(true)} testID="roj-write" />
          </Animated.View>
        )}
        {item.mayReact === false ? null : (
          <Animated.View style={tools}>
            <MediaGlassButton icon="smiley" iconSize={MARK} label={t('chat.reactions.pick')} size={TOOL} onPress={() => onRow('open')} testID="roj-react-open" />
          </Animated.View>
        )}
      </View>
      {here ? (
        <Animated.View
          style={[
            styles.row,
            { flexDirection: dir.row, bottom: foot },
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
            {ROJ_MARKS.map((mark, at) => {
              const chosen = mine === mark;
              const made = faces.face(mark);
              const face = chosen ? (item.reactionFace ?? null) : made;
              const own = made !== null || faces.plain(mark);
              const label = mark === ROJ_NOW ? t('roj.face.now') : t(face ? 'roj.face.mine' : 'chat.reactions.with', { emoji: mark });
              return (
                <PressableScale
                  key={mark}
                  onPress={() => (!changing ? onPick(mark) : own ? onDelete(mark) : onRow('open'))}
                  onLongPress={own && !changing ? change : undefined}
                  delayLongPress={HOLD_MS}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: chosen }}
                  accessibilityLabel={label}
                  accessibilityActions={own ? [{ name: 'delete', label: t('common.delete') }] : undefined}
                  onAccessibilityAction={own ? () => onDelete(mark) : undefined}
                  testID={`roj-react-${at}`}
                  style={[styles.reaction, { width: pitch }]}
                >
                  <Animated.View style={own && { transform: [{ rotate: lean }] }}>
                    <Fading face={face} mark={mark} size={round}>
                      <FaceRound mark={mark} face={face} size={round} ring={chosen} empty={mark !== ROJ_NOW && faces.way(mark) === 'take'} cross={changing && own} />
                    </Fading>
                  </Animated.View>
                </PressableScale>
              );
            })}
          </ReachGroup>
        </Animated.View>
      ) : null}
      {offer && row === 'shut' ? (
        <View style={[styles.over, { bottom: Math.max(stage.below, foot + REACTION_H) + spacing.ms, left: side, right: side, flexDirection: dir.row }]} pointerEvents="box-none">
          <ClayButton label={offer.label} icon={offer.icon} tone="primary" onPress={offer.onPress} testID="roj-offer" />
        </View>
      ) : null}
    </>
  );
}

/**
 * The row coming in from the side the smile is on, and going back there: `come` runs from 0 to 1 and back from wherever
 * it is, and `here` stays true until it is gone. Under Reduce Motion it only fades.
 */
function useComing(on: boolean): { come: Animated.Value; here: boolean } {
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
  return { come, here };
}

/**
 * How the rounds sway while the row is being changed: from upright over to one side and back, all to one beat. Each
 * there-and-back is a single timing with its easing written into the interpolation, because only that loops wholly on
 * the native side, without a wait for JavaScript at either end. Upright under Reduce Motion.
 */
function useSway(on: boolean, rtl: boolean): Animated.AnimatedInterpolation<string> {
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
function Fading({ face, mark, size, children }: { face: string | null; mark: RojMark; size: number; children: ReactElement }): React.JSX.Element {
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

/** The words for a friend, over the picture and above the keyboard. A tap beside it puts it away. */
function Writing({
  id,
  to,
  name,
  field,
  onDone,
  onSaid,
}: {
  id: string;
  to: string;
  name: string;
  field: RefObject<Field | null>;
  onDone: () => void;
  onSaid: (text: string) => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const dir = useDirection();
  const { bottom, behind } = useBarRoom(spacing.sm);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const ready = text.trim() !== '' && !sending;

  const send = async (): Promise<void> => {
    if (!ready) return;
    setSending(true);
    const res = await client.post(`/chat/${to}/messages`, { body: text.trim(), rojId: id });
    setSending(false);
    if (!res.ok) {
      onSaid(describeError(res.error, t));
      return;
    }
    onSaid(t('roj.sent'));
    onDone();
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <KeyboardFollow behind={behind}>
        <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.beside} testID="roj-write-away" />
        <View style={[styles.field, { flexDirection: dir.row, marginBottom: bottom }]}>
          <TextInput
            ref={field}
            autoFocus
            value={text}
            onChangeText={setText}
            maxLength={LONGEST}
            multiline
            placeholder={t('roj.write', { name })}
            placeholderTextColor="rgba(255,255,255,0.7)"
            accessibilityLabel={t('roj.write', { name })}
            style={[styles.input, dir.free]}
            testID="roj-write-field"
          />
          <Pressable
            onPress={() => void send()}
            disabled={!ready}
            accessibilityRole="button"
            accessibilityLabel={t('chat.send')}
            accessibilityState={{ disabled: !ready }}
            testID="roj-send"
            style={[styles.send, !ready && styles.off]}
          >
            <Icon name="send" size={22} color="#17242B" />
          </Pressable>
        </View>
      </KeyboardFollow>
    </View>
  );
}

/** A short line over the picture (sent, refused), said to a screen reader too; it goes by itself. */
export function RojSaid({ text, onGone }: { text: string | null; onGone: () => void }): React.JSX.Element | null {
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  useEffect(() => {
    if (!text) return;
    AccessibilityInfo.announceForAccessibility(text);
    const timer = setTimeout(() => gone.current(), SAID_MS);
    return () => clearTimeout(timer);
  }, [text]);
  if (!text) return null;
  return (
    <View style={styles.said} pointerEvents="none">
      <View style={styles.saidPill}>
        <Text style={styles.saidText}>{text}</Text>
      </View>
    </View>
  );
}
const SAID_MS = 2200;

/** The room each reaction takes across a wide screen, the round in it, and the air between two of them. */
const WIDEST = 56;
const ROUND = 44;
const AIR = 11;
const REACTION_H = 60;
/** The smile, the button to write, and the answer given. */
const TOOL = 48;
/** How far the row is on its way when it has cleared the buttons, which it never crosses. */
const CLEAR = 0.12;
const MARK = 26;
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
  tools: { position: 'absolute', height: REACTION_H, alignItems: 'center', gap: spacing.ms },
  mine: { width: TOOL, height: TOOL },
  reaction: { height: REACTION_H, alignItems: 'center', justifyContent: 'center' },
  over: { position: 'absolute', alignItems: 'center' },
  between: { flex: 1 },
  beside: { flex: 1 },
  field: { marginHorizontal: spacing.ms, alignItems: 'flex-end', gap: spacing.sm, borderRadius: radii.xl, backgroundColor: 'rgba(11,16,19,0.82)', borderWidth: 1, borderColor: ON_MEDIA.rim, padding: 4 },
  input: { flex: 1, minHeight: MIN_TOUCH_TARGET, maxHeight: 120, paddingHorizontal: spacing.ms, paddingVertical: 11, color: ON_MEDIA.ink, fontSize: typography.sizes.text },
  send: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, backgroundColor: ON_MEDIA.ink, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.45 },
  said: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  saidPill: { maxWidth: '80%', borderRadius: radii.xl, backgroundColor: 'rgba(11,16,19,0.82)', paddingHorizontal: spacing.md, paddingVertical: spacing.ms },
  saidText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center' },
});
