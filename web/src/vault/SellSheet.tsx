import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  numberText,
  plusGiftSvg,
  vaultCoinAt,
  vaultCoinsPlay,
  vaultCountAt,
  vaultQuote,
  vaultSellMax,
  type VaultAllowance,
  type VaultItem,
  type VaultSellRequest,
  type VaultSellResult,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { requestId } from '../lib/api';
import { playsMotion } from '../lib/motion';
import { useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { Sheet } from '../components/Sheet';
import { Button } from '../components/Button';
import { CoinIcon, MinusIcon, PlusIcon } from '../components/icons';
import { ItemGlyph } from '../shop/ItemGlyph';
import { ItemPicture } from '../shop/ItemPicture';
import { useSvgId } from '../gifts/useSvgId';
import { counted, refusalWords } from './words';
import { useTimeOf } from './useTimeOf';

/** The refusals after which the numbers are read again and the count chosen again. */
const RECOUNT = new Set(['VAULT_NOT_READY', 'VAULT_OVER_ALLOWANCE']);

type Step = 'count' | 'confirm' | 'sold';

/** A gift's picture as the vault shows it: Hevalo+ in its gold, a shop item by its picture or its kind's glyph. */
export function VaultGiftArt({ item, size }: { item: Pick<VaultItem, 'plus' | 'assetUrl' | 'category'>; size: number }): React.JSX.Element {
  const id = useSvgId('vga');
  const plus = useMemo(() => (item.plus ? { __html: plusGiftSvg({ term: item.plus, size, idPrefix: id, title: '' }) } : null), [item.plus, size, id]);
  if (plus) return <span className="vault-art" dangerouslySetInnerHTML={plus} />;
  return <span className="vault-art">{item.assetUrl ? <ItemPicture src={item.assetUrl} /> : <ItemGlyph category={item.category} size={Math.round(size / 2)} />}</span>;
}

/**
 * Selling one kind of gift back to Hevalo, in three steps in one sheet: how many (never more than can go now or the
 * month's allowance covers) with the Zêr it brings; a confirm that says exactly what goes and what comes; then the coins
 * flying into the balance as it counts up. A refusal is said plainly; one the numbers have moved under is read again
 * and the count chosen again. One request key per confirmed sale, kept for a retry, so a sale is paid once.
 */
export function SellSheet({
  item,
  allowance,
  balance,
  onSold,
  onStale,
  onClose,
}: {
  /** null once the gift is gone from the vault (sold elsewhere), while the sheet still says so */
  item: VaultItem | null;
  allowance: VaultAllowance;
  balance: number | null;
  onSold: (result: VaultSellResult) => void;
  /** the numbers moved under the sale: read the vault again */
  onStale: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client } = useAuth();
  const [step, setStep] = useState<Step>('count');
  const [units, setUnits] = useState(1);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<MessageKey | null>(null);
  const [sold, setSold] = useState<{ result: VaultSellResult; from: number; name: string; item: VaultItem } | null>(null);
  const key = useRef<string | null>(null);
  const n = (v: number): string => numberText(v, locale);

  const now = useTimeOf(item);
  const max = item ? vaultSellMax(item.lots, allowance, now) : 0;
  const count = Math.max(1, Math.min(units, max || 1));
  const zer = item ? (vaultQuote(item.lots, count, now) ?? 0) : 0;
  const capped = item ? max < item.sellableNow : false;

  // the numbers changed under the choice (a refusal read them again): the count stays within them
  useEffect(() => {
    if (max > 0 && units > max) setUnits(max);
  }, [max, units]);

  const sell = async (): Promise<void> => {
    if (!item || busy) return;
    key.current ??= requestId();
    setBusy(true);
    setSaid(null);
    const body: VaultSellRequest = { sku: item.sku, units: count, idempotencyKey: key.current };
    const res = await client.post<VaultSellResult>('/me/vault/sell', body);
    setBusy(false);
    if (res.ok) {
      key.current = null;
      setSold({ result: res.data, from: balance ?? res.data.balance.zer - res.data.zer, name: item.name, item });
      setStep('sold');
      onSold(res.data);
      return;
    }
    const code = res.error.code;
    setSaid(refusalWords(code));
    // a refusal is final for this key; only a sale that never arrived keeps it for the retry
    if (res.error.kind !== 'network') key.current = null;
    if (code && RECOUNT.has(code)) {
      onStale();
      setStep('count');
    } else if (code === 'VAULT_NOT_HELD') onStale();
  };

  const title = sold ? t('vault.sold.zer', { zer: n(sold.result.zer) }) : item ? t('vault.sell.title', { name: item.name }) : t('vault.name');
  return (
    <Sheet open onClose={onClose} label={title} className="vault-sheet">
      {step === 'sold' && sold ? (
        <Sold sold={sold} onDone={onClose} />
      ) : !item ? (
        <div className="vault-sell">
          <p className="vault-said" role="alert">
            {t(said ?? 'vault.error.notHeld')}
          </p>
          <Button variant="secondary" block onClick={onClose}>
            {t('common.close')}
          </Button>
        </div>
      ) : step === 'confirm' ? (
        <div className="vault-sell">
          <VaultGiftArt item={item} size={88} />
          <h2 className="vault-sell-title">{t('vault.confirm.title', { count: n(count), name: item.name, zer: n(zer) })}</h2>
          <p className="vault-sell-note">
            {counted(t, 'leave', count, n(count))} {t('vault.confirm.final')}
          </p>
          {said && (
            <p className="vault-said" role="alert">
              {t(said)}
            </p>
          )}
          <div className="vault-sell-actions">
            <Button block onClick={() => void sell()} disabled={busy} aria-busy={busy}>
              <CoinIcon size={20} />
              {t('vault.confirm.sell', { zer: n(zer) })}
            </Button>
            <Button
              variant="ghost"
              block
              disabled={busy}
              onClick={() => {
                key.current = null;
                setSaid(null);
                setStep('count');
              }}
            >
              {counted(t, 'keep', count, n(count))}
            </Button>
          </div>
        </div>
      ) : (
        <div className="vault-sell">
          <VaultGiftArt item={item} size={88} />
          <h2 className="vault-sell-title">{t('vault.sell.title', { name: item.name })}</h2>
          {said && (
            <p className="vault-said" role="alert">
              {t(said)}
            </p>
          )}
          {max > 0 ? (
            <>
              <div className="vault-stepper" role="group" aria-label={t('gift.quantity.label')}>
                <button type="button" className="vault-step" aria-label={t('gift.quantity.fewer')} disabled={count <= 1} onClick={() => setUnits(count - 1)}>
                  <MinusIcon size={20} />
                </button>
                <output className="vault-step-count" aria-live="polite">
                  {n(count)}
                </output>
                <button type="button" className="vault-step" aria-label={t('gift.quantity.more')} disabled={count >= max} onClick={() => setUnits(count + 1)}>
                  <PlusIcon size={20} />
                </button>
              </div>
              <p className="vault-sell-note">{capped ? counted(t, 'allowance', max, n(max)) : counted(t, 'most', max, n(max))}</p>
              <p className="vault-sell-get">
                <CoinIcon size={22} />
                <b>{t('vault.sell.get', { zer: n(zer) })}</b>
              </p>
              <Button
                block
                onClick={() => {
                  setSaid(null);
                  setStep('confirm');
                }}
              >
                {t('vault.sell.review')}
              </Button>
            </>
          ) : (
            <Button variant="secondary" block onClick={onClose}>
              {t('common.close')}
            </Button>
          )}
        </div>
      )}
    </Sheet>
  );
}

/**
 * The sale gone through: coins leave the gift one after another and arc into the balance, which counts up as they land;
 * then what was sold and what came. Under Reduce Motion the balance simply stands at its new sum.
 */
function Sold({ sold, onDone }: { sold: { result: VaultSellResult; from: number; name: string; item: VaultItem }; onDone: () => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { result, from } = sold;
  const to = result.balance.zer;
  const play = useMemo(() => vaultCoinsPlay(result.zer), [result.zer]);
  const [moving] = useState(playsMotion);
  const [shown, setShown] = useState(moving ? from : to);
  const stage = useRef<HTMLDivElement>(null);
  const source = useRef<HTMLSpanElement>(null);
  const purse = useRef<HTMLSpanElement>(null);
  const coins = useRef<(HTMLSpanElement | null)[]>([]);
  const foot = useRef<HTMLDivElement>(null);
  const n = (v: number): string => numberText(v, locale);

  useLayoutEffect(() => {
    if (!moving) return;
    const box = stage.current?.getBoundingClientRect();
    const a = source.current?.getBoundingClientRect();
    const b = purse.current?.getBoundingClientRect();
    const runs: Animation[] = [];
    if (box && a && b && box.width > 0) {
      const start: [number, number] = [a.left + a.width / 2 - box.left, a.top + a.height / 2 - box.top];
      const end: [number, number] = [b.left + 14 - box.left, b.top + b.height / 2 - box.top];
      play.coins.forEach((coin, i) => {
        const el = coins.current[i];
        if (!el || typeof el.animate !== 'function') return;
        const frames: Keyframe[] = [];
        for (let k = 0; k <= 12; k++) {
          const [x, y] = vaultCoinAt(start, end, coin.lift, k / 12);
          frames.push({ offset: k / 12, transform: `translate(${Math.round(x)}px, ${Math.round(y)}px) rotate(${Math.round((coin.spin * k) / 12)}deg) scale(${k === 12 ? 0.6 : 1})`, opacity: k === 0 ? 0 : k === 12 ? 0 : 1 });
        }
        runs.push(el.animate(frames, { duration: coin.ms, delay: coin.delayMs, fill: 'both', easing: 'linear' }));
      });
    }
    const began = performance.now();
    let frame = 0;
    const tick = (): void => {
      const ms = performance.now() - began;
      setShown(vaultCountAt(play, from, to, ms));
      if (ms < play.countToMs) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      runs.forEach((r) => r.cancel());
    };
  }, [moving, play, from, to]);

  // the sheet's focus moves to Done, so a keyboard or a screen reader goes on from what happened
  useEffect(() => foot.current?.querySelector('button')?.focus(), []);

  return (
    <div className="vault-sold">
      <h2 className="vault-sold-zer">{t('vault.sold.zer', { zer: n(result.zer) })}</h2>
      <p className="vault-sold-line">{t('vault.sold.line', { count: n(result.units), name: sold.name })}</p>
      <div ref={stage} className="vault-sold-stage">
        <span ref={source} className="vault-sold-gift">
          <VaultGiftArt item={sold.item} size={72} />
        </span>
        <span ref={purse} className="vault-sold-purse">
          <CoinIcon size={24} />
          <span className="vault-sold-purse-text">
            <span className="vault-sold-purse-label">{t('vault.sold.balance')}</span>
            <b aria-hidden="true">{n(shown)}</b>
          </span>
        </span>
        {moving &&
          play.coins.map((_, i) => (
            <span key={i} ref={(el) => void (coins.current[i] = el)} className="vault-coin" aria-hidden="true">
              <CoinIcon size={22} />
            </span>
          ))}
      </div>
      <p className="sr-only" role="status">
        {`${t('vault.sold.balance')}: ${n(to)} Zêr`}
      </p>
      <div ref={foot}>
        <Button block onClick={onDone}>
          {t('common.done')}
        </Button>
      </div>
    </div>
  );
}
