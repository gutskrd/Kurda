/**
 * Parts shared by the stories, riddle and proverb screens: the choice of shelf in each one's filter panel, the variety
 * choice, translated text under the Kurdish, the source list, the challenge button and the guest note.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { GAME_DIALECTS, type AppLocale, type GameDialect, type LoreSource } from '@kurda/shared';
import { COPIED_MS } from '../components/CopyButton';
import { FilterChip, FilterOption, FilterRadios, FilterSection, type FilterSheetControl } from '../components/FilterSheet';
import { CheckIcon, LinkIcon, ShareIcon } from '../components/icons';
import { IconSwap } from '../components/IconSwap';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { dialectName } from '../learn/map';
import { shareOrCopy } from '../lib/shareOrCopy';
import { STORIES_LIBRARY } from '../stories/api';
import { PROVERBS, RIDDLES } from './api';
import '../styles/stories.css';
import './lore.css';

/** The Stories section's three shelves. */
export type Shelf = 'stories' | 'riddles' | 'proverbs';

const SHELVES: ReadonlyArray<{ shelf: Shelf; to: string; name: MessageKey; meaning: MessageKey; open: MessageKey }> = [
  { shelf: 'stories', to: STORIES_LIBRARY, name: 'lore.shelf.stories.name', meaning: 'lore.shelf.stories.meaning', open: 'lore.shelf.stories.open' },
  { shelf: 'riddles', to: RIDDLES, name: 'lore.shelf.riddles.name', meaning: 'lore.shelf.riddles.meaning', open: 'lore.shelf.riddles.open' },
  { shelf: 'proverbs', to: PROVERBS, name: 'lore.shelf.proverbs.name', meaning: 'lore.shelf.proverbs.meaning', open: 'lore.shelf.proverbs.open' },
];
const shelfOf = (shelf: Shelf): (typeof SHELVES)[number] => SHELVES.find((s) => s.shelf === shelf)!;

/** What a shelf's panel applies with once another shelf is chosen in it: "Show riddles". */
export const shelfOpenKey = (shelf: Shelf): MessageKey => shelfOf(shelf).open;

/**
 * The first part of each shelf's filter panel: which of the three shelves to show, each named in Kurdish with its meaning
 * beneath where it differs.
 */
export function ShelfOptions({ id, value, onChoose }: { id: string; value: Shelf; onChoose: (shelf: Shelf) => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const nameLang = locale === 'ckb' ? 'ckb' : 'ku';
  return (
    <FilterSection title={t('lore.shelf.label')} id={`${id}-shelf`}>
      <FilterRadios label={`${id}-shelf`} axis="vertical">
        {SHELVES.map((s) => {
          const name = t(s.name);
          const meaning = t(s.meaning);
          return (
            <FilterOption
              key={s.shelf}
              on={value === s.shelf}
              label={name}
              lang={nameLang}
              hint={meaning !== name ? meaning : undefined}
              onChoose={() => onChoose(s.shelf)}
            />
          );
        })}
      </FilterRadios>
    </FilterSection>
  );
}

/** Shows another shelf in place of this one, replacing the address so Back still leaves the section. */
export function useOpenShelf(): (shelf: Shelf) => void {
  const navigate = useNavigate();
  return useCallback((shelf: Shelf) => navigate(shelfOf(shelf).to, { replace: true }), [navigate]);
}

/** The chip naming the riddles or proverbs while they are shown; it opens the panel, and its ✕ goes back to the stories. */
export function ShelfChip<V>({ control, shelf }: { control: FilterSheetControl<V>; shelf: Exclude<Shelf, 'stories'> }): React.JSX.Element {
  const t = useT();
  const open = useOpenShelf();
  const label = t(shelfOf(shelf).meaning);
  return <FilterChip control={control} label={label} clearLabel={t('stories.filter.remove', { what: label })} onClear={() => open('stories')} />;
}

/** Kurmancî or Soranî as two radios in the app's segmented control. */
export function VarietySwitch({ value, onChange }: { value: GameDialect; onChange: (next: GameDialect) => void }): React.JSX.Element {
  const t = useT();
  // One radio group per switch on the page.
  const name = `lore-variety${useId()}`;
  return (
    <fieldset className="seg lore-variety">
      <legend className="sr-only">{t('lore.variety')}</legend>
      {GAME_DIALECTS.map((d) => (
        <label key={d} className={`seg-btn lore-variety-option${value === d ? ' is-active' : ''}`}>
          <input type="radio" name={name} value={d} checked={value === d} onChange={() => onChange(d)} />
          <span className="seg-btn-label">{dialectName(t, d)}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Text in the reader's language (or its English fallback), marked with its language and finding its own direction. */
export function Translated({ locale, className, children }: { locale: AppLocale; className?: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <p className={className ? `lore-translated ${className}` : 'lore-translated'} lang={locale} dir="auto">
      {children}
    </p>
  );
}

/** Where a riddle or proverb was found: each source, its author, a link where there is one, and what it contributes. */
export function SourceList({ sources }: { sources: readonly LoreSource[] }): React.JSX.Element | null {
  const t = useT();
  if (sources.length === 0) return null;
  return (
    <div className="lore-sources">
      <h3 className="lore-sources-title">{t('lore.sources')}</h3>
      <ul className="lore-source-list">
        {sources.map((s, i) => (
          <li key={i} className="lore-source">
            <span className="lore-source-title" dir="auto">
              {s.url ? (
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
              ) : (
                s.title
              )}
            </span>
            {s.author && (
              <span className="lore-source-author" dir="auto">
                {s.author}
              </span>
            )}
            {s.note && (
              <span className="lore-source-note" dir="auto">
                {s.note}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Challenges a friend with the riddle's address and question, never a hint or answer, through the share sheet or by
 * copying the link; the line beside the button says which happened.
 */
export function ChallengeButton({ question, path }: { question: string; path: string }): React.JSX.Element {
  const t = useT();
  const [said, setSaid] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const clear = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Some desktop browsers have `share` but refuse this data, so support is checked once on mount.
  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
    return () => {
      if (clear.current) clearTimeout(clear.current);
    };
  }, []);

  async function challenge(): Promise<void> {
    const url = new URL(path, window.location.origin).toString();
    const text = t('lore.challenge.text', { question });
    const outcome = await shareOrCopy({ title: t('lore.challenge.title'), text, url });
    if (outcome === 'shared' || outcome === 'dismissed') return;
    if (clear.current) clearTimeout(clear.current);
    if (outcome === 'copied') {
      setSaid('');
      setCopied(true);
      clear.current = setTimeout(() => setCopied(false), COPIED_MS);
    } else {
      setSaid(t('lore.challenge.failed'));
      clear.current = setTimeout(() => setSaid(''), 4000);
    }
  }

  return (
    <span className="lore-challenge">
      {/* The button itself says the link was copied; a screen reader also hears where to send it. */}
      <button type="button" className="btn btn-secondary" onClick={() => void challenge()}>
        <IconSwap swapped={copied} from={canShare ? <ShareIcon size={18} /> : <LinkIcon size={18} />} to={<CheckIcon size={18} />} />
        {copied ? t('share.copied') : t('lore.challenge.button')}
      </button>
      <span className="lore-challenge-said" role="status">
        {copied && <span className="sr-only">{t('lore.challenge.copied')}</span>}
        {said}
      </span>
    </span>
  );
}

/** What an account would keep, said once and quietly, with a sign-up link. */
export function GuestNote({ message }: { message: MessageKey }): React.JSX.Element {
  const t = useT();
  const location = useLocation();
  return (
    <p className="story-guest-line lore-guest">
      {t(message)}{' '}
      <Link to="/login" state={{ from: `${location.pathname}${location.search}` }}>
        {t('nav.login')}
      </Link>
    </p>
  );
}
