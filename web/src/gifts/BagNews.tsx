import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { compactCount, giftMeaning, type BagArrival, type GiftBagView } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { CloseButton } from '../components/CloseButton';
import { useI18n, useT } from '../i18n/I18nProvider';
import { isPlaceRoot } from '../layouts/roots';
import { canGiveGifts } from './access';
import { FootStack } from '../lib/footStack';
import { lazyPart } from '../lib/lazyPart';

// The gift's picture is drawn by code fetched when something first lands in the bag, not with the first page.
const GiftItemArt = lazyPart(() => import('./GiftArt').then((m) => m.GiftItemArt));

/** How often, at most, the bag is asked about while someone moves around the app. */
const LOOK_EVERY_MS = 60_000;

/** How long the strip stays by itself while neither the pointer nor the keyboard is on it. */
export const BAG_NEWS_SHOWN_MS = 8_000;

/** How long it takes to go, as `.bag-news.is-leaving` in social.css. */
export const BAG_NEWS_LEAVE_MS = 280;

/**
 * A slim strip over the bar of places, in the column of notices there (lib/footStack.tsx), when small gifts land in
 * the gift bag (a streak milestone, a win, a harvest): "Qehwe is in your gift bag", what it is, and Give, which opens
 * Messages to choose whom to give it to. It shows only on a place's own page, so it waits out a lesson, a game or any
 * page with its own controls at the foot, and goes by itself after a few seconds unless the pointer or keyboard is on
 * it. Going, closing or giving marks the arrivals told. The day's own gift is said by the daily card instead. Announced
 * politely, without taking focus.
 */
export function BagNews(): React.JSX.Element | null {
  const t = useT();
  const { locale } = useI18n();
  const { client, status, user } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [arrivals, setArrivals] = useState<BagArrival[] | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pointerOn, setPointerOn] = useState(false);
  const [focusIn, setFocusIn] = useState(false);
  const lastLook = useRef(0);
  const signedIn = status === 'signedIn' && canGiveGifts(user);
  const shown = signedIn && arrivals !== null && isPlaceRoot(pathname, search);

  const look = useCallback(async () => {
    if (!signedIn || Date.now() - lastLook.current < LOOK_EVERY_MS) return;
    lastLook.current = Date.now();
    const res = await client.get<GiftBagView>('/gifts/bag');
    if (res.ok && res.data.arrivals.length > 0) setArrivals(res.data.arrivals);
  }, [client, signedIn]);

  // on arriving, on every move through the app, and on coming back to the tab, at most once a minute
  useEffect(() => {
    void look();
  }, [look, pathname]);
  useEffect(() => {
    const onFocus = (): void => void look();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [look]);

  const told = useCallback(() => {
    setArrivals(null);
    setLeaving(false);
    setPointerOn(false);
    setFocusIn(false);
    void client.post('/gifts/bag/seen');
  }, [client]);

  // The clock starts again whenever the pointer or keyboard leaves it, and runs only while it is on screen.
  const held = pointerOn || focusIn;
  useEffect(() => {
    if (!shown || held || leaving) return;
    const id = window.setTimeout(() => setLeaving(true), BAG_NEWS_SHOWN_MS);
    return () => window.clearTimeout(id);
  }, [shown, held, leaving]);
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(told, BAG_NEWS_LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [leaving, told]);

  if (!shown || !arrivals) return null;

  const first = arrivals[0]!;
  const many = arrivals.length > 1;
  const meaning = many ? null : giftMeaning(first.sku, locale);
  // The gift keeps its Kurdish name, set apart in the sentence around it, whatever the order of words.
  const [before = '', after = ''] = t('bag.news.landed').split('{item}');
  const hint = many ? t('bag.news.giveMany') : meaning ? t('bag.news.meaning', { meaning }) : t('bag.news.giveOne');

  return (
    <FootStack>
      {/* The strip waits for the gift's picture, so it arrives whole. */}
      <Suspense fallback={null}>
        <div
          className={`bag-news glass${leaving ? ' is-leaving' : ''}`}
          role="status"
          onPointerEnter={() => setPointerOn(true)}
          onPointerLeave={() => setPointerOn(false)}
          onFocus={() => setFocusIn(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusIn(false);
          }}
        >
          <GiftItemArt assetUrl={first.assetUrl} category="gift" size={36} className="bag-news-art" />
          <span className="bag-news-words">
            <span className="bag-news-title">
              {many ? (
                t('bag.news.many', { count: compactCount(arrivals.length, locale) })
              ) : (
                <>
                  {before}
                  <b lang="ku">{first.name}</b>
                  {after}
                </>
              )}
            </span>
            <span className="bag-news-hint">{hint}</span>
          </span>
          <CloseButton className="bag-news-close" label={t('bag.news.close')} onClick={told} />
          <button
            type="button"
            className="btn btn-primary btn-sm bag-news-give"
            onClick={() => {
              told();
              navigate('/app/messages');
            }}
          >
            {t('bag.news.give')}
          </button>
        </div>
      </Suspense>
    </FootStack>
  );
}
