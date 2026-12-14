import { useEffect, useState } from 'react';
// Soranî proverbs in a typeface made for Arabic script.
import { Link, useSearchParams } from 'react-router-dom';
import { PROVERB_ROUND_ITEMS, dialectDirection, isProverbTheme, type ProverbList, type ProverbTheme, type ProverbView } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { FilterChip, FilterPill, FilterRadios, FilterSection, FilterSheet, useFilterSheet } from '../components/FilterSheet';
import { ChevronIcon } from '../components/icons';
import { LoreListSkeleton } from '../components/skeletons';
import { EmptyState, ErrorState } from '../components/states';
import { useLocale, usePageMeta, useT } from '../i18n/I18nProvider';
import { describeError } from '../lib/api';
import { BookButton } from '../learn/BookButton';
import { LearnHeader } from '../learn/LearnHeader';
import { dialectName } from '../learn/map';
import { PROVERB_ROUND, inReaderLanguage, inVariety, proverbPath, useLoreDialect } from './api';
import { THEME_KEY, TRADITION_TAG_KEY } from './labels';
import { ShelfChip, ShelfOptions, Translated, VarietySwitch, shelfOpenKey, useOpenShelf, type Shelf } from './LoreParts';
import { useArrival } from '../lib/motion';
import '../styles/stories.css';
import './lore.css';

type Load = { state: 'loading' } | { state: 'ready'; list: ProverbList } | { state: 'error'; message: string };

/**
 * The proverbs (/app/learn/proverbs), Gotinên pêşiyan, the Stories section's third shelf: the proverb of the day, then
 * every proverb of the variety with its translation and origin, and the round at the foot. The funnel chooses the shelf
 * and a theme. The whole variety is fetched once and filtered here, since there are only a few dozen.
 */
export function ProverbsList(): React.JSX.Element {
  const t = useT();
  usePageMeta(t('meta.proverbs.title'), t('meta.proverbs.description'));
  return (
    <div className="container learn-page story-library lore-page">
      <LearnHeader view="stories" action={<BookButton />} />
      <Proverbs />
    </div>
  );
}

/** What the proverbs' funnel chooses: the shelf and a theme. */
interface ProverbChoice {
  shelf: Shelf;
  theme: ProverbTheme | null;
}

/** The variety switch with the funnel at the end of its line, and chips under them for the shelf and a chosen theme. */
function ProverbFilter({
  dialect,
  value,
  list,
  onChange,
}: {
  dialect: React.ReactNode;
  value: ProverbChoice;
  /** The variety's proverbs, once in, for the themes and their counts. */
  list: ProverbList | null;
  onChange: (next: ProverbChoice) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const openShelf = useOpenShelf();
  const sheet = useFilterSheet<ProverbChoice>({ value, onChange: (next) => (next.shelf === 'proverbs' ? onChange(next) : openShelf(next.shelf)) });
  const { id, draft, setDraft } = sheet;
  const here = draft.shelf === 'proverbs';
  const number = (n: number): string => n.toLocaleString(locale);
  const counted = (th: ProverbTheme | null): number => (list?.proverbs ?? []).filter((p) => !th || p.themes.includes(th)).length;
  const countOf = (th: ProverbTheme | null): { count?: string; countLabel?: string } => (list ? { count: number(counted(th)), countLabel: number(counted(th)) } : {});
  const shown = list ? counted(draft.theme) : null;
  const applyLabel =
    !here || shown === null
      ? t(shelfOpenKey(draft.shelf))
      : t(shown === 1 ? 'lore.proverbs.applyOne' : 'lore.proverbs.apply', { count: number(shown) });
  const chosen = value.theme ? t(THEME_KEY[value.theme]) : null;
  const themes = list?.themes ?? [];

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
          resetDisabled={here && draft.theme === null}
          onReset={() => setDraft({ shelf: 'proverbs', theme: null })}
          applyLabel={applyLabel}
          className="lore-filter-sheet"
        >
          <ShelfOptions id={id} value={draft.shelf} onChoose={(shelf) => setDraft((d) => ({ ...d, shelf }))} />
          {here && themes.length > 1 && (
            <FilterSection title={t('lore.proverbs.themes')} id={`${id}-theme`}>
              <FilterRadios label={`${id}-theme`} axis="horizontal" className="ffilter-periods">
                <FilterPill on={draft.theme === null} label={t('lore.proverbs.anyTheme')} {...countOf(null)} onChoose={() => setDraft((d) => ({ ...d, theme: null }))} />
                {themes.map((th) => (
                  <FilterPill key={th} on={draft.theme === th} label={t(THEME_KEY[th])} {...countOf(th)} onChoose={() => setDraft((d) => ({ ...d, theme: th }))} />
                ))}
              </FilterRadios>
            </FilterSection>
          )}
        </FilterSheet>
      </div>
      <div className="ffilter-chips lore-filter-chips">
        <ShelfChip control={sheet} shelf="proverbs" />
        {chosen && (
          <FilterChip
            control={sheet}
            label={chosen}
            clearLabel={t('stories.filter.remove', { what: chosen })}
            onClear={() => sheet.undo({ ...value, theme: null })}
          />
        )}
      </div>
    </>
  );
}

function Proverbs(): React.JSX.Element {
  const t = useT();
  const { client, status } = useAuth();
  const [dialect, setDialect] = useLoreDialect();
  const [params, setParams] = useSearchParams();
  const asked = params.get('theme');
  const theme = isProverbTheme(asked) ? asked : null;
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (status === 'restoring') return;
    let live = true;
    setLoad({ state: 'loading' });
    void client.get<ProverbList>(`/proverbs?dialect=${dialect}`).then((res) => {
      if (!live) return;
      if (res.ok && Array.isArray(res.data.proverbs)) setLoad({ state: 'ready', list: res.data });
      else if (!res.ok) setLoad({ state: 'error', message: describeError(res.error, t) });
    });
    return () => {
      live = false;
    };
  }, [client, dialect, status, nonce, t]);

  const choose = (next: string | null): void =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        if (next) out.set('theme', next);
        else out.delete('theme');
        return out;
      },
      { replace: true },
    );

  const list = load.state === 'ready' ? load.list : null;
  const today = list?.today ? (list.proverbs.find((p) => p.slug === list.today) ?? null) : null;
  const shown = (list?.proverbs ?? []).filter((p) => !theme || p.themes.includes(theme));
  // The first screenful rises in once, as the phone's does (styles/motion.css).
  const arriving = useArrival(shown.length > 0, 'proverbs');

  return (
    <>
      <header className="lore-head">
        <p className="lore-lede">{t('lore.proverbs.lede')}</p>
        <ProverbFilter
          dialect={<VarietySwitch value={dialect} onChange={setDialect} />}
          value={{ shelf: 'proverbs', theme }}
          list={list}
          onChange={(next) => choose(next.theme)}
        />
      </header>

      {load.state === 'error' && <ErrorState title={t('lore.proverbs.loadFailed')} message={load.message} onRetry={() => setNonce((n) => n + 1)} />}
      {load.state === 'loading' && <LoreListSkeleton kind="proverbs" label="lore.proverbs.loading" />}
      {list && list.proverbs.length === 0 && <EmptyState title={t('lore.proverbs.empty', { variety: dialectName(dialect) })} />}

      {list && list.proverbs.length > 0 && (
        <>
          {today && <ProverbOfTheDay proverb={today} />}

          <section className="lore-section" aria-labelledby="lore-proverbs-all">
            <h2 id="lore-proverbs-all" className="story-section-title">
              {t('lore.proverbs.all')}
            </h2>
            {shown.length === 0 ? (
              <p className="lore-none">{t('lore.proverbs.noneInTheme')}</p>
            ) : (
              <ul className={arriving ? 'lore-list rise-in' : 'lore-list'}>
                {shown.map((p) => (
                  <li key={p.slug}>
                    <ProverbRow proverb={p} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <RoundInvite dialect={dialect} count={list.proverbs.length} />
        </>
      )}
    </>
  );
}

function ProverbOfTheDay({ proverb }: { proverb: ProverbView }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { lang, dir } = dialectDirection(proverb.dialect);
  const tr = inReaderLanguage(proverb.translations, locale, proverb.dialect);
  return (
    <section className="lore-daily" aria-labelledby="lore-today-title">
      <h2 id="lore-today-title" className="lore-eyebrow">
        {t('lore.proverbs.today')}
      </h2>
      <p className="lore-daily-text lore-display lore-verse" lang={lang} dir={dir}>
        {proverb.text}
      </p>
      {tr && <Translated locale={tr.locale}>{tr.value.translation}</Translated>}
      {tr && <p className="lore-daily-meaning" lang={tr.locale} dir="auto">{tr.value.meaning}</p>}
      <p className="lore-daily-go">
        <Link to={proverbPath(proverb.slug)} className="btn btn-secondary">
          {t('lore.proverbs.readMore')}
        </Link>
      </p>
    </section>
  );
}

/** A proverb in the list: the Kurdish, its translation and its origin. */
function ProverbRow({ proverb }: { proverb: ProverbView }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { lang, dir } = dialectDirection(proverb.dialect);
  const tr = inReaderLanguage(proverb.translations, locale, proverb.dialect);
  return (
    <Link to={proverbPath(proverb.slug)} className="lore-row">
      <span className="lore-row-text">
        <span className="lore-row-question lore-display" lang={lang} dir={dir}>
          {proverb.text}
        </span>
        {tr && (
          <span className="lore-row-translation" lang={tr.locale} dir="auto">
            {tr.value.translation}
          </span>
        )}
        <span className="story-meta lore-meta">
          <span>{t(TRADITION_TAG_KEY[proverb.tradition])}</span>
          {proverb.region && <span dir="auto">{proverb.region}</span>}
          {proverb.themes.map((th) => (
            <span key={th}>{t(THEME_KEY[th])}</span>
          ))}
        </span>
      </span>
      <ChevronIcon size={16} className="lore-row-go" />
    </Link>
  );
}

/** The proverb round, offered once there are enough proverbs for one. */
function RoundInvite({ dialect, count }: { dialect: ProverbView['dialect']; count: number }): React.JSX.Element | null {
  const t = useT();
  // A round is five proverbs, each beside two others.
  if (count < PROVERB_ROUND_ITEMS) return null;
  return (
    <section className="lore-round-invite" aria-labelledby="lore-round-title">
      <h2 id="lore-round-title" className="story-section-title">
        {t('lore.round.title')}
      </h2>
      <p className="lore-prose">{t('lore.round.invite')}</p>
      <Link to={inVariety(PROVERB_ROUND, dialect)} className="btn btn-secondary">
        {t('lore.round.play')}
      </Link>
    </section>
  );
}
