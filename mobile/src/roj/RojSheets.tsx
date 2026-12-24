import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { dateText, ROJ_MEMORIES_MAX, ROJ_MEMORY_ITEMS_MAX, ROJ_MEMORY_TITLE_MAX, type RojMemory, type RojMemoryOpen, type RojSeenBy } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { lastSeen } from '../social/time';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { heldRow } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { changeMemory, newMemory, readMemories } from './memories';
import { MemoryArch } from './MemoryArch';

/** The sheets over a day: what can be done with it, who saw it, and keeping it as a memory. */

export interface RojAction {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

/** What can be done with this one: each a picture and a few words, large enough for a thumb. */
export function RojActions({ visible, title, actions, onClose }: { visible: boolean; title: string; actions: readonly RojAction[]; onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} testID="roj-actions">
      {actions.map((a) => (
        <Pressable
          key={a.key}
          onPress={a.onPress}
          accessibilityRole="button"
          accessibilityLabel={a.label}
          testID={`roj-action-${a.key}`}
          style={({ pressed }) => [styles.action, { flexDirection: dir.row }, pressed && heldRow(colors.controlTrack)]}
        >
          <Icon name={a.icon} size={24} color={a.destructive ? colors.danger : colors.textPrimary} />
          <Text style={[styles.actionText, dir.text, { color: a.destructive ? colors.danger : colors.textPrimary }]}>{a.label}</Text>
        </Pressable>
      ))}
    </BottomSheet>
  );
}

/** Who opened it, the latest first, with what they answered. Only its owner sees this. */
export function RojSeenSheet({ id, onClose, onOpenUser }: { id: string | null; onClose: () => void; onOpenUser: (userId: string) => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [state, setState] = useState<{ id: string; people: RojSeenBy[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const read = useCallback(async (): Promise<void> => {
    if (!id) return;
    setFailed(null);
    const res = await client.get<{ people: RojSeenBy[] }>(`/roj/${id}/seen`);
    if (res.ok) setState({ id, people: res.data.people });
    else setFailed(describeError(res.error, t));
  }, [client, id, t]);
  useEffect(() => void read(), [read]);
  const people = state && state.id === id ? state.people : null;

  return (
    <BottomSheet visible={id !== null} onClose={onClose} title={t('roj.seenBy')} icon="eye" contentStyle={styles.flush} testID="roj-seen">
      <SheetScrollView contentContainerStyle={styles.list}>
        {people === null ? (
          failed ? (
            <View style={styles.middle}>
              <Text style={[styles.soft, { color: colors.textSecondary }]}>{failed}</Text>
              <ClayButton label={t('common.retry')} onPress={() => void read()} />
            </View>
          ) : (
            <Loading style={styles.middle} />
          )
        ) : people.length === 0 ? (
          <View style={styles.middle}>
            <Icon name="eye" size={40} color={colors.textSecondary} />
            <Text style={[styles.soft, { color: colors.textSecondary }]}>{t('roj.seenByNone')}</Text>
          </View>
        ) : (
          people.map((p) => {
            const name = p.user.displayName || p.user.username;
            return (
              <Pressable
                key={p.user.id}
                onPress={() => onOpenUser(p.user.id)}
                accessibilityRole="button"
                accessibilityLabel={[name, p.reaction, lastSeen(p.seenAt, t)].filter(Boolean).join(', ')}
                style={({ pressed }) => [styles.person, { flexDirection: dir.row }, pressed && heldRow(colors.controlTrack)]}
              >
                <Avatar name="" size={44} photoUrl={p.user.avatarUrl} />
                <View style={styles.who}>
                  <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={[styles.when, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
                    {lastSeen(p.seenAt, t)}
                  </Text>
                </View>
                {p.reaction ? <Text style={styles.reaction}>{p.reaction}</Text> : null}
              </Pressable>
            );
          })
        )}
      </SheetScrollView>
    </BottomSheet>
  );
}

/**
 * Keeping a day as a memory: a tap on one of your windows puts it there; the first window makes a new one, already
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
  const userId = user?.id;

  useEffect(() => {
    if (!item || !userId) return;
    setNaming(false);
    setFailed(null);
    setBusy(false);
    setTitle(dateText(day ?? new Date(), locale, { day: 'numeric', month: 'long' }).slice(0, ROJ_MEMORY_TITLE_MAX));
    void readMemories(client, userId).then((res) => {
      if (res.ok) {
        setMemories(res.data.memories);
        // The first one ever: straight to its name.
        setNaming(res.data.memories.length === 0);
      } else setFailed(describeError(res.error, t));
    });
  }, [client, item, day, locale, t, userId]);

  const keepIn = async (memory: RojMemory): Promise<void> => {
    if (!item || busy) return;
    setBusy(true);
    const open = await client.get<RojMemoryOpen>(`/roj/memories/${memory.id}`);
    const res = open.ok ? await changeMemory(client, memory.id, { items: [...open.data.items.map((i) => i.id).filter((i) => i !== item), item].slice(-ROJ_MEMORY_ITEMS_MAX) }) : open;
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
            <TextInput
              value={title}
              onChangeText={setTitle}
              maxLength={ROJ_MEMORY_TITLE_MAX}
              accessibilityLabel={t('memories.name')}
              placeholder={t('memories.name')}
              placeholderTextColor={colors.textSecondary}
              returnKeyType="done"
              onSubmitEditing={() => void make()}
              testID="memory-name"
              style={[styles.title, dir.free, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
            />
            <ClayButton label={t('memories.keep')} icon="check" tone="primary" busy={busy} disabled={title.trim() === ''} onPress={() => void make()} testID="memory-make" />
          </>
        ) : (
          <View style={[styles.arches, { flexDirection: dir.row }]}>
            {memories.length < ROJ_MEMORIES_MAX ? <Arch label={t('memories.new')} cover="new" onPress={() => setNaming(true)} testID="memory-new" /> : null}
            {memories.map((m) => (
              <Arch key={m.id} label={m.title} cover={m.cover} onPress={() => void keepIn(m)} testID={`memory-${m.id}`} />
            ))}
          </View>
        )}
      </SheetScrollView>
    </BottomSheet>
  );
}

/** A memory's name, written again. */
export function MemoryNameSheet({ visible, memory, onClose, onNamed }: { visible: boolean; memory: RojMemory; onClose: () => void; onNamed: (title: string) => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [title, setTitle] = useState(memory.title);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [wasUp, setWasUp] = useState(visible);
  if (wasUp !== visible) {
    setWasUp(visible);
    setTitle(memory.title);
    setFailed(null);
  }
  const name = title.trim();

  const save = async (): Promise<void> => {
    if (busy || name === '') return;
    if (name === memory.title) return onClose();
    setBusy(true);
    const res = await changeMemory(client, memory.id, { title: name });
    setBusy(false);
    if (res.ok) onNamed(res.data.title);
    else setFailed(describeError(res.error, t));
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('memories.rename')} dismissible={!busy} testID="memory-rename">
      <TextInput
        value={title}
        onChangeText={setTitle}
        maxLength={ROJ_MEMORY_TITLE_MAX}
        accessibilityLabel={t('memories.name')}
        placeholder={t('memories.name')}
        placeholderTextColor={colors.textSecondary}
        returnKeyType="done"
        onSubmitEditing={() => void save()}
        testID="memory-title"
        style={[styles.title, dir.free, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
      />
      {failed ? (
        <Text style={[styles.soft, { color: colors.danger }]} accessibilityLiveRegion="polite">
          {failed}
        </Text>
      ) : null}
      <ClayButton label={t('composer.save')} icon="check" tone="primary" busy={busy} disabled={name === ''} onPress={() => void save()} testID="memory-save" />
    </BottomSheet>
  );
}

const ARCH = 88;

function Arch({ label, cover, onPress, testID }: { label: string; cover: RojMemory['cover'] | 'new'; onPress: () => void; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => [styles.arch, pressed && styles.held]}>
      <MemoryArch cover={cover} width={ARCH} />
      <Text style={[styles.archName, { color: colors.textPrimary }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flush: { paddingHorizontal: 0 },
  action: { minHeight: 56, alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, paddingHorizontal: spacing.sm },
  actionText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  list: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md },
  middle: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.xl },
  soft: { fontSize: typography.sizes.text, textAlign: 'center' },
  person: { minHeight: 60, alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, paddingVertical: spacing.xs },
  who: { flex: 1 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  when: { fontSize: typography.sizes.text },
  reaction: { fontSize: typography.sizes.title },
  keep: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, gap: spacing.md },
  title: { minHeight: Math.max(MIN_TOUCH_TARGET, 52), borderRadius: radii.lg, paddingHorizontal: spacing.md, fontSize: typography.sizes.text },
  arches: { flexWrap: 'wrap', gap: spacing.md },
  arch: { width: ARCH + 8, alignItems: 'center', gap: spacing.xs },
  archName: { fontSize: typography.sizes.text, maxWidth: ARCH + 8, textAlign: 'center' },
  held: { opacity: 0.7 },
});
