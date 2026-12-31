/** The gift sheet's footer once a gift is chosen: what goes to whom, how many, what it costs, and the send button. */
import { useEffect, useRef } from 'react';
import { numberText } from '@kurda/shared';
import type { ApiError } from '../lib/types';
import { Button } from '../components/Button';
import { CoinIcon } from '../components/icons';
import { useI18n, useT } from '../i18n/I18nProvider';
import { SendError } from '../reports/SendError';
import { ZerValue } from '../shop/ZerValue';
import { GiftItemArt, useGiftName } from './GiftArt';
import { PLUS_LENGTH, type Choice } from './picker';
import { QuantityField } from './QuantityField';

export function PickerFooter({
  picked,
  names,
  most,
  count,
  total,
  balance,
  busy,
  spendLimited,
  dayHeld,
  disabled,
  note,
  onQuantity,
  onSend,
}: {
  picked: Choice;
  /** who it goes to, joined for reading */
  names: string;
  /** the most of it one send may give each recipient */
  most: number;
  /** how many each recipient is given, null while the number typed is empty or nought */
  count: number | null;
  /** what the whole send costs in Zêr */
  total: number;
  /** the purse, once the shelf has been read */
  balance: number | null;
  busy: boolean;
  /** the spending limit holds this paid send */
  spendLimited: boolean;
  /** the day's caps hold the send, said in this line */
  dayHeld: string | null;
  disabled: boolean;
  /** what the last send said: a refusal, or why nobody could be given it */
  note: ApiError | string | null;
  onQuantity: (next: number | null) => void;
  onSend: () => void;
}): React.JSX.Element {
  const t = useT();
  const { locale } = useI18n();
  const giftName = useGiftName();
  const fmt = (n: number): string => numberText(n, locale);
  // Pressing the held send button takes the focus from an emptied count, which settles on one and frees the button
  // before the press ends; that press sends nothing. The next press or key is the person's own again.
  const justSettled = useRef(false);
  useEffect(() => {
    const clear = (): void => {
      justSettled.current = false;
    };
    document.addEventListener('pointerdown', clear, true);
    document.addEventListener('keydown', clear, true);
    return () => {
      document.removeEventListener('pointerdown', clear, true);
      document.removeEventListener('keydown', clear, true);
    };
  }, []);
  return (
    <div className="gift-confirm">
      {/* The chosen gift and who it is for, as it will go. */}
      <p className="gift-confirm-what">
        <GiftItemArt assetUrl={picked.item.assetUrl} category={picked.item.category} size={40} className="gift-confirm-art" loop plus={picked.plus} />
        <GiftFor name={picked.item.name} names={names} />
      </p>
      {/* how long, and when it starts: said for anyone, so nothing here tells whether the friend is a member */}
      {picked.plus ? (
        <p className="gift-confirm-plus">{t(picked.plus === 'year' ? 'gift.plus.footYear' : 'gift.plus.footMonth')}</p>
      ) : (
        <div className="gift-confirm-row">
          {most > 1 && (
            <QuantityField
              key={`${picked.item.sku}:${picked.fromBag}:${picked.free === true}`}
              value={count}
              most={most}
              disabled={busy}
              onChange={onQuantity}
              onSettled={() => {
                justSettled.current = true;
              }}
            />
          )}
          {/* What the send costs, and what there is to pay with after it, so nobody has to scroll back up to the purse. */}
          <p className="gift-confirm-sum">
            {picked.fromBag ? (
              <span className="gift-confirm-cost">{t('gift.bag.free')}</span>
            ) : picked.free ? (
              <span className="gift-confirm-cost">{t('gift.free.cost')}</span>
            ) : count === null ? null : (
              <>
                <span className="gift-confirm-cost">
                  <CoinIcon size={14} /> {t('gift.confirm.zer', { zer: fmt(total) })} <ZerValue zer={total} />
                </span>
                {balance !== null && (
                  <span className="gift-confirm-left">
                    {total <= balance ? t('gift.picker.after', { zer: fmt(balance - total) }) : t('gift.picker.balance', { zer: fmt(balance) })}
                  </span>
                )}
              </>
            )}
          </p>
        </div>
      )}
      {spendLimited && <p className="gift-confirm-short">{t('gift.lock.spendLimit')}</p>}
      {dayHeld && <p className="gift-confirm-short">{dayHeld}</p>}
      <Button
        block
        size="lg"
        busy={busy}
        aria-label={busy ? t('gift.sending') : undefined}
        onClick={() => {
          if (!justSettled.current) onSend();
        }}
        disabled={disabled}
      >
        {picked.plus
          ? t('gift.sendItem', { item: t(PLUS_LENGTH[picked.plus]) })
          : count === null
            ? t('gift.send')
            : t('gift.sendItem', { item: giftName(picked.item.name, count) })}
      </Button>
      {/* The result sits by the send button, not under a shelf that may be scrolled away. */}
      <SendError error={note} className="gift-confirm-note" />
    </div>
  );
}

/** "Çay for rojda": the chosen gift and who it goes to, the Kurmancî name marked as Kurmancî within the reader's words. */
function GiftFor({ name, names }: { name: string; names: string }): React.JSX.Element {
  const t = useT();
  // A stand-in finds where the name sits, wherever each language puts it and whatever the names round it hold.
  const [before, after] = t('gift.picker.confirm', { item: '\u0000', names }).split('\u0000');
  return (
    <span className="gift-confirm-for">
      {before}
      <b lang="ku">{name}</b>
      {after}
    </span>
  );
}
