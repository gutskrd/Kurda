import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LETTER_BIRD_GEWHER,
  LETTER_BIRD_ORDER,
  LETTER_BIRD_PRICE,
  isLetterBird,
  isMembersBird,
  letterBirdPrice,
  numberText,
  type LettersHome,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { plusOfferAllowed } from '../gifts/nudges';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { describeError } from '../lib/api';
import { useLocale, useT } from '../i18n/I18nProvider';
import { Button } from '../components/Button';
import { Skeleton, SkeletonText } from '../components/Skeleton';
import { CheckIcon, ChevronIcon, GemIcon, LockIcon, MembersIcon } from '../components/icons';
import { BirdBadge } from '../letters/LetterParts';
import { useMediaQuery } from '../lib/useMediaQuery';
import { BIRD_NAMES } from '../letters/BirdPicker';
import { LETTERS_HOME_PATH } from '../letters/useLettersHome';
import { BuyConfirm } from './BuyConfirm';
import { ZerValue } from './ZerValue';
import './yours.css';

/**
 * The pen pal bird in the Shop, the same choice as letters/BirdPicker laid out like the catalogue. The birds are
 * radios with a tick on the reader's own; picking another shows its price, and getting it confirms in BuyConfirm. A free
 * bird (the first, or the golden one for a member) is taken at once. The golden bird leads on a row of its own, locked
 * for anyone but a member. A bird that costs Zêr can be had for gems instead, which only learning earns. Nothing shows
 * for readers who cannot use letters, or on a server without them.
 */

/** What `GET /letters` holds, with ways to reload it or replace it with a newer answer. */
interface LettersHomeState {
  data: LettersHome | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  set: (next: LettersHome) => void;
}

/** Whether an answer is the letters page at all. */
function isLettersHome(value: unknown): value is LettersHome {
  const home = value as Partial<LettersHome> | null;
  return typeof home === 'object' && home !== null && isLetterBird(home.bird) && typeof home.birdChosen === 'boolean' && typeof home.zer === 'number';
}

/**
 * The letters page as the Shop needs it, fetched as the Shop opens so it arrives with the catalogue. Only when signed
 * in; a 404 or 403 just means nothing to show.
 */
export function useLettersHome(): LettersHomeState {
  const { client, status } = useAuth();
  const t = useT();
  const signedIn = status === 'signedIn';
  const [data, setData] = useState<LettersHome | null>(null);
  const [loading, setLoading] = useState(signedIn);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!signedIn) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    // Read with the window's path, since a plain read counts the letter it would show as landed.
    void client.get<LettersHome>(LETTERS_HOME_PATH).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (res.ok) setData(isLettersHome(res.data) ? res.data : null);
      else if (res.error.status === 404 || res.error.status === 403) setData(null);
      else setError(describeError(res.error, t));
    });
    return () => {
      cancelled = true;
    };
  }, [client, t, signedIn, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data, loading, error, reload, set: setData };
}

/** The section's heading, with a link to the letters at its end. */
function Heading({ id }: { id: string }): React.JSX.Element {
  const t = useT();
  return (
    <div className="yours-head">
      <h2 className="item-section-title" id={id}>
        {t('shop.bird.title')}
      </h2>
      <Link className="yours-link" to="/app/letters">
        {t('letters.title')}
        <ChevronIcon size={14} className="yours-link-chevron" />
      </Link>
    </div>
  );
}

/** The card while the letters page loads, in the card's own classes: title, a two-line lead, the birds, the foot. */
function BirdCardSkeleton({ birdSize }: { birdSize: number }): React.JSX.Element {
  const t = useT();
  return (
    <div className="yours-card yours-bird-card">
      <span className="sr-only">{t('common.loading')}</span>
      <p className="yours-title">
        <Skeleton line w="38%" />
      </p>
      <p className="yours-lead">
        <SkeletonText lines={2} lastWidth="56%" />
      </p>
      <div className="yours-birds" aria-hidden="true">
        {LETTER_BIRD_ORDER.map((bird) =>
          isMembersBird(bird) ? (
            <span key={bird} className="yours-bird-members">
              <span className="yours-bird">
                <Skeleton circle size={birdSize} />
              </span>
              <Skeleton line w={140} />
            </span>
          ) : (
            <span key={bird} className="yours-bird">
              <Skeleton circle size={birdSize} />
            </span>
          ),
        )}
      </div>
      <div className="yours-foot">
        <span className="yours-picked">
          <Skeleton line w={96} />
        </span>
      </div>
    </div>
  );
}

export function YourBird({
  home,
  zer,
  onZer,
  gems = null,
  onGems,
}: {
  home: LettersHomeState;
  zer: number | null;
  onZer: (zer: number) => void;
  /** the Shop's gem balance when it has one, newer than the letters' */
  gems?: number | null;
  onGems?: (gewher: number) => void;
}): React.JSX.Element | null {
  const { client, user } = useAuth();
  const t = useT();
  const locale = useLocale();
  const offerPlus = PLUS_PAGE_OPEN && plusOfferAllowed(user);
  const ids = useId().replace(/[^A-Za-z0-9_-]/g, '');
  // Four birds to a row fit the narrowest phones a little smaller, still a finger wide.
  const birdSize = useMediaQuery('(max-width: 340px)') ? 40 : 52;
  const [picked, setPicked] = useState<number | null>(null);
  /** the currency a purchase is being confirmed in, if one is */
  const [asking, setAsking] = useState<'zer' | 'gewher' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // The bird just got here, which takes a small bow.
  const [won, setWon] = useState<number | null>(null);
  const number = (n: number): string => numberText(n, locale);
  const data = home.data;
  const headingId = `${ids}-bird`;
  const titleId = `${ids}-bird-title`;

  if (!data) {
    if (home.loading)
      return (
        <section className="yours" aria-labelledby={headingId} aria-busy="true">
          <Heading id={headingId} />
          <BirdCardSkeleton birdSize={birdSize} />
        </section>
      );
    if (home.error)
      return (
        <section className="yours" aria-labelledby={headingId}>
          <Heading id={headingId} />
          <div className="yours-card yours-failed">
            <p>{home.error}</p>
            <Button variant="secondary" size="sm" onClick={home.reload}>
              {t('common.retry')}
            </Button>
          </div>
        </section>
      );
    return null;
  }
  // Somebody who cannot write letters yet is told why on the letters page.
  if (data.refusal !== null) return null;

  const first = !data.birdChosen;
  // The Shop's own balance when it has one, since it reflects purchases made after the letters were read.
  const purse = zer ?? data.zer;
  const pick = picked ?? data.bird;
  const same = !first && pick === data.bird;
  const member = data.birdMember ?? false;
  // null for the golden bird to anyone but a member
  const price = letterBirdPrice({ chosen: data.birdChosen, current: data.bird, before: data.birdBefore ?? null, member }, pick);
  const missing = price ? Math.max(0, price - purse) : 0;
  // Gems are offered only by a server that sends them, and only where the bird has a price.
  const gemPurse = gems ?? data.gewher ?? null;
  const gemsOffered = price !== null && price > 0 && gemPurse !== null;
  const gemsMissing = gemsOffered ? Math.max(0, LETTER_BIRD_GEWHER - gemPurse) : 0;
  const name = (bird: number): string => t(BIRD_NAMES[bird]!);
  const noteId = `${ids}-members`;

  /** Tells the Shop the balances a letters answer carries. */
  function learn(next: LettersHome): void {
    onZer(next.zer);
    if (next.gewher !== undefined) onGems?.(next.gewher);
  }

  async function choose(currency: 'zer' | 'gewher' = 'zer'): Promise<void> {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    const res = await client.post<LettersHome>('/letters/bird', currency === 'gewher' ? { bird: pick, currency } : { bird: pick });
    if (res.ok) {
      setBusy(false);
      home.set(res.data);
      learn(res.data);
      setAsking(null);
      setPicked(null);
      setWon(res.data.bird);
      return;
    }
    // Spent elsewhere meanwhile: the new balance shows the shortfall and the dialog waits. The same bird again is no
    // change, with nothing to pay. Membership ended meanwhile: the page read again locks the golden bird.
    if (res.error.code === 'INSUFFICIENT_FUNDS' || res.error.code === 'LETTER_BIRD_SAME' || res.error.code === 'LETTER_BIRD_MEMBERS') {
      const again = await client.get<LettersHome>(LETTERS_HOME_PATH);
      setBusy(false);
      if (again.ok && isLettersHome(again.data)) {
        home.set(again.data);
        learn(again.data);
      }
      if (res.error.code === 'LETTER_BIRD_SAME') {
        setAsking(null);
        setPicked(null);
      }
      if (res.error.code === 'LETTER_BIRD_MEMBERS') {
        setAsking(null);
        setFailed(describeError(res.error, t));
      }
      return;
    }
    setBusy(false);
    setFailed(describeError(res.error, t));
  }

  /** A free bird is taken at once; one paid for confirms first, in Zêr or in gems. */
  function get(currency: 'zer' | 'gewher' = 'zer'): void {
    if (price === 0) void choose();
    else {
      setFailed(null);
      setAsking(currency);
    }
  }

  function keep(): void {
    setAsking(null);
    setPicked(null);
    setFailed(null);
  }

  const shortLine = missing > 0 ? t('letters.bird.short', { count: number(missing) }) : null;
  const gemsShortLine = gemsMissing > 0 ? t('letters.bird.shortGems', { count: number(gemsMissing) }) : null;
  return (
    <section className="yours" aria-labelledby={headingId}>
      <Heading id={headingId} />
      <div className="yours-card yours-bird-card">
        <p id={titleId} className="yours-title">
          {first ? t('letters.bird.chooseTitle') : t('letters.bird.changeTitle')}
        </p>
        <p className="yours-lead">
          {first
            ? t('letters.bird.chooseLead', { price: number(LETTER_BIRD_PRICE) })
            : t('letters.bird.changeLead', { price: number(LETTER_BIRD_PRICE), zer: number(purse) })}
        </p>
        {/* What the price is worth, on its own line so it is never read as the balance's. */}
        <p className="yours-lead">
          {`${number(LETTER_BIRD_PRICE)} Zêr `}
          <ZerValue zer={LETTER_BIRD_PRICE} />
        </p>
        {!first && gemPurse !== null && <p className="yours-lead">{t('letters.bird.gemsLead', { price: number(LETTER_BIRD_GEWHER), gewher: number(gemPurse) })}</p>}
        {/* Native radios under one name, so arrow keys work and screen readers name each by its colour. */}
        <div className="yours-birds" role="radiogroup" aria-labelledby={titleId}>
          {LETTER_BIRD_ORDER.map((bird) => {
            const mine = !first && bird === data.bird;
            const members = isMembersBird(bird);
            const radio = (
              <label key={bird} className={`yours-bird${bird === pick ? ' is-picked' : ''}${won === bird ? ' is-won' : ''}`}>
                <input
                  type="radio"
                  name={`${ids}-bird`}
                  className="sr-only"
                  checked={bird === pick}
                  disabled={busy}
                  aria-describedby={members ? noteId : undefined}
                  onChange={() => {
                    setPicked(bird);
                    setFailed(null);
                    setWon(null);
                  }}
                />
                <BirdBadge bird={bird} size={birdSize} />
                <span className="sr-only">{mine ? t('letters.bird.yours', { name: name(bird) }) : name(bird)}</span>
                {mine && (
                  <span className="yours-bird-mine" aria-hidden="true">
                    <CheckIcon size={11} />
                  </span>
                )}
                {members && (
                  <span className="yours-bird-crown" aria-hidden="true">
                    <MembersIcon size={11} />
                  </span>
                )}
              </label>
            );
            if (!members) return radio;
            // the members' bird leads on a row of its own, named, with what it is to the reader
            return (
              <div key={bird} className="yours-bird-members">
                {radio}
                <p className="yours-bird-members-words">
                  <span className="yours-bird-members-name" aria-hidden="true">
                    {name(bird)}
                  </span>
                  <span className="yours-bird-members-note" id={noteId}>
                    {member ? <MembersIcon size={13} aria-hidden="true" /> : <LockIcon size={13} aria-hidden="true" />}
                    {member ? t('letters.bird.goldFree') : t('bundle.plus.locked')}
                  </span>
                </p>
              </div>
            );
          })}
        </div>
        <div className="yours-foot">
          {/* Polite, so a new bird is announced without interrupting. */}
          <p className="yours-picked" aria-live="polite">
            {same && <CheckIcon size={15} className="yours-picked-tick" />}
            <span>{same ? t('letters.bird.yours', { name: name(pick) }) : name(pick)}</span>
            {!same && shortLine && <span className="yours-short">{shortLine}</span>}
          </p>
          {!same && (
            <div className="yours-actions">
              {!first && (
                <Button variant="ghost" size="sm" onClick={keep} disabled={busy}>
                  {t('letters.bird.keep')}
                </Button>
              )}
              {price === null ? (
                offerPlus && (
                  <Link to="/app/plus?from=shop" className="btn btn-secondary btn-sm">
                    <MembersIcon size={14} />
                    {t('shop.plus.see')}
                  </Link>
                )
              ) : (
                <Button size="sm" onClick={() => get()} disabled={busy || missing > 0}>
                  {price === 0 ? t('letters.bird.choose') : t('letters.bird.buy', { price: number(price) })}
                </Button>
              )}
              {gemsOffered && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => get('gewher')}
                  disabled={busy || gemsMissing > 0}
                  whyDisabled={busy ? null : gemsShortLine}
                  aria-label={t('letters.bird.buyGems', { price: number(LETTER_BIRD_GEWHER) })}
                >
                  <GemIcon size={14} />
                  {number(LETTER_BIRD_GEWHER)}
                </Button>
              )}
            </div>
          )}
        </div>
        {failed && !asking && (
          <p className="yours-error" role="alert">
            {failed}
          </p>
        )}
      </div>

      <BuyConfirm
        item={asking && price ? (asking === 'gewher' ? { name: name(pick), price: LETTER_BIRD_GEWHER, currency: 'gewher' } : { name: name(pick), price, currency: 'zer' }) : null}
        busy={busy}
        art={<BirdBadge bird={pick} size={84} />}
        balance={asking === 'gewher' ? gemPurse : purse}
        short={asking === 'gewher' ? gemsShortLine : shortLine}
        error={failed}
        confirmLabel={asking === 'gewher' ? t('letters.bird.buyGems', { price: number(LETTER_BIRD_GEWHER) }) : t('letters.bird.buy', { price: number(price ?? LETTER_BIRD_PRICE) })}
        cancelLabel={t('letters.bird.keep')}
        onConfirm={() => void choose(asking ?? 'zer')}
        onCancel={keep}
      />
    </section>
  );
}
