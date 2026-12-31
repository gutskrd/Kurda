import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { dateText, ROJ_MEMORIES_MAX, ROJ_MEMORY_ITEMS_MAX, ROJ_MEMORY_TITLE_MAX, type RojMemory, type RojMemoryOpen, type RojSeenBy } from '@kurda/shared';
import { decorative, MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useClock } from '../i18n/useClock';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { lastSeen } from '../social/time';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { heldRow } from '../theme/MotionParts';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { changeMemory, newMemory, readMemories } from './memories';
import { FaceRound } from './FaceRound';
import { reactionLabel, type Reactor } from './RojFaces';
import { MemoryRound, RoundButton } from './MemoryRound';
import { EmptyState } from '../theme/EmptyState';
import { AskWhenBack } from '../net/backOnline';
import { useOfflineLine } from '../net/saysOffline';

/** The sheets over a day: what can be done with it, who saw it, and keeping it as a memory. */

export interface RojAction {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

export function RojActionRow({ action }: { action: RojAction }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const ink = action.destructive ? colors.danger : colors.textPrimary;
  return (
    <Pressable
      onPress={action.onPress}
      accessibilityRole="button"
      accessibilityLabel={action.label}
      testID={`roj-action-${action.key}`}
      style={({ pressed }) => [styles.action, { flexDirection: dir.row }, pressed && heldRow(colors.controlTrack)]}
    >
      <Icon name={action.icon} size={24} color={ink} />
      <Text style={[styles.actionText, dir.text, { color: ink }]}>{action.label}</Text>
    </Pressable>
  );
}

/** What can be done with this one: each a picture and a few words, large enough for a thumb. */
export function RojActions({
  visible,
  title,
  plain,
  note,
  actions,
  onClose,
}: {
  visible: boolean;
  title: string;
  /** Only the actions, the title kept for screen readers: what a “⋯” opens. */
  plain?: boolean;
  /** A line under the title, for what one of them means. */
  note?: string;
  actions: readonly RojAction[];
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} plain={plain} testID="roj-actions">
      {note ? <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{note}</Text> : null}
      {actions.map((a) => (
        <RojActionRow key={a.key} action={a} />
      ))}
    </BottomSheet>
  );
}

/**
 * Who opened it, with the face or the emoji they answered: whoever answered first of all. Only its owner sees this, and
 * an owner under 18 only who answered.
 */
export function RojSeenSheet({
  id,
  onClose,
  onOpenUser,
  onOpenFace,
}: {
  id: string | null;
  onClose: () => void;
  onOpenUser: (userId: string) => void;
  /** A face was tapped: everyone who answered, and which of them. */
  onOpenFace: (people: readonly RojSeenBy[], at: number) => void;
}): React.JSX.Element {
  const { client, user } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const [state, setState] = useState<{ id: string; people: RojSeenBy[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useOfflineLine(failed);

  const read = useCallback(async (): Promise<void> => {
    if (!id) return;
    setFailed(null);
    const res = await client.get<{ people: RojSeenBy[] }>(`/roj/${id}/seen`);
    if (res.ok) setState({ id, people: res.data.people });
    else setFailed(describeError(res.error, t));
  }, [client, id, t]);
  useEffect(() => void read(), [read]);
  const people = state && state.id === id ? state.people : null;
  const answered = people?.filter((p) => p.reacted !== null) ?? [];

  return (
    <BottomSheet visible={id !== null} onClose={onClose} title={t(user?.minor ? 'chat.reactions.label' : 'roj.seenBy')} icon={user?.minor ? 'smiley' : 'eye'} contentStyle={styles.flush} testID="roj-seen">
      <SheetScrollView contentContainerStyle={styles.list}>
        {people === null ? (
          failed ? (
            <View style={styles.middle}>
              <AskWhenBack ask={() => void read()} />
              <Text style={[styles.soft, { color: colors.textSecondary }]}>{failed}</Text>
              <ClayButton label={t('common.retry')} onPress={() => void read()} />
            </View>
          ) : (
            <Loading style={styles.middle} />
          )
        ) : people.length === 0 ? (
          <EmptyState scene="hare" title={t('roj.seenByNone')} part />
        ) : (
          people.map((p) => <SeenLine key={p.user.id} person={p} onPerson={() => onOpenUser(p.user.id)} onFace={() => onOpenFace(answered, answered.indexOf(p))} />)
        )}
      </SheetScrollView>
    </BottomSheet>
  );
}

/** One person in such a list: who, when, and the face or emoji they answered with, which opens large. */
export function SeenLine({ person, onPerson, onFace }: { person: Reactor; onPerson: () => void; onFace: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const name = person.user.displayName || person.user.username;
  const { reacted, seenAt } = person;
  const when = useClock((now) => (seenAt ? lastSeen(seenAt, t, now) : null));
  return (
    <View style={[styles.line, { flexDirection: dir.row }]}>
      <Pressable
        onPress={onPerson}
        accessibilityRole="button"
        accessibilityLabel={when ? `${name}, ${when}` : name}
        testID="roj-seen-person"
        style={({ pressed }) => [styles.person, { flexDirection: dir.row }, pressed && heldRow(colors.controlTrack)]}
      >
        <Avatar name="" size={44} photoUrl={person.user.avatarUrl} />
        <View style={styles.who}>
          <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
            {name}
          </Text>
          {when ? (
            <Text style={[styles.when, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
              {when}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {reacted ? (
        <Pressable
          onPress={onFace}
          accessibilityRole="button"
          accessibilityLabel={reactionLabel(person, t)}
          testID={`roj-reacted-${person.user.id}`}
          style={({ pressed }) => [styles.reacted, pressed && { opacity: pressedDim }]}
        >
          <FaceRound mark={reacted.reaction} face={reacted.face} size={FACE} ground="none" />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Keeping a day as a memory: a tap on one of your circles puts it there; the first circle makes a new one, already
 * named with the day's date, so nothing has to be written.
 */
export function RojKeepSheet({ item, day, onClose, onKept }: { item: string | null; day: string | null; onClose: () => void; onKept: (title: string) => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [memories, setMemories] = useState<RojMemory[] | null>(null);
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useOfflineLine(failed);
  const userId = user?.id;

  useEffect(() => {
    if (!item || !userId) return;
    setNaming(false);
    setFailed(null);
    setBusy(false);
    setTitle(dateText(day ?? new Date(), locale, { day: 'numeric', month: 'long' }).slice(0, ROJ_MEMORY_TITLE_MAX));
    void readMemories(client, userId, item).then((res) => {
      if (res.ok) {
        setMemories(res.data.memories);
        // The first one ever: straight to its name.
        setNaming(res.data.memories.length === 0);
      } else setFailed(describeError(res.error, t));
    });
  }, [client, item, day, locale, t, userId]);

  const keepIn = async (memory: RojMemory): Promise<void> => {
    if (!item || busy) return;
    if (memory.holds) return onKept(memory.title);
    setBusy(true);
    const open = await client.get<RojMemoryOpen>(`/roj/memories/${memory.id}`);
    const others = open.ok ? open.data.items.map((i) => i.id).filter((i) => i !== item) : [];
    if (others.length >= ROJ_MEMORY_ITEMS_MAX) {
      setBusy(false);
      setFailed(t('roj.make.full'));
      return;
    }
    const res = open.ok ? await changeMemory(client, memory.id, { items: [...others, item] }) : open;
    setBusy(false);
    if (res.ok) onKept(memory.title);
    else setFailed(describeError(res.error, t));
  };
  const make = async (): Promise<void> => {
    const name = title.trim();
    if (!item || busy || name === '') return;
    setBusy(true);
    const res = await newMemory(client, name, [item]);
    setBusy(false);
    if (res.ok) onKept(res.data.title);
    else setFailed(describeError(res.error, t));
  };

  return (
    <BottomSheet
      visible={item !== null}
      onClose={onClose}
      onBack={naming && (memories?.length ?? 0) > 0 ? () => setNaming(false) : undefined}
      title={t('memories.keep')}
      dismissible={!busy}
      contentStyle={styles.flush}
      testID="roj-keep"
    >
      <SheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.keep}>
        {failed ? (
          <Text style={[styles.soft, { color: colors.danger }]} accessibilityLiveRegion="polite">
            {failed}
          </Text>
        ) : null}
        {memories === null ? (
          failed ? null : (
            <Loading style={styles.middle} />
          )
        ) : naming ? (
          <>
            <NameField value={title} onChange={setTitle} onDone={() => void make()} testID="memory-name" />
            <ClayButton label={t('memories.keep')} icon="check" tone="primary" busy={busy} disabled={title.trim() === ''} onPress={() => void make()} testID="memory-make" />
          </>
        ) : (
          <View style={[styles.rounds, { flexDirection: dir.row }]}>
            {memories.length < ROJ_MEMORIES_MAX ? <RoundButton label={t('memories.new')} name={t('memories.newShort')} cover="new" size={ROUND} onPress={() => setNaming(true)} testID="memory-new" /> : null}
            {memories.map((m) => (
              <RoundButton key={m.id} label={m.title} cover={m.cover} ticked={m.holds} size={ROUND} onPress={() => void keepIn(m)} testID={`memory-${m.id}`} />
            ))}
          </View>
        )}
      </SheetScrollView>
    </BottomSheet>
  );
}

/** Where a memory's name is written. Tapped, the name in it is chosen whole, so typing puts another in its place. */
function NameField({ value, onChange, onDone, testID }: { value: string; onChange: (name: string) => void; onDone: () => void; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View>
      <TextInput
        value={value}
        onChangeText={onChange}
        maxLength={ROJ_MEMORY_TITLE_MAX}
        accessibilityLabel={t('memories.name')}
        placeholder={t('memories.name')}
        placeholderTextColor={colors.textSecondary}
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={onDone}
        testID={testID}
        style={[styles.title, dir.rtl ? { paddingLeft: spacing.xxl } : { paddingRight: spacing.xxl }, dir.own, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
      />
      {/* Says the name can be changed, and lets a tap on it through to the field. */}
      <View style={[styles.pencil, dir.rtl ? styles.left : styles.right]} pointerEvents="none" {...decorative()}>
        <Icon name="pencil" size={20} color={colors.textSecondary} />
      </View>
    </View>
  );
}

/** A memory's name, filled in already so that it can simply be kept. `save` answers with what went wrong, or null. */
export function MemoryNameSheet({
  visible,
  heading,
  start,
  cover,
  action,
  onClose,
  save,
}: {
  visible: boolean;
  heading: string;
  start: string;
  /** The picture its circle will show, for a memory being made. */
  cover?: RojMemory['cover'];
  action: string;
  onClose: () => void;
  save: (title: string) => Promise<string | null>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const [title, setTitle] = useState(start);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useOfflineLine(failed);
  const [wasUp, setWasUp] = useState(visible);
  if (wasUp !== visible) {
    setWasUp(visible);
    if (visible) setTitle(start);
    setFailed(null);
  }
  const name = title.trim();

  const keep = async (): Promise<void> => {
    if (busy || name === '') return;
    setBusy(true);
    const wrong = await save(name);
    setBusy(false);
    setFailed(wrong);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={heading} dismissible={!busy} testID="memory-naming">
      {cover ? (
        <View style={styles.cover}>
          <MemoryRound cover={cover} size={COVER} />
        </View>
      ) : null}
      <NameField value={title} onChange={setTitle} onDone={() => void keep()} testID="memory-title" />
      {failed ? (
        <Text style={[styles.soft, { color: colors.danger }]} accessibilityLiveRegion="polite">
          {failed}
        </Text>
      ) : null}
      <ClayButton label={action} icon="check" tone="primary" busy={busy} disabled={name === ''} onPress={() => void keep()} testID="memory-save" />
    </BottomSheet>
  );
}

const ROUND = 80;
/** A friend's face, large enough to see who and what. */
const FACE = 60;
const COVER = 112;

const styles = StyleSheet.create({
  flush: { paddingHorizontal: 0 },
  action: { minHeight: 56, alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, paddingHorizontal: spacing.sm },
  actionText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  list: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md },
  middle: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.xl },
  soft: { fontSize: typography.sizes.text, textAlign: 'center' },
  note: { fontSize: typography.sizes.text, paddingHorizontal: spacing.sm, paddingBottom: spacing.xs },
  person: { flex: 1, minHeight: 60, alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, paddingVertical: spacing.xs },
  who: { flex: 1 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  when: { fontSize: typography.sizes.text },
  line: { alignItems: 'center', gap: spacing.sm },
  reacted: { width: FACE, height: 68, alignItems: 'center', justifyContent: 'center' },
  keep: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, gap: spacing.md },
  title: { minHeight: Math.max(MIN_TOUCH_TARGET, 52), borderRadius: radii.lg, paddingHorizontal: spacing.md, fontSize: typography.sizes.text },
  pencil: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  left: { left: spacing.md },
  right: { right: spacing.md },
  rounds: { flexWrap: 'wrap', gap: spacing.md },
  cover: { alignItems: 'center', paddingBottom: spacing.sm },
});
