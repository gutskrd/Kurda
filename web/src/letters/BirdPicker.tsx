import { useId } from 'react';
import { Link } from 'react-router-dom';
import { LETTER_BIRD_GEWHER, LETTER_BIRD_ORDER, LETTER_BIRD_PRICE, isMembersBird, letterBirdPrice } from '@kurda/shared';
import type { MessageKey } from '../i18n/en';
import { useLocale, useT } from '../i18n/I18nProvider';
import { GemIcon, LockIcon, MembersIcon } from '../components/icons';
import { BirdBadge } from './LetterParts';

/** Each bird by its name (its kind or its colour), for whoever cannot see the picture: by its number in the shared LETTER_BIRDS. */
export const BIRD_NAMES: readonly MessageKey[] = [
  'letters.bird.grey',
  'letters.bird.sky',
  'letters.bird.rose',
  'letters.bird.green',
  'letters.bird.brown',
  'letters.bird.teal',
  'letters.bird.white',
  'letters.bird.violet',
  'letters.bird.gold',
];

/**
 * Choosing a bird under the window, where the sill's bird takes the picked colour. The first is free; another costs
 * Zêr (shared `letterBirdPrice`), shown with the balance before paying. The golden bird, on a row of its own, is free to
 * Hevalo+ members and locked for anyone else, with the way to Hevalo+ only for a known adult who could join
 * (`offerPlus`). The birds are radio buttons named by colour. Where a bird costs Zêr it can be had for gems instead,
 * when the server says how many gems there are.
 */
export function BirdPicker({
  first,
  current,
  before,
  member,
  offerPlus,
  picked,
  zer,
  gewher,
  busy,
  error,
  onPick,
  onConfirm,
  onConfirmGems,
  onCancel,
}: {
  /** choosing for the first time, for free; otherwise changing, for Zêr */
  first: boolean;
  current: number;
  /** under the golden bird, the bird it goes back to (`LettersHome.birdBefore`) */
  before: number | null;
  /** a Hevalo+ member, who may have the golden bird */
  member: boolean;
  offerPlus: boolean;
  picked: number;
  zer: number;
  /** the gems available for a new bird instead; undefined from a server that does not offer it */
  gewher?: number;
  busy: boolean;
  error: string | null;
  onPick: (bird: number) => void;
  onConfirm: () => void;
  onConfirmGems: () => void;
  onCancel: () => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const titleId = useId();
  const number = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const price = letterBirdPrice({ chosen: !first, current, before, member }, picked);
  const short = price ? Math.max(0, price - zer) : 0;
  const same = !first && picked === current;
  const gemsOffered = price !== null && price > 0 && gewher !== undefined;
  const gemsShort = gemsOffered ? Math.max(0, LETTER_BIRD_GEWHER - gewher) : 0;
  return (
    <div className="letters-picker">
      <p id={titleId} className="letters-status letters-status--strong">
        {first ? t('letters.bird.chooseTitle') : t('letters.bird.changeTitle')}
      </p>
      <p className="letters-status">{first ? t('letters.bird.chooseLead', { price: number(LETTER_BIRD_PRICE) }) : t('letters.bird.changeLead', { price: number(LETTER_BIRD_PRICE), zer: number(zer) })}</p>
      {!first && gewher !== undefined && <p className="letters-status">{t('letters.bird.gemsLead', { price: number(LETTER_BIRD_GEWHER), gewher: number(gewher) })}</p>}
      <fieldset className="letters-birds" aria-labelledby={titleId}>
        {LETTER_BIRD_ORDER.map((bird) => (
          <label key={bird} className={`letters-bird${bird === picked ? ' is-picked' : ''}${isMembersBird(bird) ? ' letters-bird--members' : ''}`}>
            <input type="radio" name="letter-bird" className="sr-only" checked={bird === picked} onChange={() => onPick(bird)} disabled={busy} />
            <BirdBadge bird={bird} size={48} />
            <span className="sr-only">{!first && bird === current ? t('letters.bird.yours', { name: t(BIRD_NAMES[bird]!) }) : t(BIRD_NAMES[bird]!)}</span>
            {!first && bird === current && <span className="letters-bird-mine" aria-hidden="true" />}
            {isMembersBird(bird) && (
              <span className="letters-bird-crown" aria-hidden="true">
                <MembersIcon size={11} />
              </span>
            )}
          </label>
        ))}
      </fieldset>
      {isMembersBird(picked) && !same && (
        <p className={`letters-status${price === null ? ' letters-bird-locked' : ''}`}>
          {price === null && <LockIcon size={15} aria-hidden="true" />}
          {price === null ? t('bundle.plus.locked') : t('letters.bird.goldFree')}
        </p>
      )}
      {short > 0 && <p className="letters-status">{t('letters.bird.short', { count: number(short) })}</p>}
      {gemsOffered && !same && gemsShort > 0 && <p className="letters-status">{t('letters.bird.shortGems', { count: number(gemsShort) })}</p>}
      {error && (
        <p className="letters-picker-error" role="alert">
          {error}
        </p>
      )}
      <div className="letters-picker-actions">
        {price === null ? (
          offerPlus && (
            <Link to="/app/plus?from=letters" className="btn btn-secondary letters-write">
              <MembersIcon size={16} />
              {t('shop.plus.see')}
            </Link>
          )
        ) : (
          <button type="button" className="btn btn-primary letters-write" onClick={onConfirm} disabled={busy || same || short > 0}>
            {price === 0 ? t('letters.bird.choose') : t('letters.bird.buy', { price: number(price) })}
          </button>
        )}
        {gemsOffered && (
          <button type="button" className="btn btn-secondary letters-write" onClick={onConfirmGems} disabled={busy || same || gemsShort > 0}>
            <GemIcon size={16} />
            {t('letters.bird.buyGems', { price: number(LETTER_BIRD_GEWHER) })}
          </button>
        )}
        {!first && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} disabled={busy}>
            {t('letters.bird.keep')}
          </button>
        )}
      </div>
    </div>
  );
}
