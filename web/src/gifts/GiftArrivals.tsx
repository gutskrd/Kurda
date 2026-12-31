import { Suspense, useCallback, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { compactCount, giftQuantity, type GiftTier, type GiftUserEvent } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Avatar } from '../components/Avatar';
import { CloseButton } from '../components/CloseButton';
import { useRealtimeEvent } from '../realtime/RealtimeProvider';
import type { RealtimeEventEnvelope } from '../realtime/events';
import { useLocale, useT } from '../i18n/I18nProvider';
import { giftChatPath } from '../reports/notifications';
import { giftsWereOpened } from '../shop/useUnseenGifts';
import { FootStack } from '../lib/footStack';
import { lazyPart } from '../lib/lazyPart';

// The wrapped box is drawn by code fetched when the first gift arrives, not with the first page.
const GiftBox = lazyPart(() => import('./GiftBox').then((m) => m.GiftBox));

interface Arrival {
  giftId: string;
  /** how the box is wrapped, as in the chat it opens in */
  tier: GiftTier;
  /** how many of it came, said before it is unwrapped though what it is stays a surprise */
  count: number;
  from: string;
  avatarUrl: string | null;
  to: string;
}

/** Never more than this many on screen; older ones give way. */
const MAX = 3;

/**
 * A banner such as "Rojda sent you a gift — Open", or "Rojda sent you 3 gifts", anywhere in the app, from
 * `gift_received` on the recipient's channel. It stays until opened or dismissed, and Open unwraps it in its chat;
 * nothing shows for the chat being read. Under the top bar on a wide screen, and in the column of notices at a phone's
 * foot (lib/footStack.tsx). Announced politely (`role="status"`) without taking focus.
 */
export function GiftArrivals(): React.JSX.Element | null {
  const { status } = useAuth();
  const t = useT();
  const locale = useLocale();
  const navigate = useNavigate();
  const location = useLocation();
  const [arrivals, setArrivals] = useState<Arrival[]>([]);

  const onReceived = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as Partial<Extract<GiftUserEvent, { type: 'gift_received' }>>;
      if (!ev.giftId || !ev.chat || !ev.from) return;
      giftsWereOpened(); // Any shown gift count refreshes.
      const params = new URLSearchParams(location.search);
      const reading =
        location.pathname.startsWith('/app/messages') &&
        (ev.chat.kind === 'dm' ? params.get('to') === ev.chat.userId : params.get('group') === ev.chat.groupId);
      if (reading) return;
      const chat = ev.chat.kind === 'dm' ? `dm:${ev.chat.userId}` : `group:${ev.chat.groupId}`;
      const to = giftChatPath(chat, ev.giftId, ev.chat.kind === 'dm' ? ev.from.name : undefined);
      if (!to) return;
      const arrival: Arrival = {
        giftId: ev.giftId,
        tier: ev.card?.tier ?? 'common',
        count: ev.card ? giftQuantity(ev.card) : 1,
        from: ev.from.name,
        avatarUrl: ev.from.avatarUrl,
        to,
      };
      setArrivals((list) => [...list.filter((a) => a.giftId !== arrival.giftId), arrival].slice(-MAX));
    },
    [location.pathname, location.search],
  );
  useRealtimeEvent('gift_received', onReceived);

  if (status !== 'signedIn' || arrivals.length === 0) return null;

  const drop = (giftId: string): void => setArrivals((list) => list.filter((a) => a.giftId !== giftId));

  return (
    <FootStack>
      {/* The banners wait for the box's drawing, so each one arrives whole. */}
      <Suspense fallback={null}>
        <div className="gift-arrivals" role="region" aria-label={t('gift.arrivals')}>
          {arrivals.map((a) => (
            <div key={a.giftId} className="gift-arrival" role="status">
              <span className="gift-arrival-art" aria-hidden>
                <GiftBox tier={a.tier} size={44} motion="idle" seed={a.giftId} />
              </span>
              <span className="gift-arrival-who">
                <Avatar url={a.avatarUrl} glyphSize={14} />
              </span>
              <span className="gift-arrival-text">
                {a.count > 1 ? t('gift.arrivedMany', { name: a.from, count: compactCount(a.count, locale) }) : t('gift.arrived', { name: a.from })}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm gift-arrival-open"
                onClick={() => {
                  drop(a.giftId);
                  navigate(a.to);
                }}
              >
                {t('gift.open')}
              </button>
              <CloseButton label={t('gift.dismiss', { name: a.from })} onClick={() => drop(a.giftId)} />
            </div>
          ))}
        </div>
      </Suspense>
    </FootStack>
  );
}
