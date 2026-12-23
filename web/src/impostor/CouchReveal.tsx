/** The end of a round on one phone: every card turned over, how it ended, the votes, and the evening's scores. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IMPOSTOR_POINTS, couchReveal, couchScores, couchTotals, dialectDirection, listText, meaningShown, type CouchState } from '@kurda/shared';
import { Button } from '../components/Button';
import { DealRefused, type DealRefusal } from '../games/DealRefused';
import { RoundPlayed, type DailyRound } from '../games/dailyRound';
import { useDigits, useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { haptic } from '../lib/haptics';
import { prefersReducedMotion } from '../lib/motion';
import { EmblemArt } from './art';
import { useReader } from '../games/reader';

export function CouchReveal({
  game,
  totals,
  busy,
  failed,
  ended,
  onAnother,
  onChange,
}: {
  game: CouchState;
  totals: readonly number[];
  busy: boolean;
  failed: DealRefusal | null;
  /** the day's round, once its last card is out and no new batch can be dealt today */
  ended: DailyRound | null;
  onAnother: () => void;
  onChange: () => void;
}): React.JSX.Element | null {
  const t = useT();
  const digits = useDigits();
  const locale = useLocale();
  const reader = useReader();
  const [still] = useState(prefersReducedMotion);
  const [turned, setTurned] = useState(still);
  const reveal = couchReveal(game);
  const won = reveal ? reveal.endedBy !== 'escaped' : false;
  useEffect(() => {
    haptic(won ? 'celebrate' : 'wrong');
    if (still) return;
    const frame = requestAnimationFrame(() => setTurned(true));
    return () => cancelAnimationFrame(frame);
  }, [still, won]);
  if (!reveal) return null;
  const script = dialectDirection(game.dialect);
  const round = couchScores(game);
  const sum = couchTotals(totals, game);
  const board = game.players.map((name, seat) => ({ name, seat, round: round[seat] ?? 0, total: sum[seat] ?? 0 })).sort((a, b) => b.total - a.total || a.seat - b.seat);
  const who = reveal.impostors.map((seat) => game.players[seat]!);
  const end: MessageKey =
    reveal.endedBy === 'escaped' ? 'games.impostor.end.escaped' : reveal.endedBy === 'guessed' ? 'games.impostor.end.guessed' : game.settings.way === 'odd' ? 'games.couch.end.oddCaught' : 'games.impostor.end.caught';
  // why the impostors got away, said before that they did
  const why =
    reveal.escape === 'tie'
      ? t('games.impostor.end.tie')
      : reveal.escape === 'wrong-out' && game.accused !== null
        ? t('games.impostor.end.wrongOut', { name: game.players[game.accused]! })
        : reveal.tied
          ? t('games.impostor.end.tieCaught')
          : null;
  // the second vote, for the impostor the first did not catch: caught as well, or still hidden and paid for it
  const other = reveal.second ? (reveal.impostors.find((seat) => seat !== game.accused) ?? null) : null;
  const afterSecond: string[] = [];
  if (reveal.second && other !== null) {
    if (reveal.second.caught) afterSecond.push(t('games.impostor.caught', { name: game.players[other]! }));
    else if (reveal.second.accused !== null) afterSecond.push(t('games.impostor.end.wrongOut', { name: game.players[reveal.second.accused]! }));
  }
  if (reveal.stillHidden !== null) afterSecond.push(t('games.couch.end.stillHidden', { name: game.players[reveal.stillHidden]!, count: IMPOSTOR_POINTS.escaped }));
  // Choosing nobody is a vote; in the timed second vote, anyone who had not voted when time ran out did not vote.
  const voteLine = (voter: number, suspect: number | null): string =>
    suspect === null
      ? t('games.impostor.votedUnsure', { name: game.players[voter]! })
      : t('games.impostor.votedFor', { name: game.players[voter]!, target: game.players[suspect]! });
  const secondVotes = reveal.second?.votes ?? [];
  const missed = game.second?.done && game.settings.vote === 'secret' ? game.second.voters.slice(secondVotes.length) : [];
  return (
    <div className={`imp-reveal couch-reveal${still ? ' is-still' : ''}`}>
      <ol className="imp-reveal-cards" aria-label={t('games.impostor.table')}>
        {game.players.map((name, seat) => {
          const hidden = reveal.impostors.includes(seat);
          return (
            <li key={seat} className={`imp-flip${turned ? ' is-turned' : ''}${hidden ? ' is-impostor' : ''}`} style={{ ['--i' as string]: seat }}>
              <span className="imp-flip-inner">
                <span className="imp-flip-back" aria-hidden="true" />
                <span className="imp-flip-face">
                  {hidden ? (
                    <>
                      <EmblemArt emblem="wolf" size={44} />
                      <span>{t('games.impostor.impostorTag')}</span>
                    </>
                  ) : (
                    <>
                      <EmblemArt emblem="deer" size={44} />
                      <span lang={script.lang} dir={script.dir}>
                        {reveal.word}
                      </span>
                    </>
                  )}
                </span>
              </span>
              <span className="imp-flip-name">{name}</span>
            </li>
          );
        })}
      </ol>
      <div className="imp-reveal-word">
        <p className="imp-card-label">{t('games.impostor.reveal.title')}</p>
        <p className="imp-card-word" lang={script.lang} dir={script.dir}>
          {reveal.word}
        </p>
        <p className="imp-card-meaning">{meaningShown(reveal.meanings, reader)}</p>
      </div>
      <p className="imp-reveal-who">
        {who.length === 1 ? t('games.impostor.reveal.impostor', { name: who[0]! }) : t('games.couch.reveal.impostors', { names: listText(who, locale) })}
      </p>
      {reveal.twin && (
        <p className="muted">
          {t('games.couch.reveal.odd')}{' '}
          <span lang={script.lang} dir={script.dir}>
            {reveal.twin.word}
          </span>{' '}
          · {meaningShown(reveal.twin.meanings, reader)}
        </p>
      )}
      {why && <p className="muted">{why}</p>}
      <p className="muted">{t(end)}</p>
      {reveal.guessed && (
        <p className="muted">
          {t('games.impostor.guessedWith')}{' '}
          <span lang={script.lang} dir={script.dir}>
            {reveal.guessed}
          </span>
        </p>
      )}
      {afterSecond.map((line) => (
        <p key={line} className="muted">
          {line}
        </p>
      ))}
      {(reveal.votes.length > 0 || secondVotes.length > 0 || missed.length > 0) && (
        <section aria-labelledby="couch-votes-title">
          <h3 id="couch-votes-title" className="imp-section-title">
            {t('games.impostor.votes')}
          </h3>
          {reveal.votes.length > 0 && (
            <ul className="imp-votes">
              {reveal.votes.map((suspect, voter) => (
                <li key={voter}>{voteLine(voter, suspect)}</li>
              ))}
            </ul>
          )}
          {(secondVotes.length > 0 || missed.length > 0) && (
            <>
              <h4 className="couch-votes-second">{t('games.couch.secondVote.title')}</h4>
              <ul className="imp-votes">
                {secondVotes.map((v) => (
                  <li key={v.seat}>{voteLine(v.seat, v.for)}</li>
                ))}
                {missed.map((seat) => (
                  <li key={seat}>{t('games.impostor.noVote', { name: game.players[seat]! })}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      <div className="couch-score-wrap">
        <table className="couch-score">
          <thead>
            <tr>
              <th scope="col">{t('games.couch.players')}</th>
              <th scope="col">{t('games.couch.roundPoints')}</th>
              <th scope="col">{t('games.couch.total')}</th>
            </tr>
          </thead>
          <tbody>
            {board.map((row) => (
              <tr key={row.seat} className={reveal.impostors.includes(row.seat) ? 'is-impostor' : ''}>
                <th scope="row">{row.name}</th>
                <td>{row.round > 0 ? digits(`+${row.round}`) : '0'}</td>
                <td>{digits(row.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {ended ? (
        <RoundPlayed round={ended} />
      ) : (
        <>
          {failed && <DealRefused refusal={failed} />}
          <Button size="lg" block disabled={busy} onClick={onAnother}>
            {busy ? t('games.couch.dealing') : t('games.couch.nextRound')}
          </Button>
          <Button variant="secondary" block onClick={onChange}>
            {t('games.couch.change')}
          </Button>
        </>
      )}
      <Link to="/app/games/impostor" className={`btn ${ended ? 'btn-secondary' : 'btn-ghost'} btn-block`}>
        {t('games.couch.finish')}
      </Link>
    </div>
  );
}
