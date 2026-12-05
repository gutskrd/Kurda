import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  MEMBERS_BOX_FREE_GIFTS,
  MEMBERS_BOX_ZER,
  PLUS_PLANS,
  POPULAR_PLAN,
  formatEuros,
  planAtMonthlyCents,
  planMonthlyCents,
  plusHeroFigure,
  plusHeroSky,
  plusHeroSparkles,
  type PlusGiftReceived,
  type PlusMembershipView,
  type PlusPlan,
  type PlusPlanId,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { isKnownAdult } from '../gifts/nudges';
import { useLocale, useT } from '../i18n/I18nProvider';
import { useDarkPage } from '../theme/useDarkPage';
import { CloseButton } from '../components/CloseButton';
import { PlusButton } from '../components/PlusButton';
import { CheckIcon, GameIcon, GiftIcon, IceIcon, MembersIcon, PaletteIcon, SparkleIcon, UsersIcon } from '../components/icons';
import { GiftItemArt, plusGiftArtUrl } from '../gifts/GiftArt';
import type { MessageKey } from '../i18n/en';
import './plus.css';

const MONTHLY = PLUS_PLANS.find((p) => p.id === 'monthly')!;
const FAMILY = PLUS_PLANS.find((p) => p.id === 'family')!;
/** The plans for one person, listed together; the family plan stands on its own beneath them. */
const OWN_PLANS = PLUS_PLANS.filter((p) => p.people === 1);
const PLAN_NAME: Record<PlusPlanId, MessageKey> = { monthly: 'plus.plan.monthly', yearly: 'plus.plan.yearly', halfyear: 'plus.plan.halfyear', family: 'plus.plan.family' };
const BILLED: Record<PlusPlan['months'], MessageKey> = { 1: 'plus.price.month', 6: 'plus.price.halfyear', 12: 'plus.price.year' };

/**
 * The Hevalo+ page, laid out as the phone's: the deer under a warm sky, the plans in one list with the year chosen
 * first, the gold button with the renewal terms, then what members get and the legal links. The website sells
 * nothing, so the button says where Hevalo+ is bought. Hevalo+ someone gave them shows first: from whom, and until
 * when it runs or when it starts. Nobody signed in who is not known to be an adult sees it.
 */
export function PlusPage(): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  const { user, client } = useAuth();
  const dark = useDarkPage();
  const [gifted, setGifted] = useState<PlusGiftReceived[]>([]);
  const signedIn = Boolean(user);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void client.get<PlusMembershipView>('/me/plus').then((res) => {
      if (live && res.ok) setGifted(res.data.gifts?.gifts ?? []);
    });
    return () => {
      live = false;
    };
  }, [client, signedIn]);
  const [chosen, setChosen] = useState<PlusPlanId>(POPULAR_PLAN);
  const [told, setTold] = useState(false);
  const art = useMemo(
    () => ({
      sky: { __html: plusHeroSky({ dark, idPrefix: 'plus-page-sky' }) },
      figure: { __html: plusHeroFigure({ idPrefix: 'plus-page-deer' }) },
      sparkles: { __html: plusHeroSparkles({ dark }) },
    }),
    [dark],
  );
  // a signed-in account that is not known to be an adult is never shown Hevalo+, as in the phone app
  if (user && (user.kind === 'child' || !isKnownAdult(user))) return <Navigate to="/app/learn" replace />;

  const price = (cents: number): string => formatEuros(cents, locale);
  const perks: { icon: React.JSX.Element; text: string }[] = [
    { icon: <GiftIcon size={22} />, text: t('plus.perk.box', { zer: MEMBERS_BOX_ZER.toLocaleString(locale), gifts: MEMBERS_BOX_FREE_GIFTS.toLocaleString(locale) }) },
    { icon: <SparkleIcon size={22} weight="regular" />, text: t('plus.perk.earn') },
    { icon: <IceIcon size={22} />, text: t('plus.perk.streak') },
    { icon: <PaletteIcon size={22} />, text: t('plus.perk.looks') },
    { icon: <GameIcon size={22} />, text: t('plus.perk.games') },
    { icon: <UsersIcon size={22} />, text: t('plus.perk.family', { count: FAMILY.people }) },
  ];

  return (
    <main className="plus-page">
      <div className="plus-hero" aria-hidden="true">
        <span className="plus-hero-layer" dangerouslySetInnerHTML={art.sky} />
        <span className="plus-hero-layer plus-hero-figure" dangerouslySetInnerHTML={art.figure} />
        <span className="plus-hero-layer plus-hero-sparkles" dangerouslySetInnerHTML={art.sparkles} />
      </div>
      <CloseButton className="plus-close" label={t('common.close')} onClick={() => navigate(-1)} />
      <div className="plus-body">
        <header className="plus-head">
          <h1 className="plus-wordmark">
            <MembersIcon size={28} />
            {t('profile.premium')}
          </h1>
          <p className="plus-promise">{t('plus.choosePlan')}</p>
        </header>
        {gifted.length > 0 && <GiftedTime gifts={gifted} />}
        <div className="plus-plans" role="radiogroup" aria-label={t('plus.choosePlan')}>
          <div className="plus-plan-list">
            {OWN_PLANS.map((plan) => (
              <PlanRow key={plan.id} plan={plan} chosen={plan.id === chosen} onChoose={() => setChosen(plan.id)} price={price} t={t} />
            ))}
          </div>
          <div className="plus-plan-list">
            <PlanRow plan={FAMILY} chosen={chosen === FAMILY.id} onChoose={() => setChosen(FAMILY.id)} price={price} t={t} />
          </div>
        </div>
        <PlusButton label={t('plus.cta')} onJoin={() => setTold(true)} />
        {told ? (
          <p className="plus-told" role="status">
            {t('plus.webNote')}
          </p>
        ) : null}
        <p className="plus-fine">{t('plus.renews')}</p>
        <div className="plus-perks">
          <p className="plus-perks-lead">{t('plus.promise')}</p>
          <ul className="plus-perk-list">
            {perks.map((perk) => (
              <li key={perk.text} className="plus-perk">
                <span className="plus-perk-icon">{perk.icon}</span>
                <span>{perk.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="plus-links">
          <button type="button" className="plus-link" onClick={() => setTold(true)}>
            {t('plus.restore')}
          </button>
          <span aria-hidden="true">·</span>
          <Link className="plus-link" to="/terms">
            {t('footer.terms')}
          </Link>
          <span aria-hidden="true">·</span>
          <Link className="plus-link" to="/privacy">
            {t('footer.privacy')}
          </Link>
        </p>
      </div>
    </main>
  );
}

/**
 * Hevalo+ given to them that is still to come, oldest first: "1 month from @azad", and running until a date, starting on
 * one after what covers them now, or kept until their own subscription stops.
 */
function GiftedTime({ gifts }: { gifts: readonly PlusGiftReceived[] }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const day = (iso: string | null): string => (iso ? new Date(iso).toLocaleDateString(locale, { dateStyle: 'medium' }) : '');
  return (
    <section className="plus-gifted" aria-labelledby="plus-gifted-title">
      <h2 id="plus-gifted-title" className="plus-gifted-title">
        {t('plus.gifted.title')}
      </h2>
      <ul className="plus-gifted-list">
        {gifts.map((g, i) => {
          const from = g.from ? `@${g.from.username}` : t('gift.someone');
          const when =
            g.state === 'running'
              ? t('plus.gifted.running', { date: day(g.endsAt) })
              : g.state === 'waiting'
                ? t('plus.gifted.waiting', { date: day(g.startsAt) })
                : t('plus.gifted.banked');
          return (
            <li key={g.giftId ?? `${g.givenAt}-${i}`} className="plus-gifted-item">
              <GiftItemArt assetUrl={plusGiftArtUrl(g.gift)} category="plus_gift" size={48} plus={g.gift} className="plus-gifted-art" />
              <span className="plus-gifted-text">
                <b dir="auto">{t(g.gift === 'year' ? 'plus.gifted.year' : 'plus.gifted.month', { name: from })}</b>
                <span>{when}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * One plan in the list: its name, then for a longer plan the price it bills (the year's beside the twelve months it
 * would cost at the monthly price, struck through), and what it comes to a month at the end. Chosen, it lifts out of
 * the list onto paper with a gold edge and a gold tick; the year wears a Popular tab or pill. Screen readers hear the
 * billed price first and the struck one named for what it is.
 */
function PlanRow({
  plan,
  chosen,
  onChoose,
  price,
  t,
}: {
  plan: PlusPlan;
  chosen: boolean;
  onChoose: () => void;
  price: (cents: number) => string;
  t: ReturnType<typeof useT>;
}): React.JSX.Element {
  const popular = plan.id === POPULAR_PLAN;
  const atMonthly = planAtMonthlyCents(plan, MONTHLY);
  const struck = popular && atMonthly > plan.priceCents ? price(atMonthly) : null;
  const billed = price(plan.priceCents);
  const perMonth = price(planMonthlyCents(plan));
  const label = [
    t(PLAN_NAME[plan.id]),
    t(BILLED[plan.months], { price: billed }),
    plan.months > 1 ? t('plus.price.month', { price: perMonth }) : null,
    struck ? t('plus.monthlyPrice', { price: struck }) : null,
    plan.people > 1 ? t('plus.people', { count: plan.people }) : null,
    popular ? t('plus.popular') : null,
  ]
    .filter((part): part is string => part !== null)
    .join(', ');
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      aria-label={label}
      className={`plus-plan${chosen ? ' is-chosen' : ''}${popular && chosen ? ' has-tab' : ''}`}
      onClick={onChoose}
    >
      {popular && chosen ? <span className="plus-plan-tab">{t('plus.popular')}</span> : null}
      <span className="plus-plan-words">
        <span className="plus-plan-name">
          {t(PLAN_NAME[plan.id])}
          {popular && !chosen ? <span className="plus-plan-pill">{t('plus.popular')}</span> : null}
        </span>
        {plan.people > 1 ? <span className="plus-plan-people">{t('plus.people', { count: plan.people })}</span> : null}
        {plan.months > 1 ? (
          <span className="plus-plan-price">
            {struck ? <s>{struck}</s> : null}
            <b>{billed}</b>
          </span>
        ) : null}
      </span>
      <span className={`plus-plan-month${plan.months === 1 ? ' is-billed' : ''}`}>{t('plus.perMonth', { price: perMonth })}</span>
      {chosen ? (
        <span className="plus-plan-tick" aria-hidden="true">
          <CheckIcon size={14} />
        </span>
      ) : null}
    </button>
  );
}
