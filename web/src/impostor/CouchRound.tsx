/** A round on one phone before the vote: each card read in private, the clues round the room, and the talk. */
import { useEffect, useState } from 'react';
import { couchHand, couchSpeaker, dialectDirection, meaningShown, type CouchState } from '@kurda/shared';
import { Button } from '../components/Button';
import { useT } from '../i18n/I18nProvider';
import { CategoryArt, EmblemArt } from './art';
import { Countdown, PassTo, Progress } from './CouchParts';
import { useReader } from '../games/reader';

export function Deal({ game, seat, onSeen }: { game: CouchState; seat: number; onSeen: () => void }): React.JSX.Element {
  const t = useT();
  const reader = useReader();
  const name = game.players[seat]!;
  const [mine, setMine] = useState(false);
  const [shown, setShown] = useState(false);
  const [seen, setSeen] = useState(false);
  const script = dialectDirection(game.dialect);
  const hand = couchHand(game, seat);

  // The card turns face down as soon as the page is hidden by another app, the lock screen or another tab.
  useEffect(() => {
    const hide = (): void => setShown(false);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('blur', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('blur', hide);
    };
  }, []);

  if (!mine) {
    return (
      <>
        <Progress done={game.dealt} of={game.players.length} />
        <PassTo name={name} onMine={() => setMine(true)} />
      </>
    );
  }
  const show = (): void => {
    setShown(true);
    setSeen(true);
  };
  const hide = (): void => setShown(false);
  return (
    <div className="couch-deal">
      <Progress done={game.dealt} of={game.players.length} />
      <div className={`couch-card${shown ? ' is-face' : ' is-back'}${shown && hand.role === 'impostor' ? ' is-impostor' : ''}`} role="group" aria-label={t('games.couch.cardOf', { name })}>
        {!shown ? (
          <span className="couch-card-back" aria-hidden="true">
            <EmblemArt emblem="back" size={148} />
          </span>
        ) : (
          <div className="couch-card-face">
            {hand.hint && (
              <div className="couch-card-top">
                <CategoryArt category={hand.hint.category ?? 'category'} size={44} />
                <div>
                  <p className="imp-card-label">{t('games.impostor.category')}</p>
                  <p className="imp-card-hint">
                    <span lang={script.lang} dir={script.dir}>
                      {hand.hint.ku}
                    </span>
                    <span className="imp-card-meaning"> · {meaningShown(hand.hint.meanings, reader)}</span>
                  </p>
                </div>
              </div>
            )}
            {hand.role === 'player' ? (
              <div className="couch-card-main">
                <EmblemArt emblem="deer" size={128} />
                <p className="imp-card-word" lang={script.lang} dir={script.dir}>
                  {hand.word}
                </p>
                <p className="imp-card-meaning">{meaningShown(hand.meanings, reader)}</p>
              </div>
            ) : (
              <div className="couch-card-main">
                <EmblemArt emblem="wolf" size={128} />
                <p className="imp-card-word is-impostor">{t('games.impostor.youAreImpostor')}</p>
                <p className="imp-card-meaning">{t('games.impostor.blendIn')}</p>
              </div>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        className={`couch-hold${shown ? ' is-held' : ''}`}
        aria-pressed={shown}
        onPointerDown={(e) => {
          e.preventDefault();
          show();
        }}
        onPointerUp={hide}
        onPointerCancel={hide}
        onPointerLeave={hide}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) show();
        }}
        onKeyUp={hide}
        onBlur={hide}
        onContextMenu={(e) => e.preventDefault()}
      >
        {t('games.couch.hold')}
      </button>
      <p className="couch-note couch-centre muted">{t('games.couch.holdNote')}</p>
      <Button size="lg" block variant="secondary" disabled={!seen || shown} onClick={onSeen}>
        {t('games.couch.seen')}
      </Button>
    </div>
  );
}

export function Clues({ game, onNext, onVote }: { game: CouchState; onNext: () => void; onVote: () => void }): React.JSX.Element {
  const t = useT();
  const speaker = couchSpeaker(game)!;
  return (
    <div className="couch-clues">
      <div className="couch-stage">
        <p className="imp-phase">{t('games.impostor.round', { round: speaker.round, rounds: game.settings.rounds })}</p>
        <p className="couch-speaker" aria-live="polite">
          {t('games.couch.speaker', { name: game.players[speaker.seat]! })}
        </p>
        <p className="couch-note">{t('games.couch.sayClue')}</p>
        {game.settings.clueSeconds > 0 && <Countdown key={game.turn} seconds={game.settings.clueSeconds} onEnd={onNext} />}
        <ol className="couch-order">
          {game.order.map((seat, i) => {
            const at = game.turn % game.order.length;
            return (
              <li key={seat} className={i === at ? 'is-now' : i < at ? 'is-done' : ''} aria-current={i === at ? 'true' : undefined}>
                {game.players[seat]}
              </li>
            );
          })}
        </ol>
      </div>
      <Button size="lg" block onClick={onNext}>
        {t('games.couch.next')}
      </Button>
      <Button variant="ghost" block onClick={onVote}>
        {t('games.couch.toVote')}
      </Button>
    </div>
  );
}

export function Talk({ game, onVote, onTimeUp }: { game: CouchState; onVote: () => void; onTimeUp: () => void }): React.JSX.Element {
  const t = useT();
  return (
    <div className="couch-talk">
      <div className="couch-stage">
        <p className="couch-speaker">{t('games.couch.talk.title')}</p>
        <p className="couch-note">{t('games.couch.talk.note')}</p>
        <Countdown seconds={game.settings.talkSeconds} onEnd={onTimeUp} />
      </div>
      <Button size="lg" block onClick={onVote}>
        {t('games.couch.toVote')}
      </Button>
    </div>
  );
}
