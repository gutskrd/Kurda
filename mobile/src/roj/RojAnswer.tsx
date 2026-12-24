import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { AccessibilityInfo, Animated, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROJ_REACTIONS, type RojReaction } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { reactionLabel } from '../chat/messageOptions';
import { useI18n } from '../i18n/I18nContext';
import { useParentalOff } from '../parental/supervision';
import { useDirection } from '../reports/direction';
import { springTo, timing } from '../theme/animate';
import { Icon } from '../theme/Icon';
import { KEYBOARD_ROOM } from '../theme/keyboard';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text, TextInput } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { noteReaction } from './store';

/**
 * Answering a friend's Roj, under it: a row of reactions, one tap each and no words needed, and a button to write
 * something, which goes to your chat with them. The words are written over the picture, so it is still seen.
 */

const LONGEST = 1000;
type Field = ComponentRef<typeof TextInput>;

export function RojAnswer({
  id,
  to,
  name,
  mine,
  onWriting,
  onSaid,
}: {
  id: string;
  /** whose Roj it is */
  to: string;
  name: string;
  mine: RojReaction | null;
  /** The field is open: the time waits. */
  onWriting: (writing: boolean) => void;
  /** Something to tell the reader, over the picture. */
  onSaid: (text: string) => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const chatOff = useParentalOff('chat');
  const [writing, setWriting] = useState(false);
  const [risen, setRisen] = useState<{ emoji: RojReaction; n: number } | null>(null);
  const field = useRef<Field>(null);

  const write = (on: boolean): void => {
    setWriting(on);
    onWriting(on);
  };

  const react = async (emoji: RojReaction): Promise<void> => {
    const next = mine === emoji ? null : emoji;
    noteReaction(id, next);
    if (next) setRisen((was) => ({ emoji: next, n: (was?.n ?? 0) + 1 }));
    const res = await client.put<{ reaction: RojReaction | null }>(`/roj/${id}/reaction`, { emoji: next });
    if (res.ok) return;
    noteReaction(id, mine);
    onSaid(describeError(res.error, t));
  };

  return (
    <>
      {risen ? <Risen key={risen.n} emoji={risen.emoji} onGone={() => setRisen(null)} /> : null}
      {writing ? (
        <Writing id={id} to={to} name={name} field={field} onDone={() => write(false)} onSaid={onSaid} />
      ) : (
        <View style={[styles.row, { flexDirection: dir.row, bottom: Math.max(insets.bottom, spacing.sm) }]}>
          <ReachGroup gap={0}>
            <View style={[styles.reactions, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('chat.reactions.label')}>
              {ROJ_REACTIONS.map((emoji) => (
                <Pressable
                  key={emoji}
                  onPress={() => void react(emoji)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: mine === emoji }}
                  accessibilityLabel={reactionLabel(t, emoji, mine)}
                  testID={`roj-react-${ROJ_REACTIONS.indexOf(emoji)}`}
                  style={({ pressed }) => [styles.reaction, mine === emoji && styles.chosen, pressed && styles.held]}
                >
                  <Text allowFontScaling={false} style={styles.emoji}>
                    {emoji}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ReachGroup>
          {chatOff ? null : <MediaGlassButton icon="chat" label={t('roj.write', { name })} size={48} onPress={() => write(true)} testID="roj-write" />}
        </View>
      )}
    </>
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
  const insets = useSafeAreaInsets();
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
    <KeyboardAvoidingView behavior={KEYBOARD_ROOM} style={StyleSheet.absoluteFill}>
      <Pressable onPress={onDone} accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.beside} testID="roj-write-away" />
      <View style={[styles.field, { flexDirection: dir.row, marginBottom: Math.max(insets.bottom, spacing.sm) }]}>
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
    </KeyboardAvoidingView>
  );
}

/** The chosen reaction, large over the picture for a moment as it goes up; not under Reduce Motion, where its button says it. */
function Risen({ emoji, onGone }: { emoji: RojReaction; onGone: () => void }): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const pop = useRef(new Animated.Value(0)).current;
  const go = useRef(new Animated.Value(0)).current;
  const gone = useRef(onGone);
  useEffect(() => {
    const run = Animated.sequence([springTo(pop, 1, 'bouncy'), timing(go, 1, 320)]);
    run.start(({ finished }) => {
      if (finished) gone.current();
    });
    return () => run.stop();
  }, [pop, go]);
  if (reduce) return null;
  return (
    <View style={styles.risen} pointerEvents="none">
      <Animated.View
        style={{
          opacity: go.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ translateY: go.interpolate({ inputRange: [0, 1], outputRange: [0, -90] }) }, { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
        }}
      >
        <Text allowFontScaling={false} style={styles.risenEmoji}>
          {emoji}
        </Text>
      </Animated.View>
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

const styles = StyleSheet.create({
  row: { position: 'absolute', left: spacing.ms, right: spacing.ms, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  reactions: { flexShrink: 1, borderRadius: radii.pill, backgroundColor: ON_MEDIA.veil, paddingHorizontal: 2 },
  reaction: { width: 46, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, flexShrink: 1 },
  chosen: { backgroundColor: 'rgba(255,255,255,0.32)' },
  held: { transform: [{ scale: 1.2 }] },
  emoji: { fontSize: typography.sizes.title },
  beside: { flex: 1 },
  field: { marginHorizontal: spacing.ms, alignItems: 'flex-end', gap: spacing.sm, borderRadius: radii.xl, backgroundColor: 'rgba(11,16,19,0.82)', borderWidth: 1, borderColor: ON_MEDIA.rim, padding: 4 },
  input: { flex: 1, minHeight: MIN_TOUCH_TARGET, maxHeight: 120, paddingHorizontal: spacing.ms, paddingVertical: 11, color: ON_MEDIA.ink, fontSize: typography.sizes.text },
  send: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, backgroundColor: ON_MEDIA.ink, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.45 },
  risen: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  risenEmoji: { fontSize: 112 },
  said: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  saidPill: { maxWidth: '80%', borderRadius: radii.xl, backgroundColor: 'rgba(11,16,19,0.82)', paddingHorizontal: spacing.md, paddingVertical: spacing.ms },
  saidText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center' },
});
