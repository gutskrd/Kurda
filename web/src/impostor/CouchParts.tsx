/** Pieces every screen of a round on one phone shares: passing the phone, the dots round the room, a clock, and undo. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { UndoIcon } from '../components/icons';
import { useDigits, useT } from '../i18n/I18nProvider';
import { haptic } from '../lib/haptics';
import { firstInitial } from '../lib/initials';
import { PartyTimer } from '../party/PartyPage';
import { UNDO_MS } from './couchEvening';
import { clockText } from '../games/countdown';

/** The way back from a tap that was played at once: a moment long, then gone. */
export function UndoBar({ onUndo }: { onUndo: () => void }): React.JSX.Element {
  const t = useT();
  return (
    <div className="couch-undo">
      <Button variant="secondary" size="sm" className="couch-undo-btn" onClick={onUndo}>
        <UndoIcon size={16} />
        {t('common.undo')}
      </Button>
      <span className="couch-undo-time" aria-hidden="true" style={{ ['--undo-ms' as string]: `${UNDO_MS}ms` }} />
    </div>
  );
}

/** A tap that would show something new, waiting out its moment: what was chosen, and the way back. */
export function Held({ said, onUndo }: { said: string; onUndo: () => void }): React.JSX.Element {
  return (
    <section className="couch-stage couch-held" aria-live="polite">
      <p className="couch-speaker">{said}</p>
      <UndoBar onUndo={onUndo} />
    </section>
  );
}

/** The screen between two players: nothing on it but whose turn it is to hold the phone. */
export function PassTo({ name, onMine }: { name: string; onMine: () => void }): React.JSX.Element {
  const t = useT();
  return (
    <div className="couch-pass">
      <span className="couch-pass-disc" aria-hidden="true">
        {firstInitial(name)}
      </span>
      <p className="couch-pass-title">{t('games.couch.passTo', { name })}</p>
      <Button size="lg" block onClick={onMine}>
        {t('games.couch.iAm', { name })}
      </Button>
    </div>
  );
}

/** How far the phone has got round the room, as dots. */
export function Progress({ done, of }: { done: number; of: number }): React.JSX.Element {
  return (
    <ol className="couch-dots" aria-hidden="true">
      {Array.from({ length: of }, (_, i) => (
        <li key={i} className={i < done ? 'is-done' : i === done ? 'is-now' : ''} />
      ))}
    </ol>
  );
}

/** A clock for one moment of the round: it starts when the moment does, and says once that its time is up. */
export function Countdown({ seconds, onEnd }: { seconds: number; onEnd: () => void }): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const [from] = useState(() => Date.now());
  const [now, setNow] = useState(from);
  const ended = useRef(false);
  const endsAt = from + seconds * 1000;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (now < endsAt || ended.current) return;
    ended.current = true;
    haptic('wrong');
    onEnd();
  }, [now, endsAt, onEnd]);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return (
    <div className="couch-clock">
      <p className={`couch-clock-left${left <= 5 ? ' is-low' : ''}`} aria-hidden="true">
        {digits(clockText(left * 1000))}
      </p>
      <PartyTimer startedAt={new Date(from).toISOString()} endsAt={new Date(endsAt).toISOString()} now={now} low={left <= 5} label={t('games.party.timeLeft', { count: left })} />
    </div>
  );
}
