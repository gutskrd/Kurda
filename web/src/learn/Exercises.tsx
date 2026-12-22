import { useEffect, useMemo, useRef, useState } from 'react';
import {
  emptyLiveMatch,
  emptyMatch,
  isLeftMatched,
  pairKey,
  tapLeft,
  tapLive,
  tapRight,
  type DeliveredExercise,
  type Feedback,
  type LiveMatchState,
  type MatchPair,
} from '@kurda/shared';
import { CheckIcon, CloseIcon } from '../components/icons';
import { Sound } from '../alphabet/Sound';
import { STAGE } from '../characters/CharacterStage';
import { haptic } from '../lib/haptics';
import { onPlaying, play } from '../lib/sound';
import { playLessonSound } from '../lib/sounds';
import { useMediaQuery } from '../lib/useMediaQuery';
import { useDigits, useLocale, useT } from '../i18n/I18nProvider';
import { kurdishText, meaningText } from './map';
import { PlayButton } from './PlayButton';
import { askHeadline, lineIsEnglish, lineTokens } from './asks';
import { Bubble, LinePlay, LineWords, PromptWords, SoundBubble, type GapFill } from './Bubble';
import { useAutoplay } from './useAutoplay';
import { PictureArt, isWordPicture, pictureName } from './Pictures';
import { Tile, type TileState } from './Tile';
import { ExerciseVoice, exerciseClips } from './Voice';
import { BuiltAnswer, useAnswerMode } from './WordTiles';

/** What every exercise is given by the player. */
export interface ExerciseProps {
  exercise: DeliveredExercise;
  /** The course's variety of Kurdish, for the key bar and for marking Kurdish text. */
  dialect: string | null | undefined;
  /** Graded: the answer stands and the feedback shows. */
  locked: boolean;
  /** An answer is on its way to the server. */
  busy: boolean;
  feedback: Feedback | null;
  /** The form the exercise answers through; Check sits in the shared action bar (ActionBar.tsx) and submits it, as does Enter. */
  formId: string;
  /** Whether there is an answer to check yet; the action bar's Check waits for it. */
  onReady: (ready: boolean) => void;
  /** `given` is what was typed, for the feedback to set beside the right answer. */
  onAnswer: (answer: unknown, given?: string) => void;
  /** Puts this item off by itself, for one that cannot be done at all (listening with no recording). */
  onSkip: () => void;
}

/** How an answer was graded, for the part it was given with. */
export function verdictOf(feedback: Feedback | null): 'right' | 'wrong' | null {
  return feedback ? (feedback.accepted ? 'right' : 'wrong') : null;
}

/** The question as a focusable heading, so screen readers land on it when an exercise without a field appears. */
export function Ask({ children, focus }: { children: React.ReactNode; focus: boolean }): React.JSX.Element {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return (
    <h2 className="lesson-ask" tabIndex={-1} ref={ref}>
      {children}
    </h2>
  );
}

/**
 * The exercise's own text. Prompts mix the interface language and Kurdish, so they are not marked as either; `dir="auto"`
 * still sets a Soranî prompt right to left.
 */
export function Prompt({ text }: { text: string | undefined }): React.JSX.Element | null {
  if (!text) return null;
  return (
    <p className="lesson-prompt" dir="auto">
      {text}
    </p>
  );
}

/**
 * A stage beside a speech bubble: a card tall (`STAGE.card`), shorter on a phone and on a short screen so the answer
 * stays in view, with the least share of the width the character keeps.
 */
const BUBBLE_STAGE = { phone: 196, short: 170, share: 0.36 } as const;

/** The height of a stage with an exercise's answer under it (`BUBBLE_STAGE`). */
function useCardStage(): number {
  const phone = useMediaQuery('(max-width: 480px)');
  const short = useMediaQuery('(max-height: 700px)');
  return short ? BUBBLE_STAGE.short : phone ? BUBBLE_STAGE.phone : STAGE.card;
}

/** Whoever says an exercise's recordings, on a stage with room beside them for what they say; with nobody, the words stand alone. */
function Scene({ exercise, feedback, children }: { exercise: DeliveredExercise; feedback: Feedback | null; children: React.ReactNode }): React.JSX.Element {
  const height = useCardStage();
  return (
    <ExerciseVoice clips={exerciseClips(exercise)} verdict={verdictOf(feedback)} height={height} share={BUBBLE_STAGE.share}>
      {children}
    </ExerciseVoice>
  );
}

/**
 * What the exercise says, in a bubble beside its speaker: the prompt, known words a tap from their meanings, and the
 * recording at its start when hearing it first does not give the answer away.
 */
function Said({ exercise }: { exercise: DeliveredExercise }): React.JSX.Element | null {
  const t = useT();
  // Heard on its turn, before it is to be said back.
  useAutoplay(exercise.modelAudioUrl);
  if (!exercise.prompt && !exercise.modelAudioUrl) return null;
  return (
    <Bubble>
      {exercise.modelAudioUrl && <PlayButton src={exercise.modelAudioUrl} label={t('lesson.hear')} round />}
      <PromptWords text={exercise.prompt} tokens={exercise.promptTokens} meaning={meaningText(exercise.meaningLang)} />
    </Bubble>
  );
}

/**
 * A few words of context under the bubble, where the line alone could be read two ways ("to two people"), in the lesson
 * language (`lang`, the item's `meaningLang`); when they name a thing Hevalo has a drawing of ("a bowl of milk"), the
 * drawing stands there instead, named for screen readers.
 */
export function Cue({ text, picture, lang }: { text: string | undefined; picture?: string; lang?: DeliveredExercise['meaningLang'] }): React.JSX.Element | null {
  const mark = meaningText(lang);
  if (picture && isWordPicture(picture))
    return (
      <figure className="lesson-cue-picture">
        <PictureArt id={picture} />
        <figcaption className="sr-only" lang={mark.lang}>
          {text ?? pictureName(picture, lang)}
        </figcaption>
      </figure>
    );
  if (!text) return null;
  return (
    <p className="lesson-cue" lang={mark.lang} dir={mark.dir}>
      {text}
    </p>
  );
}

/**
 * The line of an item that says what it asks, alone in its bubble, with its cue. A Kurdish line is in the display face
 * with glossed words (new ones first) and the recording at full and 0.75× speed when it does not give the answer away;
 * an English line has nothing to hear. A missing word's gap holds what was chosen or typed (`gap`).
 */
function AskedLine({ exercise, dialect, gap }: { exercise: DeliveredExercise; dialect: string | null | undefined; gap?: GapFill }): React.JSX.Element | null {
  const { lang, dir } = kurdishText(dialect);
  const line = exercise.prompt ?? '';
  const tokens = useMemo(() => lineTokens(line, exercise.promptTokens, exercise.newWords), [line, exercise.promptTokens, exercise.newWords]);
  if (!line) return <Cue text={exercise.cue} picture={exercise.cuePicture} lang={exercise.meaningLang} />;
  const english = lineIsEnglish(exercise);
  const model = english ? undefined : exercise.modelAudioUrl;
  return (
    <>
      <Bubble className={`is-line${exercise.ask === 'picture' ? ' is-word' : ''}`}>
        {model && <LinePlay src={model} auto />}
        <LineWords tokens={tokens} english={english} lang={lang} dir={dir} meaning={meaningText(exercise.meaningLang)} big={exercise.ask === 'picture'} gap={gap} />
      </Bubble>
      <Cue text={exercise.cue} picture={exercise.cuePicture} lang={exercise.meaningLang} />
    </>
  );
}

// ---------- Multiple choice ----------

/** How options are laid out: word cards (in the Kurdish face when Kurdish), a missing word's wrapping chips, or pictures. */
export type ChoiceLook = 'text' | 'kurdish' | 'chips' | 'pictures';

function lookOf(exercise: DeliveredExercise): ChoiceLook {
  switch (exercise.ask) {
    case 'picture':
      return 'pictures';
    case 'missing':
      return 'chips';
    case 'reply':
    case 'choose-kurdish':
      return 'kurdish';
    default:
      return 'text';
  }
}

/**
 * Choose one: the question in a bubble with its speaker, then the options (`Choices`). An item that says what it asks
 * takes its headline from that and lays out options for what they are; a missing word's gap shows the choice.
 */
export function MultipleChoice(props: ExerciseProps): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { exercise, dialect, feedback } = props;
  const [chosen, setChosen] = useState<number | null>(null);
  const headline = askHeadline(exercise, t, { tiles: false, dialect, lang: locale });
  if (headline === null)
    return (
      <div className="lesson-exercise">
        <Ask focus>{t('lesson.mc.ask')}</Ask>
        <Scene exercise={exercise} feedback={feedback}>
          <Said exercise={exercise} />
        </Scene>
        <Choices {...props} />
      </div>
    );
  const word = chosen !== null ? (exercise.options?.[chosen] ?? '') : '';
  const gap = exercise.ask === 'missing' ? { text: word, verdict: word ? verdictOf(feedback) : null } : undefined;
  return (
    <div className="lesson-exercise">
      <Ask focus>{headline}</Ask>
      <Scene exercise={exercise} feedback={feedback}>
        <AskedLine exercise={exercise} dialect={dialect} gap={gap} />
      </Scene>
      <Choices {...props} look={lookOf(exercise)} onChosen={setChosen} />
    </div>
  );
}

/**
 * The options, for multiple choice and the question after a conversation: full-width tiles, 1–6 on a keyboard. A tap or
 * number chooses and Check or Enter answers with the option's shown position, as on the phone. Once graded, the chosen
 * and right options are marked with a tick and a cross as well as colour. `look` sets the layout; picture cards are
 * named by what they show. `onChosen` hears each choice, for a gap that shows it.
 */
export function Choices({
  exercise,
  dialect,
  locked,
  busy,
  feedback,
  formId,
  onReady,
  onAnswer,
  look = 'text',
  onChosen,
}: ExerciseProps & { look?: ChoiceLook; onChosen?: (chosen: number | null) => void }): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const options = exercise.options ?? [];
  const [chosen, setChosen] = useState<number | null>(null);
  const kurdish = kurdishText(dialect);
  // what a "what does this mean" item offers is in the lesson language; other options may be either, and read their own way
  const meaning = exercise.ask === 'meaning' ? meaningText(exercise.meaningLang) : null;

  useEffect(() => onReady(chosen !== null), [chosen, onReady]);
  useEffect(() => onChosen?.(chosen), [chosen, onChosen]);

  const choose = (i: number): void => {
    if (locked || busy) return;
    setChosen(i);
  };

  useEffect(() => {
    if (locked || busy) return;
    const onKey = (e: KeyboardEvent): void => {
      // Not while typing, and not from inside a dialog (the Tips) over the lesson.
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable], [role="dialog"]')) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= options.length) {
        e.preventDefault();
        setChosen(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [locked, busy, options.length]);

  // Graded: the right option is the one the correction names, or the chosen one when right.
  const right = (i: number): boolean => (feedback?.accepted ? i === chosen : feedback?.correction === options[i]);
  // The chosen one pops (right) or shakes (wrong) as it is graded, in styles/motion.css.
  const stateOf = (i: number): TileState => (!locked ? (i === chosen ? 'picked' : 'idle') : right(i) ? 'right' : i === chosen ? 'wrong' : 'dim');
  const chosenClass = (i: number): string => (locked && i === chosen ? ' is-chosen' : '');
  // A tick on the right one and a cross on a wrong choice, in words too.
  const mark = (i: number, className: string, size: number): React.ReactNode =>
    locked && right(i) ? (
      <span className={className}>
        <CheckIcon size={size} />
        <span className="sr-only">{t('lesson.mc.right')}</span>
      </span>
    ) : locked && i === chosen ? (
      <span className={className}>
        <CloseIcon size={size} />
        <span className="sr-only">{t('lesson.mc.yourChoice')}</span>
      </span>
    ) : null;

  let list: React.ReactNode;
  if (look === 'pictures') {
    list = (
      <div className={`lesson-pictures is-${Math.min(options.length, 4)}`} role="group" aria-label={t('lesson.mc.options')}>
        {options.map((id, i) => (
          <Tile
            key={`${i}:${id}`}
            state={stateOf(i)}
            className={`lesson-picture${chosenClass(i)}`}
            aria-pressed={locked ? undefined : i === chosen}
            disabled={locked || busy}
            onClick={() => choose(i)}
          >
            <span className="lesson-picture-key">
              <span className="lesson-option-key" aria-hidden="true">
                {digits(i + 1)}
              </span>
              {mark(i, 'lesson-option-mark', 18)}
            </span>
            <PictureArt id={id} />
            <span className="sr-only" lang={meaningText(exercise.meaningLang).lang}>
              {pictureName(id, exercise.meaningLang)}
            </span>
          </Tile>
        ))}
      </div>
    );
  } else if (look === 'chips') {
    list = (
      <div className="lesson-chips" role="group" aria-label={t('lesson.mc.options')}>
        {options.map((option, i) => (
          <Tile
            key={`${i}:${option}`}
            state={stateOf(i)}
            className={`lesson-chip${chosenClass(i)}`}
            aria-pressed={locked ? undefined : i === chosen}
            disabled={locked || busy}
            onClick={() => choose(i)}
          >
            {mark(i, 'lesson-chip-mark', 16)}
            <span lang={kurdish.lang} dir={kurdish.dir}>
              {option}
            </span>
          </Tile>
        ))}
      </div>
    );
  } else {
    list = (
      <div className={`lesson-options${look === 'kurdish' ? ' is-kurdish' : ''}`} role="group" aria-label={t('lesson.mc.options')}>
        {options.map((option, i) => {
          const clip = exercise.audio?.[option];
          return (
            <div className="lesson-option-row" key={`${i}:${option}`}>
              <Tile
                state={stateOf(i)}
                className={`lesson-option${chosenClass(i)}`}
                aria-pressed={locked ? undefined : i === chosen}
                disabled={locked || busy}
                onClick={() => choose(i)}
              >
                <span className="lesson-option-key" aria-hidden="true">
                  {digits(i + 1)}
                </span>
                {look === 'kurdish' ? (
                  <span className="lesson-option-text" lang={kurdish.lang} dir={kurdish.dir}>
                    {option}
                  </span>
                ) : (
                  <span className="lesson-option-text" lang={meaning?.lang} dir={meaning?.dir ?? 'auto'}>
                    {option}
                  </span>
                )}
                {mark(i, 'lesson-option-mark', 18)}
              </Tile>
              {clip && <Sound src={clip} label={t('lesson.mc.hearOption', { option })} size="sm" />}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <form
      id={formId}
      className="lesson-choices"
      onSubmit={(e) => {
        e.preventDefault();
        if (!locked && !busy && chosen !== null) onAnswer({ choice: chosen });
      }}
    >
      {list}
      {/* Kept in place, unseen, once answered so nothing above the verdict moves. */}
      {options.length > 1 && (
        <p className={`lesson-hint lesson-hint--keys${locked ? ' is-spent' : ''}`} aria-hidden={locked || undefined}>
          {t('lesson.mc.keysSelect', { count: options.length })}
        </p>
      )}
    </form>
  );
}

// ---------- Translate and writing ----------

/**
 * Translate, or write a sentence: the line in a bubble and the answer, built from word tiles when the item has a bank
 * (`BuiltAnswer`), else typed with the key bar. A missing word's gap shows what is being typed or laid.
 */
export function TypedExercise({ exercise, dialect, locked, busy, feedback, formId, onReady, onAnswer }: ExerciseProps): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const [mode, setMode] = useAnswerMode(exercise.bank);
  const [written, setWritten] = useState('');
  const writing = exercise.type === 'writing';
  // a to-English item is answered in the lesson language, whichever it is
  const inMeaning = exercise.ask === 'to-english';
  const headline = askHeadline(exercise, t, { tiles: mode === 'tiles', dialect, lang: locale });
  const missing = exercise.ask === 'missing';
  const word = written.trim();
  return (
    <div className="lesson-exercise">
      <Ask focus={false}>{headline ?? (writing ? t('lesson.write.ask') : mode === 'tiles' ? t('lesson.translate.askTiles') : t('lesson.translate.ask'))}</Ask>
      <Scene exercise={exercise} feedback={feedback}>
        {headline === null ? (
          <Said exercise={exercise} />
        ) : (
          <AskedLine exercise={exercise} dialect={dialect} gap={missing ? { text: word, verdict: word ? verdictOf(feedback) : null } : undefined} />
        )}
      </Scene>
      <BuiltAnswer
        bank={exercise.bank}
        mode={mode}
        onMode={setMode}
        formId={formId}
        label={writing ? t('lesson.write.label') : inMeaning ? t('lesson.translate.labelMeaning') : t('lesson.translate.label')}
        dialect={dialect}
        answerIn={inMeaning ? meaningText(exercise.meaningLang) : undefined}
        locked={locked}
        busy={busy}
        verdict={verdictOf(feedback)}
        onReady={onReady}
        onAnswer={onAnswer}
        onText={missing ? setWritten : undefined}
      />
    </div>
  );
}

// ---------- Listening ----------

/**
 * Listen and put down what you hear: the recording in a bubble at full and 0.75× speed, and the answer from tiles or
 * typed (`BuiltAnswer`). "Can't listen now" puts listening off for the rest of the lesson without a mistake; an item
 * with no recording is put off by itself, once.
 */
export function Listening({ exercise, dialect, locked, busy, feedback, formId, onReady, onAnswer, onSkip }: ExerciseProps): React.JSX.Element | null {
  const t = useT();
  const src = exercise.audioUrl;
  const [played, setPlayed] = useState(false);
  const [mode, setMode] = useAnswerMode(exercise.bank);
  const skipped = useRef(false);

  useEffect(() => {
    if (src || skipped.current) return;
    skipped.current = true;
    onSkip();
  }, [src, onSkip]);

  // The sound is the question, so it plays as the exercise appears where the browser allows (the Continue tap usually
  // counts); "Play" becomes "Play again" once it has been heard.
  useEffect(() => {
    if (!src) return;
    const off = onPlaying((now) => {
      if (now === src) setPlayed(true);
    });
    play(src);
    return off;
  }, [src]);

  if (!src) return null;
  return (
    <div className="lesson-exercise">
      <Ask focus={false}>{mode === 'tiles' ? t('lesson.listen.askTiles') : t('lesson.listen.ask')}</Ask>
      <Scene exercise={exercise} feedback={feedback}>
        <SoundBubble src={src} label={played ? t('lesson.listen.again') : t('lesson.listen.play')} />
        <Cue text={exercise.cue} lang={exercise.meaningLang} />
      </Scene>
      {exercise.prompt && (
        <p className="lesson-hint" dir="auto">
          {exercise.prompt}
        </p>
      )}
      <BuiltAnswer
        bank={exercise.bank}
        mode={mode}
        onMode={setMode}
        formId={formId}
        label={t('lesson.listen.label')}
        dialect={dialect}
        locked={locked}
        busy={busy}
        verdict={verdictOf(feedback)}
        onReady={onReady}
        onAnswer={onAnswer}
      />
    </div>
  );
}

// ---------- Match pairs ----------

/**
 * Match pairs: answered pair by pair when the server says which meaning each card pairs with (`pairOf`, `LiveMatch`),
 * else made freely and checked together (`FreeMatch`).
 */
export function MatchPairs(props: ExerciseProps): React.JSX.Element {
  const { lefts, rights, pairOf } = props.exercise;
  const key = useMemo(() => pairKey(lefts ?? [], rights ?? [], pairOf), [lefts, rights, pairOf]);
  return key ? <LiveMatch {...props} pairs={key} /> : <FreeMatch {...props} />;
}

/** Number keys pick a Kurdish card and Shift with them a meaning, read by key position since Shift+1 types different characters. */
function useCardKeys(off: boolean, lefts: readonly string[], rights: readonly string[], tap: (side: 'left' | 'right', text: string) => void): void {
  // The keys read the pairs as they are now, not as at setup.
  const live = useRef(tap);
  live.current = tap;
  useEffect(() => {
    if (off) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable], [role="dialog"]')) return;
      const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (!n) return;
      const text = (e.shiftKey ? rights : lefts)[Number(n) - 1];
      if (text === undefined) return;
      e.preventDefault();
      live.current(e.shiftKey ? 'right' : 'left', text);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [off, lefts, rights]);
}

/** A card's words: a Kurdish card marked as Kurdish, a meaning as the lesson language (`meaningLang`). */
function CardText({
  side,
  text,
  dialect,
  meaningLang,
}: {
  side: 'left' | 'right';
  text: string;
  dialect: string | null | undefined;
  meaningLang: DeliveredExercise['meaningLang'];
}): React.JSX.Element {
  const { lang, dir } = side === 'left' ? kurdishText(dialect) : meaningText(meaningLang);
  return (
    <span lang={lang} dir={dir}>
      {text}
    </span>
  );
}

/**
 * Tap a Kurdish card, then its meaning. A made pair shows the same number on both cards, so it reads without colour;
 * tap either again to undo. A Kurdish card with a recording plays it when tapped. Check waits for every pair.
 */
function FreeMatch({ exercise, dialect, locked, busy, feedback, formId, onReady, onAnswer }: ExerciseProps): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const stage = useCardStage();
  const lefts = exercise.lefts ?? [];
  const rights = exercise.rights ?? [];
  const [state, setState] = useState(emptyMatch);
  const pairOf = (side: 'left' | 'right', text: string): number => state.matches.findIndex((m) => m[side] === text);
  const complete = state.matches.length === lefts.length && lefts.length > 0;
  const live = useRef(state);
  live.current = state;

  useEffect(() => onReady(complete), [complete, onReady]);

  const tap = (side: 'left' | 'right', text: string): void => {
    if (side === 'right') {
      setState(tapRight(live.current, text));
      return;
    }
    const clip = exercise.audio?.[text];
    if (clip && !isLeftMatched(live.current, text)) play(clip);
    setState(tapLeft(live.current, text));
  };
  useCardKeys(locked || busy, lefts, rights, tap);

  const card = (side: 'left' | 'right', text: string): React.JSX.Element => {
    const n = pairOf(side, text);
    const selected = side === 'left' && state.selectedLeft === text;
    const other = n >= 0 ? state.matches[n]![side === 'left' ? 'right' : 'left'] : null;
    return (
      <Tile
        key={text}
        state={selected ? 'picked' : 'idle'}
        className={`lesson-card${n >= 0 ? ' is-paired' : ''}`}
        aria-pressed={side === 'left' ? selected : undefined}
        disabled={locked || busy}
        onClick={() => tap(side, text)}
      >
        <CardText side={side} text={text} dialect={dialect} meaningLang={exercise.meaningLang} />
        {n >= 0 && (
          <span className="lesson-card-pair" aria-hidden="true">
            {digits(n + 1)}
          </span>
        )}
        {other !== null && <span className="sr-only">{t('lesson.match.pairedWith', { other })}</span>}
      </Tile>
    );
  };

  return (
    <div className="lesson-exercise">
      <Ask focus>{t('lesson.match.ask')}</Ask>
      {/* a card tall, so every pair fits under it on a phone */}
      <ExerciseVoice clips={exerciseClips(exercise)} verdict={verdictOf(feedback)} height={stage}>
        <p className="lesson-hint">{t('lesson.match.how')}</p>
      </ExerciseVoice>
      <form
        id={formId}
        className={`lesson-match${verdictOf(feedback) ? ` is-${verdictOf(feedback)}` : ''}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!locked && !busy && complete) onAnswer({ matches: state.matches });
        }}
      >
        <div className="lesson-match-col" role="group" aria-label={t('lesson.match.kurdish')}>
          {lefts.map((l) => card('left', l))}
        </div>
        <div className="lesson-match-col" role="group" aria-label={t('lesson.match.meanings')}>
          {rights.map((r) => card('right', r))}
        </div>
      </form>
      <p className={`lesson-hint lesson-hint--keys${locked ? ' is-spent' : ''}`} aria-hidden={locked || undefined}>
        {t('lesson.match.keys', { n: Math.min(9, lefts.length) })}
      </p>
    </div>
  );
}

/** How long a tried pair keeps its colour: green with a sweep and a tick when right, red with a shake when wrong. */
const PAIR_FLASH_MS = { right: 650, wrong: 550 } as const;

const cardId = (side: 'left' | 'right', text: string): string => `${side}:${text}`;

/**
 * Pairs answered as made (`tapLive`): a right pair flashes green, is felt and heard, and stays made; a wrong one flashes
 * red, shakes, and frees both cards. Each is announced. The last pair made answers the exercise, so there is no Check.
 */
function LiveMatch({
  exercise,
  dialect,
  locked,
  busy,
  formId,
  onReady,
  onAnswer,
  pairs,
}: ExerciseProps & { pairs: ReadonlyMap<string, string> }): React.JSX.Element {
  const t = useT();
  const lefts = exercise.lefts ?? [];
  const rights = exercise.rights ?? [];
  const [state, setState] = useState<LiveMatchState>(emptyLiveMatch);
  const [flash, setFlash] = useState<ReadonlyMap<string, 'right' | 'wrong'>>(() => new Map());
  const [said, setSaid] = useState('');
  // Taps can outpace renders (a keyboard), so each reads the pairs as the last left them.
  const live = useRef(state);
  const timers = useRef<number[]>([]);
  const off = locked || busy;

  // Nothing for Check to wait for: the last pair made is the answer.
  useEffect(() => onReady(false), [onReady]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((id) => window.clearTimeout(id));
  }, []);

  const light = (pair: MatchPair, how: 'right' | 'wrong'): void => {
    const cards = [cardId('left', pair.left), cardId('right', pair.right)];
    setFlash((now) => new Map([...now, ...cards.map((c) => [c, how] as const)]));
    const id = window.setTimeout(
      () => setFlash((now) => new Map([...now].filter(([c, was]) => !(cards.includes(c) && was === how)))),
      PAIR_FLASH_MS[how],
    );
    timers.current.push(id);
  };

  const tap = (side: 'left' | 'right', text: string): void => {
    if (off) return;
    const clip = side === 'left' ? exercise.audio?.[text] : undefined;
    if (clip && !isLeftMatched(live.current, text)) play(clip);
    const { state: next, outcome, pair } = tapLive(live.current, pairs, side, text);
    live.current = next;
    setState(next);
    if (!pair) return;
    const made = outcome === 'matched';
    const last = made && next.matches.length === lefts.length;
    light(pair, made ? 'right' : 'wrong');
    setSaid(t(made ? 'lesson.match.matched' : 'lesson.match.missed', { left: pair.left, right: pair.right }));
    // The last pair is the answer; its verdict is felt and heard in its own place.
    if (!made) {
      haptic('wrong');
      playLessonSound('wrong');
    } else if (!last) {
      haptic('correct');
      playLessonSound('correct');
    }
    if (last) onAnswer({ matches: next.matches });
  };
  useCardKeys(off, lefts, rights, tap);

  const card = (side: 'left' | 'right', text: string): React.JSX.Element => {
    const made = state.matches.find((m) => m[side] === text);
    const lit = flash.get(cardId(side, text));
    const picked = state.picked?.side === side && state.picked.text === text;
    const other = made ? made[side === 'left' ? 'right' : 'left'] : null;
    return (
      <Tile
        key={text}
        state={lit ?? (made ? 'spent' : picked ? 'picked' : 'idle')}
        flash={!!lit}
        className="lesson-card"
        aria-pressed={made ? undefined : picked}
        disabled={off || !!made}
        onClick={() => tap(side, text)}
      >
        <CardText side={side} text={text} dialect={dialect} meaningLang={exercise.meaningLang} />
        {/* A mark as well as a colour: a tick for a pair found, a cross for one that is not. */}
        {lit && (
          <span className={`tile-mark is-${lit}`} aria-hidden="true">
            {lit === 'right' ? <CheckIcon size={14} weight="bold" /> : <CloseIcon size={14} weight="bold" />}
          </span>
        )}
        {other !== null && <span className="sr-only">{t('lesson.match.pairedWith', { other })}</span>}
      </Tile>
    );
  };

  return (
    <div className="lesson-exercise">
      <Ask focus>{t('lesson.match.ask')}</Ask>
      <ExerciseVoice clips={exerciseClips(exercise)} />
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
      <form id={formId} className="lesson-match is-live" onSubmit={(e) => e.preventDefault()}>
        <div className="lesson-match-col" role="group" aria-label={t('lesson.match.kurdish')}>
          {lefts.map((l) => card('left', l))}
        </div>
        <div className="lesson-match-col" role="group" aria-label={t('lesson.match.meanings')}>
          {rights.map((r) => card('right', r))}
        </div>
      </form>
      <p className={`lesson-hint lesson-hint--keys${locked ? ' is-spent' : ''}`} aria-hidden={locked || undefined}>
        {t('lesson.match.keys', { n: Math.min(9, lefts.length) })}
      </p>
    </div>
  );
}
