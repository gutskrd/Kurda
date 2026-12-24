import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { firstUnseen, type RojDay, type RojItem, type RojMemoryOpen, type RojPerson } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar, ownAvatarUrl } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { ReportSheet } from '../reports/ReportSheet';
import { elapsed } from '../social/time';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { changeMemory, removeMemory } from './memories';
import { RojAnswer, RojSaid } from './RojAnswer';
import { RojPlayer, type Shown } from './RojPlayer';
import { MemoryNameSheet, RojActions, RojKeepSheet, RojSeenSheet, type RojAction } from './RojSheets';
import { noteGone, noteSeen, readRoj, useRoj } from './store';

/**
 * A day opened from its face: a friend's, with the friends after them one swipe away; your own, with who saw it and what
 * can be done with it; or a memory from a profile. All three are the same player (RojPlayer.tsx).
 */

export function RojScreen({ userId, memoryId, itemId, onExit }: { userId?: string; memoryId?: string; itemId?: string; onExit: () => void }): React.JSX.Element {
  if (memoryId) return <Memory key={memoryId} id={memoryId} itemId={itemId} onExit={onExit} />;
  return <Days key={userId ?? ''} userId={userId ?? null} itemId={itemId} onExit={onExit} />;
}

/** The days of friends from one on, or your own. */
function Days({ userId, itemId, onExit }: { userId: string | null; itemId?: string; onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const roj = useRoj();
  const me = user?.id ?? null;
  const mine = userId === null || userId === me;
  // Friends' days stay as they were opened, so nobody slips out from under the finger as an hour runs out.
  const [opened, setOpened] = useState<{ days: RojDay[]; start: number } | null>(null);
  const [asked, setAsked] = useState(false);

  const at = mine ? -1 : roj.friends.findIndex((d) => d.user.id === userId);
  if (!opened && at >= 0) {
    const fresh = (d: RojDay): boolean => d.items.some((i) => !i.seen);
    // One of them named: that friend's day alone. From something new on to what else is new; from a day already seen, through them all.
    const days = itemId ? [roj.friends[at]!] : fresh(roj.friends[at]!) ? roj.friends.filter(fresh) : roj.friends;
    setOpened({ days, start: days.findIndex((d) => d.user.id === userId) });
  }

  const here = mine ? roj.own.length > 0 : opened !== null;
  useEffect(() => {
    if (here || asked || !me) return;
    void readRoj(client, me).then(() => setAsked(true));
  }, [here, asked, client, me]);

  const own = useMemo<RojDay[]>(
    () => (user ? [{ user: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: ownAvatarUrl(user) ?? null }, items: roj.own }] : []),
    [user, roj.own],
  );
  const days = useMemo(() => {
    const now = new Map(roj.friends.flatMap((d) => d.items).map((i) => [i.id, i]));
    return (opened?.days ?? []).map((d) => ({ ...d, items: d.items.map((i) => now.get(i.id) ?? i) }));
  }, [opened, roj.friends]);

  if (!here) return <Waiting over={asked} onExit={onExit} />;
  return mine ? <OwnDay days={own} itemId={itemId} onExit={onExit} /> : <FriendsDays days={days} start={opened!.start} itemId={itemId} onExit={onExit} />;
}

/** Where `itemId` stands among `items`, or -1. */
const placeOf = (items: readonly RojItem[], itemId?: string): number => (itemId ? items.findIndex((i) => i.id === itemId) : -1);

function FriendsDays({ days, start, itemId, onExit }: { days: RojDay[]; start: number; itemId?: string; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const inFront = useIsFocused();
  const [writing, setWriting] = useState(false);
  const [more, setMore] = useState<Shown | null>(null);
  const [reporting, setReporting] = useState<Shown | null>(null);
  const [reportUp, setReportUp] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [from] = useState(() => {
    const items = days[start]?.items ?? [];
    const named = placeOf(items, itemId);
    return { day: start, item: named >= 0 ? named : firstUnseen(items) };
  });

  const actions: RojAction[] = more
    ? [
        {
          key: 'person',
          icon: 'person',
          label: t('friends.openProfile', { username: nameOf(more.day.user) }),
          onPress: () => {
            setMore(null);
            navigation.navigate('UserProfile', { userId: more.day.user.id });
          },
        },
        {
          key: 'report',
          icon: 'flag',
          label: t('moderation.report'),
          destructive: true,
          onPress: () => {
            setReporting(more);
            setMore(null);
            setReportUp(true);
          },
        },
      ]
    : [];

  return (
    <>
      <RojPlayer
        days={days}
        start={from}
        waiting={!inFront || writing || more !== null || reportUp || said !== null}
        onSeen={(shown) => noteSeen(client, shown.item.id)}
        onClose={onExit}
        head={(shown) => (
          <Head
            person={shown.day.user}
            line={elapsed(shown.item.createdAt, t)}
            onPerson={() => navigation.navigate('UserProfile', { userId: shown.day.user.id })}
            onMore={() => setMore(shown)}
            onClose={onExit}
          />
        )}
        foot={(shown) => (
          <RojAnswer
            key={shown.item.id}
            id={shown.item.id}
            to={shown.day.user.id}
            name={nameOf(shown.day.user)}
            mine={shown.item.reaction}
            onWriting={setWriting}
            onSaid={setSaid}
          />
        )}
      />
      <RojSaid text={said} onGone={() => setSaid(null)} />
      <RojActions visible={more !== null} title={more ? nameOf(more.day.user) : ''} actions={actions} onClose={() => setMore(null)} />
      {reporting ? (
        <ReportSheet
          visible={reportUp}
          target={{ type: 'roj', rojId: reporting.item.id }}
          blockable={{ userId: reporting.day.user.id, name: nameOf(reporting.day.user) }}
          onClose={() => setReportUp(false)}
          onBlocked={onExit}
        />
      ) : null}
    </>
  );
}

function OwnDay({ days, itemId, onExit }: { days: RojDay[]; itemId?: string; onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<RootNavigation>();
  const inFront = useIsFocused();
  const [from] = useState(() => ({ day: 0, item: Math.max(0, placeOf(days[0]?.items ?? [], itemId)) }));
  const [seenOf, setSeenOf] = useState<string | null>(null);
  const [keeping, setKeeping] = useState<RojItem | null>(null);
  const [deleting, setDeleting] = useState<RojItem | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const remove = async (item: RojItem): Promise<void> => {
    setDeleting(null);
    const res = await client.delete(`/roj/${item.id}`);
    if (!res.ok && res.error.status !== 404) {
      setSaid(describeError(res.error, t));
      return;
    }
    haptic('correct');
    noteGone(item.id);
  };

  return (
    <>
      <RojPlayer
        days={days}
        start={from}
        waiting={!inFront || seenOf !== null || keeping !== null || deleting !== null || said !== null}
        onClose={onExit}
        head={(shown) => <Head person={shown.day.user} title={t('roj.mine')} line={elapsed(shown.item.createdAt, t)} checking={shown.item.checking} onClose={onExit} />}
        foot={(shown) => (
          <View style={[styles.foot, { flexDirection: dir.row, bottom: Math.max(insets.bottom, spacing.sm) }]}>
            <Pressable
              onPress={() => setSeenOf(shown.item.id)}
              accessibilityRole="button"
              accessibilityLabel={`${t('roj.seenBy')}, ${shown.item.seenBy ?? 0}`}
              testID="roj-seen-by"
              style={({ pressed }) => [styles.seen, { flexDirection: dir.row }, pressed && styles.held]}
            >
              <Icon name="eye" size={24} color={ON_MEDIA.ink} />
              <Text style={styles.count}>{shown.item.seenBy ?? 0}</Text>
            </Pressable>
            <View style={[styles.tools, { flexDirection: dir.row }]}>
              <MediaGlassButton icon="trash" label={t('common.delete')} size={48} onPress={() => setDeleting(shown.item)} testID="roj-delete" />
              <MediaGlassButton icon="bookmark" label={t('memories.keep')} size={48} onPress={() => setKeeping(shown.item)} testID="roj-keep-open" />
              <MediaGlassButton icon="plus" label={t('roj.add')} size={48} onPress={() => navigation.navigate('RojMake')} testID="roj-more" />
            </View>
          </View>
        )}
      />
      <RojSaid text={said} onGone={() => setSaid(null)} />
      <RojSeenSheet
        id={seenOf}
        onClose={() => setSeenOf(null)}
        onOpenUser={(id) => {
          setSeenOf(null);
          navigation.navigate('UserProfile', { userId: id });
        }}
      />
      <RojKeepSheet
        item={keeping?.id ?? null}
        day={keeping?.createdAt ?? null}
        onClose={() => setKeeping(null)}
        onKept={() => {
          setKeeping(null);
          haptic('correct');
          setSaid(t('memories.kept'));
        }}
      />
      <RojActions
        visible={deleting !== null}
        title={t('roj.deleteAsk')}
        actions={[{ key: 'delete', icon: 'trash', label: t('common.delete'), destructive: true, onPress: () => void (deleting && remove(deleting)) }]}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

/** One memory, played like a day; its owner can rename it, take a day out or delete it. */
function Memory({ id, itemId, onExit }: { id: string; itemId?: string; onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const inFront = useIsFocused();
  const [open, setOpen] = useState<RojMemoryOpen | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState<Shown | null>(null);
  const [naming, setNaming] = useState(false);
  const [reporting, setReporting] = useState<Shown | null>(null);
  const [reportUp, setReportUp] = useState(false);
  const [said, setSaid] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void client.get<RojMemoryOpen>(`/roj/memories/${id}`).then((res) => {
      if (!live) return;
      if (res.ok) setOpen(res.data);
      else setFailed(true);
    });
    return () => {
      live = false;
    };
  }, [client, id]);

  const days = useMemo<RojDay[]>(() => (open ? [{ user: open.user, items: open.items }] : []), [open]);
  const mine = open !== null && open.user.id === user?.id;

  const put = useCallback(
    async (items: RojItem[]): Promise<void> => {
      setMore(null);
      const res = items.length === 0 ? await removeMemory(client, id) : await changeMemory(client, id, { items: items.map((i) => i.id) });
      if (!res.ok) {
        setSaid(describeError(res.error, t));
        return;
      }
      haptic('correct');
      if (items.length === 0) onExit();
      else setOpen((was) => (was ? { ...was, items } : was));
    },
    [client, id, onExit, t],
  );

  if (!open) return <Waiting over={failed} onExit={onExit} />;

  const actions: RojAction[] = !more
    ? []
    : mine
      ? [
          {
            key: 'name',
            icon: 'pencil',
            label: t('memories.rename'),
            onPress: () => {
              setMore(null);
              setNaming(true);
            },
          },
          ...(more.item.id !== open.items[0]?.id
            ? [{ key: 'cover', icon: 'image', label: t('memories.cover'), onPress: () => void put([more.item, ...open.items.filter((i) => i.id !== more.item.id)]) } as const]
            : []),
          { key: 'out', icon: 'close', label: t('memories.takeOut'), onPress: () => void put(open.items.filter((i) => i.id !== more.item.id)) },
          { key: 'delete', icon: 'trash', label: t('memories.delete'), destructive: true, onPress: () => void put([]) },
        ]
      : [
          {
            key: 'report',
            icon: 'flag',
            label: t('moderation.report'),
            destructive: true,
            onPress: () => {
              setReporting(more);
              setMore(null);
              setReportUp(true);
            },
          },
        ];

  return (
    <>
      <RojPlayer
        days={days}
        start={{ day: 0, item: Math.max(0, placeOf(open.items, itemId)) }}
        waiting={!inFront || more !== null || naming || reportUp || said !== null}
        onClose={onExit}
        head={(shown) => (
          <Head
            person={shown.day.user}
            title={open.memory.title}
            line={nameOf(shown.day.user)}
            onPerson={mine ? undefined : () => navigation.navigate('UserProfile', { userId: shown.day.user.id })}
            onMore={() => setMore(shown)}
            onClose={onExit}
          />
        )}
        foot={() => null}
      />
      <RojSaid text={said} onGone={() => setSaid(null)} />
      <RojActions visible={more !== null} title={open.memory.title} actions={actions} onClose={() => setMore(null)} />
      <MemoryNameSheet
        visible={naming}
        memory={open.memory}
        onClose={() => setNaming(false)}
        onNamed={(title) => {
          setNaming(false);
          setOpen({ ...open, memory: { ...open.memory, title } });
        }}
      />
      {reporting ? (
        <ReportSheet
          visible={reportUp}
          target={{ type: 'roj', rojId: reporting.item.id }}
          blockable={{ userId: reporting.day.user.id, name: nameOf(reporting.day.user) }}
          onClose={() => setReportUp(false)}
          onBlocked={onExit}
        />
      ) : null}
    </>
  );
}

const nameOf = (person: RojPerson): string => person.displayName || person.username;

/** Whose it is and how long ago, under the bars: the face and name open the person. */
function Head({
  person,
  title,
  line,
  checking = false,
  onPerson,
  onMore,
  onClose,
}: {
  person: RojPerson;
  /** over the line in the name's place */
  title?: string;
  line: string;
  /** a person is looking at the picture before friends see it */
  checking?: boolean;
  onPerson?: () => void;
  onMore?: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const name = title ?? nameOf(person);
  const words = (
    <>
      <Avatar name="" size={36} photoUrl={person.avatarUrl} />
      <View style={styles.names}>
        <Text style={[styles.name, dir.text]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[styles.line, dir.text]} numberOfLines={1}>
          {checking ? t('roj.checking') : line}
        </Text>
      </View>
    </>
  );
  return (
    <View style={[styles.header, { flexDirection: dir.row }]}>
      {onPerson ? (
        <Pressable
          onPress={onPerson}
          accessibilityRole="button"
          accessibilityLabel={t('friends.openProfile', { username: nameOf(person) })}
          testID="roj-person"
          style={({ pressed }) => [styles.person, { flexDirection: dir.row }, pressed && { opacity: pressedDim }]}
        >
          {words}
        </Pressable>
      ) : (
        <View style={[styles.person, { flexDirection: dir.row }]}>{words}</View>
      )}
      {onMore ? <MediaGlassButton icon="more" label={t('composer.menu')} onPress={onMore} testID="roj-options" /> : null}
      <MediaGlassButton icon="close" label={t('common.close')} onPress={onClose} testID="roj-close" />
    </View>
  );
}

/** Before the day is here, and when it is no longer to be had. */
function Waiting({ over, onExit }: { over: boolean; onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.waiting}>
      <StatusBar style="light" />
      {over ? (
        <Text style={styles.over} accessibilityRole="alert">
          {t('roj.over')}
        </Text>
      ) : (
        <Loading size="large" />
      )}
      <View style={[styles.header, styles.alone, { top: insets.top + spacing.sm, flexDirection: dir.row }]}>
        <MediaGlassButton icon="close" label={t('common.close')} onPress={onExit} testID="roj-close" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: spacing.sm },
  person: { flex: 1, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', gap: spacing.sm },
  names: { flexShrink: 1 },
  name: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  line: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  foot: { position: 'absolute', left: spacing.ms, right: spacing.ms, alignItems: 'center', justifyContent: 'space-between' },
  seen: { minHeight: 48, minWidth: 72, alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: ON_MEDIA.veil },
  held: { opacity: pressedDim },
  count: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  tools: { gap: spacing.ms },
  waiting: { flex: 1, backgroundColor: '#0B1013', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  over: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center' },
  alone: { position: 'absolute', left: spacing.ms, right: spacing.ms, justifyContent: 'flex-end' },
});
