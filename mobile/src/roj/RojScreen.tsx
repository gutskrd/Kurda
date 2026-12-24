import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { firstUnseen, ROJ_MEMORY_ITEMS_MAX, type RojDay, type RojItem, type RojMark, type RojMemoryOpen, type RojPerson, type RojReacted, type RojSeenBy, type RojWho } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useFocusRead } from '../api/focusRead';
import { useAuth } from '../auth/AuthContext';
import type { PickedPicture } from '../composer/picked';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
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
import { showSnack } from '../theme/snack';
import { Text } from '../theme/Text';
import { radii, spacing, typography } from '../theme/tokens';
import { FaceRound } from './FaceRound';
import { answerRoj, deleteFace, forgetPlain, useFaces } from './faces';
import { changeMemory, removeMemory } from './memories';
import { RojAnswer, RojSaid, type FaceRow } from './RojAnswer';
import { RojFaceCamera } from './RojFaceCamera';
import { RojFacesSheet, type FacesOpen } from './RojFaces';
import { RojPlayer, type Shown } from './RojPlayer';
import { MemoryNameSheet, RojActions, RojKeepSheet, RojSeenSheet, type RojAction } from './RojSheets';
import { useSender } from './sending';
import { useRojWho, whoGlyph, whoSaid, WhoSheet } from './RojWho';
import { findDay, noteGone, noteSeen, noteWho, readRoj, useDayOf, useRoj } from './store';

/**
 * A day opened from its face: a friend's, with the friends after them one swipe away, or one person's alone; your own,
 * with who saw it, who it is for and what can be done with it; or a memory from a profile. All three are the same player (RojPlayer.tsx).
 */

export function RojScreen({ userId, memoryId, itemId, only, onExit }: { userId?: string; memoryId?: string; itemId?: string; only?: true; onExit: () => void }): React.JSX.Element {
  if (memoryId) return <Memory key={memoryId} id={memoryId} itemId={itemId} onExit={onExit} />;
  return <Days key={userId ?? ''} userId={userId ?? null} itemId={itemId} only={only} onExit={onExit} />;
}

/** The days of friends from one on, one person's alone, or your own. */
function Days({ userId, itemId, only = false, onExit }: { userId: string | null; itemId?: string; only?: boolean; onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const roj = useRoj();
  const me = user?.id ?? null;
  const mine = userId === null || userId === me;
  // Friends' days stay as they were opened, so nobody slips out from under the finger as an hour runs out.
  const [opened, setOpened] = useState<{ days: RojDay[]; start: number } | null>(null);
  const [asked, setAsked] = useState(false);

  // Somebody who is not in the row is read by themselves.
  const day = useDayOf(mine ? '' : userId);
  if (!opened && !mine && day && day.items.length > 0) {
    const fresh = (d: RojDay): boolean => d.items.some((i) => !i.seen);
    const alone = only || itemId !== undefined || !roj.friends.some((d) => d.user.id === userId);
    // From something new on to what else is new; from a day already seen, through them all.
    const days = alone ? [day] : fresh(day) ? roj.friends.filter(fresh) : roj.friends;
    setOpened({ days, start: days.findIndex((d) => d.user.id === userId) });
  }

  const here = mine ? roj.own.length > 0 : opened !== null;
  useEffect(() => {
    if (here || asked || !me) return;
    void (mine ? readRoj(client, me) : findDay(client, me, userId, only)).then(() => setAsked(true));
  }, [here, asked, client, me, mine, userId, only]);

  const own = useMemo<RojDay[]>(
    () => (user ? [{ user: { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: ownAvatarUrl(user) ?? null }, items: roj.own }] : []),
    [user, roj.own],
  );
  const days = useMemo(() => {
    const now = new Map([...roj.friends, ...(day ? [day] : [])].flatMap((d) => d.items).map((i) => [i.id, i]));
    return (opened?.days ?? []).map((d) => ({ ...d, items: d.items.map((i) => now.get(i.id) ?? i) }));
  }, [opened, roj.friends, day]);

  if (!here) return <Waiting over={asked} onExit={onExit} />;
  return mine ? <OwnDay days={own} itemId={itemId} onExit={onExit} /> : <FriendsDays days={days} start={opened!.start} itemId={itemId} onExit={onExit} />;
}

/** How long the time waits on an answer that has just come to its place. */
const LANDING_MS = 900;

interface Answering {
  item: RojItem;
  mark: RojMark;
}

/** Whose day a Roj is part of. */
const nameIn = (days: readonly RojDay[], itemId: string): string => {
  const day = days.find((d) => d.items.some((i) => i.id === itemId));
  return day ? nameOf(day.user) : '';
};

/** Where `itemId` stands among `items`, or -1. */
const placeOf = (items: readonly RojItem[], itemId?: string): number => (itemId ? items.findIndex((i) => i.id === itemId) : -1);

function FriendsDays({ days, start, itemId, onExit }: { days: RojDay[]; start: number; itemId?: string; onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const inFront = useIsFocused();
  const [writing, setWriting] = useState(false);
  const [more, setMore] = useState<Shown | null>(null);
  const [reporting, setReporting] = useState<Shown | null>(null);
  const [reportUp, setReportUp] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const sender = useSender();
  const faces = useFaces(sender);
  /** A reaction whose face is being taken, and the Roj it is for. */
  const [taking, setTaking] = useState<Answering | null>(null);
  const [row, setRow] = useState<FaceRow>('shut');
  /** The answer given to a Roj, looked at large. */
  const [mine, setMine] = useState<FacesOpen | null>(null);
  /** Answered a moment ago: the time waits until the face has been seen in its place. */
  const [landing, setLanding] = useState(false);
  useEffect(() => {
    if (!landing) return undefined;
    const timer = setTimeout(() => setLanding(false), LANDING_MS);
    return () => clearTimeout(timer);
  }, [landing]);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const say = (text: string): void => (here.current ? setSaid(text) : showSnack({ text }));

  const answer = async ({ item, mark }: Answering, how: { shot?: PickedPicture; plain?: boolean } = {}): Promise<void> => {
    if (!sender) return;
    setTaking(null);
    setRow('shut');
    setLanding(true);
    const { error, checking } = await answerRoj(sender, item, mark, how);
    if (error !== undefined) say(error);
    else if (checking) say(t('roj.checking'));
  };
  const takeOff = (item: RojItem): void => {
    setRow('shut');
    setMine(null);
    if (sender) void answerRoj(sender, item, null).then(({ error }) => error !== undefined && say(error));
  };
  const pick = (item: RojItem, mark: RojMark): void => {
    if (item.reaction === mark) takeOff(item);
    else if (faces.way(mark) === 'take') setTaking({ item, mark });
    else void answer({ item, mark });
  };
  const deleteOwn = (mark: RojMark): void => {
    if (!sender) return;
    // Only an emoji, so there is nothing to lose: the next tap takes a picture for it.
    if (!faces.face(mark)) {
      forgetPlain(sender, mark);
      return setRow('open');
    }
    Alert.alert(t('roj.face.delete', { emoji: mark }), t('common.cantUndo'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          setRow('open');
          void deleteFace(sender, mark).then((error) => {
            if (error !== null) say(error);
            else void readRoj(sender.client, sender.userId);
          });
        },
      },
    ]);
  };
  const lookAtMine = (item: RojItem): void => {
    if (!user || !item.reaction) return;
    const me = { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: null };
    setMine({ itemId: item.id, at: 0, people: [{ user: me, seenAt: item.createdAt, reacted: { reaction: item.reaction, face: item.reactionFace ?? null, faceId: null } }] });
  };
  const takeOffMine = (itemId: string): void => {
    const item = days.flatMap((d) => d.items).find((i) => i.id === itemId);
    if (item) takeOff(item);
  };
  const [from] = useState(() => {
    const items = days[start]?.items ?? [];
    const named = placeOf(items, itemId);
    return { day: start, item: named >= 0 ? named : firstUnseen(items) };
  });

  /** From a friend's card to what it shows: their garden to walk in, or the lessons they came by. */
  const offerOf = ({ item, day }: Shown): ComponentProps<typeof RojAnswer>['offer'] => {
    if (!item.card) return null;
    if (item.card.of === 'garden') return { label: t('garden.friend.visit'), icon: 'plant', onPress: () => navigation.navigate('FriendGarden', { userId: day.user.id }) };
    return { label: t('roj.card.learn'), icon: 'book', onPress: () => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } }) };
  };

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
        waiting={!inFront || writing || more !== null || reportUp || said !== null || taking !== null || row !== 'shut' || mine !== null || landing}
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
        foot={(shown, stage) => (
          <RojAnswer
            key={shown.item.id}
            item={shown.item}
            to={shown.day.user.id}
            name={nameOf(shown.day.user)}
            faces={faces}
            stage={stage}
            offer={offerOf(shown)}
            row={row}
            onRow={setRow}
            onPick={(mark) => pick(shown.item, mark)}
            onMine={() => lookAtMine(shown.item)}
            onDelete={deleteOwn}
            onWriting={setWriting}
            onSaid={setSaid}
          />
        )}
      />
      <RojFacesSheet
        open={mine}
        title={t('roj.face.yours')}
        actions={mine ? [{ key: 'off', icon: 'close', label: t('roj.face.takeOff'), onPress: () => takeOffMine(mine.itemId) }] : []}
        onClose={() => setMine(null)}
      />
      {taking ? (
        <RojFaceCamera
          mark={taking.mark}
          name={nameIn(days, taking.item.id)}
          onSend={(shot) => void answer(taking, { shot })}
          onWithout={() => void answer(taking, { plain: true })}
          onClose={() => setTaking(null)}
        />
      ) : null}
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
  const { client, user } = useAuth();
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<RootNavigation>();
  const inFront = useIsFocused();
  const [from] = useState(() => ({ day: 0, item: Math.max(0, placeOf(days[0]?.items ?? [], itemId)) }));
  const [seenOf, setSeenOf] = useState<string | null>(null);
  /** Friends' faces being looked through, and the Roj they are on. */
  const [looking, setLooking] = useState<FacesOpen | null>(null);
  const [reporting, setReporting] = useState<{ faceId: string; person: RojPerson } | null>(null);
  const [reportUp, setReportUp] = useState(false);
  const [keeping, setKeeping] = useState<RojItem | null>(null);
  /** Who one is for, being thought over: sent as the sheet goes away, so a choice tried and undone tells nobody anything. */
  const [choosing, setChoosing] = useState<{ id: string; was: RojWho; who: RojWho } | null>(null);
  const [choosingUp, setChoosingUp] = useState(false);
  const { choose } = useRojWho();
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

  const setWho = (): void => {
    setChoosingUp(false);
    if (!choosing || (choosing.who.audience === choosing.was.audience && choosing.who.answers === choosing.was.answers)) return;
    const { id, was, who } = choosing;
    noteWho(id, who);
    // the next one starts from what was chosen here
    choose(who);
    void client.patch<{ who: RojWho }>(`/roj/${id}`, { who }).then((res) => {
      noteWho(id, res.ok ? res.data.who : was);
      if (!res.ok) setSaid(describeError(res.error, t));
    });
  };

  const shownFace = looking?.people[looking.at] ?? null;
  const takeOff = (open: FacesOpen, person: RojSeenBy): void => {
    const rest = open.people.filter((p) => p !== person);
    setLooking(rest.length > 0 ? { ...open, people: rest, at: Math.min(open.at, rest.length - 1) } : null);
    void client.delete(`/roj/${open.itemId}/reactions/${person.user.id}`).then((res) => {
      if (!res.ok && res.error.status !== 404) setSaid(describeError(res.error, t));
      else if (user) void readRoj(client, user.id);
    });
  };
  const report = (faceId: string, person: RojPerson): void => {
    setReporting({ faceId, person });
    setLooking(null);
    setReportUp(true);
  };
  const faceId = shownFace?.reacted?.faceId;
  const faceActions: RojAction[] =
    looking && shownFace
      ? [
          { key: 'off', icon: 'close', label: t('roj.face.takeOff'), onPress: () => takeOff(looking, shownFace) },
          ...(faceId ? [{ key: 'report', icon: 'flag', label: t('moderation.report'), destructive: true, onPress: () => report(faceId, shownFace.user) } as const] : []),
        ]
      : [];

  return (
    <>
      <RojPlayer
        days={days}
        start={from}
        waiting={!inFront || seenOf !== null || looking !== null || reportUp || keeping !== null || choosingUp || deleting !== null || said !== null}
        onClose={onExit}
        head={(shown) => {
          const { id, who } = shown.item;
          const think = (of: RojWho): void => {
            setChoosing({ id, was: of, who: of });
            setChoosingUp(true);
          };
          return <Head person={shown.day.user} title={t('roj.mine')} line={elapsed(shown.item.createdAt, t)} checking={shown.item.checking} who={who} onWho={who && (() => think(who))} onClose={onExit} />;
        }}
        foot={(shown, { left }) => (
          <View style={[styles.foot, { flexDirection: dir.row, left: left + spacing.ms, right: left + spacing.ms, bottom: Math.max(insets.bottom, spacing.sm) }]}>
            {/* Under 18 the server says who answered and not who looked, so without an answer there is nothing to open. */}
            {shown.item.seenBy !== undefined || shown.item.reacted?.count ? (
              <Pressable
                onPress={() => setSeenOf(shown.item.id)}
                accessibilityRole="button"
                accessibilityLabel={[
                  ...(shown.item.seenBy === undefined ? [] : [t('roj.seenBy'), shown.item.seenBy]),
                  ...(shown.item.reacted?.count ? [t('chat.reactions.label'), shown.item.reacted.count] : []),
                ].join(', ')}
                testID="roj-seen-by"
                style={({ pressed }) => [styles.seen, { flexDirection: dir.row }, pressed && styles.held]}
              >
                {shown.item.reacted?.count ? <Reacted {...shown.item.reacted} /> : null}
                {shown.item.seenBy === undefined ? null : (
                  <>
                    <Icon name="eye" size={24} color={ON_MEDIA.ink} />
                    <Text style={styles.count}>{shown.item.seenBy}</Text>
                  </>
                )}
              </Pressable>
            ) : (
              <View />
            )}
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
        onOpenFace={(people, at) => {
          if (seenOf) setLooking({ itemId: seenOf, people, at });
          setSeenOf(null);
        }}
      />
      <RojFacesSheet open={looking} onAt={(at) => setLooking((was) => was && { ...was, at })} actions={faceActions} onClose={() => setLooking(null)} />
      {reporting ? (
        <ReportSheet
          visible={reportUp}
          target={{ type: 'roj_face', faceId: reporting.faceId }}
          blockable={{ userId: reporting.person.id, name: nameOf(reporting.person) }}
          onClose={() => setReportUp(false)}
          onBlocked={() => {
            if (user) void readRoj(client, user.id);
          }}
        />
      ) : null}
      {choosing ? <WhoSheet visible={choosingUp} who={choosing.who} onChange={(who) => setChoosing({ ...choosing, who })} onClose={setWho} /> : null}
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

const SMALL_FACE = 40;

/** The newest few who reacted, each lying a little over the one before; the last carries how many more there are. */
function Reacted({ count, latest }: { count: number; latest: readonly RojReacted[] }): React.JSX.Element {
  const dir = useDirection();
  const { locale } = useI18n();
  const more = count - latest.length;
  const over = { [dir.row === 'row-reverse' ? 'marginRight' : 'marginLeft']: -SMALL_FACE * 0.34 };
  return (
    <View style={{ flexDirection: dir.row }} testID="roj-reacted">
      {latest.map((r, i) => (
        <View key={i} style={[latest.length > 1 && styles.apart, i > 0 && over]}>
          <FaceRound mark={r.reaction} face={r.face} size={SMALL_FACE} piled={latest.length > 1} more={more > 0 && i === latest.length - 1 ? `+${formatNumber(more, locale)}` : null} />
        </View>
      ))}
    </View>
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

  // Read again on the way back from adding days to it.
  useFocusRead(
    useCallback(
      (live: () => boolean) => {
        void client.get<RojMemoryOpen>(`/roj/memories/${id}`).then((res) => {
          if (!live()) return;
          if (res.ok) setOpen(res.data);
          else setFailed(true);
        });
      },
      [client, id],
    ),
  );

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
          ...(open.items.length < ROJ_MEMORY_ITEMS_MAX
            ? [
                {
                  key: 'add',
                  icon: 'plus',
                  label: t('roj.add'),
                  onPress: () => {
                    setMore(null);
                    navigation.navigate('MemoryMake', { memoryId: id });
                  },
                } as const,
              ]
            : []),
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
        heading={t('memories.rename')}
        start={open.memory.title}
        action={t('composer.save')}
        onClose={() => setNaming(false)}
        save={async (title) => {
          if (title !== open.memory.title) {
            const res = await changeMemory(client, id, { title });
            if (!res.ok) return describeError(res.error, t);
            setOpen({ ...open, memory: { ...open.memory, title: res.data.title } });
          }
          setNaming(false);
          return null;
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
  who,
  onWho,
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
  /** on your own: who it is for, and the way to think again */
  who?: RojWho;
  onWho?: () => void;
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
      {who && onWho ? <MediaGlassButton icon={whoGlyph(who)} label={whoSaid(who, t)} onPress={onWho} testID="roj-who" /> : null}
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
  // On a narrow phone the buttons go beneath whoever answered.
  foot: { position: 'absolute', flexWrap: 'wrap', rowGap: spacing.sm, alignItems: 'center', justifyContent: 'space-between' },
  seen: { minHeight: 48, minWidth: 72, alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.ms, borderRadius: radii.pill, backgroundColor: ON_MEDIA.veil },
  /** A line of the veil between two pictures that lie over each other. */
  apart: { borderRadius: radii.pill, borderWidth: 2, borderColor: 'rgba(12,16,20,0.9)' },
  held: { opacity: pressedDim },
  count: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  tools: { gap: spacing.sm },
  waiting: { flex: 1, backgroundColor: '#0B1013', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  over: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center' },
  alone: { position: 'absolute', left: spacing.ms, right: spacing.ms, justifyContent: 'flex-end' },
});
