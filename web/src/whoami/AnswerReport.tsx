/**
 * Reporting a card's answer as wrong. A tap on "Is this answer wrong?" opens a sheet that asks what the answer should
 * be, and only Send there tells the server, so a stray tap reports nothing. The choices are a fixed list, never free
 * text. The server only counts a report for the card's editors; it never changes the card.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { dialectDirection, reportsOf, type GameDialect, type WhoAmIAnswer, type WhoAmIQuestion, type WhoAmIReport } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { CheckIcon, FlagIcon } from '../components/icons';
import { Sheet } from '../components/Sheet';
import { useT } from '../i18n/I18nProvider';
import { describeError } from '../lib/api';
import { QuestionCard, answerWord, gloss } from './WhoAmIStage';

/** A card's answer to a question, with the card and question as the server knows them: by their ids on one phone, by the game and the seat at a table it runs. */
export interface ReportedAnswer {
  about: { identity: string; question: string } | { game: string; seat: number; question: string };
  dialect: GameDialect;
  question: WhoAmIQuestion;
  verdict: WhoAmIAnswer;
}

export interface AnswerReports {
  ask: (answer: ReportedAnswer) => void;
  isSent: (answer: ReportedAnswer) => boolean;
  /** The sheet itself, drawn by the page rather than by the verdict, so it stays open while the table moves on. */
  sheet: ReactNode;
}

const keyOf = (answer: ReportedAnswer): string => JSON.stringify(answer.about);

/** One page's reports: which answers this reader has reported, and the sheet that asks about the next one. */
export function useAnswerReports(): AnswerReports {
  const [open, setOpen] = useState<ReportedAnswer | null>(null);
  const [sent, setSent] = useState<readonly string[]>([]);
  return {
    ask: setOpen,
    isSent: (answer) => sent.includes(keyOf(answer)),
    sheet: (
      <ReportSheet
        answer={open}
        onClose={() => setOpen(null)}
        onSent={(answer) => {
          setSent((was) => [...was, keyOf(answer)]);
          setOpen(null);
        }}
      />
    ),
  };
}

/** The way to report an answer, at the foot of its verdict; once reported, a thank-you that takes the focus and is announced. */
export function ReportAnswer({ answer, reports }: { answer: ReportedAnswer; reports: AnswerReports }): React.JSX.Element {
  const t = useT();
  const sent = reports.isSent(answer);
  const was = useRef(sent);
  const thanks = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (sent && !was.current) thanks.current?.focus();
    was.current = sent;
  }, [sent]);
  return (
    <div className="wa-report" aria-live="polite">
      {sent ? (
        <p ref={thanks} className="wa-reported" tabIndex={-1}>
          {t('games.whoAmI.reported')}
        </p>
      ) : (
        <button type="button" className="wa-report-btn" aria-haspopup="dialog" onClick={() => reports.ask(answer)}>
          <FlagIcon size={18} />
          {t('games.whoAmI.report')}
        </button>
      )}
    </div>
  );
}

function ReportSheet({ answer, onClose, onSent }: { answer: ReportedAnswer | null; onClose: () => void; onSent: (answer: ReportedAnswer) => void }): React.JSX.Element {
  const t = useT();
  return (
    <Sheet open={answer !== null} onClose={onClose} label={t('games.whoAmI.report')} className="wa-report-sheet">
      {answer && <ReportForm key={keyOf(answer)} answer={answer} onClose={onClose} onSent={onSent} />}
    </Sheet>
  );
}

function ReportForm({ answer, onClose, onSent }: { answer: ReportedAnswer; onClose: () => void; onSent: (answer: ReportedAnswer) => void }): React.JSX.Element {
  const t = useT();
  const { client } = useAuth();
  const id = useId();
  const [should, setShould] = useState<WhoAmIReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { dialect, question, verdict } = answer;
  const script = dialectDirection(dialect);
  const said = gloss(dialect, verdict, t);
  const send = async (): Promise<void> => {
    if (!should || busy) return;
    setBusy(true);
    setError(null);
    const res = await client.post<{ counted: boolean }>('/games/who-am-i/report', { ...answer.about, should });
    if (res.ok) return onSent(answer);
    setBusy(false);
    setError(describeError(res.error, t));
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <QuestionCard dialect={dialect} question={question} shown />
      <p className="wa-report-said">
        {t('games.whoAmI.cardSays')}{' '}
        <strong lang={script.lang} dir={script.dir}>
          {answerWord(dialect, verdict, t)}
        </strong>
        {said && ` (${said})`}
      </p>
      <h2 className="wa-report-title" id={`${id}-title`}>
        {t('games.whoAmI.report.should')}
      </h2>
      <div className="wa-report-choices" role="radiogroup" aria-labelledby={`${id}-title`}>
        {reportsOf(verdict).map((choice) => {
          const own = choice === 'misfit' ? null : gloss(dialect, choice, t);
          return (
            <label key={choice} className={`wa-report-choice${choice === should ? ' is-on' : ''}`}>
              <input type="radio" name={`${id}-should`} checked={choice === should} onChange={() => setShould(choice)} />
              <span className="wa-report-word">
                {choice === 'misfit' ? (
                  t('games.whoAmI.report.misfit')
                ) : (
                  <>
                    <span lang={script.lang} dir={script.dir}>
                      {answerWord(dialect, choice, t)}
                    </span>
                    {own && (
                      <>
                        {' '}
                        <span className="wa-report-gloss">{own}</span>
                      </>
                    )}
                  </>
                )}
              </span>
              {choice === should && <CheckIcon size={18} className="wa-report-check" />}
            </label>
          );
        })}
      </div>
      {error && (
        <p className="msg msg-error" role="alert">
          {error}
        </p>
      )}
      <div className="wa-report-acts">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" busy={busy} disabled={!should} whyDisabled={should ? null : t('games.whoAmI.report.should')}>
          {t('report.send')}
        </Button>
      </div>
    </form>
  );
}
