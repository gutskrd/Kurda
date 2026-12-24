import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { GARDEN_REACTIONS, VISIT_WATER_GEWHER, knownGarden, type FriendGarden, type FriendGardenAnswer, type GardenReactionKey } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { describeError } from '../api/errors';
import { isGone, useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { useDirection } from '../reports/direction';
import { EmptyState } from '../theme/EmptyState';
import { GradientBackground } from '../theme/glass';
import { Pressable } from '../theme/Pressable';
import { Skeleton } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { usePageWidth } from '../theme/pageWidth';
import { GardenScene, type SceneThing } from './GardenScene';
import { useGardenLight } from './light';
import { useMoment } from './moment';
import { REACTION_WORDS, gardenName, kindLabel } from './names';

const known = (seen: FriendGarden): FriendGarden => ({ ...seen, garden: knownGarden(seen.garden) });

/** Why a watering was refused, in the garden's own words. */
const REFUSED: Partial<Record<string, TranslationKey>> = {
  GARDEN_NOT_THIRSTY: 'garden.friend.notThirsty',
  GARDEN_HELPED: 'garden.friend.wateredToday',
  GARDEN_HELPS_USED: 'garden.friend.helpsUsed',
  GARDEN_HELPS_FULL: 'garden.friend.helpsFull',
};

const RAIN_MS = 1000;
/** The painting's shape: the view it is seen through is this much taller than wide. */
const SCENE_TALL = 460 / 360;
const NONE: ReadonlySet<string> = new Set();
const spot = (u: number, v: number): string => `${u},${v}`;

/**
 * A friend's garden, visited, as on the website (web/src/garden/FriendGardenPage.tsx): it stands as its owner left it,
 * with nothing to move or buy. The visitor may leave one of a few warm words and water one thirsty plant a day, which
 * gives them a couple of gems (shared garden-visits.ts).
 */
export function FriendGardenScreen({ userId, onExit }: { userId: string; onExit: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const width = usePageWidth();
  const number = useCallback((n: number) => formatNumber(n, locale), [locale]);
  const [seen, setSeen] = useKept<FriendGarden | null>(`garden:${userId}`, null);
  const light = useGardenLight(seen?.garden.theme ?? 'default');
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
    haptic('celebrate');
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
  const side = Math.min(width, layout.page);
  const title = seen ? gardenName(t, seen.name) : null;

  return (
    <GradientBackground>
      <ScreenHeader title={title?.name ?? t('garden.friend.eyebrow')} onBack={onExit} browse />
      {gone ? (
        <EmptyState title={t('garden.friend.gone.title')} body={t('garden.friend.gone.sub')} action={{ label: t('garden.friend.friends'), onPress: () => navigation.navigate('Friends') }} />
      ) : (
        <AsyncBoundary loading={!seen && !error} error={!seen ? error : null} onRetry={retry} skeleton={<Skeleton width="100%" height={side * SCENE_TALL} radius={radii.none} />}>
          {() => {
            if (!seen || !title) return null;
            const things: SceneThing[] = seen.garden.things.map((x) => ({ ...x, id: spot(x.u, x.v) }));
            const label = (x: SceneThing): string => {
              const named = kindLabel(t, x.kind);
              return x.id !== undefined && thirsty.has(x.id) ? t('garden.friend.waterThing', { name: named }) : named;
            };
            const help = seen.watered
              ? t('garden.friend.wateredToday')
              : seen.helpsLeft === 0
                ? t('garden.friend.helpsUsed')
                : thirsty.size === 0
                  ? t('garden.friend.noneThirsty')
                  : t('garden.friend.water', { count: number(VISIT_WATER_GEWHER) });
            return (
              <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.head}>
                  <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{title.meaning ?? t('garden.friend.eyebrow')}</Text>
                  <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{t('garden.friend.sub')}</Text>
                </View>

                <GardenScene
                  level={seen.garden.level}
                  theme={seen.garden.theme ?? 'default'}
                  light={light}
                  things={things}
                  tiles={seen.garden.tiles}
                  width={side}
                  label={title.meaning ?? title.name}
                  rain={rain}
                  thirsty={canWater ? thirsty : NONE}
                  onThing={canWater ? (key) => void water(key) : undefined}
                  thingLabel={label}
                  critters
                />

                <View style={styles.below}>
                  {note ? (
                    <Text style={[styles.line, styles.center, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" testID="friend-garden-note">
                      {note}
                    </Text>
                  ) : null}
                  {failed ? (
                    <Text style={[styles.line, styles.center, { color: colors.danger }]} accessibilityRole="alert" testID="friend-garden-failed">
                      {failed}
                    </Text>
                  ) : null}
                  {!note && !failed ? (
                    <Text style={[styles.line, styles.center, { color: colors.textSecondary }]} testID="friend-garden-help">
                      {help}
                    </Text>
                  ) : null}

                  <View style={[styles.card, { backgroundColor: colors.surface }]}>
                    <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
                      {t('garden.friend.words')}
                    </Text>
                    <View style={[styles.words, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('garden.friend.words')}>
                      {GARDEN_REACTIONS.map((key) => {
                        const chosen = seen.reaction === key;
                        return (
                          <Pressable
                            key={key}
                            style={[
                              styles.word,
                              {
                                backgroundColor: chosen ? colors.accentSoft : colors.controlTrack,
                                borderColor: chosen ? colors.primary : colors.separator,
                                opacity: busy !== null && busy !== `word:${key}` ? 0.6 : 1,
                              },
                            ]}
                            disabled={busy !== null}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: chosen, disabled: busy !== null, busy: busy === `word:${key}` }}
                            aria-checked={chosen}
                            onPress={() => void react(key)}
                            testID={`friend-garden-word-${key}`}
                          >
                            <Text style={[styles.wordText, { color: colors.textPrimary }]}>{t(REACTION_WORDS[key])}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <Pressable
                    style={styles.profile}
                    accessibilityRole="link"
                    onPress={() => navigation.navigate('UserProfile', { userId })}
                    testID="friend-garden-profile"
                  >
                    <Text style={[styles.line, styles.center, styles.link, { color: colors.textPrimary }]}>{t('garden.friend.profile', { name: seen.name })}</Text>
                  </Pressable>
                </View>
              </ScrollView>
            );
          }}
        </AsyncBoundary>
      )}
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xxl, gap: spacing.md },
  head: { gap: 2, paddingHorizontal: layout.gutter },
  below: { gap: spacing.md, paddingHorizontal: layout.gutter, width: '100%', maxWidth: layout.page, alignSelf: 'center' },
  line: { fontSize: typography.sizes.text },
  center: { textAlign: 'center' },
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.lg },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  words: { flexWrap: 'wrap', gap: spacing.sm },
  // Each word fills what is left of its line, so a narrow phone shows an even column and a wide one even rows.
  word: { flexGrow: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1 },
  wordText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, textAlign: 'center' },
  profile: { minHeight: 44, justifyContent: 'center' },
  link: { fontWeight: typography.weights.semibold, textDecorationLine: 'underline' },
});
