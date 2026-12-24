import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import { FIRE_STAGE_DAYS, fireLevel, type StoryDetail, type StoryGameStanding, type StoryGameView } from '@kurda/shared';
import { useAuth } from '../../auth/AuthContext';
import { Fire } from '../../theme/Fire';
import { ClayButton } from '../../theme/glass';
import { Icon } from '../../theme/Icon';
import { useTheme } from '../../theme/ThemeProvider';
import { display, statCaption, statValue } from '../../theme/fonts';
import { radii, spacing, typography } from '../../theme/tokens';
import { SheetSlot } from '../../theme/SheetSlot';
import { useI18n } from '../../i18n/I18nContext';
import { InviteSheet } from '../../play/InviteSheet';
import { RematchPanel } from '../../play/RematchPanel';
import { createGame, getStory } from '../api';
import { createErrorMessage } from '../SetupSheet';
import { evidenceText } from '../segments';
import { useStoryPrefs } from '../prefs';
import { quoted, storyTextProps, storyTextStyle } from '../storyText';
import { Card, Note, SectionLabel, useFocusOn } from '../ui';
import { showEnglish } from './Question';
import { questionIn } from '../legend';
import { translatedText } from './translated';
import { bySeat, duoTotals, reviewOrder, standingsLayout } from './results';
import { PlayerReportButton } from '../../reports/PlayerReportButton';
import { useDirection } from '../../reports/direction';

/** The mark of a game that counted as a day of learning: a campfire, a kept week's fire, not anybody's count. */
const COUNTED_FIRE = fireLevel(FIRE_STAGE_DAYS.campfire);

/** A standing's name as this viewer may see it. */
function nameOf(s: StoryGameStanding, t: (k: 'stories.player' | 'games.you', v?: Record<string, string | number>) => string): string {
  if (s.isMe) return t('games.you');
  return s.name ?? t('stories.player', { seat: s.seat });
}

/**
 * The end of a game (contract §A1 "Results", design notes §6): standings laid out by player count, what the game
 * earned and whether it counted as a day of learning (with why a same-day repeat paid less), every question again
 * with misses first, and what next: back to the story (`results.storySlug`), another story, or the same questions
 * again alone or with the same people.
 */
export function Results({
  view,
  story,
  onOpenGame,
  onRead,
  onBack,
}: {
  view: StoryGameView;
  story: StoryDetail | null;
  onOpenGame: (id: string) => void;
  /** Back to the reader, on this game's story. */
  onRead: (slug: string) => void;
  onBack: () => void;
}): React.JSX.Element | null {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale, digits } = useI18n();
  const ui = useDirection();
  const { prefs } = useStoryPrefs();
  const headRef = useRef<Text>(null);
  const [again, setAgain] = useState(false);
  const [againError, setAgainError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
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
  const dialect = view.settings.dialect;
  const dir = storyTextStyle(dialect);
  const props = storyTextProps(dialect);
  // The same remembered choice as under the questions and answers.
  const english = showEnglish(prefs.englishUnder, view.settings.level);
  const other = results.standings.find((s) => !s.isMe);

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
    <>
      <Text ref={headRef} style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('stories.results.title')}
      </Text>

      {me ? (
        <Card style={styles.meCard}>
          <View style={[styles.stats, { flexDirection: ui.row }]}>
            <View style={styles.stat} accessible accessibilityLabel={t('stories.results.rightOf', { correct: me.correct, total })}>
              <Text style={[statValue, { color: colors.textPrimary }]}>
                {me.correct}/{total}
              </Text>
              <Text style={[statCaption, { color: colors.textSecondary }]}>{t('stories.results.right')}</Text>
            </View>
            <View style={styles.stat} accessible accessibilityLabel={t('stories.results.xpLabel', { xp: me.xp })}>
              <Text style={[statValue, { color: colors.goldText }]}>{digits(`+${me.xp}`)}</Text>
              <Text style={[statCaption, { color: colors.textSecondary }]}>XP</Text>
            </View>
          </View>
          {me.learningCounted ? (
            <View style={[styles.counted, { flexDirection: ui.row }]}>
              <Fire size={18} level={COUNTED_FIRE} />
              <Text style={[styles.countedText, ui.text, { color: colors.success }]}>{t('stories.results.counted')}</Text>
            </View>
          ) : (
            <Text style={[styles.notCounted, { color: colors.textSecondary }]}>{t('stories.results.notCounted')}</Text>
          )}
          {/* A game that counted but paid nothing is the day's third on this story; one that paid after another today is a repeat. */}
          {me.learningCounted && me.xp === 0 ? (
            <Text style={[styles.notCounted, { color: colors.textSecondary }]}>{t('stories.results.noXp')}</Text>
          ) : me.xp > 0 && (attemptsToday ?? 0) >= 2 ? (
            <Text style={[styles.notCounted, { color: colors.textSecondary }]}>{t('stories.check.repeatXp')}</Text>
          ) : null}
        </Card>
      ) : null}

      {layout === 'duo' ? (
        <Card style={styles.card}>
          <Text style={[styles.duo, { color: colors.textPrimary }]}>
            {/* You first, then the other: two people need no places. */}
            {[...results.standings]
              .sort((a, b) => Number(b.isMe) - Number(a.isMe))
              .map((s) => `${nameOf(s, t)} ${s.correct}/${total}`)
              .join(' · ')}
          </Text>
          <Text style={[styles.together, { color: colors.textSecondary }]}>
            {t('stories.results.together', duoTotals(results.standings, total))}
          </Text>
        </Card>
      ) : layout === 'seats' ? (
        <Card style={styles.card}>
          {bySeat(results.standings).map((s) => (
            <View key={s.seat} style={[styles.standing, { flexDirection: ui.row }]}>
              <Text style={[styles.standingName, ui.free, { color: colors.textPrimary }]} numberOfLines={1}>
                {nameOf(s, t)}
              </Text>
              <Text style={[styles.standingScore, ui.text, { color: colors.textSecondary }]}>
                {s.correct}/{total}
                {s.isMe ? ` · ${t('stories.results.place', { place: s.place })}` : ''}
              </Text>
            </View>
          ))}
        </Card>
      ) : layout === 'podium' ? (
        <Card style={styles.card}>
          {results.standings.map((s) => (
            <View key={s.seat} style={[styles.standing, { flexDirection: ui.row }]}>
              <View style={[styles.place, { backgroundColor: s.place <= 3 ? colors.gold : colors.controlTrack }]}>
                <Text style={[styles.placeText, { color: s.place <= 3 ? colors.textOnGold : colors.textPrimary }]}>{s.place}</Text>
              </View>
              <Text style={[styles.standingName, ui.free, { color: colors.textPrimary }, s.isMe && styles.bold]} numberOfLines={1}>
                {nameOf(s, t)}
              </Text>
              <Text style={[styles.standingScore, ui.text, { color: colors.textSecondary }]}>
                {s.correct}/{total}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      {/* Everyone else who played, by seat and without scores, each with a report flag. */}
      {view.mode !== 'solo' && view.players.some((p) => !p.isMe) ? (
        <Card style={styles.card}>
          <SectionLabel>{t('stories.results.players')}</SectionLabel>
          {bySeat(view.players.filter((p) => !p.isMe)).map((p) => (
            <View key={p.seat} style={[styles.standing, { flexDirection: ui.row }]}>
              <Text style={[styles.standingName, ui.free, { color: colors.textPrimary }]} numberOfLines={1}>
                {p.name ?? t('stories.player', { seat: p.seat })}
              </Text>
              <PlayerReportButton game="stories" gameId={view.id} seat={p.seat} name={p.name} />
            </View>
          ))}
        </Card>
      ) : null}

      <View style={styles.actions}>
        {view.mode === 'solo' ? (
          <ClayButton label={t('stories.results.toStory')} icon="story" tone="primary" size="large" onPress={() => onRead(results.storySlug)} />
        ) : (
          <RematchPanel
            game="stories"
            lobbyId={view.id}
            isHost={view.isHost}
            other={other ? nameOf(other, t) : t('stories.player', { seat: 2 })}
            onOpen={onOpenGame}
            onInviteOthers={() => setInviting(true)}
          />
        )}
        {view.mode !== 'solo' ? <ClayButton label={t('stories.results.toStory')} icon="story" onPress={() => onRead(results.storySlug)} /> : null}
        <ClayButton label={t('stories.results.another')} icon="book" onPress={onBack} />
        {view.mode === 'solo' ? (
          <ClayButton label={t('stories.results.again')} icon="repost" variant="outline" busy={again} onPress={() => void soloAgain()} />
        ) : null}
        {againError ? <Note tone="danger" icon="alert">{againError}</Note> : null}
      </View>

      {results.review.length > 0 ? (
        <View style={styles.review}>
          <SectionLabel>{t('stories.results.review')}</SectionLabel>
          {reviewOrder(results.review).map((item) => {
            const right = item.myChoice === item.correctIndex;
            // The question and explanation in the reader's language where the story has them, else English.
            const tr = questionIn(item, locale);
            const trSet = tr ? translatedText(tr.lang) : null;
            const quote = story ? evidenceText(story.paragraphs, item.evidenceParagraph, item.evidenceSentence) : null;
            return (
              <Card key={item.index} style={styles.card} padding="tight">
                <View style={[styles.reviewHead, { flexDirection: ui.row }]}>
                  <Icon name={right ? 'check' : 'close'} size={16} color={right ? colors.success : colors.danger} />
                  <Text style={[styles.reviewIndex, ui.text, { color: right ? colors.success : colors.danger }]}>
                    {t('stories.questionOf', { index: item.index + 1, total })} · {right ? t('stories.reveal.right') : item.myChoice === null ? t('stories.reveal.noAnswer') : t('stories.reveal.wrong')}
                  </Text>
                </View>
                <Text {...props} style={[styles.reviewPrompt, { color: colors.textPrimary }, dir]}>
                  {item.prompt}
                </Text>
                {english && tr?.prompt && trSet ? (
                  <Text {...trSet.props} style={[styles.reviewText, { color: colors.textSecondary }, trSet.style]}>
                    {tr.prompt}
                  </Text>
                ) : null}
                <Text style={[styles.reviewLabel, ui.text, { color: colors.success }]}>{t('stories.reveal.rightAnswer')}</Text>
                <Text {...props} style={[styles.reviewText, { color: colors.textPrimary }, dir]}>
                  {item.options[item.correctIndex]}
                </Text>
                {!right && item.myChoice !== null ? (
                  <>
                    <Text style={[styles.reviewLabel, ui.text, { color: colors.danger }]}>{t('stories.reveal.yourAnswer')}</Text>
                    <Text {...props} style={[styles.reviewText, { color: colors.textPrimary }, dir]}>
                      {item.options[item.myChoice]}
                    </Text>
                  </>
                ) : null}
                {item.explanation ? (
                  <Text {...props} style={[styles.reviewText, { color: colors.textSecondary }, dir]}>
                    {item.explanation}
                  </Text>
                ) : null}
                {english && tr?.explanation && trSet ? (
                  <Text {...trSet.props} style={[styles.reviewText, { color: colors.textSecondary }, trSet.style]}>
                    {tr.explanation}
                  </Text>
                ) : null}
                {quote ? (
                  <Text {...props} style={[styles.reviewQuote, { color: colors.textSecondary }, dir]}>
                    {quoted(quote, dialect)}
                  </Text>
                ) : null}
              </Card>
            );
          })}
        </View>
      ) : null}

      <SheetSlot>{inviting ? <InviteSheet target={{ kind: 'new', game: 'stories' }} onClose={() => setInviting(false)} /> : null}</SheetSlot>
    </>
  );
}

const styles = StyleSheet.create({
  title: { ...display(typography.sizes.title), textAlign: 'center' },
  meCard: { gap: spacing.md, alignItems: 'center' },
  stats: { flexDirection: 'row', gap: spacing.xl },
  stat: { alignItems: 'center', gap: 2 },
  counted: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  countedText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  notCounted: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 21 },
  card: { gap: spacing.sm },
  duo: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  together: { fontSize: typography.sizes.text, textAlign: 'center' },
  standing: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 36 },
  standingName: { flex: 1, fontSize: typography.sizes.text },
  standingScore: { fontSize: typography.sizes.text },
  bold: { fontWeight: typography.weights.bold },
  place: { width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  placeText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  actions: { gap: spacing.sm },
  review: { gap: spacing.sm },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  reviewIndex: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  reviewPrompt: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 23 },
  reviewLabel: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, marginTop: spacing.xs },
  reviewText: { fontSize: typography.sizes.text, lineHeight: 21 },
  reviewQuote: { fontSize: typography.sizes.text, lineHeight: 21, fontStyle: 'italic' },
});
