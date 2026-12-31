import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useNavigation, usePreventRemove, type NavigationAction } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { slideshowMaxPictures, type RojCorner, type RojGround, type RojPage } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useCelebrationHold } from '../badges/celebrationGate';
import { typeOf, type PickedPicture } from '../composer/picked';
import { pickFromLibrary } from '../composer/useComposerPictures';
import { haptic } from '../feedback/haptics';
import { isPlusMember } from '../gifts/nudges';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore } from '../keyboard/deviceStore';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';
import type { DayWords, RootNavigation, RootStackParamList } from '../navigation/rootStack';
import { ownAvatarUrl } from '../profile/Avatar';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { useDirection } from '../reports/direction';
import { givePagePictures } from '../composer/pagePicture';
import { canPicture, pictureOf } from '../share/cardPicture';
import { ClayButton } from '../theme/glass';
import type { IconName } from '../theme/Icon';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { usePageSize } from '../theme/pageWidth';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { groundFor, onGround, pageOf, saidBy, traded, withPage, withText, type Thing } from './make';
import type { Film } from './film/films';
import { useFilmDoor } from './store';
import { RojCamera, type RojStart, type RojWay } from './RojCamera';
import { RojEdit } from './RojEdit';
import { RojFace } from './RojFace';
import { inkFor } from './RojGround';
import { RojOrPost } from './RojOrPost';
import { RojActions } from './RojSheets';
import { useRojWho, WhoButton, WhoSheet } from './RojWho';
import { sendRoj, useSender, type Made, type MadeCard } from './sending';
import { stageFor } from './stage';
import { useOfflineLine } from '../net/saysOffline';

/**
 * Making one for your day: take it, put something on it if you like, share it. The picture keeps one place and size
 * from the camera to the last touch, with the one big button always under it. Share closes it at once and the day goes
 * up behind whatever comes next (sending.ts). A card of something finished comes painted, so it opens past the camera,
 * ready to share. A photo can have words as its other side, written after it or before it. Leaving with something made
 * asks first.
 *
 * With `post`, from Home's "+", it is where everything new begins: a photo, a Rûbirû, words or a poll. A photo is made
 * first and then goes on the day or into a post, whichever of two equal buttons is pressed. Words and polls are written on
 * the post's own page, which opens over this one (composer/ComposeScreen.tsx) and hands short words back for the day.
 * With `forPage` it is opened from that page instead, and the photo goes on the page of the post in hand.
 */

/** The room under the picture for the ways in, and later the button that shares it. */
const PANEL = 116;
/** And with two buttons over who sees it. */
const PANEL_TWO = 132;
/** The way in chosen last, so the camera opens as it was left. */
const WAY_KEY = 'hevalo_roj_way_v1';
/** Set once someone under 18 has read who sees their day, per account. */
const TOLD_KEY = 'hevalo_roj_told_v1';
const TOLD_FACE = 132;
/** How long a line over the picture stays. */
const SAID_MS = 4200;

interface Shots {
  view: PickedPicture;
  face: PickedPicture | null;
}

interface Props {
  start?: 'photos' | 'words';
  /** A lesson, a chapter, the road or a garden, to put on the day as a painted card. */
  card?: MadeCard;
  /** One that could not be shared, opened again as it was. */
  made?: Made;
  /** What is made may become a post instead. */
  post?: boolean;
  /** What is made goes on a page of the post under this one. */
  forPage?: boolean;
  /** Written on the post's page, to go on the day after all. */
  words?: DayWords;
  onExit: () => void;
}

export function RojMakeScreen(props: Props): React.JSX.Element {
  // A badge waits until this is done: its page would cover what is being made.
  useCelebrationHold(true);
  const { onExit, post, forPage } = props;
  const insets = useSafeAreaInsets();
  const held = useAccountHeld();
  const { t } = useI18n();
  if (held) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + spacing.sm, paddingHorizontal: layout.gutter, gap: spacing.lg }]}>
        <StatusBar style="light" />
        <MediaGlassButton icon="close" label={t('common.close')} onPress={onExit} testID="roj-held-close" />
        <HeldNotice />
      </View>
    );
  }
  return (
    <ReachReset>
      {post || forPage ? (
        <Maker {...props} />
      ) : (
        <Told onExit={onExit}>
          <Maker {...props} />
        </Told>
      )}
    </ReachReset>
  );
}

/** Whether someone under 18 has read who sees their day; null until the phone says, and true for everyone else. */
function useTold(): { told: boolean | null; read: () => void } {
  const { user } = useAuth();
  const key = user?.minor ? `${TOLD_KEY}:${user.id}` : null;
  const [told, setTold] = useState<boolean | null>(key ? null : true);
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    void deviceStore.get(key).then((was) => live && setTold(was === '1'));
    return () => {
      live = false;
    };
  }, [key]);
  const read = (): void => {
    setTold(true);
    if (key) void deviceStore.set(key, '1');
  };
  return { told: key ? told : true, read };
}

/** Under 18, who will see a day and for how long stands before the camera opens, once; nothing is made until they start. */
function Told({ children, onExit }: { children: React.ReactNode; onExit: () => void }): React.JSX.Element {
  const { told, read } = useTold();
  return told ? <>{children}</> : <WhoSees blank={told === null} onRead={read} onExit={onExit} />;
}

function WhoSees({
  blank = false,
  icon = 'camera',
  onRead,
  onExit,
}: {
  /** Not known yet whether it is needed. */
  blank?: boolean;
  /** What comes after it: the camera, or the day going out. */
  icon?: IconName;
  onRead: () => void;
  onExit: () => void;
}): React.JSX.Element {
  const { user } = useAuth();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.md), paddingHorizontal: layout.gutter }]}>
      <StatusBar style="light" />
      <MediaGlassButton icon="close" label={t('common.close')} onPress={onExit} testID="roj-told-close" />
      {blank ? null : (
        <>
          <View style={styles.told}>
            <RojFace name="" photoUrl={ownAvatarUrl(user)} size={TOLD_FACE} ring={{ fresh: true }} />
            <Text style={styles.toldText}>{t('roj.make.who')}</Text>
          </View>
          <ClayButton label={t('roj.share')} icon={icon} tone="primary" size="large" onPress={onRead} testID="roj-told-start" />
        </>
      )}
    </View>
  );
}

function Maker({ start, card: brought, made, post = false, forPage = false, words: handed, onExit }: Props): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const sender = useSender();
  const { user } = useAuth();
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const { width, height } = usePageSize();
  const foot = Math.max(insets.bottom, spacing.sm);
  const panel = post ? PANEL_TWO : PANEL;
  const stage = stageFor({ width, height: height - panel - foot }, insets.top);

  const card = made?.card ?? brought ?? null;
  const [way, setWay] = useState<RojWay>(made && made.kind !== 'card' ? made.kind : start === 'words' ? 'words' : post ? 'photo' : 'rubiru');
  const [shots, setShots] = useState<Shots | null>(made?.view ? { view: made.view, face: made.face } : null);
  /** A video, in place of the photos. */
  const [film, setFilm] = useState<Film | null>(made?.film ?? null);
  /** The picture is on the screen, so the camera whose last sight stood in for it is gone. */
  const [covered, setCovered] = useState(shots !== null || film !== null);
  /** Which try this is: each starts at a camera of its own. */
  const [round, setRound] = useState(0);
  const [swapped, setSwapped] = useState(made?.swapped ?? false);
  const [corner, setCorner] = useState<RojCorner>(made?.corner ?? 'top-left');
  const [ground, setGround] = useState<RojGround>(() => made?.ground ?? groundFor(new Date().getHours()));
  const [things, setThings] = useState<readonly Thing[]>(() => made?.things ?? []);
  const [page, setPage] = useState<RojPage | null>(made?.page ?? null);
  /** The words as they lay on their ground before they became the page. */
  const lain = useRef<readonly Thing[]>([]);
  const [writing, setWriting] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  useOfflineLine(said);
  const [asking, setAsking] = useState(false);
  const { who, choose } = useRojWho(made?.who);
  const [choosing, setChoosing] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const say = useCallback((text: string) => {
    setSaid(text);
    AccessibilityInfo.announceForAccessibility?.(text);
  }, []);
  useEffect(() => {
    if (!said) return undefined;
    const timer = setTimeout(() => setSaid(null), SAID_MS);
    return () => clearTimeout(timer);
  }, [said]);

  // The way in as it was left, unless this opening says which; from the "+" always the same, so a hand can learn it.
  const camera = useRef<Exclude<RojWay, 'words'>>(made?.kind === 'photo' || post ? 'photo' : 'rubiru');
  const asLeft = !start && !made && !card && !post && !forPage;
  useEffect(() => {
    if (!asLeft) return;
    void deviceStore.get(WAY_KEY).then((was) => {
      if (was !== 'photo' || !alive.current) return;
      camera.current = 'photo';
      setWay((now) => (now === 'rubiru' ? 'photo' : now));
    });
  }, [asLeft]);
  const door = useFilmDoor();
  /** The post's own page over this one, with what was made here in it. */
  const compose = (what: RootStackParamList['Compose']): void => navigation.navigate('Compose', { ...what, over: true });
  const goTo = (next: RojStart): void => {
    if (next === 'poll') return compose({ start: 'poll' });
    if (next === 'together') return navigation.navigate('JointStart');
    if (next === 'words' && post) return compose({ start: 'write' });
    if (next === 'words' && forPage) return onExit();
    if (next === 'video' && door === 'plus') return navigation.navigate('Plus', { from: 'video' });
    setWay(next);
    if (next === 'words') {
      if (!page) return;
      setThings((all) => withPage(all, page, onGround(lain.current, inkFor(ground), inkFor(page.ground))));
      setGround(page.ground);
      setPage(null);
      return;
    }
    camera.current = next;
    // A video is chosen each time: somebody who opens the camera for a photo finds the photo.
    if (!post && !forPage && next !== 'video') void deviceStore.set(WAY_KEY, next);
  };
  /** From words to their photo: what is written becomes its other side, large as it was. */
  const addPhoto = (): void => {
    const written = pageOf(things, ground);
    if (!written) return goTo(camera.current);
    lain.current = things;
    setPage(written);
    setThings(things.filter((thing) => thing.kind !== 'text'));
    setWay('photo');
  };

  const take = useCallback((view: PickedPicture, face: PickedPicture | null): void => setShots({ view, face }), []);
  const room = post ? slideshowMaxPictures(isPlusMember(user)) : 1;
  const library = useCallback(async (): Promise<void> => {
    if (!pictureCheckAllowed() && !(await allowsPictureCheck(t))) return;
    const several = await pickFromLibrary(room);
    const [picked] = several;
    if (!picked || !alive.current) return;
    // A day holds one photo, so several can only be a post.
    if (several.length > 1) return navigation.navigate('Compose', { pictures: several, over: true });
    if (picked.contentType === 'image/gif' || typeOf(picked.uri) === 'image/gif') return say(t('composer.noGif'));
    take(picked, null);
  }, [t, say, take, room, navigation]);
  const opened = useRef(false);
  useEffect(() => {
    if (start !== 'photos' || opened.current) return;
    opened.current = true;
    void library();
  }, [start, library]);

  // Leaving: anything made is asked about first, whichever way out was taken; the screen's own way out is let through.
  const begun = made !== undefined || shots !== null || film !== null || page !== null || things.length > 0;
  const leaving = useRef(false);
  const [headed, setHeaded] = useState<NavigationAction | null>(null);
  usePreventRemove(begun, ({ data }) => {
    if (leaving.current || closesBoth(data.action)) return navigation.dispatch(data.action);
    setHeaded(data.action);
    setAsking(true);
  });
  const leave = (): void => {
    leaving.current = true;
    setAsking(false);
    if (headed) navigation.dispatch(headed);
    else onExit();
  };
  const close = (): void => (begun ? setAsking(true) : onExit());

  const words = way === 'words' && !card;
  const layDown = useEffectEvent(({ text, font = 'clean' }: DayWords) => {
    setShots(null);
    setFilm(null);
    setPage(null);
    setThings(withText([], { text, font, ink: inkFor(ground), plate: false }));
    setWay('words');
  });
  useEffect(() => {
    if (handed) layDown(handed);
  }, [handed]);

  const { told, read } = useTold();
  const [telling, setTelling] = useState(false);
  const whole = useRef<View>(null);
  const taking = useRef(false);
  /** For a post: a photo as it was taken, and one with something on it or beside it as it looks here; null once it could not be made. */
  const asPictures = async (): Promise<PickedPicture[] | null> => {
    const taken = [swapped && shots?.face ? shots.face : shots?.view, swapped ? shots?.view : shots?.face].filter((shot) => shot != null);
    if (!words && !page && things.length === 0 && taken.length === 1) return taken;
    taking.current = true;
    const whatIsSeen = await pictureOf(whole, [page?.text, saidBy(things)].filter(Boolean).join('\n'));
    taking.current = false;
    if (!alive.current) return null;
    if (whatIsSeen) return [whatIsSeen];
    if (!canPicture && taken.length > 0) return taken;
    haptic('error');
    say(t('error.generic'));
    return null;
  };
  const toPost = async (): Promise<void> => {
    if (taking.current) return;
    if (words && things.every((thing) => thing.kind === 'text')) {
      compose({ words: saidBy(things) });
      // They are the post's now: closed again, it leaves the camera here rather than the same words twice.
      setThings([]);
      setWay(camera.current);
      return;
    }
    const pictures = await asPictures();
    if (pictures) compose({ pictures });
  };
  const toPage = async (): Promise<void> => {
    if (taking.current) return;
    const pictures = await asPictures();
    if (!pictures) return;
    givePagePictures(pictures);
    leaving.current = true;
    onExit();
  };

  const share = (justRead = false): void => {
    if (!sender || leaving.current) return;
    if (post && !told && !justRead) return setTelling(true);
    if (words && !things.some((thing) => thing.kind === 'text')) {
      haptic('error');
      return say(t('roj.make.empty'));
    }
    const kind = card ? 'card' : words ? 'words' : film ? 'video' : shots?.face ? 'rubiru' : 'photo';
    const day: Made = { kind, card, view: shots?.view ?? null, face: shots?.face ?? null, ...(film ? { film } : {}), swapped, corner, ground, things, ...(page ? { page } : {}), who };
    sendRoj(sender, day, () => navigation.navigate('RojMake', { made: day, ...(post ? { post } : {}) }));
    leaving.current = true;
    onExit();
  };

  const again = (): void => {
    setShots(null);
    setFilm(null);
    setCovered(false);
    setRound((n) => n + 1);
  };

  const editing = card !== null || way === 'words' || shots !== null || film !== null;
  /** What is made may go on a post: a video only goes on the day. */
  const maybePost = post && !film;
  if (telling && !told) {
    return (
      <WhoSees
        icon="send"
        onRead={() => {
          read();
          share(true);
        }}
        onExit={() => setTelling(false)}
      />
    );
  }
  return (
    <View style={styles.screen} testID="roj-make">
      <StatusBar style="light" />
      {!card && way !== 'words' && !((shots || film) && covered) ? (
        <RojCamera
          key={round}
          stage={stage}
          foot={foot}
          way={way}
          onWay={goTo}
          swapped={swapped}
          onSwapped={setSwapped}
          corner={corner}
          onCorner={setCorner}
          onShots={take}
          onFilm={forPage || door === 'closed' ? undefined : setFilm}
          onLibrary={() => void library()}
          onClose={close}
          done={shots !== null || film !== null}
          post={post}
          page={forPage}
        />
      ) : null}
      {editing ? (
        <RojEdit
          key={words ? 'words' : 'picture'}
          stage={stage}
          picture={shots?.view ?? null}
          face={shots?.face ?? null}
          film={film}
          swapped={swapped}
          page={page}
          onPage={setPage}
          onSwap={() => {
            haptic('select');
            if (page) setPage(traded(page));
            else setSwapped((s) => !s);
          }}
          corner={corner}
          onCorner={setCorner}
          onPicture={() => setCovered(true)}
          ground={words ? ground : null}
          onGroundChange={setGround}
          card={card?.card ?? null}
          owner={user?.displayName || user?.username || ''}
          things={things}
          onThings={setThings}
          writeFirst={words && things.length === 0}
          onWriting={setWriting}
          onSaid={say}
          onClose={close}
          onBack={maybePost && shots ? again : undefined}
          whole={whole}
        />
      ) : null}
      {editing && !writing && maybePost ? (
        <View style={[styles.panel, { top: stage.top + stage.height, paddingBottom: foot }]}>
          <View style={{ width: Math.min(width - 2 * layout.gutter, layout.column) }}>
            <RojOrPost who={who} onWho={() => setChoosing(true)} onDay={() => share()} onPost={() => void toPost()} />
          </View>
        </View>
      ) : null}
      {editing && !writing && !maybePost ? (
        <View style={[styles.panel, { top: stage.top + stage.height, paddingBottom: foot }]}>
          <View style={[styles.actions, { flexDirection: dir.row, width: Math.min(width - 2 * layout.gutter, layout.column) }]}>
            {card ? null : (
              <MediaGlassButton
                icon={words ? 'camera' : 'undo'}
                label={t(words ? 'roj.make.photo' : 'roj.make.again')}
                onPress={words ? addPhoto : again}
                size={52}
                testID="roj-make-again"
              />
            )}
            <View style={styles.share}>
              {forPage ? (
                <ClayButton label={t('common.done')} icon="check" tone="primary" size="large" onPress={() => void toPage()} testID="roj-make-page" />
              ) : (
                <ClayButton label={t('roj.share')} icon="send" tone="primary" size="large" onPress={() => share()} testID="roj-make-share" />
              )}
            </View>
          </View>
          {forPage ? null : <WhoButton who={who} onPress={() => setChoosing(true)} />}
        </View>
      ) : null}
      {said ? (
        <View style={[styles.saidPlace, { bottom: panel + foot + spacing.md }]} pointerEvents="none" testID="roj-make-said">
          <View style={styles.said}>
            <Text style={styles.saidText}>{said}</Text>
          </View>
        </View>
      ) : null}
      <WhoSheet visible={choosing} who={who} onChange={choose} onClose={() => setChoosing(false)} />
      <RojActions
        visible={asking}
        title={t('roj.make.leaveAsk')}
        actions={[{ key: 'throw', icon: 'trash', label: t('roj.make.leaveYes'), onPress: leave, destructive: true }]}
        onClose={() => {
          setAsking(false);
          setHeaded(null);
        }}
      />
    </View>
  );
}

/** The post over this page is up or kept, and both go together. */
const closesBoth = ({ type, payload }: NavigationAction): boolean => type === 'POP' && ((payload as { count?: number } | undefined)?.count ?? 1) > 1;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B1013' },
  told: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  toldText: { color: ON_MEDIA.ink, fontSize: typography.sizes.title, fontWeight: typography.weights.semibold, textAlign: 'center' },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  actions: { alignItems: 'center', gap: spacing.ms },
  share: { flex: 1 },
  saidPlace: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: layout.gutter },
  said: { backgroundColor: 'rgba(11,16,19,0.86)', borderRadius: radii.lg, borderWidth: 1, borderColor: ON_MEDIA.rim, paddingHorizontal: spacing.md, paddingVertical: spacing.ms, maxWidth: layout.column },
  saidText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center' },
});
