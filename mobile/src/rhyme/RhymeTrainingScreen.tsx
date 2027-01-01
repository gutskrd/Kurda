import { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { beatsBest, nextGoal } from '@kurda/shared';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { feelVerdict } from '../feedback/verdict';
import { describeError } from '../api/errors';
import type { ApiResult } from '../api/types';
import { spacing, typography } from '../theme/tokens';
import { ClayButton, Segmented } from '../theme/glass';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { useShake } from '../theme/animate';
import { useSteady } from '../theme/useSteady';
import { HeaderButton } from '../navigation/HeaderButton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { Rivals } from '../play/Rivals';
import { ownAvatarUrl } from '../profile/Avatar';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { leftResults, reportGameFinished } from '../feedback/gameFinished';
import { CountdownBar } from '../games/GameClock';
import { GameGround } from '../games/GameGround';
import { GameFront } from '../games/GameFront';
import { useReader } from '../games/reader';
import { PersonalBest } from '../games/PersonalBest';
import { RoundNote, RoundPlayed, useDailyRound } from '../games/dailyRound';
import { useCourseDialect } from '../learn/courseDialect';
import { MissedRhymes, shownMeaning, type RhymeHint, type WordMeanings } from '../wordle/WordAnswer';
import { useRhymeWords, type FoundRhyme } from './rhymeParts';
import { FoundList, RhymeHand, RhymePlay } from './RhymeRound';
import { RhymeStage } from './RhymeStage';
import { useRoundUnderWay } from '../play/roundUnderWay';
import { useEndedHere } from '../play/useEndedHere';
import { isRhymeOffered, offeredRhymeDialects, openingRhymeDialect, useRhymeOffered } from './availability';
import type { Dialect } from './matchApi';
import { dialectNameKey } from '../i18n/dialectName';

type Quality = 'perfect' | 'near' | 'none';
type Reject = 'not-a-word' | 'is-prompt' | 'already-used' | 'no-rhyme' | 'profane' | 'inflected';

interface RhymeResult {
  accepted: boolean;
  quality: Quality;
  points: number;
  normalized: string;
  reason?: Reject;
}

interface RhymeGameView {
  id: string;
  /** The round's variety; older servers omit it, meaning Kurmancî. */
  dialect?: Dialect;
  prompt: string;
  windowMs: number;
  remainingMs: number;
  score: number;
  /** The player's best score before this round, null in their first; older servers omit it. */
  best?: number | null;
  accepted: number;
  status: 'active' | 'ended';
  /** Once the round has ended: the rhymes left unfound, with their meanings; older servers omit it. */
  missed?: RhymeHint[] | null;
  /** The prompt's meanings and the ending a perfect rhyme shares; older servers omit them. */
  promptMeanings?: WordMeanings | null;
  promptEnding?: string | null;
}

const REJECT_KEY: Record<Reject, TranslationKey> = {
  'not-a-word': 'games.rhyme.reject.notAWord',
  'is-prompt': 'games.rhyme.reject.isPromptShort',
  'already-used': 'games.rhyme.reject.alreadyUsed',
  'no-rhyme': 'games.rhyme.reject.noRhyme',
  profane: 'games.rhyme.reject.profane',
  // An ending doing all the rhyming (malan for baran) has no sentence of its own yet; the general one is fair.
  inflected: 'games.rhyme.reject.other',
};

/**
 * Rhyming Words training: a prompt word and a countdown; the player types real Kurdish words that rhyme, scored
 * by the server, until time runs out. Played alone, so it earns no XP (the result says so in one line), and the
 * results list the rhymes left unfound with their meanings.
 *
 * A round is in Kurmancî or Soranî, chosen at the start; the screen opens on the learner's own variety when
 * rounds are offered there (availability.ts). A variety without rounds is left out of the choice, and a choice of
 * one is not shown. The prompt and rhymes are written in the round's direction, so Soranî reads right to left.
 */
export function RhymeTrainingScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const offered = useRhymeOffered();
  const course = useCourseDialect();
  // The variety the start screen opens on until one is pressed: the learner's own, where rounds are offered.
  const [picked, setPicked] = useState<Dialect | null>(null);
  // A variety picked before the server answered that turns out not to be offered falls back to the opening one.
  const dialect = picked && isRhymeOffered(offered, picked) ? picked : openingRhymeDialect(offered, course, locale);
  const canStart = isRhymeOffered(offered, dialect);
  const choices = offeredRhymeDialects(offered);

  const [game, setGame] = useState<RhymeGameView | null>(null);
  const round = useDailyRound('rhyme', { over: game?.status === 'ended' });
  const [found, setFound] = useState<FoundRhyme[]>([]);
  const words = useRhymeWords();
  const { note, say } = words;
  // Whether the round still has a rhyme to give as a hint.
  const [noMore, setNoMore] = useState(false);
  const [hinting, setHinting] = useState(false);
  const reader = useReader();
  const [starting, setStarting] = useState(false);
  // When the round ends by this phone's clock, set afresh from every view the server sends, so the countdown
  // neither drifts nor stops while a timer is held back.
  const [endsAt, setEndsAt] = useState(0);
  /** What the clock stood at when the round began, and the round it has run out for. */
  const [total, setTotal] = useState(1);
  const [timeUp, setTimeUp] = useState<string | null>(null);
  // A refused rhyme shakes the field (theme/animate.ts; still under Reduce Motion).
  const shake = useShake();

  const running = game?.status === 'active';
  const finished = game != null && (game.status === 'ended' || timeUp === game.id);
  useRoundUnderWay(running && !finished);
  // Its own best is heard as it is passed, so the end is only the end.
  const endedHere = useEndedHere(game?.id ?? '', running && !finished, finished);
  useEffect(() => {
    if (endedHere) playSound('round');
  }, [endedHere]);

  const runShake = shake.run;
  const newBest = game !== null && beatsBest(game.score, game.best);

  /** Takes the server's view of the round, and its time left with it. */
  const sync = useCallback((view: RhymeGameView) => {
    setGame(view);
    setEndsAt(Date.now() + view.remainingMs);
  }, []);

  /** `early`: "End round" with time still on the clock — the player stopped, which is giving up. */
  const end = async (early: boolean): Promise<void> => {
    if (!game) return;
    // After the words still being judged, so the last one counts.
    await words.inTurn(async () => {
      const res = await client.post<{ game: RhymeGameView }>(`/rhyme/training/${game.id}/end`);
      if (!res.ok) return;
      // What was said of the last word has nothing to do with the result.
      say(null);
      sync(res.data.game);
      // The round ended on the server with this call: a finished game, though one cut short is never a moment
      // for the rating box.
      const { status, score, best } = res.data.game;
      if (status === 'ended') reportGameFinished({ moment: beatsBest(score, best) ? 'personal_best' : 'other', gaveUp: early });
    });
  };

  const onOver = () => {
    if (!game) return;
    setTimeUp(game.id);
    void end(false);
  };

  const start = async () => {
    // The round is in this variety now, whatever availability updates arrive while it runs.
    setPicked(dialect);
    // The rating box, if it came, belonged to the round this replaces.
    leftResults();
    haptic('tap');
    setStarting(true);
    words.clear();
    const res = await client.post<RhymeGameView>('/rhyme/training', { dialect });
    setStarting(false);
    if (res.ok) {
      setFound([]);
      setNoMore(false);
      setTotal(res.data.remainingMs);
      sync(res.data);
    } else if (!round.refused(res.error)) {
      // A variety the server had no prompt for after all says so in the game's words, as a match's start does.
      say(res.error.code === 'EMPTY_LEXICON' ? t('games.emptyPool') : describeError(res.error, t));
    }
  };

  /** Nothing comes to mind: the bird sings one rhyme, with what it means and no points. */
  const askHint = (): void => {
    if (!game || finished || words.waiting > 0) return;
    setHinting(true);
    void words.inTurn(async () => {
      const res = await client.post<{ game: RhymeGameView; hint: RhymeHint | null }>(`/rhyme/training/${game.id}/hint`);
      setHinting(false);
      if (!res.ok) {
        // A hint asked for as the time runs out is only late.
        if (res.error.code !== 'GAME_OVER') say(describeError(res.error, t));
        return;
      }
      sync(res.data.game);
      const { hint } = res.data;
      say(null);
      if (hint) setFound((f) => [{ word: hint.word, quality: null, points: null, meaning: shownMeaning(hint.meanings, reader, hint.word) }, ...f]);
      else setNoMore(true);
    });
  };

  /** What came of a word, as the round stands by then: more may have been typed and counted since it was sent. */
  const judged = useSteady((word: string, res: ApiResult<{ game: RhymeGameView; result: RhymeResult }>) => {
    if (!game) return;
    if (!res.ok) {
      // A word that came as the time ran out is only late.
      if (res.error.code === 'GAME_OVER') return;
      words.refused(word, describeError(res.error, t));
      haptic('error');
      runShake();
      return;
    }
    const after = res.data.game;
    sync(after);
    const r = res.data.result;
    // Passing one's own best is a win of its own, heard and felt as it happens.
    if (r.accepted && beatsBest(after.score, after.best) && !beatsBest(game.score, after.best)) {
      haptic('celebrate');
      playSound('reward');
    } else feelVerdict(r.accepted);
    if (r.accepted) {
      setFound((f) => [{ word, quality: r.quality, points: r.points }, ...f]);
      say(`+${r.points}`);
    } else {
      words.refused(word, t(r.reason ? REJECT_KEY[r.reason] : 'games.rhyme.reject.other'));
      runShake();
    }
  });

  const submit = (): void => {
    const word = game && !finished ? words.take() : null;
    if (!game || !word) return;
    void words.inTurn(async () => judged(word, await client.post(`/rhyme/training/${game.id}/guesses`, { word })));
  };

  if (!game) {
    return (
      <GameFront
        game="rhyme"
        title={t('games.rhyme.name')}
        line={t('games.card.rhyme')}
        how={[t('games.rhyme.rules')]}
        onBack={onExit}
        testID="game-front"
        foot={canStart && !round.spent ? <TileButton label={t('games.rhyme.start')} onPress={start} busy={starting} /> : null}
      >
        {choices.length > 1 ? (
          <Segmented<Dialect>
            options={choices}
            value={dialect}
            onChange={(d) => {
              setPicked(d);
              say(null);
            }}
            labelOf={(d) => t(dialectNameKey(d))}
            groupLabel={t('games.dialect')}
            wrap
          />
        ) : null}
        {/* A variety with no rounds yet says so where its Start would be. */}
        {!canStart ? (
          <Text style={[styles.unoffered, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
            {t('games.rhyme.notOffered', { dialect: t(dialectNameKey(dialect)) })}
          </Text>
        ) : round.spent ? (
          <RoundPlayed round={round} />
        ) : (
          <RoundNote round={round} />
        )}
        {note ? <Text style={[styles.note, { color: colors.danger }]}>{note}</Text> : null}
      </GameFront>
    );
  }

  if (finished) {
    return (
      <GameFront
        game="rhyme"
        // The round is over whether the clock ran out or it was ended early.
        title={t('games.rhyme.scoreLine', { score: game.score, count: game.accepted })}
        line={newBest || !game.best ? null : t('games.best', { score: game.best })}
        onBack={onExit}
        leading="close"
        testID="game-end"
        foot={
          <>
            {round.spent ? null : <TileButton label={t('games.playAgain')} onPress={start} busy={starting} />}
            <ClayButton label={t('common.done')} tone="neutral" size="large" onPress={onExit} />
          </>
        }
      >
        {newBest ? <PersonalBest style={styles.best} /> : null}
        {round.spent ? <RoundPlayed round={round} small /> : null}
        {note ? <Text style={[styles.note, { color: colors.danger }]}>{note}</Text> : null}
        {/* What was found stays readable once the clock has stopped. */}
        {found.length > 0 ? <FoundList found={found} dialect={game.dialect} /> : null}
        {/* And what the round could also have found, each word with what it means. */}
        <MissedRhymes hints={game.missed} dialect={game.dialect ?? 'kurmanci'} />
        <Text style={[styles.unoffered, { color: colors.textSecondary }]}>{t('games.noXpAlone')}</Text>
      </GameFront>
    );
  }

  const goal = nextGoal(game.score, game.best);
  return (
    <GameGround game="rhyme">
      <ScreenHeader
        onBack={onExit}
        leading="close"
        right={<HeaderButton icon="flag" label={t('games.rhyme.endRound')} onPress={() => void end(true)} />}
      />
      <RhymePlay
        head={
          // Against the clock alone there is still a score to beat: the player's own best, or the next thousand.
          <Rivals
            clock={<CountdownBar stacked endsAt={endsAt} total={total} running={running} onOver={onOver} testID="rhyme-clock" />}
            people={[
              { key: 'me', name: t('games.you'), photo: ownAvatarUrl(user), score: game.score },
              newBest
                ? { key: 'goal', name: t('games.race.personalBest'), photo: null, mark: 'trophy', score: null }
                : { key: 'goal', name: t('games.goal', { score: goal }), photo: null, mark: goal === game.best ? 'trophy' : 'target', score: goal },
            ]}
          />
        }
        stage={<RhymeStage prompt={game.prompt} dialect={game.dialect} meanings={game.promptMeanings} ending={game.promptEnding} last={found[0]} />}
        found={found}
        dialect={game.dialect}
        hand={
          <RhymeHand
            dialect={game.dialect}
            words={words}
            shift={shake.translateX}
            onSend={submit}
            onHint={noMore ? undefined : askHint}
            hinting={hinting}
          />
        }
      />
    </GameGround>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  unoffered: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', marginTop: spacing.sm },
  best: { marginTop: spacing.xs },
});
