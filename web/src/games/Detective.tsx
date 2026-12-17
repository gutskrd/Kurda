import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  characterSvg,
  detectiveStrangerSvg,
  detectiveSuspectSvg,
  dialectDirection,
  isDetectiveSuspectIcon,
  learnGame,
  meaningIn,
  type DetectiveBoardView,
  type DetectiveCorrection,
  type DetectiveHint,
  type DetectiveItemView,
  type EvidenceKind,
  type GameDialect,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { AccuseIcon, CheckIcon, EyeIcon, HelpIcon, HintIcon, MailIcon, NoteIcon, NotebookIcon, OverheardIcon, StatementIcon } from '../components/icons';
import { useI18n, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { describeError } from '../lib/api';
import { PlayButton } from '../learn/PlayButton';
import { SoloGameShell, type SoloRound } from './SoloGameShell';
import { useAvailability, useGameDialect } from './soloRounds';
import './detective.css';

/**
 * Detective (/app/games/detective), staged as a detective's room: the case file in a folder, a cork board with the
 * suspects' mugshots (app characters, the animal or thing they are, or a stranger's silhouette) and pinned evidence in
 * Kurdish only, its meaning hidden until found. Beside it are the question on an index card and a notebook of
 * deductions with their proof; on a phone the question comes first.
 *
 * A card's meaning is revealed by the deduction it proves or by spending one of the case's few hints, which the board
 * counts. A wrong first try marks cards to reread. The verdict sits under the question (`feedbackInRound`). The last
 * item is the accusation, with suspects as buttons, followed by the full solution. The board (`board`) is replaced by
 * hint responses and extended by corrections. Soranî evidence reads right to left; nothing on the board moves.
 */

type Round = SoloRound<DetectiveItemView, DetectiveHint, DetectiveCorrection, DetectiveBoardView>;
type Board = DetectiveBoardView;
type Suspect = Board['suspects'][number];

const TONE = learnGame('detective').tone;

const KIND_KEY: Record<EvidenceKind, MessageKey> = {
  message: 'games.detective.kind.message',
  statement: 'games.detective.kind.statement',
  overheard: 'games.detective.kind.overheard',
  note: 'games.detective.kind.note',
};

const KIND_ICON: Record<EvidenceKind, (p: { size?: number }) => React.JSX.Element> = {
  message: MailIcon,
  statement: StatementIcon,
  overheard: OverheardIcon,
  note: NoteIcon,
};

/**
 * A suspect's mugshot against the lineup wall: the character who plays them, the animal or thing they are (drawn for
 * light and dusk, the stylesheet showing the page's one), or a stranger in their own coat holding a card with their
 * initial. An icon this build cannot draw is a stranger. A fluid one fills the photo it sits in.
 */
function Portrait({ suspect, size = 64, fluid = false }: { suspect: Pick<Suspect, 'id' | 'name' | 'portrait' | 'icon'>; size?: number; fluid?: boolean }): React.JSX.Element {
  const { id, name, portrait, icon } = suspect;
  const art = useMemo(() => {
    if (portrait) return { face: { __html: characterSvg(portrait, { crop: 'head', width: size, idPrefix: `dt-${id}`, title: name }) } };
    if (!isDetectiveSuspectIcon(icon)) return { stranger: { __html: detectiveStrangerSvg({ seed: id, size, idPrefix: `dt-${id}-s` }) } };
    return {
      light: { __html: detectiveSuspectSvg({ icon, size, idPrefix: `dt-${id}-l` }) },
      dark: { __html: detectiveSuspectSvg({ icon, dark: true, size, idPrefix: `dt-${id}-d` }) },
    };
  }, [portrait, icon, id, name, size]);
  const box = fluid ? undefined : { width: size, height: size };
  if ('face' in art) return <span className="dt-portrait dt-portrait--face" style={box} aria-hidden dangerouslySetInnerHTML={art.face} />;
  if ('stranger' in art)
    return (
      <span className="dt-portrait dt-portrait--plain" style={box} aria-hidden>
        <span className="dt-stranger" dangerouslySetInnerHTML={art.stranger} />
        <span className="dt-initial">{[...name][0] ?? ''}</span>
      </span>
    );
  return (
    <span className="dt-portrait dt-portrait--icon" style={box} aria-hidden data-icon={icon}>
      <span className="dt-icon is-light" dangerouslySetInnerHTML={art.light} />
      <span className="dt-icon is-dark" dangerouslySetInnerHTML={art.dark} />
    </span>
  );
}

/** The board as it stands: the round's, with what hints bought and deductions found since. */
function useBoard(round: Round): { board: Board | null; spend: (evidence?: string) => Promise<void>; spending: boolean; error: string | null } {
  const t = useT();
  const { client } = useAuth();
  const [board, setBoard] = useState<Board | null>(round.board);
  const [spending, setSpending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { result, sessionId } = round;

  // a deduction made finds the cards it rests on, and goes in the notebook
  useEffect(() => {
    const c = result?.done ? result.correction : null;
    if (!c) return;
    setBoard((b) => {
      if (!b) return b;
      const found = new Map(c.evidence.map((e) => [e.id, e.meanings]));
      const notebook = c.entry && !b.notebook.some((n) => n.step === c.entry!.step) ? [...b.notebook, c.entry] : b.notebook;
      return { ...b, notebook, evidence: b.evidence.map((e) => (found.has(e.id) ? { ...e, meanings: found.get(e.id)! } : e)) };
    });
  }, [result]);

  const spend = useCallback(
    async (evidence?: string) => {
      setSpending(true);
      setError(null);
      const res = await client.post<{ board: Board }>(`/games/solo/sessions/${sessionId}/hints`, evidence ? { evidence } : {});
      setSpending(false);
      if (res.ok) setBoard(res.data.board);
      else setError(describeError(res.error, t));
    },
    [client, sessionId, t],
  );
  return { board, spend, spending, error };
}

/** A player's private note on a suspect while reading, kept for the round. */
type SuspectNote = 'innocent' | 'suspicious' | 'unsure';
const SUSPECT_NOTES: ReadonlyArray<{ id: SuspectNote; key: MessageKey; Glyph: (p: { size?: number }) => React.JSX.Element }> = [
  { id: 'innocent', key: 'games.detective.notes.innocent', Glyph: CheckIcon },
  { id: 'suspicious', key: 'games.detective.notes.suspicious', Glyph: EyeIcon },
  { id: 'unsure', key: 'games.detective.notes.unsure', Glyph: HelpIcon },
];
const NOTE_KEY = Object.fromEntries(SUSPECT_NOTES.map((n) => [n.id, n.key])) as Record<SuspectNote, MessageKey>;

/** The player's marks on the suspects, kept in this tab only, since they are notes and never sent. */
function useSuspectNotes(caseKey: string): [Record<string, SuspectNote>, (suspect: string, note: SuspectNote) => void] {
  const storeKey = `dt-notes:${caseKey}`;
  const [notes, setNotes] = useState<Record<string, SuspectNote>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storeKey) ?? '{}') as Record<string, SuspectNote>;
    } catch {
      return {};
    }
  });
  const toggle = (suspect: string, note: SuspectNote): void => {
    setNotes((now) => {
      const next = { ...now };
      if (next[suspect] === note) delete next[suspect];
      else next[suspect] = note;
      try {
        sessionStorage.setItem(storeKey, JSON.stringify(next));
      } catch {
        // a private window keeps the marks for this page only
      }
      return next;
    });
  };
  return [notes, toggle];
}

function CaseFile({
  board,
  dialect,
  look,
  spend,
  spending,
}: {
  board: Board;
  dialect: GameDialect;
  look: readonly string[];
  spend: (evidence?: string) => void;
  spending: boolean;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const name = (id: string | null) => board.suspects.find((s) => s.id === id)?.name ?? null;
  const canSpend = board.hintsLeft > 0 && !spending;
  const script = dialectDirection(dialect);
  const [notes, note] = useSuspectNotes(board.suspects.map((s) => s.id).join('|') + '|' + (board.title?.en ?? ''));
  return (
    <section className="dt-board" aria-labelledby="dt-board-title">
      <h2 id="dt-board-title" className="dt-board-title">
        <span className="dt-plate">{t('games.detective.board')}</span>
      </h2>
      <h3 className="dt-section">
        <span className="dt-label">{t('games.detective.suspects')}</span>
      </h3>
      <p className="dt-notes-hint">{t('games.detective.notes.hint')}</p>
      <ul className="dt-suspects">
        {board.suspects.map((s, i) => {
          const mine = notes[s.id];
          return (
            <li key={s.id} className={`dt-suspect dt-paper${mine ? ` is-${mine}` : ''}`} style={{ ['--tilt' as string]: `${((i % 3) - 1) * 1.2}deg` }}>
              <span className="dt-tack" aria-hidden />
              <span className="dt-photo">
                <Portrait suspect={s} fluid />
                {mine && (
                  <span className="dt-stamp" aria-hidden>
                    {t(NOTE_KEY[mine])}
                  </span>
                )}
              </span>
              <span className="dt-suspect-name">{s.name}</span>
              <span className="dt-suspect-about">{meaningIn(s.about, locale) ?? s.about.en}</span>
              <span className="dt-marks" role="group" aria-label={t('games.detective.notes.label', { name: s.name })}>
                {SUSPECT_NOTES.map(({ id, key, Glyph }) => (
                  <button
                    key={id}
                    type="button"
                    className={`dt-mark is-${id}${mine === id ? ' is-on' : ''}`}
                    aria-pressed={mine === id}
                    aria-label={t(key)}
                    title={t(key)}
                    onClick={() => note(s.id, id)}
                  >
                    <Glyph size={20} />
                  </button>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <h3 className="dt-section">
        <span className="dt-label">{t('games.detective.evidence')}</span>
      </h3>
      <ul className="dt-cards">
        {board.evidence.map((e, i) => {
          const Kind = KIND_ICON[e.kind];
          const from = name(e.from);
          return (
            <li
              key={e.id}
              className={`dt-card dt-paper dt-card--${e.kind}${look.includes(e.id) ? ' is-look' : ''}`}
              style={{ ['--tilt' as string]: `${((i % 3) - 1) * 0.8}deg` }}
            >
              {/* a note is taped up; everything else is pinned */}
              <span className={e.kind === 'note' ? 'dt-tape' : 'dt-tack'} aria-hidden />
              <span className="dt-card-kind">
                <Kind size={16} /> {t(KIND_KEY[e.kind])}
                {from && <span className="dt-card-from"> · {t('games.detective.from', { name: from })}</span>}
              </span>
              <p className="dt-card-ku" lang={script.lang} dir={script.dir}>
                {e.ku}
              </p>
              {e.audio && <PlayButton src={e.audio.src} label={t('games.detective.listen')} />}
              {e.meanings ? (
                <p className="dt-card-meaning" lang={locale} dir="auto">
                  {meaningIn(e.meanings, locale) ?? e.meanings.en}
                </p>
              ) : (
                <p className="dt-card-unknown">
                  <span>{t('games.detective.unknown')}</span>
                  <button type="button" className="dt-translate" onClick={() => spend(e.id)} disabled={!canSpend}>
                    <HintIcon size={16} /> {t('games.detective.translate')}
                  </button>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Notebook({ board }: { board: Board }): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  return (
    <section className="dt-notebook dt-paper" aria-labelledby="dt-notebook-title">
      <h2 id="dt-notebook-title" className="dt-notebook-title">
        <NotebookIcon size={20} /> {t('games.detective.notebook')}
      </h2>
      {board.notebook.length === 0 ? (
        <p className="dt-muted">{t('games.detective.notebookEmpty')}</p>
      ) : (
        <ol className="dt-entries">
          {board.notebook.map((n) => (
            <li key={n.step} className="dt-entry">
              <span className="dt-entry-q">{meaningIn(n.prompt, locale) ?? n.prompt.en}</span>
              <span className="dt-entry-a">{meaningIn(n.answer, locale) ?? n.answer.en}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Question({ round, board }: { round: Round; board: Board }): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const { item, result, busy, submit, feedback } = round;
  const [picked, setPicked] = useState<number | null>(null);
  const done = result?.done === true;
  const locked = done || busy;
  useEffect(() => setPicked(null), [item.index]);
  useEffect(() => {
    if (result && !result.correct && !result.done) setPicked(null);
  }, [result]);
  const right = done ? (result?.correction?.correctIndex ?? -1) : -1;
  const mark = (i: number) => (done ? (i === right ? ' is-right' : i === picked ? ' is-wrong' : ' is-dim') : picked === i ? ' is-picked' : '');
  const steps = board.steps;

  if (item.kind === 'accuse') {
    const correction = done ? result?.correction : null;
    const culprit = board.suspects.find((s) => s.id === correction?.culprit);
    return (
      <section className="dt-question dt-question--accuse dt-paper" aria-labelledby="dt-question-title">
        <h2 id="dt-question-title" className="dt-question-title">
          <AccuseIcon size={22} /> {t('games.detective.accuse')}
        </h2>
        <p className="dt-muted">{t('games.detective.accuseHelp')}</p>
        <div className="dt-accused" role="group" aria-label={t('games.detective.suspects')}>
          {item.suspects.map((id, i) => {
            const s = board.suspects.find((x) => x.id === id);
            if (!s) return null;
            return (
              <button key={id} type="button" className={`dt-accuse${mark(i)}`} aria-pressed={!done ? picked === i : undefined} disabled={locked} onClick={() => setPicked(i)}>
                <span className="dt-photo">
                  <Portrait suspect={s} fluid />
                </span>
                <span className="dt-accuse-name">{s.name}</span>
              </button>
            );
          })}
        </div>
        {!done && (
          <Button onClick={() => picked !== null && void submit({ choice: picked })} disabled={locked || picked === null}>
            {result && !result.correct ? t('games.solo.tryAgain') : t('games.detective.accuseButton')}
          </Button>
        )}
        {feedback}
        {correction && (
          <div className="dt-solution">
            <h3 className="dt-solution-title">{t('games.detective.solution')}</h3>
            {culprit && (
              <p className="dt-culprit">
                <span className="dt-photo dt-photo--small">
                  <Portrait suspect={culprit} size={64} />
                </span>
                <span>{t('games.detective.culprit', { name: culprit.name })}</span>
              </p>
            )}
            {correction.solution && <p className="dt-solution-text">{meaningIn(correction.solution, locale) ?? correction.solution.en}</p>}
            {correction.walk && (
              <ol className="dt-walk">
                {correction.walk.map((w) => (
                  <li key={w.step}>
                    <span className="dt-entry-q">{meaningIn(w.prompt, locale) ?? w.prompt.en}</span>
                    <span className="dt-entry-a">{meaningIn(w.answer, locale) ?? w.answer.en}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="dt-question dt-paper" aria-labelledby="dt-question-title">
      <p className="dt-step-count">{t('games.detective.step', { n: item.index + 1, total: steps })}</p>
      <h2 id="dt-question-title" className="dt-question-title">
        {meaningIn(item.prompt, locale) ?? item.prompt.en}
      </h2>
      <div className="dt-options" role="group" aria-label={t('games.detective.options')}>
        {item.options.map((o, i) => (
          <button key={i} type="button" className={`dt-option${mark(i)}`} aria-pressed={!done ? picked === i : undefined} disabled={locked} onClick={() => setPicked(i)}>
            {meaningIn(o, locale) ?? o.en}
          </button>
        ))}
      </div>
      {result?.hint && !done && <p className="dt-look">{t('games.detective.look')}</p>}
      {!done && (
        <Button onClick={() => picked !== null && void submit({ choice: picked })} disabled={locked || picked === null}>
          {result && !result.correct ? t('games.solo.tryAgain') : t('games.solo.check')}
        </Button>
      )}
      {done && result?.correction?.entry && <p className="dt-noted">{t('games.detective.noted')}</p>}
      {feedback}
    </section>
  );
}

function CaseRound({ round, dialect }: { round: Round; dialect: GameDialect }): React.JSX.Element | null {
  const t = useT();
  const { locale } = useI18n();
  const { board, spend, spending, error } = useBoard(round);
  if (!board) return null;
  const look = round.result && !round.result.done ? (round.result.hint?.look ?? []) : [];
  return (
    <div className={`dt-case lp-tone-${TONE}`}>
      <header className="dt-file dt-paper">
        <h2 className="dt-title">{meaningIn(board.title, locale) ?? board.title.en}</h2>
        <p className="dt-intro">{meaningIn(board.intro, locale) ?? board.intro.en}</p>
      </header>
      {/*
        On a phone the question is asked above the board and answered just under it, beside the cards that answer it;
        on a wide screen the board takes the left column with the question beside it.
      */}
      <div className="dt-layout">
        <p className="dt-ask dt-paper">
          <span className="dt-step-count">
            {round.item.kind === 'accuse' ? t('games.detective.accuse') : t('games.detective.step', { n: round.item.index + 1, total: board.steps })}
          </span>
          {round.item.kind !== 'accuse' && <strong className="dt-ask-q">{meaningIn(round.item.prompt, locale) ?? round.item.prompt.en}</strong>}
          <span className="dt-muted">{t('games.detective.answerBelow')}</span>
        </p>
        <CaseFile board={board} dialect={dialect} look={look} spend={(e) => void spend(e)} spending={spending} />
        <Question round={round} board={board} />
        <section className="dt-hints dt-paper" aria-labelledby="dt-hints-title">
          <h2 id="dt-hints-title" className="dt-hints-title">
            <HintIcon size={20} /> {t('games.detective.hintsLeft', { n: board.hintsLeft })}
          </h2>
          <p className="dt-muted">{t('games.detective.hintsFew')}</p>
          {board.hints.map((h, i) => (
            <p key={i} className="dt-hint">
              {meaningIn(h, locale) ?? h.en}
            </p>
          ))}
          <Button variant="secondary" size="sm" onClick={() => void spend()} disabled={spending || board.hintsLeft === 0 || !board.moreHints}>
            {t('games.detective.hint')}
          </Button>
          {error && <p className="field-error">{error}</p>}
        </section>
        <Notebook board={board} />
      </div>
    </div>
  );
}

export function Detective(): React.JSX.Element {
  const t = useT();
  const { client } = useAuth();
  const dialect: GameDialect = useGameDialect();
  const availability = useAvailability(dialect);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void client.get<{ id: string | null }>(`/games/solo/open?game=detective&dialect=${dialect}`).then((res) => {
      if (live && res.ok) setOpen(res.data.id);
    });
    return () => {
      live = false;
    };
  }, [client, dialect]);

  const game = availability?.games.find((g) => g.id === 'detective');
  const difficulties = availability ? (game?.difficulties ?? []) : null;

  return (
    <div className="container solo-page dt-page">
      <SoloGameShell<DetectiveItemView, DetectiveHint, DetectiveCorrection, DetectiveBoardView>
        game="detective"
        dialect={dialect}
        title={t('games.detective.name')}
        blurb={t('games.detective.intro')}
        difficulties={difficulties}
        open={open}
        renderRound={(round) => <CaseRound key={round.sessionId} round={round} dialect={dialect} />}
        feedbackInRound
        explain={(why) => (why === 'step' ? t('games.detective.why.step') : why === 'accuse' ? t('games.detective.why.accuse') : null)}
      />
    </div>
  );
}
