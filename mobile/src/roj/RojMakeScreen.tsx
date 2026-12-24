import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useNavigation, usePreventRemove, type NavigationAction } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { SUN_RAYS, sunRing, type RojGround } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { pickFromLibrary, typeOf, type PickedPicture } from '../composer/useComposerPictures';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore } from '../keyboard/deviceStore';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';
import type { RootNavigation } from '../navigation/rootStack';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { ReachReset } from '../theme/Pressable';
import { showSnack } from '../theme/snack';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { groundFor, layersOf, type Thing } from './make';
import { RojCamera, type RojWay } from './RojCamera';
import { RojEdit } from './RojEdit';
import { RojActions } from './RojSheets';
import { nothingKept, shareRoj } from './share';
import { stageFor, type Stage } from './stage';
import { noteShared } from './store';

/**
 * Making one for your day: take it, put something on it if you like, share it. The picture keeps one place and size
 * from the camera to the last touch, with the one big button always under it. Leaving with something made asks first.
 */

/** The room under the picture for the ways in, and later the button that shares it. */
const PANEL = 116;
/** The way in chosen last, so the camera opens as it was left. */
const WAY_KEY = 'hevalo_roj_way_v1';
/** How long a line over the picture stays. */
const SAID_MS = 4200;

interface Shots {
  view: PickedPicture;
  face: PickedPicture | null;
}

export function RojMakeScreen({ start, onExit }: { start?: 'photos' | 'words'; onExit: () => void }): React.JSX.Element {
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
      <Maker start={start} onExit={onExit} />
    </ReachReset>
  );
}

function Maker({ start, onExit }: { start?: 'photos' | 'words'; onExit: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { client, user } = useAuth();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const foot = Math.max(insets.bottom, spacing.sm);
  const stage = stageFor({ width, height: height - PANEL - foot }, insets.top);

  const [way, setWay] = useState<RojWay>(start === 'words' ? 'words' : 'rubiru');
  const [shots, setShots] = useState<Shots | null>(null);
  const [swapped, setSwapped] = useState(false);
  const [ground, setGround] = useState<RojGround>(() => groundFor(new Date().getHours()));
  const [things, setThings] = useState<readonly Thing[]>([]);
  /** How much of the pictures has gone up, 0 to 1; null while nothing is being shared. */
  const [sent, setSent] = useState<number | null>(null);
  const sending = sent !== null;
  const [said, setSaid] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const alive = useRef(true);
  const kept = useRef(nothingKept());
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
  const camera = useRef<Exclude<RojWay, 'words'>>('rubiru');
  useEffect(() => {
    if (start) return;
    void deviceStore.get(WAY_KEY).then((was) => {
      if (was !== 'photo' || !alive.current) return;
      camera.current = 'photo';
      setWay((now) => (now === 'rubiru' ? 'photo' : now));
    });
  }, [start]);
  const goTo = (next: RojWay): void => {
    setWay(next);
    if (next === 'words') return;
    camera.current = next;
    void deviceStore.set(WAY_KEY, next);
  };

  const library = useCallback(async (): Promise<void> => {
    if (!pictureCheckAllowed() && !(await allowsPictureCheck(t))) return;
    const [picked] = await pickFromLibrary(1);
    if (!picked || !alive.current) return;
    if (picked.contentType === 'image/gif' || typeOf(picked.uri) === 'image/gif') return say(t('composer.noGif'));
    setSwapped(false);
    setShots({ view: picked, face: null });
  }, [t, say]);
  const opened = useRef(false);
  useEffect(() => {
    if (start !== 'photos' || opened.current) return;
    opened.current = true;
    void library();
  }, [start, library]);

  // Leaving: anything made is asked about first, whichever way out was taken; the screen's own way out is let through.
  const made = shots !== null || things.length > 0;
  const leaving = useRef(false);
  const [headed, setHeaded] = useState<NavigationAction | null>(null);
  usePreventRemove(made, ({ data }) => {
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
  const close = (): void => (made ? setAsking(true) : onExit());

  const words = way === 'words';
  const share = async (): Promise<void> => {
    if (sending || !user) return;
    const layers = layersOf(things);
    if (words && layers.texts.length === 0 && !layers.word) {
      haptic('error');
      return say(t('roj.make.empty'));
    }
    setSent(0);
    setSaid(null);
    const large = swapped && shots?.face ? shots.face : (shots?.view ?? null);
    const small = swapped && shots?.face ? shots.view : (shots?.face ?? null);
    const res = await shareRoj({
      client,
      draft: { kind: words ? 'words' : small ? 'rubiru' : 'photo', picture: large, face: small, ground, layers },
      kept: kept.current,
      t,
      locale,
      onProgress: (fraction) => (alive.current ? setSent(fraction) : undefined),
      wanted: () => alive.current,
    });
    if (!res.ok) {
      if (!alive.current) return;
      setSent(null);
      if (!res.error) return;
      haptic('error');
      return say(res.error);
    }
    noteShared(user.id, res.item);
    if (!alive.current) return;
    haptic('correct');
    showSnack({ text: t(res.item.checking ? 'roj.checking' : 'roj.make.shared'), icon: 'check' });
    leaving.current = true;
    onExit();
  };

  const again = (): void => {
    setShots(null);
    setSwapped(false);
  };

  const editing = words || shots !== null;
  return (
    <View style={styles.screen} testID="roj-make">
      <StatusBar style="light" />
      {editing ? (
        <RojEdit
          key={words ? 'words' : 'picture'}
          stage={stage}
          picture={shots?.view ?? null}
          face={shots?.face ?? null}
          swapped={swapped}
          onSwap={() => {
            haptic('select');
            setSwapped((s) => !s);
          }}
          ground={words ? ground : null}
          onGroundChange={setGround}
          things={things}
          onThings={setThings}
          writeFirst={words && things.length === 0}
          locked={sending}
          onSaid={say}
          onClose={close}
        />
      ) : (
        <RojCamera
          stage={stage}
          foot={foot}
          way={way}
          onWay={goTo}
          onShots={(view, face) => {
            setSwapped(false);
            setShots({ view, face });
          }}
          onLibrary={() => void library()}
          onClose={close}
        />
      )}
      {sending ? <SunUp stage={stage} sent={sent} /> : null}
      {editing ? (
        <View style={[styles.panel, { top: stage.top + stage.height, paddingBottom: foot }]}>
          <View style={[styles.actions, { flexDirection: dir.row, width: Math.min(stage.width - 2 * spacing.ms, layout.column) }]}>
            <MediaGlassButton
              icon={words ? 'camera' : 'undo'}
              label={t(words ? 'roj.make.photo' : 'roj.make.again')}
              onPress={words ? () => goTo(camera.current) : again}
              disabled={sending}
              size={52}
              testID="roj-make-again"
            />
            <View style={styles.share}>
              <ClayButton label={t(sending ? 'roj.make.sending' : 'roj.share')} icon="send" tone="primary" size="large" busy={sending} onPress={() => void share()} testID="roj-make-share" />
            </View>
          </View>
          <View style={[styles.who, { flexDirection: dir.row }]}>
            <Icon name="people" size={20} color={ON_MEDIA.ink} />
            <Text style={styles.whoText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {t('roj.make.who')}
            </Text>
          </View>
        </View>
      ) : null}
      {said ? (
        <View style={[styles.saidPlace, { bottom: PANEL + foot + spacing.md }]} pointerEvents="none" testID="roj-make-said">
          <View style={styles.said}>
            <Text style={styles.saidText}>{said}</Text>
          </View>
        </View>
      ) : null}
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

/** While it goes up, the day's sun fills over the picture ray by ray: how far it is, without a number. */
function SunUp({ stage, sent }: { stage: Stage; sent: number }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { up, set } = sunRing(SUN, SUN * 0.62, Math.max(1, Math.round(sent * SUN_RAYS)));
  return (
    <View
      style={[styles.sun, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('roj.make.sending')}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(sent * 100) }}
      testID="roj-make-sun"
    >
      <Svg width={SUN} height={SUN}>
        {set ? <Path d={set} fill="rgba(255,255,255,0.4)" /> : null}
        <Path d={up} fill={colors.sun} />
        <Circle cx={SUN / 2} cy={SUN / 2} r={SUN * 0.27} fill={colors.sun} />
      </Svg>
    </View>
  );
}
const SUN = 132;

const styles = StyleSheet.create({
  sun: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderRadius: radii.xl, backgroundColor: 'rgba(11,16,19,0.5)' },
  screen: { flex: 1, backgroundColor: '#0B1013' },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  actions: { alignItems: 'center', gap: spacing.ms },
  share: { flex: 1 },
  who: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter },
  whoText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, flexShrink: 1 },
  saidPlace: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: layout.gutter },
  said: { backgroundColor: 'rgba(11,16,19,0.86)', borderRadius: radii.lg, borderWidth: 1, borderColor: ON_MEDIA.rim, paddingHorizontal: spacing.md, paddingVertical: spacing.ms, maxWidth: layout.column },
  saidText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center' },
});
