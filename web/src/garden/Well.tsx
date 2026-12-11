/**
 * The garden's well as the page shows it: how long it still rests, counted down from when the garden was read, the gems
 * that fetch it now, the card under the garden with its one button, and the price ladder in its own sheet.
 */
import { useEffect, useState } from 'react';
import { WELL_HURRY, clockOf, gardenPictureOf, hurryPrice, type MyGarden } from '@kurda/shared';
import { Button } from '../components/Button';
import { GemIcon } from '../components/icons';
import { useLocale, useT } from '../i18n/I18nProvider';
import { kindLabel, kindNamed } from './names';
import { pictureUrl } from './GardenScene';

type Translate = ReturnType<typeof useT>;
export type GardenWell = NonNullable<MyGarden['well']>;

/**
 * Milliseconds the well still rests: `readyIn` as the server said it at `at`, less the time since. It ticks as each
 * whole second passes, and stops once the well is full.
 */
export function useWellLeft(readyIn: number, at: number): number {
  const [now, setNow] = useState(at);
  useEffect(() => {
    if (readyIn <= 0) return;
    const ends = at + readyIn;
    let timer = 0;
    const tick = (): void => {
      const time = Date.now();
      setNow(time);
      if (time < ends) timer = window.setTimeout(tick, (ends - time) % 1000 || 1000);
    };
    timer = window.setTimeout(tick, Math.max(0, (ends - Date.now()) % 1000) || 1000);
    return () => window.clearTimeout(timer);
  }, [readyIn, at]);
  return Math.max(0, Math.min(readyIn, at + readyIn - now));
}

/** A rest in minutes as hours and minutes: "4 h", "3 h 30 min", "15 min". */
export function restWords(t: Translate, minutes: number, number: (n: number) => string): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 ? t('garden.time.h', { count: number(hours) }) : null, rest > 0 || hours === 0 ? t('garden.time.min', { count: number(rest) }) : null].filter(Boolean).join(' ');
}

/**
 * A countdown as a clock, 1:05:09 or 4:09, in the reader's digits. It is set apart from the words around it so a
 * right-to-left sentence never turns its parts round.
 */
export function clockWords(left: number, locale: string): string {
  const { hours, minutes, seconds } = clockOf(left);
  let two: (n: number) => string;
  try {
    const f = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false });
    two = (n) => f.format(n);
  } catch {
    two = (n) => String(n).padStart(2, '0');
  }
  let one: (n: number) => string;
  try {
    const f = new Intl.NumberFormat(locale, { useGrouping: false });
    one = (n) => f.format(n);
  } catch {
    one = String;
  }
  const clock = hours > 0 ? `${one(hours)}:${two(minutes)}:${two(seconds)}` : `${one(minutes)}:${two(seconds)}`;
  return `⁦${clock}⁩`;
}

interface FetchProps {
  left: number;
  gewher: number;
  busy: boolean;
  number: (n: number) => string;
  /** fetches the well; `pay` is the price shown while it rests, the most the learner agreed to */
  onFetch: (pay?: number) => void;
}

/** The well's one button: fetch its water while it is full, or fetch it now for the gems its rest still asks. */
function FetchButton({ left, gewher, busy, number, onFetch, block }: FetchProps & { block?: boolean }): React.JSX.Element {
  const t = useT();
  if (left <= 0)
    return (
      <Button block={block} busy={busy} onClick={() => onFetch()}>
        {t('garden.well.fetch')}
      </Button>
    );
  const price = hurryPrice(left);
  const short = Math.max(0, price - gewher);
  return (
    <Button
      block={block}
      variant="secondary"
      busy={busy}
      disabled={short > 0}
      whyDisabled={t('garden.shop.short', { count: number(short) })}
      aria-label={price === 1 ? t('garden.well.nowNamed.one') : t('garden.well.nowNamed', { count: number(price) })}
      onClick={() => onFetch(price)}
    >
      <GemIcon size={18} />
      {t('garden.well.now', { count: number(price) })}
    </Button>
  );
}

/** Where the well stands, in a line: full with the drops waiting, or the time it still rests. */
function wellStatus(t: Translate, well: GardenWell, left: number, locale: string, number: (n: number) => string): string {
  return left > 0 ? t('garden.well.wait', { time: clockWords(left, locale) }) : t('garden.well.ready', { count: number(well.drops) });
}

/**
 * The card under the garden: the well's picture, whether it is full or how long it still rests, and the button that
 * fetches it. When the rest runs out it says so to the page once, which reads the garden again.
 */
export function WellCard({
  well,
  level,
  at,
  gewher,
  busy,
  number,
  onFetch,
  onFull,
  onOpen,
}: Omit<FetchProps, 'left'> & { well: GardenWell; level: number; at: number; onFull: () => void; onOpen: () => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const left = useWellLeft(well.readyIn, at);
  const resting = well.readyIn > 0;
  useEffect(() => {
    if (resting && left <= 0) onFull();
  }, [resting, left, onFull]);
  const named = kindNamed(t, 'well');
  return (
    <section className={`garden-well${left > 0 ? ' is-resting' : ' is-full'}`} aria-labelledby="garden-well-title">
      <button type="button" className="garden-well-figure" onClick={onOpen} aria-label={kindLabel(t, 'well')}>
        <img src={pictureUrl(gardenPictureOf('well', 2, false, level))} alt="" />
      </button>
      <div className="garden-well-words">
        <h2 id="garden-well-title" className="garden-land-title">
          {named.name}
        </h2>
        <p className="garden-land-sub" role="timer">
          {wellStatus(t, well, left, locale, number)}
        </p>
      </div>
      <FetchButton left={left} gewher={gewher} busy={busy} number={number} onFetch={onFetch} />
    </section>
  );
}

/**
 * The well's part of its sheet: what each fetch brings and how long it rests, the button, and what fetching early costs
 * for each stretch of time still to wait, the stretch it is in now marked.
 */
export function WellDetail({ well, at, gewher, busy, number, onFetch }: Omit<FetchProps, 'left'> & { well: GardenWell; at: number }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const left = useWellLeft(well.readyIn, at);
  const rungs = WELL_HURRY.filter((h, i) => i === 0 || WELL_HURRY[i - 1]!.within < well.rest);
  const now = left > 0 ? rungs.find((h) => left <= h.within * 60_000) ?? rungs[rungs.length - 1]! : null;
  return (
    <>
      <p className="garden-hint">{t('garden.well.each', { count: number(well.drops), time: restWords(t, well.rest, number) })}</p>
      <p className="garden-well-status" role="timer">
        {wellStatus(t, well, left, locale, number)}
      </p>
      <div className="garden-detail-actions">
        <FetchButton left={left} gewher={gewher} busy={busy} number={number} onFetch={onFetch} block />
      </div>
      <section className="garden-ladder" aria-labelledby="garden-ladder-title">
        <h3 id="garden-ladder-title" className="garden-ladder-title">
          {t('garden.well.ladder')}
        </h3>
        <p className="garden-ladder-sub">{t('garden.well.ladderSub')}</p>
        <ul>
          {rungs.map((h) => (
            <li key={h.within} className={h === now ? 'is-now' : undefined} aria-current={h === now ? 'true' : undefined}>
              <span>{t('garden.well.upTo', { time: restWords(t, Math.min(h.within, well.rest), number) })}</span>
              <span className="garden-ladder-price">
                <GemIcon size={14} />
                {number(h.gewher)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
