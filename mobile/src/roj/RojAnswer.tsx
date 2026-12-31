import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROJ_NOW, type AnySticker, type RojItem, type RojMark } from '@kurda/shared';
import { StickerButton } from '../chat/StickerButton';
import { decorative, MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { keep, useKept } from '../api/kept';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useParentalOff } from '../parental/supervision';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { MediaGlassButton, MediaGlassField, ON_MEDIA } from '../theme/MediaGlass';
import { PressableScale } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text, TextInput } from '../theme/Text';
import { usePageWidth } from '../theme/pageWidth';
import { radii, spacing, typography } from '../theme/tokens';
import { FACE_ROW, FaceRow, useComing, type FaceRowState } from './FaceRow';
import { FaceRound } from './FaceRound';
import type { FacesNow } from './faces';
import type { Stage } from './stage';

/**
 * Answering somebody's Roj, under it: for a friend's, a field to write to them, which goes to your chat, then a smile and the
 * way to pass it on. The first two are there only where its owner lets you. The smile brings in the row of faces
 * (FaceRow.tsx), and the face sent stands where the answer is kept. Words are written over the picture, so it is still seen.
 */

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
  onShare,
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
  row: FaceRowState;
  /** A tap: sends it, or takes the chosen one off. */
  onPick: (mark: RojMark) => void;
  onRow: (row: FaceRowState) => void;
  /** The answer given, to be looked at. */
  onMine: () => void;
  /** One of the reader's own, to be made anew at the next tap. */
  onDelete: (mark: RojMark) => void;
  /** The field is open: the time waits. */
  onWriting: (writing: boolean) => void;
  /** Passing it on to friends; undefined where the reader has nobody to send it to. */
  onShare?: () => void;
  /** Something to tell the reader, over the picture. */
  onSaid: (text: string) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const width = usePageWidth();
  const chatOff = useParentalOff('chat');
  const [writing, setWriting] = useState(false);
  const field = useRef<Field>(null);
  const mine = item.reaction;
  const coming = useComing(row !== 'shut');
  // The next Roj starts with its faces away.
  useEffect(() => () => onRow('shut'), [onRow]);

  const write = (on: boolean): void => {
    setWriting(on);
    onWriting(on);
  };

  if (writing) return <Writing id={item.id} to={to} name={name} field={field} onDone={() => write(false)} onSaid={onSaid} />;

  const foot = Math.max(insets.bottom, spacing.sm);
  const side = stage.left + spacing.ms;
  const tools = { transform: [{ scale: coming.away }] };
  return (
    <>
      <View style={[styles.tools, { flexDirection: dir.row, bottom: foot, left: side, right: side }]} pointerEvents={row === 'shut' ? 'box-none' : 'none'} {...(row === 'shut' ? {} : decorative())}>
        {mine ? (
          <Animated.View style={tools}>
            <PressableScale onPress={onMine} accessibilityRole="button" accessibilityLabel={mine === ROJ_NOW ? t('roj.face.yours') : `${t('roj.face.yours')} ${mine}`} testID="roj-react-mine" style={styles.mine}>
              <FaceRound mark={mine} face={item.reactionFace ?? null} size={TOOL} />
            </PressableScale>
          </Animated.View>
        ) : null}
        {chatOff || item.mayWrite === false ? (
          <View style={styles.between} pointerEvents="none" />
        ) : (
          <Animated.View style={[styles.between, { opacity: coming.away }]}>
            <MediaGlassField words={t('roj.write', { name })} height={TOOL} onPress={() => write(true)} testID="roj-write" />
          </Animated.View>
        )}
        {item.mayReact === false ? null : (
          <Animated.View style={tools}>
            <MediaGlassButton icon="smiley-fill" iconSize={MARK} label={t('chat.reactions.pick')} size={TOOL} onPress={() => onRow('open')} testID="roj-react-open" />
          </Animated.View>
        )}
        {onShare ? (
          <Animated.View style={tools}>
            <MediaGlassButton icon="share" iconSize={MARK} label={t('share.title')} size={TOOL} onPress={onShare} testID="roj-share" />
          </Animated.View>
        ) : null}
      </View>
      <FaceRow
        mine={mine}
        mineFace={item.reactionFace ?? null}
        faces={faces}
        row={row}
        coming={coming}
        width={width}
        bottom={foot}
        onPick={onPick}
        onRow={onRow}
        onDelete={onDelete}
      />
      {offer && row === 'shut' ? (
        <View style={[styles.over, { bottom: Math.max(stage.below, foot + FACE_ROW) + spacing.ms, left: side, right: side, flexDirection: dir.row }]} pointerEvents="box-none">
          <ClayButton label={offer.label} icon={offer.icon} tone="primary" onPress={offer.onPress} testID="roj-offer" />
        </View>
      ) : null}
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
  const { bottom, behind } = useBarRoom(spacing.sm);
  // A tap beside the field closes it, and what was begun is still there the next time.
  const begun = `roj-answer:${id}`;
  const [text, setText] = useKept(begun, '');
  const [sending, setSending] = useState(false);
  const ready = text.trim() !== '' && !sending;

  const send = async (said: { body: string } | { sticker: AnySticker }): Promise<void> => {
    if (sending) return;
    setSending(true);
    const res = await client.post(`/chat/${to}/messages`, { ...said, rojId: id });
    setSending(false);
    if (!res.ok) {
      onSaid(describeError(res.error, t));
      return;
    }
    if ('body' in said) keep(begun, '');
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
            selectionColor={ON_MEDIA.ink}
            value={text}
            onChangeText={setText}
            maxLength={LONGEST}
            multiline
            placeholder={t('roj.write', { name })}
            placeholderTextColor="rgba(255,255,255,0.7)"
            accessibilityLabel={t('roj.write', { name })}
            style={[styles.input, dir.own]}
            testID="roj-write-field"
          />
          {text.trim() === '' ? <StickerButton onPick={(sticker) => void send({ sticker })} made={false} color={ON_MEDIA.ink} testID="roj-write-sticker" /> : null}
          <Pressable
            onPress={() => void send({ body: text.trim() })}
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

/** The smile, the button to write, and the answer given. */
const TOOL = 48;
const MARK = 26;

const styles = StyleSheet.create({
  tools: { position: 'absolute', height: FACE_ROW, alignItems: 'center', gap: spacing.ms },
  mine: { width: TOOL, height: TOOL },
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
