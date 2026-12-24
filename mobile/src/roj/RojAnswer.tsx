import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactElement, type RefObject } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROJ_MARKS, ROJ_NOW, type RojItem, type RojMark } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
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
import { PressableScale } from '../theme/MotionParts';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text, TextInput } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { FaceRound } from './FaceRound';
import type { FacesNow } from './faces';

/**
 * Answering a friend's Roj, under it: a row of faces, your own where you have made them, one tap each and no words
 * needed. A tap on the chosen one takes it off again, and holding one lets the row be changed: every one you made then
 * sways and carries a ✕, and a tap on it deletes it. Over the picture's corner stands a button to write something, which goes to your chat with them. The
 * words are written over the picture, so it is still seen.
 */

const LONGEST = 1000;
type Field = ComponentRef<typeof TextInput>;

export function RojAnswer({
  item,
  to,
  name,
  faces,
  room,
  offer,
  editing,
  onPick,
  onEditing,
  onDelete,
  onWriting,
  onSaid,
}: {
  item: RojItem;
  /** whose Roj it is */
  to: string;
  name: string;
  faces: FacesNow;
  /** What the screen leaves free under the picture. */
  room: number;
  /** The way from a card to what it shows: a visit to the garden, or the lessons. */
  offer: { label: string; icon: IconName; onPress: () => void } | null;
  /** The row is being changed. */
  editing: boolean;
  /** A tap: sends it, or takes the chosen one off. */
  onPick: (mark: RojMark) => void;
  onEditing: (editing: boolean) => void;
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
  const [writing, setWriting] = useState(false);
  const field = useRef<Field>(null);
  const mine = item.reaction;
  const lean = useSway(editing, dir.rtl);
  const change = (): void => {
    haptic('select');
    onEditing(true);
  };
  useHardwareBack(editing ? () => onEditing(false) : null);

  const write = (on: boolean): void => {
    setWriting(on);
    onWriting(on);
  };

  if (writing) return <Writing id={item.id} to={to} name={name} field={field} onDone={() => write(false)} onSaid={onSaid} />;

  const pitch = Math.min(WIDEST, (width - 2 * spacing.sm) / ROJ_MARKS.length);
  const round = Math.round(Math.min(ROUND, pitch - AIR));
  const foot = Math.max(insets.bottom, spacing.sm);
  return (
    <>
      {editing ? (
        <Pressable onPress={() => onEditing(false)} haptic={false} reach="none" accessibilityLabel={t('common.done')} style={StyleSheet.absoluteFill} testID="roj-react-done" />
      ) : null}
      <View style={[styles.row, { flexDirection: dir.row, bottom: foot }]} accessibilityRole="radiogroup" accessibilityLabel={t('chat.reactions.label')}>
        <ReachGroup gap={0}>
          {ROJ_MARKS.map((mark, at) => {
            const chosen = mine === mark;
            const kept = faces.face(mark);
            const face = chosen ? (item.reactionFace ?? null) : kept;
            const own = kept !== null || faces.plain(mark);
            const label = mark === ROJ_NOW ? t('roj.face.now') : t(face ? 'roj.face.mine' : 'chat.reactions.with', { emoji: mark });
            return (
              <PressableScale
                key={mark}
                onPress={() => (!editing ? onPick(mark) : own ? onDelete(mark) : onEditing(false))}
                onLongPress={own && !editing ? change : undefined}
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
                    <FaceRound
                      mark={mark}
                      face={face}
                      size={round}
                      ring={chosen}
                      empty={mark !== ROJ_NOW && faces.way(mark) === 'take'}
                      cross={editing && own}
                    />
                  </Fading>
                </Animated.View>
              </PressableScale>
            );
          })}
        </ReachGroup>
      </View>
      {editing || (chatOff && !offer) ? null : (
        <View style={[styles.over, { bottom: Math.max(room, foot + REACTION_H) + spacing.ms, flexDirection: dir.row }]} pointerEvents="box-none">
          {offer ? <ClayButton label={offer.label} icon={offer.icon} tone="primary" onPress={offer.onPress} testID="roj-offer" /> : null}
          <View style={styles.between} pointerEvents="none" />
          {chatOff ? null : <MediaGlassButton icon="chat" label={t('roj.write', { name })} size={WRITE} onPress={() => write(true)} testID="roj-write" />}
        </View>
      )}
    </>
  );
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

/** What was sent, large over the picture for a moment as it goes up; not under Reduce Motion, where its round says it. */
export function RojRisen({ mark, face, onGone }: { mark: RojMark; face: string | null; onGone: () => void }): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const pop = useRef(new Animated.Value(0)).current;
  const go = useRef(new Animated.Value(0)).current;
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });
  useEffect(() => {
    const run = Animated.sequence([springTo(pop, 1, 'bouncy'), timing(go, 1, 320, { delay: face ? 260 : 0 })]);
    run.start(({ finished }) => {
      if (finished) gone.current();
    });
    return () => run.stop();
  }, [pop, go, face]);
  if (reduce) return null;
  return (
    <View style={styles.risen} pointerEvents="none">
      <Animated.View
        style={{
          opacity: go.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ translateY: go.interpolate({ inputRange: [0, 1], outputRange: [0, -90] }) }, { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
        }}
      >
        <FaceRound mark={mark} face={face} size={face ? RISEN_FACE : RISEN} ground="none" />
      </Animated.View>
    </View>
  );
}
const RISEN = 150;
const RISEN_FACE = 220;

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
const WRITE = 52;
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
  reaction: { height: REACTION_H, alignItems: 'center', justifyContent: 'center' },
  over: { position: 'absolute', left: spacing.ms, right: spacing.ms, alignItems: 'center' },
  between: { flex: 1 },
  beside: { flex: 1 },
  field: { marginHorizontal: spacing.ms, alignItems: 'flex-end', gap: spacing.sm, borderRadius: radii.xl, backgroundColor: 'rgba(11,16,19,0.82)', borderWidth: 1, borderColor: ON_MEDIA.rim, padding: 4 },
  input: { flex: 1, minHeight: MIN_TOUCH_TARGET, maxHeight: 120, paddingHorizontal: spacing.ms, paddingVertical: 11, color: ON_MEDIA.ink, fontSize: typography.sizes.text },
  send: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, backgroundColor: ON_MEDIA.ink, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.45 },
  risen: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  said: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  saidPill: { maxWidth: '80%', borderRadius: radii.xl, backgroundColor: 'rgba(11,16,19,0.82)', paddingHorizontal: spacing.md, paddingVertical: spacing.ms },
  saidText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center' },
});
