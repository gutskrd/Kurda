import type { GameDifficulty, LearnGameId, SoloRecord, SoloResults, SoloStanding } from '@kurda/shared';
import { useDigits, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';

/** What a game counts as a round won: a case solved, or a round with everything right on the first try. */
function wonKey(game: LearnGameId): MessageKey {
  return game === 'detective' ? 'games.solo.casesSolved' : 'games.solo.perfectRounds';
}

/** Before a round: whether it is the day's shared one, and how the learner has done at this difficulty so far. */
export function StandingLines({ game, standing, difficulty }: { game: LearnGameId; standing: SoloStanding | null; difficulty: GameDifficulty }): React.JSX.Element | null {
  const t = useT();
  const digits = useDigits();
  const record: SoloRecord | undefined = standing?.records?.[difficulty];
  const today = standing?.today?.includes(difficulty) ?? false;
  if (!today && !record) return null;
  return (
    <ul className="solo-standing" aria-live="polite">
      {today && <li className="solo-today">{t('games.solo.today')}</li>}
      {record && <li>{t('games.best', { score: digits(`${record.best}/${record.of}`) })}</li>}
      {record && record.won > 0 && <li>{t(wonKey(game), { count: record.won })}</li>}
    </ul>
  );
}

/** Whether a finished round beat the learner's best before it; a first round has nothing to beat. */
export function isNewBest({ record }: SoloResults): boolean {
  return !!record && record.before !== null && record.best > record.before;
}

/** On the results: the best still to beat, unless this round was it, and the rounds won so far. */
export function RecordFacts({ game, results }: { game: LearnGameId; results: SoloResults }): React.JSX.Element | null {
  const t = useT();
  const digits = useDigits();
  const { record } = results;
  if (!record) return null;
  return (
    <>
      {record.best > results.firstTry && <li>{t('games.best', { score: digits(`${record.best}/${record.of}`) })}</li>}
      {record.won > 0 && <li>{t(wonKey(game), { count: record.won })}</li>}
    </>
  );
}
