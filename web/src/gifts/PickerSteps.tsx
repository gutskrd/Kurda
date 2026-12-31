/** The gift sheet's steps either side of the shelf: who in a group gets the gift, and the second look at a big one. */
import { useEffect, useRef } from 'react';
import { MAX_GIFT_RECIPIENTS, numberText, type GiftCatalogItem, type GiftConfirmDetails } from '@kurda/shared';
import type { ApiError } from '../lib/types';
import { Button } from '../components/Button';
import { HoldButton } from '../components/HoldButton';
import { Avatar } from '../components/Avatar';
import { CoinIcon, GiftIcon } from '../components/icons';
import { useI18n, useT } from '../i18n/I18nProvider';
import { SendError } from '../reports/SendError';
import { ZerValue } from '../shop/ZerValue';
import { GiftItemArt, GiftName } from './GiftArt';
import type { GiftPerson } from './GiftPicker';
import { ShelfSkeleton } from './PickerTiles';

/** Choosing recipients in a group: the sender's friends among its members, up to seven at once. */
export function WhoStep({
  people,
  chosen,
  onChange,
  onNext,
}: {
  people: GiftPerson[] | null;
  chosen: string[];
  onChange: (ids: string[]) => void;
  onNext: () => void;
}): React.JSX.Element {
  const t = useT();
  if (people === null) return <ShelfSkeleton count={3} />;
  if (people.length === 0) return <p className="muted">{t('gift.picker.noFriendsHere')}</p>;

  const all = people.slice(0, MAX_GIFT_RECIPIENTS).map((p) => p.userId);
  const allChosen = all.every((id) => chosen.includes(id)) && chosen.length === all.length;
  const toggle = (id: string): void => {
    if (chosen.includes(id)) onChange(chosen.filter((x) => x !== id));
    else if (chosen.length < MAX_GIFT_RECIPIENTS) onChange([...chosen, id]);
  };

  return (
    <>
      <p className="gift-picker-intro">{t('gift.picker.who', { max: MAX_GIFT_RECIPIENTS })}</p>
      <label className="gift-person gift-person-all">
        <input type="checkbox" checked={allChosen} onChange={() => onChange(allChosen ? [] : all)} />
        <span>{t('gift.picker.selectAll')}</span>
      </label>
      <ul className="gift-people">
        {people.map((p) => (
          <li key={p.userId}>
            <label className="gift-person">
              <input
                type="checkbox"
                checked={chosen.includes(p.userId)}
                disabled={!chosen.includes(p.userId) && chosen.length >= MAX_GIFT_RECIPIENTS}
                onChange={() => toggle(p.userId)}
              />
              <Avatar url={p.avatarUrl} glyphSize={16} />
              <span className="gift-person-name">{p.name}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="report-actions">
        <span />
        <Button onClick={onNext} disabled={chosen.length === 0}>
          {t('gift.picker.next')}
        </Button>
      </div>
    </>
  );
}

/**
 * The second look at a big gift, asked for by the server: the gift, who it is for, and what it costs in Zêr and in
 * money, said large, with a send that is held rather than pressed and a plain "Go back" that changes nothing.
 */
export function BigGiftConfirm({
  item,
  count,
  names,
  details,
  busy,
  error,
  onConfirm,
  onBack,
}: {
  item: GiftCatalogItem;
  /** how many of it each recipient is given */
  count: number;
  names: string[];
  details: GiftConfirmDetails;
  busy: boolean;
  error: ApiError | string | null;
  onConfirm: () => void;
  onBack: () => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="gift-big-confirm" aria-labelledby="gift-big-confirm-title">
      <GiftItemArt assetUrl={item.assetUrl} category={item.category} size={120} className="gift-big-confirm-art" loop />
      <h3 className="gift-big-confirm-title" id="gift-big-confirm-title" ref={heading} tabIndex={-1}>
        {t('gift.confirm.title')}
      </h3>
      <p className="gift-big-confirm-what">
        <GiftName name={item.name} count={count} /> · {t('gift.confirm.for', { names: names.join(', ') })}
      </p>
      <p className="gift-big-confirm-amount">
        <span className="gift-big-confirm-money">
          <ZerValue zer={details.total} />
        </span>
        <span className="gift-big-confirm-zer">
          <CoinIcon size={14} /> {t('gift.confirm.zer', { zer: numberText(details.total, locale) })}
        </span>
      </p>
      <p className="muted gift-big-confirm-note">{t('gift.confirm.note')}</p>
      <div className="gift-big-confirm-actions">
        <Button variant="secondary" onClick={onBack} disabled={busy}>
          {t('gift.confirm.back')}
        </Button>
        {/* Held, not pressed: a gift this big cannot go by a slip. */}
        <HoldButton busy={busy} onConfirm={onConfirm}>
          <GiftIcon size={16} /> {t('press.holdToSend')}
        </HoldButton>
      </div>
      <SendError error={error} className="gift-confirm-note" />
    </section>
  );
}
