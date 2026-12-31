import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { FIRE_STAGE_DAYS, fireLevel, storyCoverFor, type StoryDetail, type StoryGameStanding, type StoryGameView } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useAuth } from '../../auth/AuthContext';
import { FrontPage } from '../../games/GameFront';
import { RoundMarks } from '../../games/RoundMarks';
import { useI18n } from '../../i18n/I18nContext';
import { formatNumber, sideBySide } from '../../i18n/format';
import { InviteSheet } from '../../play/InviteSheet';
import { RematchPanel } from '../../play/RematchPanel';
import { Avatar } from '../../profile/Avatar';
import { PlayerReportButton } from '../../reports/PlayerReportButton';
import { useDirection } from '../../reports/direction';
import { Fire } from '../../theme/Fire';
import { Icon } from '../../theme/Icon';
import { PressableScale } from '../../theme/MotionParts';
import { SheetSlot } from '../../theme/SheetSlot';
import { Text, type Text as TextNode } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { TileButton } from '../../theme/Tile';
import { ClayButton } from '../../theme/glass';
import { fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { createGame, getStory } from '../api';
import { StoryCover } from '../covers';
import { createErrorMessage } from '../SetupSheet';
import { Note, useFocusOn } from '../ui';
import { ReviewSheet } from './ReviewSheet';
import { bySlot, duoTotals, rowsOf, standingsLayout, type PlayerRowData } from './results';

/** The mark of a game that counted as a day of learning: a campfire, a kept week's fire, not anybody's count. */
const COUNTED_FIRE = fireLevel(FIRE_STAGE_DAYS.campfire);

/** A standing's name as this viewer may see it. */
function nameOf(s: StoryGameStanding, t: (k: 'stories.player' | 'games.you', v?: Record<string, string | number>) => string): string {
  if (s.isMe) return t('games.you');
  return s.name ?? t('stories.player', { seat: s.seat });
}

/**
 * How a game ended, on the story's own cover: the right answers as a number and as marks, which open the questions
 * again; what it paid; everyone's row when there were others; and what next: back to the story (`results.storySlug`),
 * another one, or the same questions again alone or with the same people.
 */
export function Results({
  view,
  story,
  onOpenGame,
  onRead,
  onBack,
  onExit,
}: {
  view: StoryGameView;
  story: StoryDetail | null;
  onOpenGame: (id: string) => void;
  /** Back to the reader, on this game's story. */
  onRead: (slug: string) => void;
  onBack: () => void;
  /** Out of the game, by the ✕ over the picture. */
  onExit: () => void;
}): React.JSX.Element | null {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const ui = useDirection();
  const headRef = useRef<TextNode>(null);
  const [again, setAgain] = useState(false);
  const [againError, setAgainError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  useFocusOn(headRef, view.results ? view.id : null);
  // Today's finished games on this story, including this one: a second pays a quarter, from the third none.
  const [attemptsToday, setAttemptsToday] = useState<number | null>(null);
  const slug = view.results?.storySlug ?? null;
  const paid = !!view.results?.me;
  useEffect(() => {
    if (!slug || !paid) return;
    let live = true;
    void getStory(client, slug).then((res) => {
      if (live && res.ok) setAttemptsToday(res.data.me?.attemptsToday ?? null);
    });
    return () => {
      live = false;
    };
  }, [client, slug, paid]);
  const results = view.results;
  if (!results) return null;
  const me = results.me;
  const layout = standingsLayout(view.mode, results.standings);
  const total = me?.total ?? view.settings.questionCount;
  const cover = storyCoverFor({ slug: results.storySlug, cover: story?.cover });
  const other = results.standings.find((s) => !s.isMe);
  const solo = view.mode === 'solo';

  /** Alone: the same story and settings again, straight to the questions. */
  const soloAgain = async (): Promise<void> => {
    setAgain(true);
    setAgainError(null);
    const s = view.settings;
    const res = await createGame(client, {
      mode: 'solo',
      storyId: s.storyId,
      questionCount: s.questionCount,
      timerSeconds: s.timerSeconds,
      textDuring: s.textDuring,
      access: 'friends',
      skipReading: true,
      extraTime: view.extraTime,
    });
    setAgain(false);
    if (res.ok) onOpenGame(res.data.id);
    else setAgainError(createErrorMessage(res.error, t));
  };

  return (
    <FrontPage
      ground={cover.ground}
      light
      picture={({ width, height, top }) => (
        <>
          <StoryCover slug={results.storySlug} cover={story?.cover} style={{ width, height }} radius={0} />
          {/* The phone's own clock is read over any picture. */}
          <LinearGradient colors={CLOCK_SHADE} style={[styles.shade, { height: top + CLOCK_SHADE_BELOW }]} />
        </>
      )}
      title={me ? t('stories.results.rightOf', { correct: me.correct, total }) : t('stories.results.title')}
      titleRef={headRef}
      onBack={onExit}
      leading="close"
      testID="story-end"
      foot={
        <>
          {againError ? <Note tone="danger" icon="alert">{againError}</Note> : null}
          {solo ? (
            <TileButton label={t('stories.results.toStory')} onPress={() => onRead(results.storySlug)} />
          ) : (
            <RematchPanel
              game="stories"
              lobbyId={view.id}
              isHost={view.isHost}
              other={other ? nameOf(other, t) : t('stories.player', { seat: 2 })}
              onOpen={onOpenGame}
            />
          )}
          <View style={[styles.pair, { flexDirection: ui.row }]}>
            {solo ? (
              <>
                <ClayButton label={t('stories.results.again')} tone="neutral" size="large" busy={again} onPress={() => void soloAgain()} style={styles.half} />
                <ClayButton label={t('stories.results.another')} tone="neutral" size="large" onPress={onBack} style={styles.half} />
              </>
            ) : (
              <>
                <ClayButton label={t('stories.lobby.invite')} icon="ticket" tone="neutral" size="large" onPress={() => setInviting(true)} style={styles.half} />
                <ClayButton
                  label={t('stories.question.story')}
                  icon="book"
                  accessibilityLabel={t('stories.results.toStory')}
                  tone="neutral"
                  size="large"
                  onPress={() => onRead(results.storySlug)}
                  style={styles.half}
                />
              </>
            )}
          </View>
        </>
      }
      sheets={
        <>
          <ReviewSheet view={view} review={results.review} story={story} visible={reviewing} onClose={() => setReviewing(false)} />
          <SheetSlot>{inviting ? <InviteSheet target={{ kind: 'new', game: 'stories' }} onClose={() => setInviting(false)} /> : null}</SheetSlot>
        </>
      }
    >
      {me && me.xp > 0 ? <Text style={[styles.xp, { color: colors.goldText }]}>{digits(`+${me.xp}`)} XP</Text> : null}

      {results.review.length > 0 ? (
        <PressableScale
          onPress={() => setReviewing(true)}
          accessibilityRole="button"
          accessibilityLabel={t('stories.results.review')}
          testID="story-review-open"
          style={[styles.review, { backgroundColor: colors.glassFill }]}
        >
          <RoundMarks marks={bySlot(results.review).map((q) => (q.myChoice === null ? 'open' : q.myChoice === q.correctIndex ? 'right' : 'wrong'))} />
          <View style={[styles.more, { flexDirection: ui.row }]}>
            <Text style={[styles.moreText, { color: colors.textPrimary }]}>{t('stories.results.review')}</Text>
            <Icon name="chevron-right" size={18} color={colors.textSecondary} style={ui.flip} grows />
          </View>
        </PressableScale>
      ) : null}

      {me ? (
        <View style={styles.counts}>
          {me.learningCounted ? (
            <View style={[styles.counted, { flexDirection: ui.row }]}>
              <Fire size={24} level={COUNTED_FIRE} />
              <Text style={[styles.countedText, { color: colors.textPrimary }]}>{t('games.solo.results.streak')}</Text>
            </View>
          ) : (
            <Text style={[styles.quiet, { color: colors.textSecondary }]}>{t('stories.results.notCounted')}</Text>
          )}
          {/* A game that counted but paid nothing is the day's third on this story; one that paid after another today is a repeat. */}
          {me.learningCounted && me.xp === 0 ? (
            <Text style={[styles.quiet, { color: colors.textSecondary }]}>{t('stories.results.noXp')}</Text>
          ) : me.xp > 0 && (attemptsToday ?? 0) >= 2 ? (
            <Text style={[styles.quiet, { color: colors.textSecondary }]}>{t('stories.check.repeatXp')}</Text>
          ) : null}
        </View>
      ) : null}

      {solo ? null : (
        <View>
          {rowsOf(view, layout).map((row) => (
            <PlayerRow key={row.seat} row={row} gameId={view.id} total={total} layout={layout} />
          ))}
          {layout === 'duo' ? (
            <Text style={[styles.quiet, styles.together, { color: colors.textSecondary }]}>{t('stories.results.together', duoTotals(results.standings, total))}</Text>
          ) : null}
        </View>
      )}
    </FrontPage>
  );
}

/** Everyone who played, one row each: their face, their name, their right answers, and a flag to report them. */
function PlayerRow({ row, gameId, total, layout }: { row: PlayerRowData; gameId: string; total: number; layout: ReturnType<typeof standingsLayout> }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale, digits } = useI18n();
  const ui = useDirection();
  const { standing } = row;
  const first = layout === 'podium' && standing !== null && standing.place <= 3;
  return (
    <View style={[styles.player, { flexDirection: ui.row }]}>
      {layout === 'podium' && standing ? (
        <View style={[styles.place, { backgroundColor: first ? colors.gold : colors.controlTrack }]}>
          <Text style={[styles.placeText, { color: first ? colors.textOnGold : colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
            {formatNumber(standing.place, locale)}
          </Text>
        </View>
      ) : null}
      <Avatar name={row.name ?? String(row.seat)} size={40} photoUrl={row.avatarUrl} />
      <Text style={[styles.playerName, ui.free, { color: colors.textPrimary }]} numberOfLines={1}>
        {row.isMe ? t('games.you') : (row.name ?? t('stories.player', { seat: row.seat }))}
      </Text>
      {standing ? (
        <Text style={[styles.playerScore, { color: colors.textSecondary }]}>
          {sideBySide([digits(`${standing.correct}/${total}`), layout === 'seats' && row.isMe && t('stories.results.place', { place: standing.place })], locale)}
        </Text>
      ) : null}
      {row.isMe ? <View style={styles.noFlag} /> : <PlayerReportButton game="stories" gameId={gameId} seat={row.seat} name={row.name} />}
    </View>
  );
}

/** Over any cover, so the clock and the ✕ stand on something dark. */
const CLOCK_SHADE = ['rgba(0,0,0,0.38)', 'rgba(0,0,0,0)'] as const;
const CLOCK_SHADE_BELOW = 56;

const styles = StyleSheet.create({
  shade: { position: 'absolute', top: 0, left: 0, right: 0 },
  xp: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center', marginTop: -spacing.ms },
  review: { borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.ms, gap: spacing.ms },
  more: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  moreText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  counts: { gap: spacing.xs },
  counted: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  countedText: { flexShrink: 1, textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  quiet: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 22 },
  player: { alignItems: 'center', gap: spacing.ms, minHeight: 56 },
  playerName: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  playerScore: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  noFlag: { width: MIN_TOUCH_TARGET },
  place: { width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  placeText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  together: { paddingTop: spacing.xs },
  pair: { gap: spacing.sm, alignItems: 'stretch' },
  half: { flex: 1 },
});
