import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  MEMBERS_BOX_FREE_GIFTS,
  MEMBERS_BOX_ZER,
  MEMBERS_BOX_ZER_CENTS,
  OFFLINE_MAX_UNITS,
  PLUS_PAGE_PLANS,
  PLUS_PLANS,
  QUIZ_SEATS_PLUS,
  formatEuros,
  planMonthlyCents,
  planSavingPercent,
  plusFirstPlan,
  plusFrom,
  plusPerkOrder,
  plusPitch,
  plusHeroFigure,
  plusHeroSky,
  plusHeroSparkles,
  type MembersBoxView,
  type PlusGiftReceived,
  type PlusMembershipView,
  type PlusPerk,
  type PlusPlan,
  type PlusPlanId,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { isKnownAdult } from '../gifts/nudges';
import { useLocale, useT } from '../i18n/I18nProvider';
import { useDarkPage } from '../theme/useDarkPage';
import { CloseButton } from '../components/CloseButton';
import { PlusButton } from '../components/PlusButton';
import { CheckIcon, ChevronIcon, DownloadIcon, GiftIcon, HostIcon, IceIcon, MembersIcon, PaletteIcon, SparkleIcon, UsersIcon } from '../components/icons';
import { GiftItemArt, plusGiftArtUrl } from '../gifts/GiftArt';
import type { MessageKey } from '../i18n/en';
import './plus.css';

const MONTHLY = PLUS_PLANS.find((p) => p.id === 'monthly')!;
const FAMILY = PLUS_PLANS.find((p) => p.id === 'family')!;
/** The plans for one person the page offers, the year first; the family plan stands on its own beneath them. */
const OWN_PLANS = PLUS_PAGE_PLANS.map((id) => PLUS_PLANS.find((p) => p.id === id)!).filter((p) => p.people === 1);
const PLAN_NAME: Record<PlusPlanId, MessageKey> = { monthly: 'plus.plan.monthly', yearly: 'plus.plan.yearly', halfyear: 'plus.plan.halfyear', family: 'plus.plan.family' };
const BILLED: Record<PlusPlan['months'], MessageKey> = { 1: 'plus.price.month', 6: 'plus.price.halfyear', 12: 'plus.price.year' };

/**
 * The Hevalo+ page, laid out as the phone's: the deer under a warm sky, a headline for what the learner said they learn
 * for, the plans with the family's or the year's chosen first, the gold button with the renewal terms, then the
 * reasons to join, each a result rather than a feature, and the legal links. The website sells nothing, so the button
 * says where Hevalo+ is bought. Hevalo+ someone gave them shows first: from whom, and until when it runs or when it
 * starts. A member is offered nothing to buy: they see until when they are one, and the perks the website has lead to
 * where they are used. Nobody signed in who is not known to be an adult sees it.
 */
export function PlusPage(): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  const { user, client } = useAuth();
  const dark = useDarkPage();
  const [membership, setMembership] = useState<PlusMembershipView | null>(null);
  const [box, setBox] = useState<MembersBoxView['box']>(null);
  const signedIn = Boolean(user);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void client.get<PlusMembershipView>('/me/plus').then((res) => {
      if (live && res.ok) setMembership(res.data);
    });
    return () => {
      live = false;
    };
  }, [client, signedIn]);
  const member = membership?.member === true;
  // this month's members' box, read only for a member; the website never gives it (a visit to the app does)
  useEffect(() => {
    if (!member) return;
    let live = true;
    void client.get<MembersBoxView>('/me/members-box').then((res) => {
      if (live && res.ok) setBox(res.data.box);
    });
    return () => {
      live = false;
    };
  }, [client, member]);
  const gifted = membership?.gifts?.gifts ?? [];
  const [params] = useSearchParams();
  const from = plusFrom(params.get('from'));
  const mayJoin = Boolean(user) && user?.kind !== 'child' && isKnownAdult(user);
  // the page's opening is counted by where it came from, as a daily total and only for someone who could join
  useEffect(() => {
    if (mayJoin) void client.post('/me/plus/views', { platform: 'web', ...(from ? { from } : {}) });
  }, [client, mayJoin, from]);
  const pitch = plusPitch(user?.road?.for);
  // the account can arrive after the first paint, so the first choice follows it until the learner taps a plan
  const [picked, setChosen] = useState<PlusPlanId | null>(null);
  const chosen = picked ?? plusFirstPlan(pitch);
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
  const count = (n: number): string => n.toLocaleString(locale);
  const perk: Record<PlusPerk, { icon: React.JSX.Element; text: string }> = {
    family: {
      icon: <UsersIcon size={22} />,
      text: t('plus.perk.familyEach', { count: count(FAMILY.people), price: price(Math.round(planMonthlyCents(FAMILY) / FAMILY.people)) }),
    },
    host: { icon: <HostIcon size={22} />, text: t('plus.perk.host', { count: count(QUIZ_SEATS_PLUS) }) },
    offline: { icon: <DownloadIcon size={22} />, text: t('plus.perk.offline', { count: count(OFFLINE_MAX_UNITS) }) },
    box: {
      icon: <GiftIcon size={22} />,
      text: t('plus.perk.boxValue', { gifts: count(MEMBERS_BOX_FREE_GIFTS), zer: count(MEMBERS_BOX_ZER), value: price(MEMBERS_BOX_ZER_CENTS) }),
    },
    royal: { icon: <PaletteIcon size={22} />, text: t('plus.perk.royal') },
    earn: { icon: <SparkleIcon size={22} weight="regular" />, text: t('plus.perk.earnLessons') },
    streak: { icon: <IceIcon size={22} />, text: t('plus.perk.busyWeek') },
  };
  // a member's perks lead to where the website lets them be used; the rest stay as they are said to someone deciding
  const use: Partial<Record<PlusPerk, { text: string; to: string }>> = member
    ? {
        host: { text: t('plus.use.host', { count: count(QUIZ_SEATS_PLUS) }), to: '/app/games/quiz' },
        ...(box ? { box: { text: t('plus.use.boxReady'), to: '/app/shop' } } : {}),
        royal: { text: t('plus.use.royal'), to: '/app/profile/edit' },
      }
    : {};
  if (member && !box) perk.box = { ...perk.box, text: t('plus.use.boxNext') };
  const perks = plusPerkOrder(pitch, from).map((key) => ({ key, ...perk[key], use: use[key] }));
  const until = membership?.until ? new Date(membership.until).toLocaleDateString(locale, { dateStyle: 'medium' }) : null;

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
          <p className="plus-promise">{member ? t('plus.mission') : t(pitch === 'together' ? 'plus.pitch.together' : 'plus.pitch.own')}</p>
        </header>
        {member ? (
          <section className="plus-gifted" aria-labelledby="plus-member-title" data-testid="plus-membership">
            <h2 id="plus-member-title" className="plus-gifted-title">
              {t('plus.member.title')}
            </h2>
            {until ? <p className="plus-member-line">{t('plus.member.until', { date: until })}</p> : null}
          </section>
        ) : null}
        {gifted.length > 0 && <GiftedTime gifts={gifted} />}
        {member ? null : (
          <>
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
          </>
        )}
        <div className="plus-perks" data-testid="plus-perks">
          {member ? <h2 className="plus-perks-title">{t('plus.use.title')}</h2> : <p className="plus-perks-lead">{t('plus.mission')}</p>}
          <ul className="plus-perk-list">
            {perks.map((perk) => (
              <li key={perk.key} className="plus-perk">
                {perk.use ? (
                  <Link className="plus-perk-link" to={perk.use.to}>
                    <span className="plus-perk-icon">{perk.icon}</span>
                    <span className="plus-perk-text">{perk.use.text}</span>
                    <ChevronIcon size={16} className="plus-perk-go flip-rtl" />
                  </Link>
                ) : (
                  <>
                    <span className="plus-perk-icon">{perk.icon}</span>
                    <span>{perk.text}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
        <p className="plus-links">
          {member ? null : (
            <>
              <button type="button" className="plus-link" onClick={() => setTold(true)}>
                {t('plus.restore')}
              </button>
              <span aria-hidden="true">·</span>
            </>
          )}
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
 * One plan in the list: its name, then for a longer plan the price it bills with its period, the strongest price on
 * it as the stores ask, and what it comes to a month, quieter, at the end. No price is struck through, since a crossed-out
 * price reads as one once charged. Chosen, it lifts out of the list onto paper with a gold edge and a gold tick; a plan
 * that saves wears its saving as a tab or pill.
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
  const locale = useLocale();
  // a saving the page can work out, never a claim about what most people choose
  const saving = plan.people === 1 ? planSavingPercent(plan, MONTHLY) : 0;
  const save = saving > 0 ? t('plus.save', { percent: saving.toLocaleString(locale) }) : null;
  const billed = price(plan.priceCents);
  const perMonth = price(planMonthlyCents(plan));
  const label = [
    t(PLAN_NAME[plan.id]),
    t(BILLED[plan.months], { price: billed }),
    plan.months > 1 ? t('plus.price.month', { price: perMonth }) : null,
    plan.people > 1 ? t('plus.people', { count: plan.people }) : null,
    save,
  ]
    .filter((part): part is string => part !== null)
    .join(', ');
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      aria-label={label}
      className={`plus-plan${chosen ? ' is-chosen' : ''}${save && chosen ? ' has-tab' : ''}`}
      onClick={onChoose}
    >
      {save && chosen ? <span className="plus-plan-tab">{save}</span> : null}
      <span className="plus-plan-words">
        <span className="plus-plan-name">
          {t(PLAN_NAME[plan.id])}
          {save && !chosen ? <span className="plus-plan-pill">{save}</span> : null}
        </span>
        {plan.people > 1 ? <span className="plus-plan-people">{t('plus.people', { count: plan.people })}</span> : null}
        {plan.months > 1 ? (
          <span className="plus-plan-price">{t(BILLED[plan.months], { price: billed })}</span>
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
