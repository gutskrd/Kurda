import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useNavigation, usePreventRemove, type NavigationAction } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SUN_RAYS, type DayWordId, type RojCorner, type RojGround, type RojPage } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { typeOf, type PickedPicture } from '../composer/picked';
import { pickFromLibrary } from '../composer/useComposerPictures';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore } from '../keyboard/deviceStore';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';
import type { RootNavigation } from '../navigation/rootStack';
import { ownAvatarUrl } from '../profile/Avatar';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { clearOf, groundFor, layersOf, onGround, pageOf, traded, withPage, withWord, type Thing } from './make';
import { RojCamera, type RojWay } from './RojCamera';
import { RojEdit } from './RojEdit';
import { RojFace } from './RojFace';
import { inkFor } from './RojGround';
import { RojActions } from './RojSheets';
import { useRojWho, WhoButton, WhoSheet } from './RojWho';
import { sendRoj, useSender, type Made, type MadeCard } from './sending';
import { stageFor } from './stage';

/**
 * Making one for your day: take it, put something on it if you like, share it. The picture keeps one place and size
 * from the camera to the last touch, with the one big button always under it. Share closes it at once and the day goes
 * up behind whatever comes next (sending.ts). A card of something finished comes painted, so it opens past the camera,
 * ready to share. A photo can have words as its other side, written after it or before it. Leaving with something made
 * asks first.
 */

/** The room under the picture for the ways in, and later the button that shares it. */
const PANEL = 116;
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
  /** The day's word already laid on, for someone who went looking for it. */
  word?: DayWordId;
  /** A lesson, a chapter, the road or a garden, to put on the day as a painted card. */
  card?: MadeCard;
  /** One that could not be shared, opened again as it was. */
  made?: Made;
  onExit: () => void;
}

export function RojMakeScreen(props: Props): React.JSX.Element {
  const { onExit } = props;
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
      <Told onExit={onExit}>
        <Maker {...props} />
      </Told>
    </ReachReset>
  );
}

/** Under 18, who will see a day and for how long stands before the camera opens, once; nothing is made until they start. */
function Told({ children, onExit }: { children: React.ReactNode; onExit: () => void }): React.JSX.Element {
  const { user } = useAuth();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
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
  if (told || !key) return <>{children}</>;
  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.md), paddingHorizontal: layout.gutter }]}>
      <StatusBar style="light" />
      <MediaGlassButton icon="close" label={t('common.close')} onPress={onExit} testID="roj-told-close" />
      {told === null ? null : (
        <>
          <View style={styles.told}>
            <RojFace name="" photoUrl={ownAvatarUrl(user)} size={TOLD_FACE} ring={{ rays: SUN_RAYS, fresh: true }} />
            <Text style={styles.toldText}>{t('roj.make.who')}</Text>
          </View>
          <ClayButton
            label={t('roj.share')}
            icon="camera"
            tone="primary"
            size="large"
            onPress={() => {
              setTold(true);
              void deviceStore.set(key, '1');
            }}
            testID="roj-told-start"
          />
        </>
      )}
    </View>
  );
}

function Maker({ start, word: looking, card: brought, made, onExit }: Props): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const sender = useSender();
  const { user } = useAuth();
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const foot = Math.max(insets.bottom, spacing.sm);
  const stage = stageFor({ width, height: height - PANEL - foot }, insets.top);

  const card = made?.card ?? brought ?? null;
  const [way, setWay] = useState<RojWay>(made && made.kind !== 'card' ? made.kind : start === 'words' ? 'words' : 'rubiru');
  const [shots, setShots] = useState<Shots | null>(made?.view ? { view: made.view, face: made.face } : null);
  /** The picture is on the screen, so the camera whose last sight stood in for it is gone. */
  const [covered, setCovered] = useState(shots !== null);
  /** Which try this is: each starts at a camera of its own. */
  const [round, setRound] = useState(0);
  const [swapped, setSwapped] = useState(made?.swapped ?? false);
  const [corner, setCorner] = useState<RojCorner>(made?.corner ?? 'top-left');
  const [ground, setGround] = useState<RojGround>(() => made?.ground ?? groundFor(new Date().getHours()));
  const [things, setThings] = useState<readonly Thing[]>(() => made?.things ?? (looking ? withWord([], looking, 'top-left') : []));
  const [page, setPage] = useState<RojPage | null>(made?.page ?? null);
  /** The words as they lay on their ground before they became the page. */
  const lain = useRef<readonly Thing[]>([]);
  const [writing, setWriting] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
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

  // The way in as it was left, unless this opening says which.
  const camera = useRef<Exclude<RojWay, 'words'>>(made?.kind === 'photo' ? 'photo' : 'rubiru');
  const asLeft = !start && !made && !card;
  useEffect(() => {
    if (!asLeft) return;
    void deviceStore.get(WAY_KEY).then((was) => {
      if (was !== 'photo' || !alive.current) return;
      camera.current = 'photo';
      setWay((now) => (now === 'rubiru' ? 'photo' : now));
    });
  }, [asLeft]);
  const goTo = (next: RojWay): void => {
    setWay(next);
    if (next === 'words') {
      if (!page) return;
      setThings((all) => withPage(all, page, onGround(lain.current, inkFor(ground), inkFor(page.ground))));
      setGround(page.ground);
      setPage(null);
      return;
    }
    camera.current = next;
    void deviceStore.set(WAY_KEY, next);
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

  const take = useCallback(
    (view: PickedPicture, face: PickedPicture | null): void => {
      setShots({ view, face });
      if (face || page) setThings((all) => clearOf(all, corner));
    },
    [corner, page],
  );
  const library = useCallback(async (): Promise<void> => {
    if (!pictureCheckAllowed() && !(await allowsPictureCheck(t))) return;
    const [picked] = await pickFromLibrary(1);
    if (!picked || !alive.current) return;
    if (picked.contentType === 'image/gif' || typeOf(picked.uri) === 'image/gif') return say(t('composer.noGif'));
    take(picked, null);
  }, [t, say, take]);
  const opened = useRef(false);
  useEffect(() => {
    if (start !== 'photos' || opened.current) return;
    opened.current = true;
    void library();
  }, [start, library]);

  // Leaving: anything made is asked about first, whichever way out was taken; the screen's own way out is let through.
  const begun = made !== undefined || shots !== null || page !== null || things.some((thing) => thing.kind !== 'word' || thing.at.id !== looking);
  const leaving = useRef(false);
  const [headed, setHeaded] = useState<NavigationAction | null>(null);
  usePreventRemove(begun, ({ data }) => {
    if (leaving.current) return navigation.dispatch(data.action);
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
  const share = (): void => {
    if (!sender || leaving.current) return;
    const { texts, word } = layersOf(things);
    if (words && texts.length === 0 && !word) {
      haptic('error');
      return say(t('roj.make.empty'));
    }
    const kind = card ? 'card' : words ? 'words' : shots?.face ? 'rubiru' : 'photo';
    sendRoj(sender, { kind, card, view: shots?.view ?? null, face: shots?.face ?? null, swapped, corner, ground, things, ...(page ? { page } : {}), who });
    leaving.current = true;
    onExit();
  };

  const again = (): void => {
    setShots(null);
    setCovered(false);
    setRound((n) => n + 1);
  };

  const editing = card !== null || way === 'words' || shots !== null;
  return (
    <View style={styles.screen} testID="roj-make">
      <StatusBar style="light" />
      {!card && way !== 'words' && !(shots && covered) ? (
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
          onLibrary={() => void library()}
          onClose={close}
          done={shots !== null}
        />
      ) : null}
      {editing ? (
        <RojEdit
          key={words ? 'words' : 'picture'}
          stage={stage}
          picture={shots?.view ?? null}
          face={shots?.face ?? null}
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
        />
      ) : null}
      {editing && !writing ? (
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
              <ClayButton label={t('roj.share')} icon="send" tone="primary" size="large" onPress={share} testID="roj-make-share" />
            </View>
          </View>
          <WhoButton who={who} onPress={() => setChoosing(true)} />
        </View>
      ) : null}
      {said ? (
        <View style={[styles.saidPlace, { bottom: PANEL + foot + spacing.md }]} pointerEvents="none" testID="roj-make-said">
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
