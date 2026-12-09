/** The vote on one phone, in private or by pointing, the timed second vote, and the caught impostor's guess. */
import { useState } from 'react';
import { COUCH_SECOND_VOTE_SECONDS, dialectDirection, type CouchState } from '@kurda/shared';
import { Button } from '../components/Button';
import { useT } from '../i18n/I18nProvider';
import { Countdown, PassTo, Progress } from './CouchParts';

/**
 * One private vote after the phone is passed: a button per eligible seat (not the voter's, nor a caught impostor in
 * the second vote) and one for nobody.
 */
export function SecretVote({
  names,
  voter,
  suspects,
  done,
  of,
  startOpen,
  onVote,
}: {
  names: readonly string[];
  voter: number;
  suspects: readonly number[];
  /** how many of this vote's voters have voted, and how many it has */
  done: number;
  of: number;
  /** the voter has the phone already (their vote was just taken back) */
  startOpen: boolean;
  onVote: (seat: number | null) => void;
}): React.JSX.Element {
  const t = useT();
  const [mine, setMine] = useState(startOpen);
  const name = names[voter]!;
  if (!mine) {
    return (
      <>
        <Progress done={done} of={of} />
        <PassTo name={name} onMine={() => setMine(true)} />
      </>
    );
  }
  return (
    <section className="couch-vote" aria-labelledby="couch-vote-title">
      <Progress done={done} of={of} />
      <h2 id="couch-vote-title" className="couch-speaker">
        {t('games.couch.voteOf', { name })}
      </h2>
      <div className="imp-vote-options">
        {suspects
          .filter((seat) => seat !== voter)
          .map((seat) => (
            <Button key={seat} variant="secondary" onClick={() => onVote(seat)}>
              {t('games.impostor.vote.pick', { name: names[seat]! })}
            </Button>
          ))}
      </div>
      <Button variant="ghost" block onClick={() => onVote(null)}>
        {t('games.couch.noChoice')}
      </Button>
    </section>
  );
}

/** The room's one choice, made by pointing: a button for each seat it may name, and one for not agreeing. */
export function OpenVote({ names, suspects, onPoint }: { names: readonly string[]; suspects: readonly number[]; onPoint: (seat: number | null) => void }): React.JSX.Element {
  const t = useT();
  return (
    <section className="couch-vote" aria-labelledby="couch-point-title">
      <h2 id="couch-point-title" className="couch-speaker">
        {t('games.couch.point.title')}
      </h2>
      <p className="couch-note muted">{t('games.couch.point.pick')}</p>
      <div className="imp-vote-options">
        {suspects.map((seat) => (
          <Button key={seat} variant="secondary" onClick={() => onPoint(seat)}>
            {names[seat]}
          </Button>
        ))}
      </div>
      <Button variant="ghost" block onClick={() => onPoint(null)}>
        {t('games.couch.point.none')}
      </Button>
    </section>
  );
}

/**
 * The second vote after one of two impostors is caught: an explanation, then the vote against
 * COUCH_SECOND_VOTE_SECONDS, timed from when the room is ready and across every voter's turn.
 */
export function SecondVote({ onTimeUp, children }: { onTimeUp: () => void; children: React.ReactNode }): React.JSX.Element {
  const t = useT();
  const [ready, setReady] = useState(false);
  if (!ready) {
    return (
      <section className="couch-talk" aria-labelledby="couch-second-title">
        <div className="couch-stage">
          <h2 id="couch-second-title" className="couch-speaker">
            {t('games.couch.secondVote.title')}
          </h2>
          <p className="couch-note">{t('games.couch.secondVote.note', { count: COUCH_SECOND_VOTE_SECONDS })}</p>
        </div>
        <Button size="lg" block onClick={() => setReady(true)}>
          {t('games.couch.toVote')}
        </Button>
      </section>
    );
  }
  return (
    <div className="couch-second">
      <div className="couch-stage couch-second-clock">
        <p className="couch-note">{t('games.couch.secondVote.title')}</p>
        <Countdown seconds={COUCH_SECOND_VOTE_SECONDS} onEnd={onTimeUp} />
      </div>
      {children}
    </div>
  );
}

/** The caught impostor's one guess: handed the phone, they choose a word, and say once more that it is their answer. */
export function Guess({ game, onGuess }: { game: CouchState; onGuess: (option: number) => void }): React.JSX.Element {
  const t = useT();
  const [mine, setMine] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const script = dialectDirection(game.dialect);
  const name = game.players[game.accused ?? 0]!;
  if (!mine) {
    return (
      <div className="couch-pass">
        <p className="imp-caught">{t('games.couch.guessPass', { name })}</p>
        <Button size="lg" block onClick={() => setMine(true)}>
          {t('games.couch.iAm', { name })}
        </Button>
      </div>
    );
  }
  if (chosen !== null) {
    // the word sits inside the sentence in its own script, whichever way the sentence runs
    const [before, after] = t('games.couch.guessConfirm', { word: '\u0001' }).split('\u0001');
    return (
      <section className="imp-guess couch-confirm" aria-labelledby="couch-confirm-title">
        <h2 id="couch-confirm-title" className="couch-speaker">
          {before}
          <span lang={script.lang} dir={script.dir} className="couch-confirm-word">
            {game.options[chosen]}
          </span>
          {after}
        </h2>
        <Button size="lg" block onClick={() => onGuess(chosen)}>
          {t('games.couch.guessConfirm.yes')}
        </Button>
        <Button variant="secondary" block onClick={() => setChosen(null)}>
          {t('games.couch.guessConfirm.no')}
        </Button>
      </section>
    );
  }
  return (
    <section className="imp-guess" aria-labelledby="couch-guess-title">
      <h2 id="couch-guess-title" className="couch-speaker">
        {t('games.impostor.guessPrompt')}
      </h2>
      <div className="imp-guess-options">
        {game.options.map((option, i) => (
          <Button key={`${option}:${i}`} variant="secondary" className="imp-guess-option" onClick={() => setChosen(i)}>
            <span lang={script.lang} dir={script.dir}>
              {option}
            </span>
          </Button>
        ))}
      </div>
    </section>
  );
}
