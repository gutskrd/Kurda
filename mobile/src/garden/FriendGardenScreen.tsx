import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { GARDEN_REACTIONS, VISIT_WATER_GEWHER, knownGarden, type FriendGarden, type FriendGardenAnswer, type GardenGlimpse, type GardenPictureName, type GardenReactionKey } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { describeError } from '../api/errors';
import { isGone, kept, useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { HeaderButton } from '../navigation/HeaderButton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { EmptyState } from '../theme/EmptyState';
import { GradientBackground } from '../theme/glass';
import { PlusMenu } from '../theme/PlusMenu';
import { spacing } from '../theme/tokens';
import { GardenSays, SAYS_TALL, type GoButton } from './GardenSays';
import { GardenScene, type SceneThing } from './GardenScene';
import { useGardenLight } from './light';
import { useMoment } from './moment';
import { REACTION_WORDS, gardenName, kindLabel } from './names';
import { WayArt } from './GardenWays';
import { WaitingGarden } from './WaitingGarden';
import { World, WorldFoot, useWorldRoom } from './World';
import { animalsOn } from './visits';
import { useGardenDay } from './useGardenDay';

const known = (seen: FriendGarden): FriendGarden => ({ ...seen, garden: knownGarden(seen.garden) });

/** Why a watering was refused, in the garden's own words. */
const REFUSED: Partial<Record<string, TranslationKey>> = {
  GARDEN_NOT_THIRSTY: 'garden.friend.notThirsty',
  GARDEN_HELPED: 'garden.friend.wateredToday',
  GARDEN_HELPS_USED: 'garden.friend.helpsUsed',
  GARDEN_HELPS_FULL: 'garden.friend.helpsFull',
};

const RAIN_MS = 1000;
/** What each warm word is about, for whoever does not read it. */
const WORD_ART: Record<GardenReactionKey, GardenPictureName> = { lovely: 'way-looks', cozy: 'hut', flowers: 'tulips', grow: 'seedlings' };
const NONE: ReadonlySet<string> = new Set();
const spot = (u: number, v: number): string => `${u},${v}`;

/**
 * A friend's garden, visited, as on the website (web/src/garden/FriendGardenPage.tsx): it fills the page as the
 * learner's own does and stands as its owner left it, with nothing to move or buy. The visitor may water one thirsty
 * plant a day, by a tap on it or with the green button, which gives them a couple of gems, and leave one of a few warm
 * words, which come out of the button with the smile (shared garden-visits.ts).
 */
export function FriendGardenScreen({ userId, onExit }: { userId: string; onExit: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const pageInset = useScreenBottomInset(spacing.sm);
  const number = useCallback((n: number) => formatNumber(n, locale), [locale]);
  const [seen, setSeen] = useKept<FriendGarden | null>(`garden:${userId}`, null);
  // Come from their profile, its garden and name stand here while this one is read.
  const [onProfile] = useState(() => kept<{ garden?: GardenGlimpse | null; username: string; displayName?: string | null }>(`profile:${userId}`) ?? null);
  const drawn = seen?.garden ?? onProfile?.garden ?? null;
  const owner = seen?.name ?? onProfile?.displayName ?? onProfile?.username ?? null;
  const theme = drawn?.theme ?? 'default';
  const light = useGardenLight(theme);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [rain, rainOn] = useMoment(RAIN_MS, NONE, reduce);
  // One request at a time, so a double tap never sends a word or a watering twice.
  const going = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void client.get<FriendGardenAnswer>(`/gardens/${encodeURIComponent(userId)}`).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setSeen(known(res.data));
        setError(null);
      } else {
        if (isGone(res.error)) setSeen(null);
        setError(res.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [client, userId, attempt, setSeen]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  const send = async (key: string, path: string, body: Record<string, unknown>): Promise<FriendGardenAnswer | { code: string | null; message: string } | null> => {
    if (going.current) return null;
    going.current = true;
    setBusy(key);
    setFailed(null);
    setNote(null);
    const res = await client.post<FriendGardenAnswer>(`/gardens/${encodeURIComponent(userId)}/${path}`, body);
    going.current = false;
    setBusy(null);
    if (res.ok) {
      setSeen(known(res.data));
      return res.data;
    }
    return { code: res.error.code ?? null, message: describeError(res.error, t) };
  };

  const thirsty = useMemo(() => new Set((seen?.thirsty ?? []).map((s) => spot(s.u, s.v))), [seen]);
  const canWater = seen !== null && !seen.watered && seen.helpsLeft > 0 && thirsty.size > 0;

  const water = async (key: string) => {
    if (!seen) return;
    const thing = seen.garden.things.find((x) => spot(x.u, x.v) === key);
    if (!thing) return;
    if (!thirsty.has(key)) {
      setFailed(null);
      setNote(t('garden.friend.notThirsty'));
      return;
    }
    haptic('tap');
    playSound('tree-water');
    rainOn(new Set([key]));
    const res = await send(`water:${key}`, 'water', { u: thing.u, v: thing.v });
    if (!res) return;
    if ('code' in res) {
      haptic('error');
      const words = res.code ? REFUSED[res.code] : undefined;
      setFailed(words ? t(words) : res.message);
      // A refusal means the garden has changed since it was drawn, so it is read again.
      retry();
      return;
    }
    haptic('correct');
    setNote(res.gewher > 0 ? t('garden.friend.watered', { count: number(res.gewher) }) : t('garden.friend.thanks'));
  };

  const react = async (reaction: GardenReactionKey) => {
    if (!seen || seen.reaction === reaction) return;
    haptic('select');
    playSound('tree-touch');
    const res = await send(`word:${reaction}`, 'react', { reaction });
    if (!res) return;
    if ('code' in res) setFailed(res.message);
    else setNote(t('garden.friend.said', { name: res.name }));
  };

  const gone = !seen && error?.code === 'GARDEN_NOT_FOUND';
  const title = owner ? gardenName(t, owner) : null;
  const room = useWorldRoom({ level: drawn?.level ?? 1, head: spacing.sm, foot: pageInset + SAYS_TALL + spacing.sm });

  const today = useGardenDay();
  const animals = useMemo(() => (seen ? animalsOn(seen.garden, today) : []), [seen, today]);
  const things = useMemo<SceneThing[]>(() => (seen?.garden.things ?? []).map((x) => ({ ...x, id: spot(x.u, x.v) })), [seen]);
  const label = (x: SceneThing): string => {
    const named = kindLabel(t, x.kind);
    return x.id !== undefined && thirsty.has(x.id) ? t('garden.friend.waterThing', { name: named }) : named;
  };
  const help = !seen
    ? ''
    : seen.watered
      ? t('garden.friend.wateredToday')
      : seen.helpsLeft === 0
        ? t('garden.friend.helpsUsed')
        : thirsty.size === 0
          ? t('garden.friend.noneThirsty')
          : t('garden.friend.water', { count: number(VISIT_WATER_GEWHER) });
  const says = failed !== null ? { words: failed, testID: 'friend-garden-failed', wrong: true } : note !== null ? { words: note, testID: 'friend-garden-note' } : { words: help, testID: 'friend-garden-help' };
  const [saying, setSaying] = useState(false);
  // The green button waters the first plant that is thirsty, for whoever does not find the drops on the hill; with
  // nothing to water it opens the warm words, which otherwise wait beside it.
  const first = canWater ? things.find((x) => x.id !== undefined && thirsty.has(x.id)) : undefined;
  const speak: GoButton = { icon: 'smiley-fill', label: t('garden.friend.words'), busy: busy?.startsWith('word:') ?? false, onPress: () => setSaying(true), testID: 'friend-garden-say' };
  const watering: GoButton | null = first?.id
    ? { icon: 'drop-fill', label: label(first), busy: busy?.startsWith('water:') ?? false, onPress: () => void water(first.id!), testID: 'friend-garden-water' }
    : null;
  const go = watering ?? (seen && !seen.reaction ? speak : null);
  const aside = go === speak ? null : speak;

  return (
    <GradientBackground>
      <ScreenHeader
        title={title?.name ?? t('garden.friend.eyebrow')}
        onBack={onExit}
        browse
        right={
          owner && !gone ? (
            <HeaderButton icon="person" label={t('garden.friend.profile', { name: owner })} onPress={() => navigation.navigate('UserProfile', { userId })} testID="friend-garden-profile" />
          ) : undefined
        }
      />
      <View style={styles.fill}>
        {gone ? (
          <EmptyState scene="gone" title={t('garden.friend.gone.title')} body={t('garden.friend.gone.sub')} action={{ label: t('garden.friend.friends'), onPress: () => navigation.navigate('Friends') }} />
        ) : (
          <AsyncBoundary
            loading={!seen && !error}
            error={!seen ? error : null}
            onRetry={retry}
            skeleton={<WaitingGarden garden={drawn} label={t('garden.friend.eyebrow')} room={room} light={light} />}
          >
            {() =>
              !seen || !title ? null : (
                <World
                  room={room}
                  theme={theme}
                  light={light}
                  scene={
                    <GardenScene
                      level={seen.garden.level}
                      theme={theme}
                      light={light}
                      things={things}
                      tiles={seen.garden.tiles}
                      stones={seen.garden.stones}
                      visitors={animals}
                      width={room.side}
                      beyond={room.beyond}
                      label={title.meaning ?? title.name}
                      rain={rain}
                      thirsty={canWater ? thirsty : NONE}
                      onThing={canWater ? (key) => void water(key) : undefined}
                      thingLabel={label}
                      critters
                    />
                  }
                >
                  <WorldFoot bottom={pageInset}>
                    <GardenSays {...says} go={go} aside={aside} />
                  </WorldFoot>
                </World>
              )
            }
          </AsyncBoundary>
        )}
      </View>
      <PlusMenu
        visible={saying}
        icon="smiley-fill"
        title={t('garden.friend.words')}
        onClose={() => setSaying(false)}
        testID="friend-garden-words"
        items={GARDEN_REACTIONS.map((key) => ({
          key,
          label: t(REACTION_WORDS[key]),
          art: <WayArt picture={WORD_ART[key]} />,
          chosen: seen?.reaction === key,
          onPress: () => void react(key),
          testID: `friend-garden-word-${key}`,
        }))}
      />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
