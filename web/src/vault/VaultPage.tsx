import { Fragment, useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  VAULT_HOLD_DAYS,
  VAULT_MONTHLY_ZER,
  VAULT_SELL_RATE,
  vaultAllowanceShare,
  vaultSellMax,
  type VaultAllowance,
  type VaultItem,
  type VaultSale,
  type VaultSalesPage,
  type VaultSellResult,
  type VaultView,
  dateTag,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import { useLocale, useT } from '../i18n/I18nProvider';
import { Button } from '../components/Button';
import { PlusButton } from '../components/PlusButton';
import { ErrorState } from '../components/states';
import { Skeleton } from '../components/Skeleton';
import { CalendarIcon, CoinIcon, CoinsIcon, GiftIcon } from '../components/icons';
import { VaultDoor } from './VaultDoor';
import { SellSheet, VaultGiftArt } from './SellSheet';
import { KEEP_WORDS, counted, nameLang, percent, resetDay, shortDay, useVaultEntry } from './words';
import { useTimeOf } from './useTimeOf';
import './vault.css';

/**
 * Xezîne, the gift vault (shared vault.ts, api/src/vault): where a Hevalo+ member sells gifts they were given back to
 * Hevalo for Zêr. Its door opens as it is entered; the month's allowance stands as a meter under it; the gifts follow
 * rarest first, each with how many are held, can go now and when more can, and what one brings, and those that can never
 * go say why in a line; the sales are below. An adult who could join finds the door on its gold padlock and what it would
 * let them do; an account held from moving value is told so in a neutral line; anyone the vault is never for is sent
 * away without a word of selling.
 */
export function VaultPage(): React.JSX.Element {
  const entry = useVaultEntry();
  const { client } = useAuth();
  const t = useT();
  const [view, setView] = useState<VaultView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [balance, setBalance] = useState<number | null>(null);
  const [sales, setSales] = useState<VaultSalesPage | null>(null);

  const load = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    if (!entry) return;
    let live = true;
    setFailed(null);
    void client.get<VaultView>('/me/vault').then((res) => {
      if (!live) return;
      if (res.ok && Array.isArray(res.data?.items)) setView(res.data);
      else setFailed(res.ok ? t('net.loadFailedBody') : describeError(res.error, t));
    });
    void client.get<{ balances: { zer: number } }>('/me/wallet').then((res) => {
      if (live && res.ok && typeof res.data?.balances?.zer === 'number') setBalance(res.data.balances.zer);
    });
    return () => {
      live = false;
    };
  }, [client, entry, attempt, t]);

  const open = view?.open === true;
  useEffect(() => {
    if (!open) return;
    let live = true;
    void client.get<VaultSalesPage>('/me/vault/sales').then((res) => {
      if (live && res.ok && Array.isArray(res.data?.sales)) setSales(res.data);
    });
    return () => {
      live = false;
    };
  }, [client, open, attempt]);

  // Nobody the vault is never for is shown it, or anything about selling: the app says the same as the server.
  if (!entry || view?.closed === 'not_allowed') return <Navigate to="/app/profile" replace />;

  return (
    <main className="container vault">
      {failed && !view ? (
        <ErrorState message={failed} onRetry={load} />
      ) : !view ? (
        <VaultSkeleton />
      ) : view.closed === 'members_only' ? (
        <Locked />
      ) : view.closed === 'paused' ? (
        <Paused />
      ) : (
        <Open
          view={view}
          balance={balance}
          sales={sales}
          onSales={setSales}
          onSold={(result) => {
            setBalance(result.balance.zer);
            load();
          }}
          onStale={load}
        />
      )}
    </main>
  );
}

/** The vault's head: the door, its name with what it is, and beside them what is to be said first. */
function Head({ state, play, children, aside }: { state: 'locked' | 'open'; play?: boolean; children?: React.ReactNode; aside?: React.ReactNode }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  return (
    <header className={`vault-head is-${state}`}>
      <VaultDoor state={state} size={152} play={play} fluid className="vault-head-door" />
      <div className="vault-head-text">
        <h1 className="vault-name">
          <span lang={nameLang(locale)}>{t('vault.name')}</span>
        </h1>
        <p className="vault-meaning">{t('vault.meaning')}</p>
        {children}
      </div>
      {aside}
    </header>
  );
}

/** A member's vault: the meter, the gifts that can go and those that stay, the sales, and the sheet a sale is made in. */
function Open({
  view,
  balance,
  sales,
  onSales,
  onSold,
  onStale,
}: {
  view: VaultView;
  balance: number | null;
  sales: VaultSalesPage | null;
  onSales: (page: VaultSalesPage) => void;
  onSold: (result: VaultSellResult) => void;
  onStale: () => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const [selling, setSelling] = useState<string | null>(null);
  const allowance = view.allowance ?? { cap: VAULT_MONTHLY_ZER, paid: 0, left: VAULT_MONTHLY_ZER, resetsAt: new Date().toISOString() };
  const now = useTimeOf(view);
  const sellable = view.items.filter((i) => i.sellable);
  const kept = view.items.filter((i) => !i.sellable);
  const chosen = selling ? (view.items.find((i) => i.sku === selling && i.sellable) ?? null) : null;
  const n = (v: number): string => v.toLocaleString(locale);

  return (
    <>
      <Head
        state="open"
        play
        aside={
          <p className="vault-purse">
            <CoinIcon size={22} />
            <span className="sr-only">{t('vault.sold.balance')}: </span>
            <b>{balance === null ? '–' : n(balance)}</b>
            <span>Zêr</span>
          </p>
        }
      >
        <p className="vault-lead">{t('vault.lead', { percent: percent(view.rate, locale), days: n(view.holdDays) })}</p>
      </Head>

      <div className="vault-body">
        <div className="vault-meter-slot">
          <Meter allowance={allowance} />
        </div>
        <div className="vault-main">
          <section className="vault-section" aria-labelledby="vault-gifts">
            <h2 id="vault-gifts" className="vault-heading">
              {t('vault.gifts')}
            </h2>
            {sellable.length === 0 ? (
              <p className="vault-quiet">
                <GiftIcon size={18} />
                {t('vault.empty')}
              </p>
            ) : (
              <ul className="vault-list">
                {sellable.map((item) => (
                  <GiftRow key={item.sku} item={item} allowance={allowance} now={now} onSell={() => setSelling(item.sku)} />
                ))}
              </ul>
            )}
          </section>
          {kept.length > 0 && (
            <section className="vault-section" aria-labelledby="vault-keep">
              <h2 id="vault-keep" className="vault-heading">
                {t('vault.keep')}
              </h2>
              <ul className="vault-list is-kept">
                {kept.map((item) => (
                  <li key={item.sku} className="vault-row is-kept">
                    <VaultGiftArt item={item} size={48} />
                    <span className="vault-row-text">
                      <b dir="auto">{item.plus ? t(item.plus === 'year' ? 'giftWall.plus.year' : 'giftWall.plus.month') : item.name}</b>
                      <span className="vault-row-facts">{item.keep ? t(KEEP_WORDS[item.keep]) : null}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="vault-history-slot">
          <History sales={sales} onSales={onSales} />
        </div>
      </div>

      {selling && (
        <SellSheet
          item={chosen}
          allowance={allowance}
          balance={balance}
          onSold={onSold}
          onStale={onStale}
          onClose={() => setSelling(null)}
        />
      )}
    </>
  );
}

/** The month's allowance as a meter: what is left of it in gold, and the day it starts again. */
function Meter({ allowance }: { allowance: VaultAllowance }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const n = (v: number): string => v.toLocaleString(locale);
  const left = t('vault.allowance.left', { left: n(allowance.left), cap: n(allowance.cap) });
  const resets = t('vault.allowance.resets', { date: resetDay(allowance.resetsAt, locale) });
  const full = allowance.left === 0;
  return (
    <section className={`vault-meter${full ? ' is-full' : ''}`} aria-labelledby="vault-meter-left">
      <p id="vault-meter-left" className="vault-meter-left">
        <CoinIcon size={22} />
        <b>{left}</b>
      </p>
      <div
        className="vault-meter-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={allowance.cap}
        aria-valuenow={allowance.left}
        aria-valuetext={`${left}. ${resets}`}
        aria-labelledby="vault-meter-left"
      >
        <span className="vault-meter-fill" style={{ inlineSize: `${(1 - vaultAllowanceShare(allowance)) * 100}%` }} />
      </div>
      {full && <p className="vault-meter-full">{t('vault.allowance.full')}</p>}
      <p className="vault-meter-reset">
        <CalendarIcon size={16} />
        {resets}
      </p>
    </section>
  );
}

/** One kind of gift that can be sold: held, sellable now and when more can be, Zêr a unit, and Sell while any can go. */
function GiftRow({ item, allowance, now, onSell }: { item: VaultItem; allowance: VaultAllowance; now: Date; onSell: () => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const n = (v: number): string => v.toLocaleString(locale);
  const max = vaultSellMax(item.lots, allowance, now);
  const facts = [counted(t, 'have', item.units, n(item.units))];
  if (item.sellableNow > 0) facts.push(counted(t, 'now', item.sellableNow, n(item.sellableNow)));
  if (item.nextSellableAt) facts.push(t(item.sellableNow > 0 ? 'vault.item.next' : 'vault.item.from', { date: shortDay(item.nextSellableAt, locale) }));
  if (item.onHold > 0) facts.push(counted(t, 'onHold', item.onHold, n(item.onHold)));
  return (
    <li className={`vault-row${max > 0 ? '' : ' is-waiting'}`} data-tier={item.tier}>
      <VaultGiftArt item={item} size={56} />
      <span className="vault-row-text">
        <b dir="auto">{item.name}</b>
        {/* each fact kept whole, so a date never breaks from its month; a line breaks only between them */}
        <span className="vault-row-facts">
          {facts.map((fact, i) => (
            <Fragment key={fact}>
              {i > 0 && ' · '}
              <span className="vault-fact">{fact}</span>
            </Fragment>
          ))}
        </span>
      </span>
      <span className="vault-row-side">
        {item.zerEach != null && (
          <span className="vault-row-zer">
            <CoinIcon size={16} />
            {t('vault.item.each', { zer: n(item.zerEach) })}
          </span>
        )}
        {max > 0 && (
          <Button size="sm" onClick={onSell} aria-label={t('vault.sell.title', { name: item.name })}>
            {t('vault.item.sell')}
          </Button>
        )}
      </span>
    </li>
  );
}

/** The sales, newest first, a page at a time. */
function History({ sales, onSales }: { sales: VaultSalesPage | null; onSales: (page: VaultSalesPage) => void }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { client } = useAuth();
  const [busy, setBusy] = useState(false);
  const n = (v: number): string => v.toLocaleString(locale);
  const more = async (): Promise<void> => {
    if (!sales?.next || busy) return;
    setBusy(true);
    const res = await client.get<VaultSalesPage>(`/me/vault/sales?before=${encodeURIComponent(sales.next)}`);
    setBusy(false);
    if (res.ok && Array.isArray(res.data?.sales)) onSales({ sales: [...sales.sales, ...res.data.sales], next: res.data.next });
  };
  return (
    <section className="vault-section vault-history" aria-labelledby="vault-history">
      <h2 id="vault-history" className="vault-heading">
        {t('vault.history')}
      </h2>
      {!sales ? (
        <Skeleton line w="60%" />
      ) : sales.sales.length === 0 ? (
        <p className="vault-quiet">{t('vault.history.empty')}</p>
      ) : (
        <>
          <ul className="vault-sales">
            {sales.sales.map((s: VaultSale) => (
              <li key={s.id} className="vault-sale">
                <span className="vault-sale-what" dir="auto">
                  {t('vault.history.row', { count: n(s.units), name: s.name })}
                </span>
                <span className="vault-sale-when">{new Date(s.at).toLocaleDateString(dateTag(locale), { dateStyle: 'medium' })}</span>
                <b className="vault-sale-zer">{t('vault.sold.zer', { zer: n(s.zer) })}</b>
              </li>
            ))}
          </ul>
          {sales.next && (
            <Button variant="ghost" size="sm" onClick={() => void more()} disabled={busy}>
              {t('common.showMore')}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

/** For an adult who could join: the door on its gold padlock, what the vault would let them do, and the way to Hevalo+. */
function Locked(): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const locale = useLocale();
  const n = (v: number): string => v.toLocaleString(locale);
  const points: { icon: React.JSX.Element; text: string }[] = [
    { icon: <CoinIcon size={22} />, text: t('vault.locked.cap', { cap: n(VAULT_MONTHLY_ZER) }) },
    { icon: <CoinsIcon size={22} />, text: t('vault.locked.rate', { percent: percent(VAULT_SELL_RATE, locale) }) },
    { icon: <CalendarIcon size={22} />, text: t('vault.locked.hold', { days: n(VAULT_HOLD_DAYS) }) },
  ];
  return (
    <div className="vault-locked">
      <Head state="locked">
        <p className="vault-lead">{t('vault.locked.body')}</p>
      </Head>
      <section className="vault-card vault-offer" aria-labelledby="vault-offer">
        <h2 id="vault-offer" className="vault-offer-title">
          {t('vault.locked.title', { name: t('vault.name') })}
        </h2>
        <ul className="vault-points">
          {points.map((p) => (
            <li key={p.text}>
              <span className="vault-point-icon">{p.icon}</span>
              {p.text}
            </li>
          ))}
        </ul>
        <PlusButton label={t('vault.locked.cta')} onJoin={() => navigate('/app/plus?from=vault')} />
        <p className="vault-quiet">{t('vault.locked.keep')}</p>
      </section>
    </div>
  );
}

/** An account held from moving value: the door, and one neutral line. */
function Paused(): React.JSX.Element {
  const t = useT();
  return (
    <Head state="locked">
      <p className="vault-lead" role="status">
        {t('vault.paused')}
      </p>
    </Head>
  );
}

/** The vault's shape in grey while it is read. */
function VaultSkeleton(): React.JSX.Element {
  return (
    <div aria-busy="true">
      <header className="vault-head">
        <Skeleton size={152} radius="var(--r-xl)" className="vault-head-door" />
        <div className="vault-head-text">
          <Skeleton line w="40%" />
          <Skeleton line w="80%" />
        </div>
      </header>
      <Skeleton h={96} radius="var(--r-lg)" className="vault-skeleton" />
      <Skeleton h={72} radius="var(--r-lg)" className="vault-skeleton" />
      <Skeleton h={72} radius="var(--r-lg)" className="vault-skeleton" />
    </div>
  );
}
