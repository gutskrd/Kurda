import { useEffect, useMemo, useState } from 'react';
// Soranî riddles in a typeface made for Arabic script.
import { Link, useSearchParams } from 'react-router-dom';
import { RIDDLE_DIFFICULTIES, dialectDirection, type RiddleCard, type RiddleDifficulty, type RiddleList, type RiddleState } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { FilterChip, FilterPill, FilterRadios, FilterSection, FilterSheet, FilterToggle, useFilterSheet } from '../components/FilterSheet';
import { CheckIcon, ChevronIcon } from '../components/icons';
import { LoreListSkeleton } from '../components/skeletons';
import { EmptyState, ErrorState } from '../components/states';
import { useLocale, usePageMeta, useT } from '../i18n/I18nProvider';
import { describeError } from '../lib/api';
import { BookButton } from '../learn/BookButton';
import { LearnHeader } from '../learn/LearnHeader';
import { dialectName } from '../learn/map';
import { inReaderLanguage, rememberTranslations, rememberedTranslations, riddlePath, useLoreDialect, visitorRiddle } from './api';
import { CATEGORY_KEY, DIFFICULTY_KEY, STATE_KEY } from './labels';
import { GuestNote, ShelfChip, ShelfOptions, Translated, VarietySwitch, shelfOpenKey, useOpenShelf, type Shelf } from './LoreParts';
import { useArrival } from '../lib/motion';
import '../styles/stories.css';
import './lore.css';

type Load = { state: 'loading' } | { state: 'ready'; list: RiddleList } | { state: 'error'; message: string };

/** A riddle's state for the list: the server's for an account, the tab's for a visitor. */
function stateOf(card: RiddleCard, signedIn: boolean): RiddleState {
  if (signedIn) return card.state;
  return visitorRiddle(card.slug)?.state ?? 'new';
}

/**
 * The riddles (/app/learn/riddles), Metelok, the Stories section's second shelf: the riddle of the day, then every
 * riddle of the variety, easiest first. The funnel chooses the shelf, a difficulty and the translations. Each riddle
 * shows its question (with an optional translation), difficulty, category and progress, never a hint or answer.
 */
export function RiddlesList(): React.JSX.Element {
  const t = useT();
  usePageMeta(t('meta.riddles.title'), t('meta.riddles.description'));
  return (
    <div className="container learn-page story-library lore-page">
      <LearnHeader view="stories" action={<BookButton />} />
      <Riddles />
    </div>
  );
}

function Riddles(): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client, status } = useAuth();
  const signedIn = status === 'signedIn';
  const [dialect, setDialect] = useLoreDialect();
  const [params, setParams] = useSearchParams();
  const asked = params.get('difficulty');
  const difficulty = (RIDDLE_DIFFICULTIES as readonly string[]).includes(asked ?? '') ? (asked as RiddleDifficulty) : null;
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [nonce, setNonce] = useState(0);
  const [translations, setTranslations] = useState(rememberedTranslations);

  useEffect(() => {
    // Fetched once the session is known, so the learner's states come with the list.
    if (status === 'restoring') return;
    let live = true;
    setLoad({ state: 'loading' });
    void client.get<RiddleList>(`/riddles?dialect=${dialect}`).then((res) => {
      if (!live) return;
      if (res.ok && Array.isArray(res.data.riddles)) setLoad({ state: 'ready', list: res.data });
      else if (!res.ok) setLoad({ state: 'error', message: describeError(res.error, t) });
    });
    return () => {
      live = false;
    };
  }, [client, dialect, status, nonce, t]);

  const choose = (next: RiddleDifficulty | null): void =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        if (next) out.set('difficulty', next);
        else out.delete('difficulty');
        return out;
      },
      { replace: true },
    );

  const showTranslations = (on: boolean): void => {
    rememberTranslations(on);
    setTranslations(on);
  };

  const list = load.state === 'ready' ? load.list : null;
  const daily = list?.daily ? (list.riddles.find((r) => r.slug === list.daily) ?? null) : null;
  const counts = useMemo(() => {
    const out: Record<RiddleDifficulty, number> = { easy: 0, medium: 0, hard: 0 };
    for (const r of list?.riddles ?? []) out[r.difficulty] += 1;
    return out;
  }, [list]);
  const shown = (list?.riddles ?? []).filter((r) => !difficulty || r.difficulty === difficulty);
  // The first screenful rises in once, as the phone's does (styles/motion.css).
  const arriving = useArrival(shown.length > 0, 'riddles');
  // Offer the toggle only when some question has a translation to show.
  const translatable = (list?.riddles ?? []).some((r) => inReaderLanguage(r.translations, locale, r.dialect) !== null);

  return (
    <>
      <header className="lore-head">
        <p className="lore-lede">{t('lore.riddles.lede')}</p>
        <RiddleFilter
          dialect={<VarietySwitch value={dialect} onChange={setDialect} />}
          value={{ shelf: 'riddles', difficulty, translations }}
          counts={list ? { total: list.total, ...counts } : null}
          translatable={translatable}
          onChange={(next) => {
            choose(next.difficulty);
            if (next.translations !== translations) showTranslations(next.translations);
          }}
        />
      </header>

      {load.state === 'error' && <ErrorState title={t('lore.riddles.loadFailed')} message={load.message} onRetry={() => setNonce((n) => n + 1)} />}
      {load.state === 'loading' && <LoreListSkeleton kind="riddles" label="lore.riddles.loading" />}
      {list && list.total === 0 && <EmptyState title={t('lore.riddles.empty', { variety: dialectName(dialect) })} />}

      {list && list.total > 0 && (
        <>
          {daily && <DailyRiddle card={daily} signedIn={signedIn} translations={translations} />}

          {signedIn ? (
            <SolvedCount solved={list.solved} total={list.total} />
          ) : (
            status !== 'restoring' && <GuestNote message="lore.riddles.guest" />
          )}

          <section className="lore-section" aria-labelledby="lore-riddles-all">
            <h2 id="lore-riddles-all" className="story-section-title">
              {t('lore.riddles.all')}
            </h2>
            <ol className={arriving ? 'lore-list rise-in' : 'lore-list'}>
              {shown.map((r) => (
                <li key={r.slug}>
                  <RiddleRow card={r} signedIn={signedIn} translations={translations} today={r.slug === list.daily} />
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </>
  );
}

/** What the riddles' funnel chooses: the shelf, a difficulty, and whether translations show under the questions. */
interface RiddleChoice {
  shelf: Shelf;
  difficulty: RiddleDifficulty | null;
  translations: boolean;
}

/**
 * The variety switch with the funnel at the end of its line, and chips under them for the shelf and a chosen difficulty.
 * `counts` are the variety's riddles, all and by difficulty, once the list is in.
 */
function RiddleFilter({
  dialect,
  value,
  counts,
  translatable,
  onChange,
}: {
  dialect: React.ReactNode;
  value: RiddleChoice;
  counts: ({ total: number } & Record<RiddleDifficulty, number>) | null;
  translatable: boolean;
  onChange: (next: RiddleChoice) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const openShelf = useOpenShelf();
  const sheet = useFilterSheet<RiddleChoice>({ value, onChange: (next) => (next.shelf === 'riddles' ? onChange(next) : openShelf(next.shelf)) });
  const { id, draft, setDraft } = sheet;
  const set = (next: Partial<RiddleChoice>): void => setDraft((d) => ({ ...d, ...next }));
  const here = draft.shelf === 'riddles';
  const number = (n: number): string => n.toLocaleString(locale);
  const countOf = (n: number | undefined): { count?: string; countLabel?: string } => (n === undefined ? {} : { count: number(n), countLabel: number(n) });
  const shown = counts ? (draft.difficulty ? counts[draft.difficulty] : counts.total) : null;
  const applyLabel =
    !here || shown === null
      ? t(shelfOpenKey(draft.shelf))
      : t(shown === 1 ? 'lore.riddles.applyOne' : 'lore.riddles.apply', { count: number(shown) });
  const chosen = value.difficulty ? t(DIFFICULTY_KEY[value.difficulty]) : null;

  return (
    <>
      <div className="lore-tools">
        {dialect}
        <FilterSheet
          control={sheet}
          label={chosen ? t('lore.filter.buttonOn', { what: chosen }) : t('lore.filter.button')}
          filled={chosen !== null}
          title={t('lore.filter.title')}
          resetLabel={t('feed.sortFilter.reset')}
          resetDisabled={here && draft.difficulty === null}
          onReset={() => set({ shelf: 'riddles', difficulty: null })}
          applyLabel={applyLabel}
          className="lore-filter-sheet"
        >
          <ShelfOptions id={id} value={draft.shelf} onChoose={(shelf) => set({ shelf })} />
          {here && (
            <>
              <FilterSection title={t('lore.difficulty')} id={`${id}-difficulty`}>
                <FilterRadios label={`${id}-difficulty`} axis="horizontal" className="ffilter-periods">
                  <FilterPill on={draft.difficulty === null} label={t('lore.difficulty.any')} {...countOf(counts?.total)} onChoose={() => set({ difficulty: null })} />
                  {RIDDLE_DIFFICULTIES.filter((d) => !counts || counts[d] > 0 || d === draft.difficulty).map((d) => (
                    <FilterPill key={d} on={draft.difficulty === d} label={t(DIFFICULTY_KEY[d])} {...countOf(counts?.[d])} onChoose={() => set({ difficulty: d })} />
                  ))}
                </FilterRadios>
              </FilterSection>
              {translatable && (
                <FilterSection>
                  <FilterToggle on={draft.translations} label={t('lore.showTranslations')} onChange={(on) => set({ translations: on })} />
                </FilterSection>
              )}
            </>
          )}
        </FilterSheet>
      </div>
      <div className="ffilter-chips lore-filter-chips">
        <ShelfChip control={sheet} shelf="riddles" />
        {chosen && (
          <FilterChip
            control={sheet}
            label={chosen}
            clearLabel={t('stories.filter.remove', { what: chosen })}
            onClear={() => sheet.undo({ ...value, difficulty: null })}
          />
        )}
      </div>
    </>
  );
}

/** "Solved: 3 of 12", with a filling hairline. */
function SolvedCount({ solved, total }: { solved: number; total: number }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const share = total > 0 ? Math.min(1, solved / total) : 0;
  return (
    <p
      className="lore-solved-count"
      role="progressbar"
      aria-label={t('lore.riddles.solvedLabel')}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={solved}
      aria-valuetext={t('lore.riddles.solved', { solved: solved.toLocaleString(locale), total: total.toLocaleString(locale) })}
    >
      <span className="lore-solved-text" aria-hidden="true">
        {t('lore.riddles.solved', { solved: solved.toLocaleString(locale), total: total.toLocaleString(locale) })}
      </span>
      <span className="lore-solved-bar" aria-hidden="true">
        <span style={{ '--p': share } as React.CSSProperties} />
      </span>
    </p>
  );
}

/** The riddle of the day, set larger than the rest, with a link to it. */
function DailyRiddle({ card, signedIn, translations }: { card: RiddleCard; signedIn: boolean; translations: boolean }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { lang, dir } = dialectDirection(card.dialect);
  const tr = translations ? inReaderLanguage(card.translations, locale, card.dialect) : null;
  const state = stateOf(card, signedIn);
  return (
    <section className="lore-daily" aria-labelledby="lore-daily-title">
      <h2 id="lore-daily-title" className="lore-eyebrow">
        {t('lore.riddles.daily')}
      </h2>
      <p className="lore-daily-text lore-display" lang={lang} dir={dir}>
        {card.question}
      </p>
      {tr && <Translated locale={tr.locale}>{tr.value.question}</Translated>}
      <p className="story-meta lore-meta">
        <span>{t(DIFFICULTY_KEY[card.difficulty])}</span>
        <span>{t(CATEGORY_KEY[card.category])}</span>
        {state !== 'new' && <StateMark state={state} />}
      </p>
      <p className="lore-daily-go">
        <Link to={riddlePath(card.slug)} state={{ fromList: true }} className="btn btn-primary">
          {state === 'solved' || state === 'revealed' ? t('lore.riddles.openAgain') : state === 'trying' ? t('lore.riddles.keepGoing') : t('lore.riddles.solveIt')}
        </Link>
      </p>
    </section>
  );
}

function StateMark({ state }: { state: Exclude<RiddleState, 'new'> }): React.JSX.Element {
  const t = useT();
  return (
    <span className={`lore-state is-${state}`}>
      {state === 'solved' && <CheckIcon size={13} />}
      {t(STATE_KEY[state])}
    </span>
  );
}

/** A riddle in the list: its question, then its details and progress; the whole row links to it. */
function RiddleRow({ card, signedIn, translations, today }: { card: RiddleCard; signedIn: boolean; translations: boolean; today: boolean }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { lang, dir } = dialectDirection(card.dialect);
  const tr = translations ? inReaderLanguage(card.translations, locale, card.dialect) : null;
  const state = stateOf(card, signedIn);
  return (
    <Link to={riddlePath(card.slug)} state={{ fromList: true }} className={`lore-row is-${state}`}>
      <span className="lore-row-text">
        <span className="lore-row-question lore-display" lang={lang} dir={dir}>
          {card.question}
        </span>
        {tr && (
          <span className="lore-row-translation" lang={tr.locale} dir="auto">
            {tr.value.question}
          </span>
        )}
        <span className="story-meta lore-meta">
          <span>{t(DIFFICULTY_KEY[card.difficulty])}</span>
          <span>{t(CATEGORY_KEY[card.category])}</span>
          {today && <span>{t('lore.riddles.today')}</span>}
          {state !== 'new' && <StateMark state={state} />}
        </span>
      </span>
      <ChevronIcon size={16} className="lore-row-go" />
    </Link>
  );
}
