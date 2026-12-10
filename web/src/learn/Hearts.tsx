import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { POTION_GEWHER, localeDir, type Hearts } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { GemIcon, SignOutIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';
import { describeError, requestId } from '../lib/api';
import { haptic } from '../lib/haptics';
import { LEAVE_MS, prefersReducedMotion } from '../lib/motion';
import { playLessonSound } from '../lib/sounds';
import { useOnline } from '../net/OfflinePill';
import { DRINK_MS, HEART_FADE_MS, HEART_FILL_MS, HEART_FILL_STAGGER_MS, LessonHeart, PotionArt, type HeartPlay } from './HeartArt';
import type { LessonSessionView } from './types';

/**
 * A lesson's hearts on screen (shared lesson-hearts.ts): the row in the lesson's header, the dialog it opens, the panel
 * that takes the exercise's place when none are left, and the results' row. Running out is never a dead end: a potion
 * fills the hearts again where the learner is, and starting again is always free.
 */

/** The hearts' size in the lesson's header, in the out-of-hearts panel and on the results. */
const HEADER_HEART = 24;
const PANEL_HEART = 44;
const RESULTS_HEART = 26;
/** The potion's size on the out-of-hearts panel's card. */
const CARD_POTION = 88;

/**
 * A row of hearts, full ones first. When the count changes the hearts between move: those lost break, those come back
 * fill one after another, starting `fillDelayMs` in. `fillOnMount` fills them all as the row first appears.
 */
export function HeartRow({
  left,
  max,
  size,
  fillDelayMs = 0,
  fillOnMount = false,
  className,
}: {
  left: number;
  max: number;
  size: number;
  fillDelayMs?: number;
  fillOnMount?: boolean;
  className?: string;
}): React.JSX.Element {
  const counter = useRef(0);
  const shown = useRef(fillOnMount ? 0 : left);
  const [plays, setPlays] = useState<Array<HeartPlay | null>>(() => Array.from({ length: max }, () => null));

  // Before the paint, so a heart about to fill is not seen full first.
  useLayoutEffect(() => {
    const was = shown.current;
    shown.current = left;
    if (left === was) return;
    const lost = left < was;
    const moved: Array<HeartPlay | null> = Array.from({ length: max }, () => null);
    for (let i = Math.min(left, was); i < Math.max(left, was) && i < max; i++) {
      counter.current += 1;
      moved[i] = lost
        ? { motion: 'break', key: counter.current, delayMs: 0 }
        : { motion: 'fill', key: counter.current, delayMs: fillDelayMs + (i - was) * HEART_FILL_STAGGER_MS };
    }
    setPlays((ps) => moved.map((p, i) => p ?? ps[i] ?? null));
  }, [left, max, fillDelayMs]);

  return (
    <span className={`heart-row${className ? ` ${className}` : ''}`} aria-hidden="true">
      {Array.from({ length: max }, (_, i) => (
        <LessonHeart key={i} full={i < left} size={size} play={plays[i]} />
      ))}
    </span>
  );
}

/** "2 of 3 hearts left", in the reader's digits. */
export function useHeartsLabel(): (hearts: Hearts) => string {
  const t = useT();
  const locale = useLocale();
  return (hearts) => {
    const n = new Intl.NumberFormat(locale);
    return t('lesson.hearts.label', { left: n.format(hearts.left), max: n.format(hearts.max) });
  };
}

/* The first lesson with hearts says once what they are, by the hearts themselves. */
const HINT_KEY = 'hevalo_hearts_hint_seen';
/** How long the word on the hearts stays if nothing is pressed. */
export const HEARTS_HINT_MS = 5000;

function hintDue(): boolean {
  try {
    if (localStorage.getItem(HINT_KEY)) return false;
    localStorage.setItem(HINT_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

/**
 * The hearts at the end of the lesson's progress row, as one button: it reads "2 of 3 hearts left" and opens what they
 * are (`onOpen`). In the first lesson with hearts a small bubble says so once, until a press or a few seconds.
 */
export function HeartsMeter({ hearts, fillOnMount = false, onOpen }: { hearts: Hearts; fillOnMount?: boolean; onOpen: () => void }): React.JSX.Element {
  const t = useT();
  const label = useHeartsLabel();
  const [hint, setHint] = useState(hintDue);
  useEffect(() => {
    if (!hint) return;
    const hide = (): void => setHint(false);
    const id = window.setTimeout(hide, HEARTS_HINT_MS);
    window.addEventListener('pointerdown', hide);
    window.addEventListener('keydown', hide);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('pointerdown', hide);
      window.removeEventListener('keydown', hide);
    };
  }, [hint]);
  return (
    <div className="lesson-hearts-wrap">
      <button type="button" className="lesson-hearts" aria-label={label(hearts)} aria-haspopup="dialog" onClick={onOpen}>
        <HeartRow left={hearts.left} max={hearts.max} size={HEADER_HEART} fillOnMount={fillOnMount} />
      </button>
      {hint && (
        <p className="lesson-hearts-hint" role="status">
          {t('lesson.hearts.hint')}
        </p>
      )}
    </div>
  );
}

/** What the hearts are, opened from the header: the rule in a few lines, and the learner's potions. */
export function HeartsInfo({ potions }: { potions: number | null }): React.JSX.Element {
  const t = useT();
  return (
    <div className="hearts-info">
      <h2 className="hearts-info-title">{t('lesson.hearts.title')}</h2>
      <p className="hearts-info-body">{t('lesson.hearts.body')}</p>
      {potions !== null && <PotionCount potions={potions} />}
    </div>
  );
}

/** "2 left", or "None left". */
function useLeftLabel(): (count: number) => string {
  const t = useT();
  const locale = useLocale();
  return (count) => (count > 0 ? t('potions.left', { count: new Intl.NumberFormat(locale).format(count) }) : t('potions.none'));
}

/** The learner's potions in a compact row, with how many are left; `note` adds where they are found. */
export function PotionCount({ potions, note = false }: { potions: number; note?: boolean }): React.JSX.Element {
  const t = useT();
  const leftLabel = useLeftLabel();
  return (
    <section className={`potion-count${potions > 0 ? '' : ' is-none'}`} aria-labelledby="potion-count-title">
      <PotionArt size={44} />
      <div className="potion-count-words">
        <h3 className="potion-count-title" id="potion-count-title">
          {t('potions.yours')}
        </h3>
        <p className="potion-count-left">{leftLabel(potions)}</p>
        {note && <p className="potion-count-note">{t('potions.foundIn')}</p>}
      </div>
    </section>
  );
}

/** A potion drunk in a lesson, as the server answers (POST /sessions/:id/potion). */
export interface PotionDrunk {
  hearts: Hearts;
  potions: number;
}

/** When, after a drink succeeds, the hearts start filling (once the flask has tipped back), are all full, and the lesson goes on. */
export function drinkTiming(filled: number, reduced: boolean): { fillAtMs: number; fullAtMs: number; doneMs: number } {
  if (reduced) return { fillAtMs: 0, fullAtMs: HEART_FADE_MS, doneMs: HEART_FADE_MS * 2 + 450 };
  const fillAtMs = 320;
  const lastAt = fillAtMs + Math.max(0, filled - 1) * HEART_FILL_STAGGER_MS;
  return { fillAtMs, fullAtMs: lastAt + Math.round(HEART_FILL_MS * 0.6), doneMs: Math.max(lastAt + HEART_FILL_MS, 150 + DRINK_MS) + 380 };
}

/** A drink in hand: asked for; being drunk, with the hearts it brought back; the panel going. */
type Drink = { phase: 'asking' } | { phase: 'drinking' | 'leaving'; to: Hearts };

/**
 * No hearts left: a panel in the exercise's place, never a dead end. It says what the learner got right and that every
 * miss taught them something, then offers the potion (a card, dimmed when none is left) and trying again from the start,
 * which is always free. With none left, one can be bought for gems. The potion is drunk where it is pressed: the flask
 * tips back and empties while the hearts fill one by one, then the lesson goes on from the same exercise (`onRefill`).
 * A drink that fails says so quietly and shows the count as it is.
 */
export function OutOfHearts({
  hearts,
  potions,
  rightFirst,
  potionPath,
  restartPath,
  exitTo,
  onPotions,
  onRefill,
  onStartedAgain,
  onClosed,
}: {
  hearts: Hearts;
  potions: number | null;
  /** Exercises this session answered right the first time. */
  rightFirst: number;
  potionPath: string;
  restartPath: string;
  exitTo: string;
  onPotions: (potions: number) => void;
  onRefill: (hearts: Hearts) => void;
  onStartedAgain: (view: LessonSessionView) => void;
  /** The session closed meanwhile (finished elsewhere, or expired). */
  onClosed: () => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client } = useAuth();
  const leftLabel = useLeftLabel();
  const online = useOnline();
  const heading = useRef<HTMLHeadingElement>(null);
  const [drink, setDrink] = useState<Drink | null>(null);
  const [failed, setFailed] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [buying, setBuying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);
  const timers = useRef<number[]>([]);
  const live = useRef(true);
  const [reduced] = useState(prefersReducedMotion);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    live.current = true;
    const pending = timers.current;
    return () => {
      live.current = false;
      pending.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const later = (ms: number, then: () => void): void => {
    timers.current.push(window.setTimeout(then, ms));
  };

  const drinkPotion = async (): Promise<void> => {
    if (busy.current || !potions) return;
    busy.current = true;
    setDrink({ phase: 'asking' });
    setFailed(false);
    setProblem(null);
    const res = await client.post<PotionDrunk>(potionPath, { left: hearts.left });
    if (!live.current) return;
    if (res.ok && res.data.hearts.left > hearts.left) {
      const to = res.data.hearts;
      onPotions(res.data.potions);
      setDrink({ phase: 'drinking', to });
      playLessonSound('potion');
      const timing = drinkTiming(to.left - hearts.left, reduced);
      later(timing.fullAtMs, () => haptic('correct'));
      later(Math.max(0, timing.doneMs - LEAVE_MS), () => setDrink({ phase: 'leaving', to }));
      later(timing.doneMs, () => onRefill(to));
      return;
    }
    busy.current = false;
    setDrink(null);
    if (!res.ok && (res.error.code === 'SESSION_EXPIRED' || res.error.code === 'SESSION_COMPLETED')) {
      onClosed();
      return;
    }
    setFailed(true);
    if (res.ok) {
      onPotions(res.data.potions);
      return;
    }
    // The count as the server has it, so a card for a potion that is gone dims.
    const shelf = await client.get<{ potions: number }>('/me/potions');
    if (live.current && shelf.ok) onPotions(shelf.data.potions);
  };

  const buyPotion = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setBuying(true);
    setFailed(false);
    setProblem(null);
    const res = await client.post<{ potions: number; gewher: number }>('/me/potions/buy', { requestId: requestId() });
    if (!live.current) return;
    busy.current = false;
    setBuying(false);
    if (res.ok) {
      playLessonSound('reward');
      onPotions(res.data.potions);
    } else setProblem(res.error.code === 'INSUFFICIENT_FUNDS' ? t('potions.buyShort') : describeError(res.error, t));
  };

  const startAgain = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setRestarting(true);
    setFailed(false);
    setProblem(null);
    const res = await client.post<LessonSessionView>(restartPath);
    if (!live.current) return;
    busy.current = false;
    setRestarting(false);
    if (res.ok) onStartedAgain(res.data);
    else setProblem(describeError(res.error, t));
  };

  const count = potions ?? 0;
  const drinking = drink !== null && drink.phase !== 'asking';
  // The button offers the drink only while pressing would start one; its word leads the card's name then, and only then.
  // It stays, dimmed, while one is drunk or the lesson restarts, so the card keeps its height.
  const canDrink = online && count > 0 && drink === null && !restarting;
  const showDrink = online && (count > 0 || drink !== null);
  const canBuy = online && count === 0 && drink === null;
  const cardName = [canDrink ? t('potions.drink') : null, t('potions.name'), t('potions.does'), leftLabel(count)]
    .filter((part) => part !== null)
    .join(localeDir(locale) === 'rtl' ? '، ' : ', ');
  return (
    <section className={`hearts-out${drink?.phase === 'leaving' ? ' is-leaving' : ''}`} aria-labelledby="hearts-out-title" aria-busy={drink !== null || restarting}>
      <HeartRow left={drink && drink.phase !== 'asking' ? drink.to.left : hearts.left} max={hearts.max} size={PANEL_HEART} fillDelayMs={drinkTiming(1, reduced).fillAtMs} />
      <p className="hearts-out-got">
        {rightFirst > 0 ? t('lesson.out.got', { count: new Intl.NumberFormat(locale).format(rightFirst) }) : t('lesson.out.gotNone')}
      </p>
      <h2 className="hearts-out-title" id="hearts-out-title" tabIndex={-1} ref={heading}>
        {t('lesson.out.title')}
      </h2>
      <p className="hearts-out-body">{count > 0 ? t('lesson.out.body') : t('lesson.out.none')}</p>
      <button
        type="button"
        className={`potion-card${drink?.phase === 'asking' ? ' is-working' : ''}${drinking ? ' is-drinking' : ''}`}
        // None left: dimmed and not pressable. One being drunk stays as it is until the panel goes.
        disabled={count === 0 && !drinking}
        aria-disabled={drink !== null || restarting || undefined}
        aria-busy={drink?.phase === 'asking' || undefined}
        aria-label={cardName}
        onClick={() => void drinkPotion()}
      >
        <PotionArt size={CARD_POTION} drinking={drinking} />
        <span className="potion-card-words">
          <span className="potion-card-name">{t('potions.name')}</span>
          <span className="potion-card-does">{t('potions.does')}</span>
          <span className="potion-card-left">{leftLabel(count)}</span>
        </span>
        {showDrink && (
          <span className={`potion-card-drink${canDrink ? '' : ' is-off'}`} aria-hidden="true">
            {t('potions.drink')}
          </span>
        )}
      </button>
      {canBuy && (
        <Button variant="secondary" busy={buying} disabled={restarting} onClick={() => void buyPotion()}>
          <GemIcon size={18} />
          {t('potions.buy', { price: new Intl.NumberFormat(locale).format(POTION_GEWHER) })}
        </Button>
      )}
      <p className="hearts-out-problem" role="status">
        {failed ? t('lesson.out.failed') : (problem ?? '')}
      </p>
      <div className="hearts-out-actions">
        <Button variant={count > 0 ? 'secondary' : 'primary'} size="lg" busy={restarting} onClick={() => void startAgain()} disabled={drink !== null || buying}>
          {t('lesson.out.again')}
        </Button>
        <Link to={exitTo} className="hearts-out-leave">
          <SignOutIcon size={20} className="flip-rtl" />
          {t('lesson.out.leave')}
        </Link>
      </div>
    </section>
  );
}

/**
 * The results' row for a lesson with hearts: how many it kept, as hearts. Kept them all, it is the lesson's moment:
 * the three hearts fill with their shine as the rows arrive, and it says so. Any lost, a line beside them counts each
 * miss as something learned.
 */
export function HeartsKept({ hearts, lost, fillAtMs }: { hearts: Hearts; lost?: number; fillAtMs: number }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const n = new Intl.NumberFormat(locale);
  // A potion can give every heart back, so the moment needs none lost, where that is known.
  const all = hearts.left >= hearts.max && !lost;
  const misses = lost ?? hearts.max - hearts.left;
  const [reduced] = useState(prefersReducedMotion);
  return (
    <li className={`lesson-moment lesson-row lesson-hearts-kept${all ? ' is-all' : ''}`}>
      <span className="lesson-hearts-kept-words">
        <span>{all ? t('lesson.results.allHearts') : t('lesson.results.heartsKept')}</span>
        {misses > 0 && (
          <span className="lesson-hearts-learned">
            {misses === 1 ? t('lesson.results.learned.one') : t('lesson.results.learned', { count: n.format(misses) })}
          </span>
        )}
      </span>
      <span className="lesson-hearts-kept-row" role="img" aria-label={t('lesson.results.heartsKeptLabel', { left: n.format(hearts.left), max: n.format(hearts.max) })}>
        <HeartRow left={hearts.left} max={hearts.max} size={RESULTS_HEART} fillOnMount={all} fillDelayMs={reduced ? 0 : fillAtMs} />
      </span>
    </li>
  );
}
